// Page side of the web runtime: window system, input, processes and files.
'use strict';
(() => {
  const OP = { DESTROY: 0, SHOW: 1, HIDE: 2, RAISE: 3, LOWER: 4, FOCUS: 5, TRANSIENT: 6, MODAL: 7, GEOMETRY: 8,
    INPUT: 9, OPACITY: 10, COVER: 11, ABOVE: 12, NOFOCUS: 13, GRAB: 14, UNGRAB: 15, KEYBOARD: 16, WARP: 17 };
  const EV = { ENTER: 101, LEAVE: 108, MOVE: 109, PRESS: 98, RELEASE: 66, SCROLL: 115, KEYDOWN: 107, KEYUP: 75,
    GRAB: 103, UNGRAB: 117, DELETE: 87, SIZE: 100, FOCUS: 102 };
  const isMac = /Mac|iPhone|iPad/.test(navigator.platform || '');

  // ------------------------------------------------------------ window system
  class Display {
    constructor(root) {
      this.root = root;
      this.wins = [];            // bottom to top
      this.grab = null;          // {win, owner}
      this.implicit = null;      // window that got the button press
      this.reported = null;      // window that thinks it has the pointer
      this.focused = null;
      this.pos = { x: 0, y: 0, state: 0, time: 0 };
      this.wheel = { x: 0, y: 0, t: 0 };
      this.cursorDefs = new Map();
      this.scale = window.devicePixelRatio > 1.25 ? 2 : 1;
      this.resize();
      this.listen();
    }
    get screen() { return { w: this.w, h: this.h, scale: this.scale }; }
    resize() {
      const w = Math.max(320, Math.floor(this.root.clientWidth)), h = Math.max(240, Math.floor(this.root.clientHeight));
      if (w === this.w && h === this.h) return;
      this.w = w; this.h = h;
      if (this.kernel) for (const p of this.kernel.procs.values()) p.event({ type: EV.SIZE, a: w, b: h, time: performance.now() });
    }
    find(proc, id) { return this.wins.find((w) => w.proc === proc && w.id === id); }

    // ---- requests from processes
    command(proc, c) {
      if (c.serial) proc.serial = c.serial;
      if (c.k === 'new') {
        const el = document.createElement('canvas');
        el.className = 'gw-win' + (c.temp ? ' gw-temp' : '');
        el.width = el.height = 1;
        el.hidden = true;
        const win = { proc, id: c.id, x: c.x, y: c.y, w: c.w, h: c.h, temp: !!c.temp, el, ctx: el.getContext('2d'),
          visible: false, painted: false, cover: false, transient: 0, noFocus: false, input: null, cursor: 'default', title: '' };
        this.root.appendChild(el);
        this.wins.push(win);
        this.place(win);
        return;
      }
      if (c.k === 'curdef') { this.defineCursor(proc, c); return; }
      const w = this.find(proc, c.id);
      if (c.k === 'px') { if (w) this.pixels(w, c); return; }
      if (c.k === 'cur') { if (w) { w.cursor = c.key; this.showCursor(); } return; }
      if (c.k === 'title') { if (w) { w.title = c.s; this.titles(); } return; }
      switch (c.op) {
        case OP.UNGRAB: this.setGrab(null); proc.event({ type: EV.UNGRAB }); return;
        case OP.KEYBOARD: this.root.classList.toggle('gw-osk', !!c.a); return;
      }
      if (!w) return;
      switch (c.op) {
        case OP.DESTROY: this.remove(w); break;
        case OP.SHOW:
          w.visible = true; w.el.hidden = !w.painted;
          this.raise(w);
          if (!w.temp && !w.noFocus) this.focus(w);
          this.crossing(0);
          break;
        case OP.HIDE: this.unmap(w); break;
        case OP.RAISE: this.raise(w); break;
        case OP.LOWER: this.move(w, 0); break;
        case OP.ABOVE: { const s = this.find(proc, c.a); if (s) this.move(w, this.wins.indexOf(s) + 1); break; }
        case OP.FOCUS: if (w.visible) { this.raise(w); this.focus(w); } break;
        case OP.TRANSIENT: w.transient = c.a; break;
        case OP.MODAL: w.modal = !!c.a; break;
        case OP.GEOMETRY: Object.assign(w, { x: c.a, y: c.b, w: c.c, h: c.d }); this.place(w); this.layout(); this.crossing(0); break;
        case OP.INPUT: w.input = c.c < 0 ? null : { x: c.a, y: c.b, w: c.c, h: c.d }; break;
        case OP.OPACITY: w.el.style.opacity = c.a / 1000; break;
        case OP.COVER: w.cover = !!c.a; this.restack(); break;
        case OP.NOFOCUS: w.noFocus = !!c.a; break;
        case OP.GRAB: this.setGrab({ win: w, owner: !!c.a }); proc.event({ type: EV.GRAB }); break;
      }
    }
    pixels(w, c) {
      if (w.el.width !== c.sw || w.el.height !== c.sh) {
        // keep what was there until the rest is repainted
        const old = w.painted ? w.ctx.getImageData(0, 0, Math.min(w.el.width, c.sw), Math.min(w.el.height, c.sh)) : null;
        w.el.width = c.sw; w.el.height = c.sh;
        w.el.style.width = c.sw / c.sc + 'px'; w.el.style.height = c.sh / c.sc + 'px';
        if (old) w.ctx.putImageData(old, 0, 0);
      }
      w.ctx.putImageData(new ImageData(new Uint8ClampedArray(c.d.buffer), c.w, c.h), c.x, c.y);
      if (!w.painted) { w.painted = true; w.el.hidden = !w.visible; }
    }
    place(w) { w.el.style.transform = `translate(${w.x}px,${w.y}px)`; }

    // ---- stacking: page-covering windows, normal windows, menus and tooltips
    layer(w) { return w.temp ? 2 : w.cover ? 0 : 1; }
    layout() { if (this.onLayout && !this.laying) { this.laying = true; requestAnimationFrame(() => { this.laying = false; this.onLayout(); }); } }
    restack() {
      this.layout();
      const order = new Map(this.wins.map((w, i) => [w, i]));
      this.wins.sort((a, b) => this.layer(a) - this.layer(b) || order.get(a) - order.get(b));
      this.wins.forEach((w, i) => { w.el.style.zIndex = i + 1; });
    }
    move(w, index) {
      this.wins.splice(this.wins.indexOf(w), 1);
      this.wins.splice(index, 0, w);
      this.restack();
    }
    raise(w, seen = new Set()) {
      if (seen.has(w)) return;
      seen.add(w);
      this.move(w, this.wins.length);
      for (const c of this.wins.slice()) if (c.proc === w.proc && c.transient === w.id && c.visible && !c.temp) this.raise(c, seen);
    }
    unmap(w) {
      w.visible = false; w.el.hidden = true; this.layout();
      if (this.grab && this.grab.win === w) this.grab = null;
      if (this.implicit === w) this.implicit = null;
      if (this.reported === w) this.reported = null;
      if (this.focused === w) {
        this.focused = null;
        const parent = w.transient && this.find(w.proc, w.transient);
        const next = parent && parent.visible ? parent : this.wins.filter((x) => x.visible && !x.temp && !x.noFocus).pop();
        if (next) this.focus(next);
      }
      this.crossing(0);
    }
    remove(w) {
      this.unmap(w);
      this.wins.splice(this.wins.indexOf(w), 1);
      w.el.remove();
      this.titles();
    }
    removeProcess(proc) { for (const w of this.wins.filter((x) => x.proc === proc)) this.remove(w); }
    titles() {
      const main = this.wins.find((w) => w.cover && w.title);
      if (main && this.onTitle) this.onTitle(main.title);
    }
    focus(w) {
      const old = this.focused;
      if (old === w) return;
      this.focused = w;
      const time = performance.now();
      if (old && w && old.proc === w.proc) { w.proc.event({ type: EV.FOCUS, a: w.id, b: old.id, time }); return; }
      if (old) old.proc.event({ type: EV.FOCUS, a: 0, b: old.id, time });
      if (w) w.proc.event({ type: EV.FOCUS, a: w.id, b: 0, time });
    }

    // ---- pointer
    hit(x, y) {
      for (let i = this.wins.length - 1; i >= 0; i--) {
        const w = this.wins[i];
        if (!w.visible) continue;
        const r = w.input || { x: 0, y: 0, w: w.w, h: w.h };
        if (x >= w.x + r.x && y >= w.y + r.y && x < w.x + r.x + r.w && y < w.y + r.y + r.h) return w;
      }
      return null;
    }
    target(under) {
      const g = this.grab;
      if (g) return g.owner && under && under.proc === g.win.proc ? under : g.win;
      return this.implicit || under;
    }
    setGrab(g) { this.grab = g; if (g) this.implicit = null; this.crossing(g ? 1 : 2); }
    crossing(mode) {
      const under = this.hit(this.pos.x, this.pos.y), g = this.grab;
      let now = under;
      if (g) now = under && (g.owner ? under.proc === g.win.proc : under === g.win) ? under : null;
      else if (this.implicit) now = under === this.implicit ? under : null;
      if (now === this.reported) return;
      const old = this.reported;
      this.reported = now;
      if (old) this.pointerEvent(EV.LEAVE, old, { a: mode });
      if (now) this.pointerEvent(EV.ENTER, now, { a: mode });
      this.showCursor();
    }
    pointerEvent(type, w, extra) {
      const p = this.pos, under = this.hit(p.x, p.y);
      w.proc.event(Object.assign({ type, time: p.time, win: w.id, mwin: under && under.proc === w.proc ? under.id : 0,
        rx: p.x, ry: p.y, wx: p.x - w.x, wy: p.y - w.y, state: p.state, pressure: p.pressure, xtilt: p.xtilt, ytilt: p.ytilt, dev: p.dev }, extra));
    }
    showCursor() {
      const w = this.grab ? (this.target(this.hit(this.pos.x, this.pos.y))) : this.implicit || this.reported;
      const key = w ? w.cursor : 'default';
      const css = key[0] === '#' ? this.cursorDefs.get(key) || 'default' : key;
      if (css !== this.css) this.root.style.cursor = this.css = css;
    }
    defineCursor(proc, c) {
      const el = document.createElement('canvas');
      el.width = c.w; el.height = c.h;
      el.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(c.d.buffer), c.w, c.h), 0, 0);
      const url = el.toDataURL();
      const img = c.sc > 1 ? `image-set(url(${url}) ${c.sc}x)` : `url(${url})`;
      this.cursorDefs.set(c.key, `${img} ${c.hx} ${c.hy}, crosshair`);
    }
    mods(e) {
      return (e.shiftKey ? 1 : 0) | (e.getModifierState && e.getModifierState('CapsLock') ? 2 : 0) |
        (e.ctrlKey || (isMac && e.metaKey) ? 4 : 0) | (e.altKey ? 8 : 0) | (e.metaKey && !isMac ? 1 << 26 : 0);
    }
    static buttons(b) { return (b & 1 ? 256 : 0) | (b & 4 ? 512 : 0) | (b & 2 ? 1024 : 0); }
    track(e, buttons) {
      const r = this.root.getBoundingClientRect(), p = this.pos, pen = e.pointerType === 'pen';
      p.x = (e.clientX - r.left) * this.root.clientWidth / r.width; p.y = (e.clientY - r.top) * this.root.clientHeight / r.height;
      p.time = Math.round(e.timeStamp);
      p.state = this.mods(e) | Display.buttons(buttons);
      p.dev = pen ? (e.buttons & 32 ? 2 : 1) : e.pointerType === 'touch' ? 3 : 0;
      p.pressure = pen ? e.pressure : 1;
      p.xtilt = (e.tiltX || 0) / 90; p.ytilt = (e.tiltY || 0) / 90;
    }
    listen() {
      const el = this.root, held = { b: 0 };
      el.tabIndex = 0;
      const gdkButton = [1, 2, 3, 8, 9, 1];
      const bit = [1, 4, 2, 8, 16, 32];
      const press = (e, button) => {
        this.track(e, held.b);
        this.crossing(0);
        const under = this.hit(this.pos.x, this.pos.y), t = this.target(under);
        if (under && !this.grab && !this.implicit && !under.temp) { this.raise(under); if (!under.noFocus) this.focus(under); }
        if (t) {
          this.pointerEvent(EV.PRESS, t, { a: gdkButton[button] || 1 });
          if (!this.grab && !this.implicit) this.implicit = t;
        }
        held.b |= bit[button] || 1;
      };
      const release = (e, button) => {
        this.track(e, held.b);
        const t = this.target(this.hit(this.pos.x, this.pos.y));
        if (t) this.pointerEvent(EV.RELEASE, t, { a: gdkButton[button] || 1 });
        held.b &= ~(bit[button] || 1);
        this.pos.state = this.mods(e) | Display.buttons(held.b);
        if (!held.b) { this.implicit = null; this.crossing(2); }
      };
      el.addEventListener('pointerdown', (e) => {
        if (!e.isPrimary) return;
        e.preventDefault();
        el.focus({ preventScroll: true });
        try { el.setPointerCapture(e.pointerId); } catch (_) { /* already gone */ }
        press(e, e.button);
      });
      el.addEventListener('pointermove', (e) => {
        if (!e.isPrimary) return;
        // chorded buttons arrive as moves
        if (e.button >= 0) { if (e.buttons & (bit[e.button] || 0)) press(e, e.button); else release(e, e.button); return; }
        const list = e.buttons && e.getCoalescedEvents ? e.getCoalescedEvents() : [];
        for (const m of list.length ? list : [e]) {
          this.track(m, held.b);
          this.crossing(0);
          const t = this.target(this.hit(this.pos.x, this.pos.y));
          if (t) this.pointerEvent(EV.MOVE, t);
        }
        this.showCursor();
      });
      const up = (e) => { if (e.isPrimary && held.b) for (let b = 0; b < 6; b++) if (held.b & bit[b]) release(e, b); };
      el.addEventListener('pointerup', up);
      el.addEventListener('pointercancel', up);
      el.addEventListener('pointerleave', (e) => {
        if (held.b || !e.isPrimary) return;
        this.track(e, 0); this.pos.x = this.pos.y = -1000;
        this.crossing(0);
      });
      el.addEventListener('contextmenu', (e) => e.preventDefault());
      el.addEventListener('wheel', (e) => {
        e.preventDefault();
        this.track(e, held.b);
        const t = this.target(this.hit(this.pos.x, this.pos.y)), w = this.wheel;
        if (!t) return;
        const now = performance.now();
        if (now - w.t > 300) w.x = w.y = 0;
        w.t = now;
        const unit = e.deltaMode === 1 ? 34 : e.deltaMode === 2 ? 300 : 1;
        w.x += e.deltaX * unit; w.y += e.deltaY * unit;
        const step = Math.abs(e.deltaY * unit) >= 80 || Math.abs(e.deltaX * unit) >= 80 ? 100 : 30;
        const near = step * 0.8;
        while (Math.abs(w.y) >= near) { this.pointerEvent(EV.SCROLL, t, { a: w.y < 0 ? 0 : 1 }); w.y -= Math.sign(w.y) * Math.min(step, Math.abs(w.y)); }
        while (Math.abs(w.x) >= near) { this.pointerEvent(EV.SCROLL, t, { a: w.x < 0 ? 2 : 3 }); w.x -= Math.sign(w.x) * Math.min(step, Math.abs(w.x)); }
      }, { passive: false });
      // keys belong to GIMP unless the page itself has a field or dialog open
      const mine = (e) => e.target === document.body || el.contains(e.target);
      window.addEventListener('keydown', (e) => { if (mine(e)) this.key(e, true); });
      window.addEventListener('keyup', (e) => { if (mine(e)) this.key(e, false); });
      window.addEventListener('blur', () => { for (const k of this.down || []) this.sendKey(EV.KEYUP, k, 0, performance.now()); this.down = null; });
      new ResizeObserver(() => { clearTimeout(this.rt); this.rt = setTimeout(() => this.resize(), 60); }).observe(el);
    }

    // ---- keyboard
    key(e, press) {
      const c = Display.keysym(e);
      if (!c) return;
      // leave the browser its own keys
      if (/^F(5|11|12)$/.test(e.key)) return;
      const paste = press && c.keycode === 0x76 && (e.ctrlKey || (isMac && e.metaKey));
      if (!paste) e.preventDefault();
      const own = { Shift: 1, Control: 4, Alt: 8, Meta: isMac ? 4 : 1 << 26 }[e.key] || 0;
      let state = this.mods(e) | (this.pos.state & 0x1f00);
      if (own) state = press ? state & ~own : state | own;
      this.pos.state = (this.pos.state & 0x1f00) | this.mods(e);
      this.down = this.down || [];
      this.down = this.down.filter((k) => k.keycode !== c.keycode);
      if (press) this.down.push(c);
      const go = () => this.sendKey(press ? EV.KEYDOWN : EV.KEYUP, c, state, Math.round(e.timeStamp));
      if (paste && this.beforePaste) this.beforePaste(go); else go();
    }
    sendKey(type, k, state, time) {
      const w = this.focused;
      if (w) w.proc.event({ type, win: w.id, a: k.keyval, b: k.keycode, c: k.modifier ? 1 : 0, state, time });
    }
    static keysym(e) {
      const named = { Enter: 0xff0d, Escape: 0xff1b, Backspace: 0xff08, Delete: 0xffff, Insert: 0xff63, Home: 0xff50, End: 0xff57,
        PageUp: 0xff55, PageDown: 0xff56, ArrowLeft: 0xff51, ArrowUp: 0xff52, ArrowRight: 0xff53, ArrowDown: 0xff54, ContextMenu: 0xff67,
        CapsLock: 0xffe5, NumLock: 0xff7f, ScrollLock: 0xff14, Pause: 0xff13 };
      const k = e.key, right = e.location === 2;
      if (k === 'Dead' || k === 'Process' || k === 'Unidentified') return null;
      if (k === 'Tab') return { keyval: e.shiftKey ? 0xfe20 : 0xff09, keycode: 0xff09 };
      const mod = { Shift: 0xffe1, Control: 0xffe3, Alt: 0xffe9, Meta: isMac ? 0xffe3 : 0xffeb, AltGraph: 0xfe03 }[k];
      if (mod) { const v = mod === 0xfe03 ? mod : mod + (right ? 1 : 0); return { keyval: v, keycode: v, modifier: true }; }
      if (named[k]) { let v = named[k]; if (e.location === 3 && k === 'Enter') v = 0xff8d; return { keyval: v, keycode: v }; }
      const f = /^F(\d+)$/.exec(k);
      if (f) { const v = 0xffbd + +f[1]; return { keyval: v, keycode: v }; }
      if (e.location === 3) {
        const kp = { '+': 0xffab, '-': 0xffad, '*': 0xffaa, '/': 0xffaf, '.': 0xffae, ',': 0xffac }[k] || (/^\d$/.test(k) ? 0xffb0 + +k : 0);
        if (kp) return { keyval: kp, keycode: kp };
      }
      if ([...k].length !== 1) return null;
      const u = k.codePointAt(0), keyval = u < 0x100 ? u : 0x1000000 | u;
      // what the key gives without Shift; for non-Latin layouts, the Latin letter
      const plain = '`1234567890-=[]\\;\',./', shifted = '~!@#$%^&*()_+{}|:"<>?';
      let keycode;
      if (/^[a-z]$/i.test(k)) keycode = k.toLowerCase().charCodeAt(0);
      else if (u > 0x24f && /^Key[A-Z]$/.test(e.code)) keycode = e.code.charCodeAt(3) + 32;
      else if (/^Digit\d$/.test(e.code) && e.shiftKey) keycode = e.code.charCodeAt(5);
      else if (shifted.includes(k)) keycode = plain.charCodeAt(shifted.indexOf(k));
      else keycode = u < 0x100 ? k.toLowerCase().charCodeAt(0) : keyval;
      const cmd = (e.ctrlKey || e.metaKey) && u > 0x24f && keycode < 0x100;
      return { keyval: cmd ? keycode : keyval, keycode };
    }
  }

  // ------------------------------------------------------- processes and files
  class Process {
    constructor(kernel, pid, argv) { Object.assign(this, { kernel, pid, argv, serial: 0, q: [], tr: [], pipes: new Set() }); this.name = argv[0].split('/').pop(); }
    post(o, buf) {
      this.q.push(o); if (buf) this.tr.push(buf);
      if (!this.timer) { this.timer = true; queueMicrotask(() => this.flush()); }
    }
    flush() { this.timer = false; if (!this.q.length || !this.worker) return; const l = this.q, t = this.tr; this.q = []; this.tr = []; this.worker.postMessage({ t: 'm', l }, t); }
    event(e) { e.serial = this.serial; if (e.time === undefined) e.time = performance.now(); // 0 would mean "now" to GDK
      this.post({ k: 'ev', e }); }
  }
  class Kernel {
    // programs: (argv) => ({ js: url, module: WebAssembly.Module })
    constructor(display, { programs, image, env }) {
      Object.assign(this, { display, programs, image, env });
      this.procs = new Map(); this.pipes = new Map(); this.files = new Map(); this.gone = new Set(); this.nextPid = 1;
      display.kernel = this;
    }
    run(argv, opts = {}) {
      const pid = opts.pid || this.nextPid++, p = new Process(this, pid, argv), prog = this.programs(argv);
      this.procs.set(pid, p);
      for (const f of opts.fds || []) { this.pipe(f.id).child = pid; p.pipes.add(f.id); }
      const w = p.worker = new Worker(prog.js);
      w.onmessage = ({ data }) => { if (data.t === 'c') for (const c of data.l) this.command(p, c); };
      w.onerror = (e) => { console.error(`[${p.name}] worker error`, e.message, e.filename, e.lineno); this.exited(p, 139, e.message); };
      const img = this.image && { index: this.image.index, base: this.image.base, mtime: this.image.mtime, blob: this.image.blob };
      w.postMessage({ t: 'init', pid, argv, module: prog.module, env: Object.assign({}, this.env, opts.env), cwd: opts.cwd || '/home/user',
        fds: opts.fds, screen: this.display.screen, image: img, files: [...this.files.values()].map((o) => this.wire(o)) });
      p.flush();
      // data written before the process existed
      for (const f of opts.fds || []) { const pipe = this.pipe(f.id); for (const m of pipe.held) p.post(m); pipe.held = []; }
      return p;
    }
    pipe(id) { let p = this.pipes.get(id); if (!p) this.pipes.set(id, p = { id, held: [] }); return p; }
    route(from, id, msg, buf) {
      if (this.gone.has(id)) return; // the process at the other end has exited
      const pipe = this.pipe(id);
      if (pipe.parent === undefined && pipe.child !== from.pid) pipe.parent = from.pid;
      const to = from.pid === pipe.child ? pipe.parent : pipe.child;
      if (to === undefined) { pipe.held.push(msg); return; }
      const p = this.procs.get(to);
      if (p) p.post(msg, buf);
    }
    command(p, c) {
      switch (c.k) {
        case 'pw': this.route(p, c.id, { k: 'pd', id: c.id, d: c.d }, c.d.buffer); return;
        case 'pc': this.route(p, c.id, { k: 'pe', id: c.id }); return;
        case 'fs': this.fsOp(p, c); return;
        case 'spawn': {
          for (const f of c.fds) this.pipe(f.id).parent = p.pid;
          const env = {}; for (const s of c.env) { const i = s.indexOf('='); if (i > 0) env[s.slice(0, i)] = s.slice(i + 1); }
          this.run(c.argv, { pid: c.pid, fds: c.fds, env, cwd: c.cwd });
          return;
        }
        case 'kill': { const v = this.procs.get(c.pid); if (v) this.exited(v, 137); return; }
        case 'exit': this.exited(p, c.status, c.why); return;
        case 'uri': if (this.onUri) this.onUri(c.uri); return;
        default: this.display.command(p, c);
      }
    }
    exited(p, status, why) {
      if (!this.procs.delete(p.pid)) return;
      if (why) console.error(`[${p.name}] exited ${status}: ${why}`);
      p.worker.terminate();
      this.display.removeProcess(p);
      for (const id of p.pipes) {
        const pipe = this.pipes.get(id), other = pipe && this.procs.get(pipe.parent);
        if (other) other.post({ k: 'pe', id });
        this.pipes.delete(id); this.gone.add(id);
      }
      if (this.onExit) this.onExit(p, status, why);
    }
    // ---- the authoritative copy of every file written since boot
    fsOp(from, o) {
      this.remember(o);
      for (const p of this.procs.values()) if (p !== from) p.post(this.wire(o));
      if (this.onFile) this.onFile(o, from);
    }
    // Every process gets a copy of what is written: big files travel as a Blob,
    // which is read only by those who open the file.
    wire(o) {
      if (o.op !== 'write' || o.d.length < 1 << 18) return o;
      o.b = o.b || new Blob([o.d]);
      return { k: 'fs', op: 'write', path: o.path, b: o.b, mtime: o.mtime };
    }
    remember(o) {
      const f = this.files;
      if (o.op === 'write' || o.op === 'mkdir' || o.op === 'symlink') f.set(o.path, o);
      else if (o.op === 'unlink' || o.op === 'rmdir') { if (this.inImage(o.path)) f.set(o.path, o); else f.delete(o.path); }
      else if (o.op === 'rename') {
        for (const [k, v] of [...f]) if (k === o.path || k.startsWith(o.path + '/')) { f.delete(k); const path = o.to + k.slice(o.path.length); f.delete(path); f.set(path, Object.assign({}, v, { path })); }
        if (this.inImage(o.path)) f.set(o.path, { k: 'fs', op: 'unlink', path: o.path }); // or it would come back in new processes
      }
    }
    inImage(path) { this.paths = this.paths || new Set(this.image.index.map((x) => x.p)); return this.paths.has(path); }
    writeFile(path, data) { this.fsOp(null, { k: 'fs', op: 'write', path, d: data, mtime: Date.now() }); }
    readFile(path) { const o = this.files.get(path); return o && o.op === 'write' ? new Uint8Array(o.d.buffer, o.d.byteOffset, o.d.byteLength) : null; }
  }
  // Container: [u32 JSON length][JSON {files, mtime}][data]
  async function openImage(blob) {
    const n = new DataView(await blob.slice(0, 4).arrayBuffer()).getUint32(0, true);
    const meta = JSON.parse(await blob.slice(4, 4 + n).text());
    return { index: meta.files, mtime: meta.mtime, base: 4 + n, blob };
  }
  const gimpEnv = {
    HOME: '/home/user', XDG_CONFIG_HOME: '/home/user/.config', XDG_CACHE_HOME: '/home/user/.cache', XDG_DATA_HOME: '/home/user/.local/share',
    XDG_DATA_DIRS: '/usr/share', XDG_CONFIG_DIRS: '/etc/xdg', XDG_RUNTIME_DIR: '/tmp', TMPDIR: '/tmp', PATH: '/usr/bin',
    GDK_BACKEND: 'broadway', GIO_USE_VFS: 'local', GIO_USE_VOLUME_MONITOR: 'unix', GSETTINGS_BACKEND: 'memory', LANG: 'en_US.UTF-8', NO_AT_BRIDGE: '1', GTK_CSD: '1',
    FONTCONFIG_PATH: '/etc/fonts', GDK_PIXBUF_MODULE_FILE: '/usr/lib/gdk-pixbuf-2.0/loaders.cache',
    BABL_PATH: '/usr/lib/babl-0.1', GEGL_PATH: '/usr/lib/gegl-0.4', GEGL_SWAP: 'RAM', GEGL_THREADS: '1', GEGL_USE_OPENCL: 'no',
    GIMP3_DATADIR: '/usr/share/gimp/3.0', GIMP3_SYSCONFDIR: '/etc/gimp/3.0', GIMP3_PLUGINDIR: '/usr/lib/gimp/3.0', GIMP3_LOCALEDIR: '/usr/share/locale',
    GIMP3_DIRECTORY: '/home/user/.config/GIMP/3.2',
  };
  window.GWeb = { Display, Kernel, openImage, gimpEnv };
})();
