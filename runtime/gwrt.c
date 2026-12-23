#include <errno.h>
#include <poll.h>
#include "gwrt.h"
extern int gw_js_poll (struct pollfd *fds, unsigned int nfds, int timeout);
/* Strong definition: overrides the weak one in GLib's gpoll.c. */
int gw_poll (struct pollfd *fds, unsigned int nfds, int timeout) { return gw_js_poll (fds, nfds, timeout); }
/* One processor, no affinity: only reached through g_get_num_processors(). */
int pthread_getaffinity_np (void *t, unsigned long n, void *set) { return ENOSYS; }
int __sched_cpucount (unsigned long n, const void *set) { return 1; }
