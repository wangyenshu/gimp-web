"""The compile commands of everything the build compiles, for clang tools."""
import json, os, re, shlex, subprocess, glob
GW=os.environ['GW']
BASE=['-resource-dir','/usr/lib/llvm-18/lib/clang/18','-target','wasm32-unknown-emscripten','--sysroot='+GW+'/emsdk/upstream/emscripten/cache/sysroot','-Xclang','-iwithsysroot/include/compat','-D__EMSCRIPTEN__','-ferror-limit=0','-Wno-everything']
def clean(args):
    out=[]; skip=False
    for a in args:
        if skip: skip=False; continue
        if a in('-o','-MF','-MQ','-MT'): skip=True; continue
        if a in('-c','-MD','-MMD','-w','-pthread','-fPIC','-Werror') or a.startswith(('-W','-O','-s','-g','-MF')): continue
        if a.startswith('-msse'): out+=[a,'-include','gw-sse.h','-flax-vector-conversions']; continue
        out.append(a)
    return out
jobs={}
def add(d,args,f):
    if not re.search(r'\.(c|cc|cpp|cxx)$',f): return
    p=os.path.normpath(os.path.join(d,f)); jobs.setdefault((p,' '.join(sorted(a for a in args if a.startswith('-D')))),(d,args,p))
for b in sorted(glob.glob(GW+'/build/*/build.ninja')):
    d=os.path.dirname(b)
    if d.endswith('fontconfig-2.16.0'): continue
    for c in json.loads(subprocess.run(['ninja','-t','compdb'],cwd=d,capture_output=True,text=True).stdout):
        a=shlex.split(c['command'])
        if not re.search(r'(gw-emcc|gw-em\+\+|emcc|em\+\+)(\.py)?$',' '.join(a[:3]).split()[0] if a else '') and not any(re.search(r'em(cc|\+\+)(\.py)?$',x) for x in a[:3]): continue
        i=next((k for k,x in enumerate(a[:4]) if re.search(r'em(cc|\+\+)(\.py)?$',x)),None)
        if i is None or '-c' not in a: continue
        add(c['directory'],clean(a[i+1:]),c['file'])
pc=lambda *p: subprocess.run(['pkg-config','--cflags',*p],capture_output=True,text=True,env={**os.environ,'PKG_CONFIG_LIBDIR':GW+'/prefix/lib/pkgconfig:'+GW+'/prefix/share/pkgconfig'}).stdout.split()
def manual(src,bld,files,flags):
    for f in files: add(bld,['-I'+GW+'/prefix/include','-msimd128',*flags,f],f)
S=GW+'/src/'; B=GW+'/build/'
manual(S,B+'libcroco-0.6.13',glob.glob(S+'libcroco-0.6.13/src/cr-*.c'),['-DHAVE_CONFIG_H','-I'+B+'libcroco-0.6.13','-I'+B+'libcroco-0.6.13/src','-I'+S+'libcroco-0.6.13/src',*pc('glib-2.0','libxml-2.0')])
manual(S,B+'librsvg-2.40.21',glob.glob(S+'librsvg-2.40.21/rsvg-*.c')+[S+'librsvg-2.40.21/gdk-pixbuf-loader/io-svg.c'],['-DHAVE_CONFIG_H','-DGDK_PIXBUF_ENABLE_BACKEND','-DRSVG_COMPILATION','-DGETTEXT_PACKAGE="r"','-I'+B+'librsvg-2.40.21','-I'+S+'librsvg-2.40.21','-include','libxml/parser.h','-include','libxml/parserInternals.h',*pc('gdk-pixbuf-2.0','pangocairo','pangoft2','libxml-2.0','libcroco-0.6','gio-2.0','cairo-png')])
manual(S,B+'libmypaint-1.6.1',glob.glob(S+'libmypaint-1.6.1/*.c'),['-DHAVE_CONFIG_H','-I'+B+'libmypaint-1.6.1','-I'+S+'libmypaint-1.6.1',*pc('glib-2.0','json-c')])
manual(S,B+'bz',[S+'bzip2-1.0.8/%s.c'%x for x in 'blocksort huffman crctable randtable compress decompress bzlib'.split()],[])
P=GW+'/port/'
for f in [P+'runtime/gwrt.c',P+'runtime/gwdl.c',P+'runtime/gwnogl.c',P+'shims/ffi/ffi.c',P+'shims/appstream/appstream.c',P+'shims/resolv_stub.c',B+'modtab.c',B+'plugtab.c',B+'symtab-gimp.c']: manual(S,B,[f],['-DGW_FPCAST_ARGS=18','-I'+P+'runtime','-I'+P+'shims/ffi','-I'+P+'shims/appstream',*pc('gtk+-3.0')])
J=[(d,p,BASE+(['-std=gnu17'] if p.endswith('.c') and not any(x.startswith('-std') for x in a) else [])+a[:-1] if a[-1].endswith(os.path.basename(p)) else BASE+a) for d,a,p in jobs.values()]
