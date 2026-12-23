/* GCC's vector typedefs, which Emscripten's SSE headers leave out. */
#ifndef GW_SSE_H
#define GW_SSE_H
#ifdef __SSE2__
#include <emmintrin.h>
typedef float     __v4sf __attribute__ ((__vector_size__ (16)));
typedef double    __v2df __attribute__ ((__vector_size__ (16)));
typedef int       __v4si __attribute__ ((__vector_size__ (16)));
typedef unsigned  __v4su __attribute__ ((__vector_size__ (16)));
typedef short     __v8hi __attribute__ ((__vector_size__ (16)));
typedef char      __v16qi __attribute__ ((__vector_size__ (16)));
typedef long long __v2di __attribute__ ((__vector_size__ (16)));
#endif
#endif
