// Worker side of the web runtime: one Worker is one "process".
var GW = {
  pid: 0, seq: 0, screen: null, init: null, early: [], // batches that came before start()
  out: [], transfer: [], events: [], pipes: new Map(),
  waiter: null, lastYield: 0, cursors: new Map(), lastCursor: new Map(),

  // ---- messages to the page, batched; order is preserved
  send(o, buf) { GW.out.push(o); if (buf) GW.transfer.push(buf); },
  flush() {
    if (!GW.out.length) return;
    const l = GW.out, t = GW.transfer;
    GW.out = []; GW.transfer = [];
    postMessage({ t: 'c', l }, t);
  },

  // ---- poll(): the only place where the wasm stack is suspended
  DISPLAY_FD: 0x100000,
  pollNow(fds, n) {
    let ready = 0;
    for (let i = 0, p = fds; i < n; i++, p += 8) {
      const fd = HEAP32[p >>> 2], ev = HEAP16[(p + 4) >>> 1];
      let r = 0;
      if (fd === GW.DISPLAY_FD) r = GW.events.length ? 1 : 0;
      else if (fd >= 0) {
        const s = FS.getStream(fd);
        if (!s) r = 32; // POLLNVAL
        else r = s.stream_ops && s.stream_ops.poll ? s.stream_ops.poll(s) : 5;
        r &= ev | 8 | 16 | 32;
      }
      HEAP16[(p + 6) >>> 1] = r;
      if (r) ready++;
    }
    return ready;
  },
  poll(fds, n, timeout) {
    GW.flush();
    const ready = GW.pollNow(fds, n);
    if (ready || timeout === 0) {
      // Do not suspend for nothing, but let messages in now and then.
      if (performance.now() - GW.lastYield < 8) return ready;
      return GW.macrotask().then(() => { GW.lastYield = performance.now(); return GW.pollNow(fds, n); });
    }
    return new Promise((resolve) => {
      let timer = 0;
      const done = () => {
        GW.waiter = null;
        if (timer) clearTimeout(timer);
        GW.lastYield = performance.now();
        resolve(GW.pollNow(fds, n));
      };
      GW.waiter = () => { if (GW.pollNow(fds, n)) done(); };
      if (timeout > 0) timer = setTimeout(done, timeout);
    });
  },
  macrotask() {
    if (!GW.chan) {
      GW.chan = new MessageChannel();
      GW.chanQ = [];
      GW.chan.port1.onmessage = () => GW.chanQ.shift()();
    }
    return new Promise((r) => { GW.chanQ.push(r); GW.chan.port2.postMessage(0); });
  },
  // a batch from the page, in order
  receive(l) {
    for (const o of l) {
      if (o.k === 'ev') GW.events.push(o.e);
      else if (o.k === 'fs') GW.applyFS(o);
      else {
        const p = GW.pipes.get(o.id);
        if (!p) continue; // closed on this side
        if (o.k === 'pd') { p.q.push(o.d); p.size += o.d.length; } else if (o.k === 'pe') p.eof = true;
      }
    }
    if (GW.waiter) GW.waiter();
  },

  // ---- pipes between Workers
  pipeNode(readable) {
    const node = FS.createNode(null, 'pipe', 0x1000 | 0o600, 0);
    node.node_ops = { getattr: (n) => ({ dev: 14, ino: n.id, mode: 0x1000 | 0o600, nlink: 1, uid: 0, gid: 0, rdev: 0, size: 0, atime: new Date(0), mtime: new Date(0), ctime: new Date(0), blksize: 4096, blocks: 0 }) };
    node.stream_ops = readable ? GW.pipeRead : GW.pipeWrite;
    return node;
  },
  pipeStream(p, readable, fd) {
    const node = GW.pipeNode(readable);
    return FS.createStream({ node, flags: readable ? 0 : 1, seekable: false, stream_ops: node.stream_ops, position: 0, path: 'pipe:' + p.id, gwPipe: p, gwRead: readable }, fd);
  },
  newPipe(id) {
    const p = { id, q: [], off: 0, size: 0, eof: false };
    GW.pipes.set(id, p);
    return p;
  },
  pipeRead: {
    poll: (s) => (s.gwPipe.size ? 1 : 0) | (s.gwPipe.eof ? 16 : 0),
    read(s, buffer, offset, length) {
      const p = s.gwPipe;
      if (!p.size) { if (p.eof) return 0; throw new FS.ErrnoError(6); }
      let done = 0;
      while (done < length && p.q.length) {
        const chunk = p.q[0], n = Math.min(length - done, chunk.length - p.off);
        buffer.set(chunk.subarray(p.off, p.off + n), offset + done);
        done += n; p.off += n;
        if (p.off === chunk.length) { p.q.shift(); p.off = 0; }
      }
      p.size -= done;
      return done;
    },
    close(s) { if (!s.gwGiven) { GW.pipes.delete(s.gwPipe.id); } },
  },
  pipeWrite: {
    poll: (s) => 4 | (s.gwPipe.eof ? 8 : 0),
    write(s, buffer, offset, length) {
      if (s.gwPipe.eof) throw new FS.ErrnoError(64); // EPIPE
      const d = new Uint8Array(length);
      d.set(buffer.subarray(offset, offset + length));
      GW.send({ k: 'pw', id: s.gwPipe.id, d }, d.buffer);
      return length;
    },
    close(s) { if (!s.gwGiven) { GW.send({ k: 'pc', id: s.gwPipe.id }); GW.pipes.delete(s.gwPipe.id); } },
  },
  pipe(ptr) {
    const p = GW.newPipe(GW.pid * 65536 + ++GW.seq);
    HEAP32[ptr >>> 2] = GW.pipeStream(p, true).fd;
    HEAP32[(ptr + 4) >>> 2] = GW.pipeStream(p, false).fd;
    return 0;
  },
  strv(p) { const l = []; if (p) for (; HEAPU32[p >>> 2]; p += 4) l.push(UTF8ToString(HEAPU32[p >>> 2])); return l; },
  spawn(argv, envp, r, w) {
    const pid = GW.pid * 1000 + ++GW.seq, fds = [];
    for (const fd of [r, w]) {
      const s = FS.getStream(fd);
      if (!s || !s.gwPipe) continue;
      fds.push({ fd, id: s.gwPipe.id, read: s.gwRead });
      s.gwGiven = true;
    }
    GW.send({ k: 'spawn', pid, argv: GW.strv(argv), env: GW.strv(envp), cwd: FS.cwd(), fds });
    GW.flush();
    return pid;
  },

  // ---- display
  nextEvent(p) {
    const e = GW.events.shift();
    if (!e) return 0;
    GW.eventText = e.text;
    const i = p >>> 2, f = p >>> 3;
    HEAP32[i] = e.type; HEAP32[i + 1] = e.serial | 0;
    HEAPF64[f + 1] = e.time || 0;
    HEAPF64[f + 2] = e.rx || 0; HEAPF64[f + 3] = e.ry || 0;
    HEAPF64[f + 4] = e.wx || 0; HEAPF64[f + 5] = e.wy || 0;
    HEAPF64[f + 6] = e.pressure === undefined ? 1 : e.pressure;
    HEAPF64[f + 7] = e.xtilt || 0; HEAPF64[f + 8] = e.ytilt || 0;
    HEAP32[i + 18] = e.win | 0; HEAP32[i + 19] = e.mwin | 0; HEAP32[i + 20] = e.state | 0;
    HEAP32[i + 21] = e.a | 0; HEAP32[i + 22] = e.b | 0; HEAP32[i + 23] = e.c | 0; HEAP32[i + 24] = e.d | 0;
    HEAP32[i + 25] = e.dev | 0;
    return 1;
  },
  cursor(id, key) {
    if (GW.lastCursor.get(id) === key) return;
    GW.lastCursor.set(id, key);
    GW.send({ k: 'cur', id, key });
  },
  cursorImage(id, hash, p, w, h, hx, hy, sc) {
    const key = '#' + hash;
    if (!GW.cursors.has(key)) {
      GW.cursors.set(key, 1);
      const d = HEAPU8.slice(p, p + w * h * 4);
      GW.send({ k: 'curdef', key, w, h, hx, hy, sc, d }, d.buffer);
    }
    GW.cursor(id, key);
  },

  // ---- files: each process has its own copy; finished writes are broadcast
  // through the same ordered channel as pipe data, so a peer always sees a
  // file before it is told about it.
  fsRaw: null,
  tracked: (path) => !/^\/(dev|proc)(\/|$)/.test(path),
  hookFS() {
    const raw = GW.fsRaw = {};
    for (const n of ['mkdir', 'unlink', 'rmdir', 'rename', 'symlink', 'close']) raw[n] = FS[n].bind(FS);
    // where an entry really is; ask before changing it
    const real = (p) => { const d = FS.getPath(FS.lookupPath(p, { parent: true }).node); return (d === '/' ? '' : d) + '/' + PATH.basename(p); };
    const note = (o) => { if (GW.tracked(o.path)) GW.send(Object.assign({ k: 'fs' }, o)); };
    FS.mkdir = (p, m) => { const path = real(p), r = raw.mkdir(p, m); note({ op: 'mkdir', path }); return r; };
    FS.rmdir = (p) => { const path = real(p), r = raw.rmdir(p); note({ op: 'rmdir', path }); return r; };
    FS.symlink = (target, p) => { const path = real(p), r = raw.symlink(target, p); note({ op: 'symlink', path, target }); return r; };
    FS.unlink = (p) => {
      const path = real(p), n = FS.lookupPath(p).node;
      raw.unlink(p);
      n.gwGone = true; // it may still be open: closing it must not bring it back
      note({ op: 'unlink', path });
    };
    FS.rename = (a, b) => {
      const path = real(a), to = real(b), n = FS.lookupPath(a).node, over = FS.analyzePath(b, true).object;
      raw.rename(a, b);
      if (over && over !== n) over.gwGone = true;
      if (n.gwImage && FS.isFile(n.mode)) { // processes started later only know the image: send the file itself
        GW.sendFile(n, to);
        note({ op: 'unlink', path });
      } else note({ op: 'rename', path, to });
    };
    const write = MEMFS.stream_ops.write, setattr = MEMFS.node_ops.setattr, mknod = MEMFS.node_ops.mknod;
    const fileOps = () => MEMFS.ops_table.file;
    fileOps().stream.write = MEMFS.stream_ops.write = function (s, ...a) { s.node.gwDirty = true; return write.call(this, s, ...a); };
    fileOps().node.setattr = MEMFS.node_ops.setattr = function (n, at) { if (at.size !== undefined) n.gwDirty = true; return setattr.call(this, n, at); };
    MEMFS.ops_table.dir.node.mknod = MEMFS.node_ops.mknod = function (...a) { const n = mknod.apply(this, a); if (FS.isFile(n.mode)) n.gwDirty = true; return n; };
    FS.close = (s) => {
      const n = s.node, r = raw.close(s);
      if (n && n.gwDirty && !n.gwGone && FS.isFile(n.mode)) {
        const path = FS.getPath(n);
        if (GW.tracked(path)) GW.sendFile(n, path);
      }
      return r;
    };
  },
  sendFile(n, path) {
    const d = n.contents.slice(0, n.usedBytes);
    n.gwDirty = n.gwImage = false;
    GW.send({ k: 'fs', op: 'write', path, d, mtime: +n.mtime }, d.buffer);
  },
  // contents that are read from a Blob when somebody first looks
  lazyFile(node, blob, start, size) {
    let data = null;
    node.usedBytes = size;
    Object.defineProperty(node, 'contents', {
      configurable: true, enumerable: true,
      get: () => data || (data = new Uint8Array(new FileReaderSync().readAsArrayBuffer(blob.slice(start, start + size)))),
      set(v) { data = v; },
    });
  },
  applyFS(o) {
    const raw = GW.fsRaw || FS;
    try {
      if (o.op === 'mkdir') { if (!FS.analyzePath(o.path).exists) raw.mkdir(o.path); }
      else if (o.op === 'write') {
        GW.mkdirs(o.path.slice(0, o.path.lastIndexOf('/')));
        const node = GW.fileNode(o.path);
        if (o.b) GW.lazyFile(node, o.b, 0, o.b.size); else { node.contents = o.d; node.usedBytes = o.d.length; }
        node.mtime = o.mtime || Date.now(); node.gwDirty = node.gwImage = false;
      }
      else if (o.op === 'unlink') { const n = FS.lookupPath(o.path).node; raw.unlink(o.path); n.gwGone = true; }
      else if (o.op === 'rmdir') raw.rmdir(o.path);
      else if (o.op === 'rename') raw.rename(o.path, o.to);
      else if (o.op === 'symlink') raw.symlink(o.target, o.path);
    } catch (e) { /* already in that state */ }
  },
  mkdirs(path) {
    let cur = '';
    for (const part of path.split('/').filter(Boolean)) {
      cur += '/' + part;
      if (!FS.analyzePath(cur).exists) (GW.fsRaw || FS).mkdir(cur);
    }
  },
  fileNode(path) {
    const a = FS.analyzePath(path);
    if (a.exists) return a.object;
    const i = path.lastIndexOf('/');
    return MEMFS.createNode(FS.lookupPath(path.slice(0, i) || '/').node, path.slice(i + 1), 0x8000 | 0o644, 0);
  },
  // The read-only system image: [{p: path, s: size, o: offset, d: 1, l: target}]
  mountImage(image) {
    const { index, blob, base, mtime } = image, dirs = new Map([['', FS.root]]);
    for (const f of index) {
      const i = f.p.lastIndexOf('/'), parent = dirs.get(f.p.slice(0, i)), name = f.p.slice(i + 1);
      if (f.d) {
        let node = parent.contents[name];
        if (!node) { node = MEMFS.createNode(parent, name, 0x4000 | 0o755, 0); }
        node.mtime = node.ctime = node.atime = mtime;
        dirs.set(f.p, node);
        continue;
      }
      if (f.l) { const n = MEMFS.createNode(parent, name, 0xa000 | 0o777, 0); n.link = f.l; continue; }
      const node = MEMFS.createNode(parent, name, 0x8000 | (f.x ? 0o755 : 0o644), 0);
      node.mtime = node.ctime = node.atime = mtime;
      node.gwImage = true;
      GW.lazyFile(node, blob, base + f.o, f.s);
    }
  },
  exitProcess(status, why) {
    if (GW.exited) return;
    GW.exited = true;
    GW.send({ k: 'exit', status, why });
    GW.flush();
  },
  start() { // preRun: the instance exists, main() has not run
    const m = GW.init;
    if (m.image) GW.mountImage(m.image);
    for (const o of m.files || []) GW.applyFS(o);
    GW.hookFS();
    Object.assign(ENV, { USER: 'user', LOGNAME: 'user', LANG: 'C.UTF-8' }, m.env);
    if (m.cwd) { GW.mkdirs(m.cwd); FS.chdir(m.cwd); }
    for (const f of m.fds || []) GW.pipeStream(GW.newPipe(f.id), f.read, f.fd);
    const l = GW.early;
    GW.early = null;
    for (const b of l) GW.receive(b);
  },
};

