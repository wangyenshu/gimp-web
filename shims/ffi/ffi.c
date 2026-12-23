#include "ffi.h"
#include <string.h>
#include <stdlib.h>
#define T(n,s,t) ffi_type ffi_type_##n = { s, s, FFI_TYPE_##t, 0 }
ffi_type ffi_type_void = { 1, 1, FFI_TYPE_VOID, 0 };
T(uint8,1,UINT8); T(sint8,1,SINT8); T(uint16,2,UINT16); T(sint16,2,SINT16); T(uint32,4,UINT32); T(sint32,4,SINT32);
T(uint64,8,UINT64); T(sint64,8,SINT64); T(float,4,FLOAT); T(double,8,DOUBLE); T(pointer,4,POINTER);
#define MAXARGS 60
/* Loads the arguments from avalue[], calls fn and stores the result in rvalue.
 * The letters of sig, result first, say how; see library_gw.js. */
typedef void (*call_t)(void (*fn)(void), void *rvalue, void **avalue);
extern call_t gw_ffi_caller(const char *sig);

static char letter(const ffi_type *t) {
  switch (t->type) {
    case FFI_TYPE_VOID: return 'v';
    case FFI_TYPE_UINT8: return 'B';
    case FFI_TYPE_SINT8: return 'b';
    case FFI_TYPE_UINT16: return 'H';
    case FFI_TYPE_SINT16: return 'h';
    case FFI_TYPE_INT: case FFI_TYPE_UINT32: case FFI_TYPE_SINT32: case FFI_TYPE_POINTER: return 'i';
    case FFI_TYPE_UINT64: case FFI_TYPE_SINT64: return 'j';
    case FFI_TYPE_FLOAT: return 'f';
    case FFI_TYPE_DOUBLE: return 'd';
    case FFI_TYPE_STRUCT: return 'p';   /* by hidden pointer */
    default: abort();
  }
}

static call_t caller(const char *sig) {
  static struct { char *sig; call_t call; } *cache;   /* as many as there are signal types: a few dozen */
  static unsigned n;
  for (unsigned i = 0; i < n; i++) if (!strcmp(cache[i].sig, sig)) return cache[i].call;
  if (!(n & 15) && !(cache = realloc(cache, (n + 16) * sizeof *cache))) abort();
  if (!(cache[n].sig = strdup(sig))) abort();
  cache[n].call = gw_ffi_caller(sig);
  return cache[n++].call;
}

ffi_status ffi_prep_cif(ffi_cif *cif, ffi_abi abi, unsigned nargs, ffi_type *rtype, ffi_type **atypes) {
  cif->abi = abi; cif->nargs = nargs; cif->rtype = rtype; cif->arg_types = atypes; cif->bytes = 0; cif->flags = 0;
  return nargs > MAXARGS || rtype->type == FFI_TYPE_STRUCT ? FFI_BAD_TYPEDEF : FFI_OK;   /* GLib never returns structs */
}
ffi_status ffi_prep_cif_var(ffi_cif *cif, ffi_abi abi, unsigned nf, unsigned nt, ffi_type *r, ffi_type **a) { return FFI_BAD_ABI; }
void ffi_call(ffi_cif *cif, void (*fn)(void), void *rvalue, void **avalue) {
  char sig[MAXARGS + 2]; ffi_arg unused[2];
  sig[0] = letter(cif->rtype);
  for (unsigned i = 0; i < cif->nargs; i++) sig[i + 1] = letter(cif->arg_types[i]);
  sig[cif->nargs + 1] = 0;
#ifdef GW_CALLCHECK   /* tools/callcheck */
  extern void (*gw_callcheck_ffi(void (*fn)(void), const char *sig))(void);
  fn = gw_callcheck_ffi(fn, sig);
#endif
  caller(sig)(fn, rvalue ? rvalue : unused, avalue);
}
void *ffi_closure_alloc(size_t size, void **code) { *code = NULL; return NULL; }
void ffi_closure_free(void *closure) {}
ffi_status ffi_prep_closure_loc(ffi_closure *c, ffi_cif *cif, void (*fun)(ffi_cif*,void*,void**,void*), void *data, void *code) { return FFI_BAD_ABI; }
