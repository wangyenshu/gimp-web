/* GDK links against OpenGL but the web backend never offers a GL context. */
#include <stdlib.h>
static void gw_no_gl (void) { abort (); }
void (*epoxy_glActiveTexture) (void) = gw_no_gl;
void (*epoxy_glAttachShader) (void) = gw_no_gl;
void (*epoxy_glBindBuffer) (void) = gw_no_gl;
void (*epoxy_glBindFramebuffer) (void) = gw_no_gl;
void (*epoxy_glBindRenderbuffer) (void) = gw_no_gl;
void (*epoxy_glBindTexture) (void) = gw_no_gl;
void (*epoxy_glBindVertexArray) (void) = gw_no_gl;
void (*epoxy_glBlendFunc) (void) = gw_no_gl;
void (*epoxy_glBlitFramebuffer) (void) = gw_no_gl;
void (*epoxy_glBufferData) (void) = gw_no_gl;
void (*epoxy_glCheckFramebufferStatus) (void) = gw_no_gl;
void (*epoxy_glClearColor) (void) = gw_no_gl;
void (*epoxy_glCompileShader) (void) = gw_no_gl;
void (*epoxy_glCreateProgram) (void) = gw_no_gl;
void (*epoxy_glCreateShader) (void) = gw_no_gl;
void (*epoxy_glDeleteFramebuffers) (void) = gw_no_gl;
void (*epoxy_glDeleteProgram) (void) = gw_no_gl;
void (*epoxy_glDeleteRenderbuffers) (void) = gw_no_gl;
void (*epoxy_glDeleteShader) (void) = gw_no_gl;
void (*epoxy_glDeleteSync) (void) = gw_no_gl;
void (*epoxy_glDeleteTextures) (void) = gw_no_gl;
void (*epoxy_glDisable) (void) = gw_no_gl;
void (*epoxy_glDisableVertexAttribArray) (void) = gw_no_gl;
void (*epoxy_glDrawArrays) (void) = gw_no_gl;
void (*epoxy_glDrawBuffer) (void) = gw_no_gl;
void (*epoxy_glDrawBuffers) (void) = gw_no_gl;
void (*epoxy_glEnable) (void) = gw_no_gl;
void (*epoxy_glEnableVertexAttribArray) (void) = gw_no_gl;
void (*epoxy_glFenceSync) (void) = gw_no_gl;
void (*epoxy_glFramebufferRenderbuffer) (void) = gw_no_gl;
void (*epoxy_glFramebufferTexture2D) (void) = gw_no_gl;
void (*epoxy_glGenBuffers) (void) = gw_no_gl;
void (*epoxy_glGenFramebuffers) (void) = gw_no_gl;
void (*epoxy_glGenRenderbuffers) (void) = gw_no_gl;
void (*epoxy_glGenTextures) (void) = gw_no_gl;
void (*epoxy_glGenVertexArrays) (void) = gw_no_gl;
void (*epoxy_glGetAttribLocation) (void) = gw_no_gl;
void (*epoxy_glGetProgramInfoLog) (void) = gw_no_gl;
void (*epoxy_glGetProgramiv) (void) = gw_no_gl;
void (*epoxy_glGetRenderbufferParameteriv) (void) = gw_no_gl;
void (*epoxy_glGetShaderInfoLog) (void) = gw_no_gl;
void (*epoxy_glGetShaderiv) (void) = gw_no_gl;
void (*epoxy_glGetTexLevelParameteriv) (void) = gw_no_gl;
void (*epoxy_glGetUniformLocation) (void) = gw_no_gl;
void (*epoxy_glLinkProgram) (void) = gw_no_gl;
void (*epoxy_glPixelStorei) (void) = gw_no_gl;
void (*epoxy_glReadPixels) (void) = gw_no_gl;
void (*epoxy_glRenderbufferStorage) (void) = gw_no_gl;
void (*epoxy_glScissor) (void) = gw_no_gl;
void (*epoxy_glShaderSource) (void) = gw_no_gl;
void (*epoxy_glTexImage2D) (void) = gw_no_gl;
void (*epoxy_glTexParameteri) (void) = gw_no_gl;
void (*epoxy_glTexSubImage2D) (void) = gw_no_gl;
void (*epoxy_glUniform1i) (void) = gw_no_gl;
void (*epoxy_glUseProgram) (void) = gw_no_gl;
void (*epoxy_glVertexAttribPointer) (void) = gw_no_gl;
void (*epoxy_glViewport) (void) = gw_no_gl;
void (*epoxy_glWaitSync) (void) = gw_no_gl;
int epoxy_gl_version (void) { return 0; }
_Bool epoxy_has_gl_extension (const char *n) { return 0; }
_Bool epoxy_is_desktop_gl (void) { return 0; }