var Module = {
  arguments: [],
  noExitRuntime: false,
  print: (s) => console.log(`[${GW.name}] ${s}`),
  printErr: (s) => { console.warn(`[${GW.name}] ${s}`); },
  instantiateWasm(imports, done) { GW.instantiate = { imports, done }; GW.tryStart(); return {}; },
  preRun: [() => GW.start()],
  onExit: (status) => GW.exitProcess(status),
  onAbort: (what) => GW.exitProcess(134, 'abort: ' + what),
};
GW.tryStart = () => {
  if (!GW.init || !GW.instantiate) return;
  const { imports, done } = GW.instantiate;
  WebAssembly.instantiate(GW.init.module, imports).then((i) => done(i, GW.init.module), (e) => GW.exitProcess(126, String(e)));
};
self.onmessage = ({ data: m }) => {
  switch (m.t) {
    case 'init':
      GW.init = m; GW.pid = m.pid; GW.screen = m.screen; GW.name = m.argv[0].split('/').pop();
      Module.arguments.push(...m.argv.slice(1));
      thisProgram = m.argv[0];
      GW.tryStart();
      break;
    case 'm':
      // the files of the init message are older than anything in a batch
      if (GW.early) GW.early.push(m.l); else GW.receive(m.l);
      break;
  }
};
self.addEventListener('unhandledrejection', (e) => {
  const r = e.reason;
  if (r && r.name === 'ExitStatus') return;
  GW.exitProcess(139, String((r && r.stack) || r));
});
