// instrument <in.wasm> <out.wasm> <out.json>: lets gw_callcheck() (callcheck.js)
// see every call through a function pointer before it happens. The JSON holds
// the types and what is in the table.
#include <cstdint>
#include <cstdio>
#include <cstdlib>
#include <fstream>
#include <iterator>
#include <map>
#include <string>
#include <vector>
using B = std::vector<uint8_t>; using U = uint32_t;
static B in; static size_t p;
static uint64_t leb() { uint64_t r = 0; int s = 0; for (;;) { uint8_t x = in[p++]; r |= uint64_t(x & 127) << s; s += 7; if (x < 128) return r; } }
static void put(B &o, uint64_t v) { do { uint8_t x = v & 127; v >>= 7; o.push_back(v ? x | 128 : x); } while (v); }
static void sput(B &o, int64_t v) { for (;;) { uint8_t x = v & 127; v >>= 7; if ((v == 0 && !(x & 64)) || (v == -1 && (x & 64))) { o.push_back(x); return; } o.push_back(x | 128); } }
static std::string name() { size_t n = leb(); std::string s(in.begin() + p, in.begin() + p + n); p += n; return s; }
static void memarg() { if (leb() & 64) leb(); leb(); }
[[noreturn]] static void die(const char *w, int x) { fprintf(stderr, "instrument: %s %#x at %zu\n", w, x, p); exit(1); }
static void limits() { int f = leb(); leb(); if (f & 1) leb(); }
// skips the operands of opcode op
static void operands(int op) {
  if (op == 2 || op == 3 || op == 4 || op == 6) { leb(); return; }                      // block type
  if (op == 0x1f) { leb(); for (size_t n = leb(); n--;) { if (leb() < 2) leb(); leb(); } return; }  // try_table
  if (op == 0x0e) { for (size_t n = leb() + 1; n--;) leb(); return; }
  if ((op >= 7 && op <= 9) || op == 0x0c || op == 0x0d || op == 0x10 || op == 0x12 || op == 0x14 || op == 0x15 || op == 0x18) { leb(); return; }
  if (op == 0x13) { leb(); leb(); return; }
  if (op == 0x1c) { for (size_t n = leb(); n--;) leb(); return; }
  if ((op >= 0x20 && op <= 0x26) || op == 0x3f || op == 0x40 || op == 0x41 || op == 0x42 || op == 0xd0 || op == 0xd2) { leb(); return; }
  if (op >= 0x28 && op <= 0x3e) { memarg(); return; }
  if (op == 0x43) { p += 4; return; } if (op == 0x44) { p += 8; return; }
  if (op == 0xfc) { int s = leb(); if (s < 8) return; if (s == 8 || s == 10 || s == 12 || s == 14) { leb(); leb(); return; } if (s <= 17) { leb(); return; } die("0xfc", s); }
  if (op == 0xfd) { int s = leb(); if (s <= 11 || s == 92 || s == 93) memarg(); else if (s == 12 || s == 13) p += 16; else if (s >= 21 && s <= 34) p++; else if (s >= 84 && s <= 91) { memarg(); p++; } return; }
  if (op == 0xfe) { if (leb() == 3) p++; else memarg(); return; }
  if (op <= 1 || op == 5 || op == 0x0a || op == 0x0b || op == 0x0f || (op >= 0x19 && op <= 0x1b) || (op >= 0x45 && op <= 0xc4) || op == 0xd1) return;
  die("opcode", op);
}
int main(int argc, char **argv) {
  std::ifstream f(argv[1], std::ios::binary); in.assign(std::istreambuf_iterator<char>(f), {});
  B out(in.begin(), in.begin() + 8); std::vector<std::string> types; std::map<std::string, U> canon; std::vector<U> ct, funcs; std::vector<int64_t> table; std::map<U, std::string> names; int64_t check = -1; U nimp = 0; size_t sites = 0;
  for (p = 8; p < in.size();) {
    size_t start = p; int id = in[p++]; size_t size = leb(), body = p, end = p + size; bool copied = false;
    if (id == 1) { for (size_t n = leb(); n--;) { if (in[p++] != 0x60) die("type form", in[p - 1]); std::string s; for (int k = 0; k < 2; k++) { for (size_t m = leb(); m--;) s += "?dfVli"[in[p] == 0x7c ? 1 : in[p] == 0x7d ? 2 : in[p] == 0x7b ? 3 : in[p] == 0x7e ? 4 : in[p] == 0x7f ? 5 : 0], p++; if (!k) s += ':'; } types.push_back(s); ct.push_back(canon.emplace(s, types.size() - 1).first->second); } }
    else if (id == 2) { for (size_t n = leb(); n--;) { name(); std::string s = name(); int k = in[p++]; if (k == 0) { if (s == "gw_callcheck") check = nimp; names[nimp++] = s; funcs.push_back(leb()); } else if (k == 1) { p++; limits(); } else if (k == 2) limits(); else if (k == 3) p += 2; else { p++; leb(); } } }
    else if (id == 3) { for (size_t n = leb(); n--;) funcs.push_back(leb()); }
    else if (id == 9) { for (size_t n = leb(); n--;) { int fl = leb(); if (fl) die("element segment kind", fl); if (in[p++] != 0x41) die("offset", in[p - 1]); size_t at = leb(); if (in[p++] != 0x0b) die("offset", in[p - 1]); size_t m = leb(); if (table.size() < at + m) table.resize(at + m, -1); while (m--) table[at++] = leb(); } }
    else if (id == 10) {
      if (check < 0) { fprintf(stderr, "instrument: gw_callcheck is not imported\n"); return 1; }
      B sec; size_t n = leb(); put(sec, n);
      for (size_t i = 0; i < n; i++) {
        size_t len = leb(), fe = p + len, from = p; B b;
        for (size_t l = leb(); l--;) { leb(); leb(); }
        while (p < fe) { size_t at = p; int op = in[p++]; if (op != 0x11 && op != 0x13) { operands(op); continue; }
          U t = leb(); leb(); b.insert(b.end(), in.begin() + from, in.begin() + at); from = at; sites++;
          b.push_back(0x41); sput(b, ct[t]); b.push_back(0x41); sput(b, nimp + i); b.push_back(0x10); put(b, check); }
        if (p != fe) die("function end", i);
        b.insert(b.end(), in.begin() + from, in.begin() + fe); put(sec, b.size()); sec.insert(sec.end(), b.begin(), b.end());
      }
      out.push_back(10); put(out, sec.size()); out.insert(out.end(), sec.begin(), sec.end()); copied = true;
    } else if (id == 0) { std::string s = name(); if (s == "name") while (p < end) { int k = in[p++]; size_t m = leb(), e = p + m; if (k == 1) for (size_t c = leb(); c--;) { U i = leb(); names[i] = name(); } p = e; } }
    if (!copied) out.insert(out.end(), in.begin() + start, in.begin() + end);
    p = end; (void)body;
  }
  std::ofstream(argv[2], std::ios::binary).write((char *)out.data(), out.size());
  std::ofstream j(argv[3]); j << "{\"types\":["; for (size_t i = 0; i < types.size(); i++) j << (i ? "," : "") << '"' << types[i] << '"';
  j << "],\"table\":["; for (size_t i = 0; i < table.size(); i++) j << (i ? "," : "") << (table[i] < 0 ? -1 : (int64_t)ct[funcs[table[i]]]);
  j << "],\"entries\":["; for (size_t i = 0; i < table.size(); i++) j << (i ? "," : "") << table[i];
  j << "],\"names\":{"; bool first = true; for (auto &[i, s] : names) { j << (first ? "" : ",") << '"' << i << "\":\""; for (char c : s) if (c == '"' || c == '\\') j << '\\' << c; else j << c; j << '"'; first = false; } j << "}}\n";
  fprintf(stderr, "instrument: %zu calls through function pointers, %zu functions in the table, %zu types\n", sites, table.size(), canon.size());
}
