// funcs <dir> <file> <clang arguments>: lists, as JSON lines, what a C or C++
// file does with function pointers. A: functions whose address is taken, with
// all casts and what receives the pointer; P: casts of function pointer values;
// N: g_signal_new(); R, C: the first member and the functions of each structure.
#include "clang/AST/RecursiveASTVisitor.h"
#include "clang/AST/ASTConsumer.h"
#include "clang/Frontend/CompilerInstance.h"
#include "clang/Frontend/FrontendAction.h"
#include "clang/Lex/Lexer.h"
#include "clang/Tooling/CompilationDatabase.h"
#include "clang/Tooling/Tooling.h"
#include "llvm/Support/JSON.h"
#include "llvm/Support/raw_ostream.h"
using namespace clang; namespace J = llvm::json;
static std::string cls(ASTContext &C, QualType t) {
  t = t.getCanonicalType();
  if (t->isVoidType()) return "v";
  if (auto *r = t->getAs<RecordType>()) { // single-element structs travel as their element
    auto *d = r->getDecl(); if (!d->isCompleteDefinition()) return "S";
    if (d->hasAttr<TransparentUnionAttr>()) return cls(C, d->field_begin()->getType());
    const FieldDecl *one = nullptr; int n = 0; for (auto *f : d->fields()) { one = f; n++; }
    if (n == 0) return ""; if (n == 1 && !d->isUnion() && !one->getType()->isArrayType()) return cls(C, one->getType());
    if (d->isUnion() ) return "S"; return "S"; }
  if (t->isSpecificBuiltinType(BuiltinType::Float)) return "f";
  if (t->isSpecificBuiltinType(BuiltinType::Double)) return "d";
  if (t->isRealFloatingType()) return "X";
  if (t->isVectorType()) return "V";
  if (t->isComplexType()) return "X";
  if (t->isIncompleteType() ) return "i";
  if (t->isIntegralOrEnumerationType()) { auto w = C.getTypeSize(t); return w == 64 ? "l" : w > 64 ? "X" : "i"; }
  return "i"; }
static std::string sig(ASTContext &C, QualType t) { // "?" if not a function type
  t = t.getCanonicalType(); if (auto *p = t->getAs<PointerType>()) t = p->getPointeeType();
  if (auto *n = t->getAs<FunctionNoProtoType>()) return "K:" + cls(C, n->getReturnType());
  auto *f = t->getAs<FunctionProtoType>(); if (!f) return "?";
  std::string s; for (auto p : f->param_types()) s += cls(C, p); if (f->isVariadic()) s += ".";
  std::string r = cls(C, f->getReturnType()); if (r == "S" || r == "X") { s = "i" + s; r = "v"; } if (r.empty()) r = "v";
  return s + ":" + r; }
