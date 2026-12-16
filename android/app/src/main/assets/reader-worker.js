/* Slab Scanner for Android: OUR OWN READER on a thread of its own, inside the app's hidden web view.
   It is the website's reader itself - page/app's scan-worker.js with finder.js and zxing, copied into the app when it
   is built (android/app/build.gradle: page/app is one of the app's asset folders) - so what reads a slab on the phone is the code tuned on Brett's
   test frames, not a second copy of it. This file only stands in front of it:
   - the app hands over a piece of the camera's picture as GREY bytes (one a dot); the reader wants four a dot, so they
     are written out here, on this thread;
   - the finder's limits are set for a 12-megapixel piece of the full sensor's picture with a wooden table in it. */
'use strict';
importScripts('scan-worker.js');
(function () {
  const inner = self.onmessage, post = self.postMessage.bind(self), EXP = new Map();
  if (self.SlabFinder) { const D = self.SlabFinder.DEF; D.maxCands = 160; D.maxKept = 120; D.cutMs = 400; }
  self.postMessage = (m, tr) => {
    if (m && m.id != null && EXP.has(m.id)) { m.exp = EXP.get(m.id); EXP.delete(m.id); }
    return tr ? post(m, tr) : post(m);
  };
  self.onmessage = e => {
    const m = e.data;
    if (m && m.set) { if (self.SlabFinder) Object.assign(self.SlabFinder.DEF, m.set); return; }
    if (m && m.grey) {
      const t0 = performance.now(), n = m.w * m.h, g = new Uint8Array(m.grey, m.off || 0, n);
      const d = new Uint8ClampedArray(n * 4), u = new Uint32Array(d.buffer);
      for (let i = 0; i < n; i++) { const v = g[i]; u[i] = 0xff000000 | (v << 16) | (v << 8) | v; }
      m.buf = d.buffer; m.grey = null;
      EXP.set(m.id, Math.round(performance.now() - t0));
    }
    return inner({data: m});
  };
})();
