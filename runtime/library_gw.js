// Imports of the web runtime. The logic lives in gw-pre.js (object GW).
// The __sig strings are the C prototypes (gwrt.h, gdkweb.h): v void, i int,
// p pointer. Pointers then arrive unsigned, also above 2 GB.
addToLibrary({
  // gw_js_poll() must stay the only call that suspends the wasm stack.
  fd_sync: (fd) => 0,
  fd_sync__async: false,
  __syscall_poll__async: false,
  __syscall_poll__deps: ['$FS'],
  __syscall_poll: (fds, n, timeout) => GW.pollNow(fds >>> 0, n),
  gw_js_poll__async: true,
  gw_js_poll__deps: ['$FS'],
  gw_js_poll__sig: 'ipii',
  gw_js_poll: (fds, n, timeout) => GW.poll(fds, n, timeout),
  gw_pipe__deps: ['$FS', '$MEMFS'],
  gw_pipe__sig: 'ip',
  gw_pipe: (p) => GW.pipe(p),
  gw_spawn__deps: ['$FS', '$UTF8ToString'],
  gw_spawn__sig: 'ippii',
  gw_spawn: (argv, envp, r, w) => GW.spawn(argv, envp, r, w),
  gw_kill__sig: 'vi',
  gw_kill: (pid) => { GW.send({ k: 'kill', pid }); GW.flush(); },

  // For shims/ffi: a function (fn, rvalue, avalue) that calls fn through the
  // wasm type that sig describes. It comes from a module of its own, because
  // the type is only known now.
  gw_ffi_caller__deps: ['$addFunction', '$UTF8ToString'],
  gw_ffi_caller__sig: 'pp',
  gw_ffi_caller: (p) => {
    const sig = UTF8ToString(p), str = (s) => [s.length, ...new TextEncoder().encode(s)];
    const leb = (n) => n < 128 ? [n] : [n & 127 | 128, ...leb(n >> 7)], sec = (id, b) => [id, ...leb(b.length), ...b];
    const I = 0x7f, J = 0x7e, F = 0x7d, D = 0x7c;   // i32 i64 f32 f64
    //            type, load, store; small results widen to a 32-bit ffi_arg
    const kind = { B: [I, 0x2d, 0x36], b: [I, 0x2c, 0x36], H: [I, 0x2f, 0x36], h: [I, 0x2e, 0x36], i: [I, 0x28, 0x36],
      p: [I], j: [J, 0x29, 0x37], f: [F, 0x2a, 0x38], d: [D, 0x2b, 0x39] };
    const args = [...sig.slice(1)].map((c) => kind[c]), ret = kind[sig[0]];
    const code = [0, ...(ret ? [0x20, 1] : []),
      ...args.flatMap(([, load], i) => [0x20, 2, 0x28, 0, ...leb(4 * i), ...(load ? [load, 0, 0] : [])]),
      0x20, 0, 0x11, 1, 0, ...(ret ? [ret[2], 0, 0] : []), 0x0b];
    const module = new WebAssembly.Module(Uint8Array.of(0, 0x61, 0x73, 0x6d, 1, 0, 0, 0,
      ...sec(1, [2, 0x60, 3, I, I, I, 0, 0x60, ...leb(args.length), ...args.map((k) => k[0]), ...(ret ? [1, ret[0]] : [0])]),
      ...sec(2, [2, ...str('e'), ...str('m'), 2, 0, 0, ...str('e'), ...str('t'), 1, 0x70, 0, 0]),
      ...sec(3, [1, 0]), ...sec(7, [1, ...str('f'), 0, 0]), ...sec(10, [1, ...leb(code.length), ...code])));
    return addFunction(new WebAssembly.Instance(module, { e: { m: wasmMemory, t: wasmTable } }).exports.f);
  },

  gw_open_uri__deps: ['$UTF8ToString'],
  gw_open_uri__sig: 'vp',
  gw_open_uri: (u) => { GW.send({ k: 'uri', uri: UTF8ToString(u) }); GW.flush(); },

  gw_display_open__sig: 'ippp',
  gw_display_open: (w, h, s) => {
    if (!GW.screen) return 0;
    HEAP32[w >>> 2] = GW.screen.w; HEAP32[h >>> 2] = GW.screen.h; HEAP32[s >>> 2] = GW.screen.scale;
    return 1;
  },
  gw_event_next__sig: 'ip',
  gw_event_next: (p) => GW.nextEvent(p),
  gw_event_text__deps: ['$stringToUTF8', '$lengthBytesUTF8'],
  gw_event_text__sig: 'ipi',
  gw_event_text: (p, n) => { const s = GW.eventText || ''; if (p) stringToUTF8(s, p, n); return lengthBytesUTF8(s); },
  gw_win_new__sig: 'viiiiiii',
  gw_win_new: (id, x, y, w, h, temp, serial) => GW.send({ k: 'new', id, x, y, w, h, temp, serial }),
  gw_win_op__sig: 'viiiiiii',
  gw_win_op: (op, id, a, b, c, d, serial) => GW.send({ k: 'op', op, id, a, b, c, d, serial }),
  gw_win_title__deps: ['$UTF8ToString'],
  gw_win_title__sig: 'vip',
  gw_win_title: (id, s) => GW.send({ k: 'title', id, s: UTF8ToString(s) }),
  gw_win_pixels__sig: 'viiiiiiiip',
  gw_win_pixels: (id, sw, sh, sc, x, y, w, h, p) => {
    const d = HEAPU8.slice(p, p + w * h * 4);
    GW.send({ k: 'px', id, sw, sh, sc, x, y, w, h, d }, d.buffer);
  },
  gw_cursor_name__deps: ['$UTF8ToString'],
  gw_cursor_name__sig: 'vip',
  gw_cursor_name: (id, s) => GW.cursor(id, UTF8ToString(s)),
  gw_cursor_image__sig: 'viipiiiii',
  gw_cursor_image: (id, hash, p, w, h, hx, hy, sc) => GW.cursorImage(id, hash >>> 0, p, w, h, hx, hy, sc),
});
