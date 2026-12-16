/* Slab Scanner for Android: OUR OWN READER on a thread of its own, inside the app's hidden web view.
   It is the website's reader itself - page/app's scan-worker.js with finder.js and zxing, copied into the app when it
   is built (android/app/build.gradle: page/app is one of the app's asset folders) - so what reads a slab on the phone is the code tuned on Brett's
   test frames, not a second copy of it. This file only stands in front of it:
   - the app hands over a piece of the camera's picture as GREY bytes (one a dot); the reader wants four a dot, so they
     are written out here, on this thread;
   - the finder's limits are set for a 12-megapixel piece of the full sensor's picture with a wooden table in it;
   - A GRAINY PICTURE (a fast shutter in a dim room): the app says with each piece (its flags) how much more the picture
     the boxes are LOOKED FOR in is to be smoothed than the one their lines are cut from, and how well a box's rows must
     agree (the finder's minFold). On the raw windows kept from Brett's third round, right codes in three windows:
     at 1/1000 s (grain 0.12) 22 / 10 / 14 as build a7 read them, 33 / 13 / 32 with the search on a more smoothed
     picture and minFold 0.3; at 1/2000 s (grain 0.165) 18 / 14 / 12 against 20 / 20 / 29. Cutting the lines
     from the unsmoothed picture, or from one smoothed as much as the search's, read fewer. The more smoothed picture
     is written into the BLUE of the four bytes a dot, and the finder is given the same bytes one byte on (its "green"
     is then that blue): no second picture in memory. */
'use strict';
importScripts('scan-worker.js');
(function () {
  const inner = self.onmessage, post = self.postMessage.bind(self), EXP = new Map();
  const D0 = self.SlabFinder ? self.SlabFinder.DEF : null, FOLD0 = D0 ? D0.minFold : 0.5;
  if (D0) { D0.maxCands = 160; D0.maxKept = 120; D0.cutMs = 400; }
  let T = null;
  self.postMessage = (m, tr) => {
    if (m && m.id != null && EXP.has(m.id)) { const x = EXP.get(m.id); m.exp = x[0]; m.sm = x[1]; EXP.delete(m.id); }
    return tr ? post(m, tr) : post(m);
  };
  self.onmessage = e => {
    const m = e.data;
    if (m && m.set) { if (self.SlabFinder) Object.assign(self.SlabFinder.DEF, m.set); return; }
    if (m && m.grey) {
      const t0 = performance.now(), n = m.w * m.h, g = new Uint8Array(m.grey, m.off || 0, n);
      const fl = m.flags | 0, passes = (fl >> 4) & 3, fold = (fl >> 8) & 255;
      const d = new Uint8ClampedArray(n * 4), u = new Uint32Array(d.buffer), w = m.w, h = m.h;
      let ts = 0;
      if (passes > 0 && w >= 4 && h >= 2) {
        // the picture to look for boxes in: every dot the mean of itself and its eight neighbours, weighted 1 2 1 each
        // way (across first, the sums kept; then down, straight into the blue)
        if (!T || T.length !== n) T = new Uint16Array(n);
        const t = T;
        for (let y = 0; y < h; y++) {
          const o = y * w, e = o + w - 1;
          t[o] = 3 * g[o] + g[o + 1];
          for (let i = o + 1; i < e; i++) t[i] = g[i - 1] + 2 * g[i] + g[i + 1];
          t[e] = g[e - 1] + 3 * g[e];
        }
        for (let y = 0; y < h; y++) {
          const o = y * w, a = y > 0 ? -w : 0, b = y < h - 1 ? w : 0;
          for (let i = o, e = o + w; i < e; i++) { const v = g[i]; u[i] = 0xff000000 | (((t[i + a] + 2 * t[i] + t[i + b] + 8) >> 4) << 16) | (v << 8) | v; }
        }
        ts = performance.now() - t0;
        if (D0) D0.findIn = new Uint8ClampedArray(d.buffer, 1, n * 4 - 1);
      } else {
        for (let i = 0; i < n; i++) { const v = g[i]; u[i] = 0xff000000 | (v << 16) | (v << 8) | v; }
        if (D0) D0.findIn = null;
      }
      if (D0) D0.minFold = fold > 0 ? fold / 100 : FOLD0;
      m.buf = d.buffer; m.grey = null;
      EXP.set(m.id, [Math.round(performance.now() - t0), Math.round(ts)]);
    }
    return inner({data: m});
  };
})();
