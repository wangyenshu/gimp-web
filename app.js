// The page around GIMP: loading, files to and from the computer, persistence.
'use strict';
(async () => {
  const $ = (id) => document.getElementById(id);
  const HOME = '/home/user', PICTURES = HOME + '/Pictures', CONFIG = HOME + '/.config/GIMP/3.2';
  const say = (t) => { $('msg').textContent = t; };

  // ---- can this browser run it?
  if (!('Suspending' in WebAssembly) || !('promising' in WebAssembly) || !self.DecompressionStream) {
    say('This browser is too old for GIMP: it lacks WebAssembly stack switching. Use Chrome or Edge 137, Firefox 153, Safari 27, or anything newer.');
    $('prog').hidden = true;
    return;
  }

  // ---- download with real progress; the sizes are in manifest.json
  // gimp.wasm is the program. files.wasm is a module without code whose custom
  // section "files" holds GIMP's data (brushes, icons, fonts...) as raw deflate:
  // hosts and proxies know what to do with .wasm, less so with other binaries.
  const manifest = await (await fetch('manifest.json')).json();
  const total = manifest['gimp.wasm'] + manifest['files.wasm']; let got = 0;
  const load = async (name) => {
    const r = await fetch(name);
    if (!r.ok) throw new Error(`${name}: ${r.status}`);
    const count = r.clone().body.getReader();
    (async () => { for (let c; !(c = await count.read()).done;) { got += c.value.byteLength; $('prog').value = got / total; say(`Loading GIMP… ${(got / 1e6).toFixed(0)} of ${(total / 1e6).toFixed(0)} MB`); } })().catch(() => {});
    return WebAssembly.compileStreaming(r);
  };
  let module, image;
  try {
    const data = load('files.wasm').then((m) => {
      const packed = new Blob(WebAssembly.Module.customSections(m, 'files')).stream();
      return new Response(packed.pipeThrough(new DecompressionStream('deflate-raw'))).blob();
    }).then((b) => GWeb.openImage(b));
    [module, image] = await Promise.all([load('gimp.wasm'), data]);
  } catch (e) {
    console.error(e);
    say('GIMP could not be loaded: ' + e.message);
    $('again').hidden = false; $('again').onclick = () => location.reload();
    return;
  }

  // ---- settings and files survive a reload (this browser only)
  const store = await (async () => {
    try {
      const db = await new Promise((ok, no) => { const r = indexedDB.open('gimp-web', 1); r.onupgradeneeded = () => r.result.createObjectStore('files'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
      const tx = (mode, f) => new Promise((ok, no) => { const t = db.transaction('files', mode), q = f(t.objectStore('files')); t.oncomplete = () => ok(q && q.result); t.onerror = () => no(t.error); });
      return { all: async () => { const [ks, vs] = [await tx('readonly', (s) => s.getAllKeys()), await tx('readonly', (s) => s.getAll())]; return ks.map((k, i) => [k, vs[i]]); },
        put: (k, v) => tx('readwrite', (s) => s.put(v, k)), del: (k) => tx('readwrite', (s) => s.delete(k)), clear: () => tx('readwrite', (s) => s.clear()) };
    } catch (e) { return null; }
  })();
  // caches that belong to this build are not kept
  const keep = (p) => (p.startsWith(PICTURES + '/') || p.startsWith(CONFIG + '/') || p === HOME + '/.local/share/recently-used.xbel' || (p.startsWith(HOME + '/') && !p.startsWith(HOME + '/.'))) &&
    !/\/(pluginrc|theme\.css|tmp|CrashLog|backups)(\/|$)/.test(p);

  // ---- the machine
  const screen = $('screen');
  const fit = () => { // small windows get a scaled-down desktop instead of a cramped one
    const w = innerWidth, h = innerHeight, z = Math.min(1, w / 960, h / 600);
    Object.assign(screen.style, { width: Math.floor(w / z) + 'px', height: Math.floor(h / z) + 'px', transform: z < 1 ? `scale(${z})` : '' });
  };
  fit(); addEventListener('resize', fit);
  const display = new GWeb.Display(screen);
  const kernel = new GWeb.Kernel(display, { image, env: GWeb.gimpEnv, programs: () => ({ js: 'gimp.js', module }) });
  window.k = kernel; // handy in the console
  if (store) try { for (const [path, d] of await store.all()) if (keep(path)) kernel.remember({ k: 'fs', op: 'write', path, d, mtime: Date.now() }); } catch (e) { console.warn(e); }

  let gimp = null, clean = true;
  let poll;
  const start = () => {
    say('Starting GIMP…'); $('prog').removeAttribute('value'); $('again').hidden = true;
    gimp = kernel.run(['/usr/bin/gimp', '--no-splash']);
    clearInterval(poll);
    poll = setInterval(() => {
      if (!display.wins.some((w) => w.cover && w.visible && w.painted)) return;
      clearInterval(poll); $('boot').hidden = true; $('bar').hidden = false; screen.focus({ preventScroll: true });
      for (const f of waiting.splice(0)) request('open', f);
    }, 60);
  };
  kernel.onExit = (p, status, why) => {
    if (p !== gimp) return;
    gimp = null;
    for (const x of [...kernel.procs.values()]) kernel.exited(x, 143);
    $('boot').hidden = false; $('bar').hidden = true; $('files').hidden = true; $('prog').hidden = true;
    say(status ? 'GIMP stopped unexpectedly. Files you saved are still under “My files” after restarting.' : 'GIMP has quit.');
    $('again').hidden = false; $('again').onclick = () => { $('prog').hidden = false; start(); };
  };
  // the two page buttons sit in GIMP's menu bar; dialogs may cover them
  display.onLayout = () => {
    const b = $('bar').getBoundingClientRect(), z = screen.getBoundingClientRect().width / screen.offsetWidth || 1;
    $('bar').classList.toggle('under', display.wins.some((w) => w.visible && !w.cover && w.x * z < b.right && (w.x + w.w) * z > b.left && w.y * z < b.bottom && (w.y + w.h) * z > b.top));
  };
  display.onTitle = (t) => { document.title = t || 'GIMP'; clean = !t.startsWith('*'); };
  addEventListener('beforeunload', (e) => { if (!clean) e.preventDefault(); });

  const waiting = [];
  const request = (what, arg) => { if (gimp) gimp.event({ type: 79, text: what + '\n' + arg }); };

  // ---- into GIMP
  // GIMP was built without decoders for these; the browser may have one
  const convert = async (f) => {
    if (!/\.(avif|heic|heif|jxl)$/i.test(f.name)) return f;
    try {
      const b = await createImageBitmap(f), c = new OffscreenCanvas(b.width, b.height); c.getContext('2d').drawImage(b, 0, 0);
      return new File([await c.convertToBlob({ type: 'image/png' })], f.name.replace(/\.\w+$/, '.png'));
    } catch (e) { return f; }
  };
  const safe = (n) => n.replace(/[\/\\\0]/g, '_') || 'image';
  const bring = async (files) => {
    for (const given of files) {
      if (/\.(ttf|otf|ttc)$/i.test(given.name)) {
        kernel.writeFile(CONFIG + '/fonts/' + safe(given.name), new Uint8Array(await given.arrayBuffer()));
        if ($('boot').hidden) request('rescan-fonts', '-');
        toast(`${given.name} added to GIMP’s fonts`);
        continue;
      }
      const f = await convert(given), path = PICTURES + '/' + safe(f.name);
      kernel.writeFile(path, new Uint8Array(await f.arrayBuffer()));
      if ($('boot').hidden) request('open', path); else waiting.push(path);
    }
    screen.focus({ preventScroll: true });
  };
  $('open').onclick = () => $('pick').click();
  $('pick').onchange = () => { bring([...$('pick').files]); $('pick').value = ''; };
  let depth = 0;
  const hasFiles = (e) => [...(e.dataTransfer?.types || [])].includes('Files');
  addEventListener('dragenter', (e) => { if (hasFiles(e)) { depth++; $('drop').hidden = false; } });
  addEventListener('dragleave', (e) => { if (hasFiles(e) && --depth <= 0) { depth = 0; $('drop').hidden = true; } });
  addEventListener('dragover', (e) => e.preventDefault());
  addEventListener('drop', (e) => { e.preventDefault(); depth = 0; $('drop').hidden = true; bring([...(e.dataTransfer?.files || [])]); });

  // Ctrl+V: hand GIMP what the system clipboard has, then let it paste
  let pending = null, last = null, copied = null, onPasted = null;
  const pixels = async (d) => { const b = await createImageBitmap(new Blob([d])), x = new OffscreenCanvas(b.width, b.height).getContext('2d'); x.drawImage(b, 0, 0); return x.getImageData(0, 0, b.width, b.height); };
  const same = async (a, b) => { // browsers re-encode clipboard images, so compare pixels
    if (!a || !b) return false;
    try { const [p, q] = [await pixels(a), await pixels(b)]; if (p.width !== q.width || p.height !== q.height) return false; const x = new Uint32Array(p.data.buffer), y = new Uint32Array(q.data.buffer); for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) return false; return true; } catch (e) { return false; }
  };
  display.beforePaste = (go) => { pending = go; setTimeout(() => { if (pending === go) { pending = null; go(); } }, 120); };
  addEventListener('blur', () => { if (copied) copied.away = true; });
  addEventListener('paste', async (e) => {
    const go = pending || (() => {}); pending = null;
    const file = [...(e.clipboardData?.files || [])].find((f) => f.type.startsWith('image/')), text = e.clipboardData?.getData('text/plain');
    e.preventDefault();
    if (copied && !copied.away) return go(); // copied in GIMP just now
    if (file) {
      const d = new Uint8Array(await file.arrayBuffer());
      if (await same(d, last)) return go();
      last = d;
      const path = `/tmp/clipboard-${Date.now()}.${file.type.split('/')[1] || 'png'}`, t = setTimeout(() => { onPasted = null; go(); }, 8000);
      onPasted = { path, go: () => { clearTimeout(t); onPasted = null; go(); } };
      kernel.writeFile(path, d); request('paste-image', path);
    } else {
      if (text) request('paste-text', text);
      go();
    }
  });
  const copyOut = (d) => {
    last = d; copied = { away: false };
    kernel.fsOp(null, { k: 'fs', op: 'unlink', path: '/tmp/gw-copy.png' });
    try { navigator.clipboard.write([new ClipboardItem({ 'image/png': new Blob([d], { type: 'image/png' }) })]).catch(() => {}); } catch (e) { /* not allowed here */ }
  };

  // ---- out of GIMP
  const hosted = window.claude && window.claude.use ? window.claude.use('downloads').catch(() => null) : null;
  const save = async (path) => {
    const d = kernel.readFile(path), filename = path.split('/').pop();
    if (!d) return;
    if (hosted) {
      const dl = await hosted;
      if (!dl) { // no download permission in this view: show the picture, the browser's own menu can save it
        const type = { png: 'png', jpg: 'jpeg', jpeg: 'jpeg', gif: 'gif', webp: 'webp', bmp: 'bmp', ico: 'x-icon' }[filename.split('.').pop().toLowerCase()];
        if (!type) { toast('This page is not allowed to save files here. Export as PNG or JPEG to get a picture you can save by hand.'); return; }
        const img = new Image(), url = URL.createObjectURL(new Blob([d], { type: 'image/' + type }));
        img.src = url; img.alt = filename; $('show').replaceChildren(img, Object.assign(document.createElement('p'), { textContent: 'Right-click or long-press the picture to save it. Click outside it to go back.' })); $('show').hidden = false;
        $('show').onclick = (e) => { if (e.target !== img) { $('show').hidden = true; URL.revokeObjectURL(url); screen.focus({ preventScroll: true }); } };
        return;
      }
      try { await dl.save({ filename, data: new Blob([d]) }); } catch (e) { toast(`${filename} was not saved: ${e.message || 'declined'}`); }
      return;
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([d])); a.download = filename; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  };
  let toastTimer;
  const toast = (text, action, run) => {
    const t = $('toast'), s = document.createElement('span'); s.textContent = text; t.replaceChildren(s);
    if (action) {
      const b = typeof run === 'string' ? Object.assign(document.createElement('a'), { href: run, target: '_blank', rel: 'noopener' }) : Object.assign(document.createElement('button'), { className: 'act', onclick: () => { t.hidden = true; run(); screen.focus(); } });
      b.textContent = action; t.append(b);
    }
    t.hidden = false; clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.hidden = true; }, 12000);
  };
  const own = () => [...kernel.files.values()].filter((f) => f.op === 'write' && f.path.startsWith(HOME + '/') && !f.path.startsWith(HOME + '/.') && f.d.length);
  const size = (n) => (n < 1e6 ? Math.max(1, Math.round(n / 1e3)) + ' kB' : (n / 1e6).toFixed(1) + ' MB');
  const list = () => {
    const box = $('files'), p = document.createElement('p'), ul = document.createElement('ul'), files = own();
    p.textContent = files.length ? 'GIMP’s home folder. Anything you save or export there shows up here.' : 'Nothing here yet. Use File → Save or File → Export in GIMP, and the file appears here to download.';
    for (const f of files) {
      const li = document.createElement('li'), n = document.createElement('span'), s = document.createElement('small'), g = document.createElement('button'), x = document.createElement('button');
      n.textContent = n.title = f.path.slice(HOME.length + 1); s.textContent = size(f.d.length);
      g.className = x.className = 'act'; g.textContent = 'Download'; g.onclick = () => save(f.path);
      x.textContent = '✕'; x.title = 'Delete'; x.onclick = () => { kernel.fsOp(null, { k: 'fs', op: 'unlink', path: f.path }); list(); };
      li.append(n, s, g, x); ul.append(li);
    }
    box.replaceChildren(p, ul);
    if (store) { const r = document.createElement('button'); r.className = 'act'; r.textContent = 'Reset GIMP and delete all files'; let sure = false; r.onclick = async () => { if (!sure) { sure = true; r.textContent = 'Click again to delete everything'; return; } clean = true; await store.clear(); location.reload(); }; box.append(r); }
  };
  $('mine').onclick = () => { const b = $('files'); if (b.hidden) list(); b.hidden = !b.hidden; if (b.hidden) screen.focus({ preventScroll: true }); };
  screen.addEventListener('pointerdown', () => { $('files').hidden = true; screen.focus({ preventScroll: true }); });
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('files').hidden) { $('files').hidden = true; screen.focus({ preventScroll: true }); e.stopImmediatePropagation(); } }, true);
  kernel.onUri = (uri) => { if (/^https?:/.test(uri)) toast('Open in a new tab:', uri.replace(/^https?:\/\//, '').slice(0, 60), uri); };

  const dirty = new Map(); let flushTimer; // path -> data, or null for deleted
  const flush = () => { // all at once: started transactions finish even if the tab closes
    const l = [...dirty]; dirty.clear();
    return Promise.all(l.map(([p, d]) => (d ? store.put(p, d) : store.del(p)).catch((e) => console.warn('not kept:', p, e))));
  };
  addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flush(); }); // the tab may be closing
  kernel.onFile = (o, from) => {
    if (o.op === 'write' && o.path === '/tmp/gw-copy.png') { if (o.d.length) copyOut(o.d); return; }
    if (o.op === 'unlink' && onPasted && o.path === onPasted.path) onPasted.go();
    if (store) {
      if (o.op === 'write' && keep(o.path)) dirty.set(o.path, o.d);
      else if (o.op === 'unlink' && keep(o.path)) dirty.set(o.path, null);
      else if (o.op === 'rename') { // a file, or a folder with everything in it
        for (const f of kernel.files.values()) {
          if (f.op !== 'write' || (f.path !== o.to && !f.path.startsWith(o.to + '/'))) continue;
          const was = o.path + f.path.slice(o.to.length);
          if (keep(was)) dirty.set(was, null);
          if (keep(f.path)) dirty.set(f.path, f.d);
        }
      }
      clearTimeout(flushTimer); flushTimer = setTimeout(flush, 800);
    }
    const path = o.op === 'rename' ? o.to : o.path;
    if (from && (o.op === 'write' || o.op === 'rename') && path.startsWith(HOME + '/') && !path.startsWith(HOME + '/.') && !/\.(xmp|tmp)$|~$|\/\./.test(path)) {
      clearTimeout(kernel.announce);
      kernel.announce = setTimeout(() => { const d = kernel.readFile(path); if (d && d.length) toast(`${path.split('/').pop()} saved in GIMP’s folder (${size(d.length)})`, 'Download', () => save(path)); }, 400);
    }
    if (!$('files').hidden) list();
  };
  start();
})().catch((e) => { console.error(e); document.getElementById('msg').textContent = 'GIMP could not start: ' + e.message; });
