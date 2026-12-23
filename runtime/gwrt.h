/* Web runtime: process and I/O calls that wasm code cannot make on its own. */
#ifndef GWRT_H
#define GWRT_H
#ifdef __cplusplus
extern "C" {
#endif
/* A pipe whose ends can be handed to another process. */
int  gw_pipe (int fds[2]);
/* Start argv[0] in a new Worker. It inherits read_fd and write_fd under the
 * same numbers. Returns the pid, or -1. */
int  gw_spawn (char **argv, char **envp, int read_fd, int write_fd);
void gw_kill (int pid);
#ifdef __cplusplus
}
#endif
#endif
