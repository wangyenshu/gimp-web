// Only linked by callcheck.sh. Reports every call through a function pointer
// whose type is not the callee's, then makes the call anyway: missing
// arguments are 0, surplus ones are dropped, a missing result is 0.
addToLibrary({
  gw_callcheck__deps: ['$gwCallCheck'],
  gw_callcheck__sig: 'iiii',
  gw_callcheck: (fn, type, caller) => gwCallCheck.table[fn] === type ? fn : gwCallCheck.fix(fn, type, caller),
  gw_callcheck_ffi__deps: ['$gwCallCheck', '$UTF8ToString'],
  gw_callcheck_ffi__sig: 'ppp',
  gw_callcheck_ffi: (fn, sig) => {   // the signature of a call that shims/ffi is about to make
    const c = { v: '', j: 'l', f: 'f', d: 'd' }, [r, ...a] = [...UTF8ToString(sig)].map((x) => c[x] ?? 'i');
    const type = gwCallCheck.types.indexOf(a.join('') + ':' + r);
    return gwCallCheck.table[fn] === type ? fn : gwCallCheck.fix(fn, type < 0 ? a.join('') + ':' + r : type, -1);
  },
  $gwCallCheck__deps: ['$addFunction'],
  $gwCallCheck__postset: 'Object.assign(gwCallCheck, GW_CALLCHECK, { done: new Map(), made: new Set() });',
  $gwCallCheck: {
    fix(fn, type, caller) {
      const { types, table, done, made } = this;
      if (made.has(fn)) return fn;
      const key = fn + ' ' + type, was = done.get(key), to = types[type] ?? type;
      const f = wasmTable.get(fn);
      if (!f || table[fn] === undefined) {
        if (f) { made.add(fn); return fn; }   // added at run time, with the right type
        console.warn(`CALLCHECK ${caller}|${to}|${fn}|null`); return fn;
      }
      const is = types[table[fn]];
      if (!was || !was.callers.has(caller)) console.warn(`CALLCHECK ${caller}|${to}|${this.entries[fn]}|${is}`);
      if (was) { was.callers.add(caller); return was.fn; }
      const V = { i: 0x7f, l: 0x7e, f: 0x7d, d: 0x7c, V: 0x7b }, Z = { i: [0x41, 0], l: [0x42, 0], f: [0x43, 0, 0, 0, 0], d: [0x44, 0, 0, 0, 0, 0, 0, 0, 0] };
      const [pa, ra] = to.split(':'), [pb, rb] = is.split(':'), sec = (id, b) => [id, b.length & 127 | 128, b.length >> 7, ...b];
      const ty = (a, r) => [0x60, a.length, ...[...a].map((x) => V[x]), r.length, ...[...r].map((x) => V[x])];
      const code = [0, ...[...pb].flatMap((x, i) => pa[i] === x ? [0x20, i] : Z[x]), 0x10, 0, ...(rb && rb !== ra ? [0x1a] : []), ...(ra && rb !== ra ? Z[ra] : []), 0x0b];
      const m = new WebAssembly.Module(Uint8Array.of(0, 0x61, 0x73, 0x6d, 1, 0, 0, 0, ...sec(1, [2, ...ty(pa, ra), ...ty(pb, rb)]),
        ...sec(2, [1, 1, 0x65, 1, 0x66, 0, 1]), ...sec(3, [1, 0]), ...sec(7, [1, 1, 0x66, 0, 1]), ...sec(10, [1, code.length, ...code])));
      const n = addFunction(new WebAssembly.Instance(m, { e: { f } }).exports.f);
      made.add(n); done.set(key, { fn: n, callers: new Set([caller]) });
      return n;
    },
  },
});