struct V : RecursiveASTVisitor<V> {
  ASTContext &C; SourceManager &S; LangOptions L; std::vector<const Stmt *> st; const FunctionDecl *fn = nullptr; const Decl *top = nullptr; llvm::raw_ostream &O;
  using B = RecursiveASTVisitor<V>;
  V(ASTContext &c, llvm::raw_ostream &o) : C(c), S(c.getSourceManager()), L(c.getLangOpts()), O(o) {}
  bool shouldVisitImplicitCode() const { return false; }
  J::Array pos(SourceLocation l) { l = S.getFileLoc(l); auto f = S.getFileEntryRefForID(S.getFileID(l)); return J::Array{f ? f->getName().str() : "", (int64_t)S.getFileOffset(l), (int64_t)S.getSpellingLineNumber(l)}; }
  int64_t off(SourceLocation l) { return S.getFileOffset(S.getFileLoc(l)); }
  int64_t endoff(SourceLocation l) { l = S.getFileLoc(l); return S.getFileOffset(l) + Lexer::MeasureTokenLength(l, S, L); }
  bool body(SourceLocation l) { return l.isMacroID() && !S.isMacroArgExpansion(l); } // token comes from a macro's body
  std::string mac(SourceLocation l) { return l.isMacroID() ? Lexer::getImmediateMacroName(l, S, L).str() : ""; }
  std::string outer(SourceLocation l) { std::string n; while (l.isMacroID()) { n = Lexer::getImmediateMacroName(l, S, L).str(); l = S.getImmediateMacroCallerLoc(l); } return n; }
  std::string text(const Stmt *e, size_t n = 160) { auto fr = Lexer::makeFileCharRange(CharSourceRange::getTokenRange(e->getSourceRange()), S, L); auto r = Lexer::getSourceText(fr.isValid() ? fr : S.getExpansionRange(e->getSourceRange()), S, L).str(); if (r.size() > n) r.resize(n); return J::fixUTF8(r); }
  std::string ty(QualType t) { return J::fixUTF8(t.getAsString()); }
  void out(J::Value v) { O << v << "\n"; }
  J::Array params(const FunctionDecl *f) { J::Array a; for (auto *p : f->parameters()) a.push_back(J::Array{ty(p->getType()), p->getName().str()}); return a; }
  bool TraverseDecl(Decl *d) { if (!d) return true; auto *of = fn; auto *ot = top; auto os = std::move(st); st.clear();
    if (d->getDeclContext() && d->getDeclContext()->isFileContext()) top = d;
    if (auto *f = dyn_cast<FunctionDecl>(d)) fn = f;
    bool r = B::TraverseDecl(d); fn = of; top = ot; st = std::move(os); return r; }
  bool TraverseStmt(Stmt *s) { if (!s) return true; st.push_back(s); bool r = B::TraverseStmt(s); st.pop_back(); return r; }
  bool VisitRecordDecl(RecordDecl *r) { if (!r->isThisDeclarationADefinition() || S.isInSystemHeader(r->getLocation())) return true; for (auto *f : r->fields()) if (isF(f->getType())) out(J::Array{"C", ty(C.getRecordType(r)), r->getTypedefNameForAnonDecl() ? r->getTypedefNameForAnonDecl()->getNameAsString() : r->getNameAsString(), f->getNameAsString(), sig(C, f->getType()), pos(f->getLocation())});
    auto i = r->field_begin(); if (i == r->field_end()) return true;
    if (auto *q = i->getType().getCanonicalType()->getAs<RecordType>()) out(J::Array{"R", ty(C.getRecordType(r)), ty(QualType(q, 0))}); return true; }
  std::string bare(const Expr *e) { return ty(e->IgnoreParenCasts()->getType().getCanonicalType()); }
  std::string str(const Expr *e) { if (auto *s = dyn_cast<StringLiteral>(e->IgnoreParenCasts())) return J::fixUTF8(s->getString()); return ""; }
  void consumer(J::Array &a, int i, const Stmt *child) {
    if (i < 0) { a.push_back("var"); return; }
    const Stmt *p = st[i];
    if (auto *c = dyn_cast<CallExpr>(p)) { int k = -1; for (unsigned n = 0; n < c->getNumArgs(); n++) if (c->getArg(n) == child) k = n;
      a.push_back("call"); auto *d = c->getDirectCallee(); a.push_back(d ? d->getNameAsString() : "*" + text(c->getCallee(), 60)); a.push_back(k);
      J::Array t, b, l; for (unsigned n = 0; n < c->getNumArgs() && n < 16; n++) { t.push_back(text(c->getArg(n))); b.push_back(bare(c->getArg(n))); l.push_back(str(c->getArg(n))); }
      a.push_back(std::move(t)); a.push_back(std::move(b)); a.push_back(std::move(l)); QualType ct = c->getCallee()->getType().getCanonicalType(); if (auto *pt = ct->getAs<PointerType>()) ct = pt->getPointeeType(); auto *pr = ct->getAs<FunctionProtoType>(); a.push_back(pr && k >= 0 && k < (int)pr->getNumParams() ? sig(C, pr->getParamType(k)) : pr && !pr->isVariadic() ? "" : "..."); return; }
    if (auto *b = dyn_cast<BinaryOperator>(p)) { a.push_back(b->isAssignmentOp() ? "assign" : "op"); a.push_back(text(b->getLHS())); return; }
    if (auto *n = dyn_cast<InitListExpr>(p)) { a.push_back("init"); a.push_back(ty(n->getType())); return; }
    if (isa<ReturnStmt>(p)) { a.push_back("return"); return; }
    a.push_back(p->getStmtClassName()); }
  bool VisitDeclRefExpr(DeclRefExpr *e) {
    auto *f = dyn_cast<FunctionDecl>(e->getDecl()); if (!f || f->getBuiltinID()) return true;
    int i = (int)st.size() - 2; const Stmt *child = e; J::Array casts; const Expr *outerCast = nullptr; const Stmt *wide = e;
    for (; i >= 0; child = st[i], i--) { const Stmt *p = st[i];
      if (auto *c = dyn_cast<CStyleCastExpr>(p)) { casts.push_back(J::Array{sig(C, c->getType()), ty(c->getTypeAsWritten()), body(c->getBeginLoc())}); if (!body(c->getBeginLoc())) outerCast = c; continue; }
      if (auto *c = dyn_cast<ImplicitCastExpr>(p)) { if (c->getCastKind() != CK_FunctionToPointerDecay && c->getCastKind() != CK_NoOp && c->getCastKind() != CK_LValueToRValue) casts.push_back(J::Array{sig(C, c->getType()), "implicit " + ty(c->getType()), false}); continue; }
      if (isa<ParenExpr>(p)) continue;
      if (auto *u = dyn_cast<UnaryOperator>(p)) if (u->getOpcode() == UO_AddrOf || u->getOpcode()==UO_Deref) continue;
      if (auto *c = dyn_cast<ConditionalOperator>(p)) if (c->getCond() != child) continue;
      break; }
    if (i >= 0) if (auto *c = dyn_cast<CallExpr>(st[i])) if (c->getCallee() == child) {
      if (casts.empty()) return true; }
    J::Array a{"A", pos(e->getLocation()), f->getNameAsString(), f->getStorageClass() == SC_Static, sig(C, f->getType()), ty(f->getReturnType()), params(f), body(e->getLocation()), outer(e->getLocation()), std::move(casts),
      outerCast ? J::Value(J::Array{off(outerCast->getBeginLoc()), endoff(outerCast->getEndLoc())}) : J::Value(nullptr), fn ? fn->getNameAsString() : "", top ? off(top->getBeginLoc()) : 0, fn && fn->getNumParams() ? ty(fn->getParamDecl(0)->getType()) : ""};
    consumer(a, i, child); out(std::move(a)); return true; }
  bool isF(QualType t) { return t->isFunctionPointerType(); }
  bool VisitCastExpr(CastExpr *c) { auto k = c->getCastKind(); if (k != CK_BitCast && k != CK_NoOp && k != CK_IntegralToPointer && k != CK_PointerToIntegral) return true;
    QualType a = c->getSubExpr()->getType(), b = c->getType(); if (!isF(a) && !isF(b)) return true;
    std::string x = sig(C, a), y = sig(C, b); if (x == y) return true;
    if (isa<DeclRefExpr>(c->getSubExpr()->IgnoreParenCasts())) if (auto *f = dyn_cast<FunctionDecl>(cast<DeclRefExpr>(c->getSubExpr()->IgnoreParenCasts())->getDecl())) return true;
    if (c->getSubExpr()->isNullPointerConstant(C, Expr::NPC_ValueDependentIsNotNull)) return true;
    J::Array r{"P", pos(c->getBeginLoc()), x, y, ty(a), ty(b), isa<ImplicitCastExpr>(c), text(c->getSubExpr(), 80), outer(c->getBeginLoc()), fn ? fn->getNameAsString() : ""};
    int i = (int)st.size() - 2; const Stmt *child = c; while (i >= 0 && (isa<CastExpr>(st[i]) || isa<ParenExpr>(st[i]))) child = st[i--];
    consumer(r, i, child); out(std::move(r)); return true; }
  bool VisitCallExpr(CallExpr *c) { auto *d = c->getDirectCallee(); if (!d) return true; auto n = d->getNameAsString();
    if (n != "g_signal_new" && n != "g_signal_new_class_handler" && n != "g_signal_newv" && n != "g_signal_new_valist") return true;
    J::Array t; for (auto *a : c->arguments()) { std::string s = str(a); t.push_back(s.empty() ? text(a) : "\"" + s + "\""); }
    out(J::Array{"N", pos(c->getBeginLoc()), n, std::move(t), fn ? fn->getNameAsString() : "", fn && fn->getNumParams() ? ty(fn->getParamDecl(0)->getType()) : ""}); return true; }
};
struct AC : ASTConsumer { std::string buf; void HandleTranslationUnit(ASTContext &C) override { llvm::raw_string_ostream o(buf); V v(C, o); for (auto *d : C.getTranslationUnitDecl()->decls()) { if (C.getSourceManager().isInSystemHeader(d->getLocation())) continue; v.TraverseDecl(d); } o.flush(); llvm::outs() << buf; llvm::outs().flush(); } };
struct FA : ASTFrontendAction { std::unique_ptr<ASTConsumer> CreateASTConsumer(CompilerInstance &, StringRef) override { return std::make_unique<AC>(); } };
int main(int argc, char **argv) { // ft <dir> <file> <clang args...>
  std::vector<std::string> a(argv + 3, argv + argc); tooling::FixedCompilationDatabase db(argv[1], a); tooling::ClangTool t(db, {argv[2]}); t.clearArgumentsAdjusters();
  t.appendArgumentsAdjuster(tooling::getClangSyntaxOnlyAdjuster()); IgnoringDiagConsumer ig; if (!getenv("FT_V")) t.setDiagnosticConsumer(&ig); return t.run(tooling::newFrontendActionFactory<FA>().get()); }
