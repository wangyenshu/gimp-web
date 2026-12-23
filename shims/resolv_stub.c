#include <errno.h>
struct __res_state;
int res_query(const char*d,int c,int t,unsigned char*a,int l){errno=ENOSYS;return -1;}
int res_ninit(void*s){return -1;} void res_nclose(void*s){} int res_nquery(void*s,const char*d,int c,int t,unsigned char*a,int l){return -1;}
