/* dlopen() for modules that are linked into the program.  A module is found by
 * the base name of its file; tools/mkmodules.py generates the tables. */
#include <string.h>
#include <stddef.h>
typedef struct { const char *name; void *fn; } GwSym;
typedef struct { const char *name; const GwSym *syms; } GwMod;
__attribute__((weak)) const GwMod gw_modules[] = { { 0, 0 } };
extern void __dl_seterr (const char *, ...);   /* musl: what dlerror() returns */
void *dlopen (const char *path, int flags) {
  const char *base = path ? strrchr (path, '/') : NULL;
  if (path) {
    base = base ? base + 1 : path;
    for (const GwMod *m = gw_modules; m->name; m++)
      if (!strcmp (m->name, base)) return (void *) m;
  }
  __dl_seterr ("%s: not linked into this program", path ? path : "(self)");
  return NULL;
}
void *dlsym (void *handle, const char *name) {
  if (handle)
    for (const GwSym *s = ((const GwMod *) handle)->syms; s->name; s++)
      if (!strcmp (s->name, name)) return s->fn;
  __dl_seterr ("%s: symbol not found", name);
  return NULL;
}
int dlclose (void *handle) { return 0; }
