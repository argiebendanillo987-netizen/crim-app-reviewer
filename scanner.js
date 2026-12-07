/* scanner.js: in-app camera, photo clean-up, text reading (OCR) and the upload queue.
   A photo goes camera -> memory -> cloud storage. It is never written to the phone gallery. */
(function (root) {
  'use strict';
  var Scanner = {};
  var TESS_URL = 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js';

  function uuid() {
    if (root.crypto && crypto.randomUUID) return crypto.randomUUID();
    var b = crypto.getRandomValues(new Uint8Array(16));
    b[6] = (b[6] & 15) | 64; b[8] = (b[8] & 63) | 128;
    var h = Array.from(b, function (x) { return ('0' + x.toString(16)).slice(-2); }).join('');
    return h.slice(0, 8) + '-' + h.slice(8, 12) + '-' + h.slice(12, 16) + '-' + h.slice(16, 20) + '-' + h.slice(20);
  }
  Scanner.uuid = uuid;

  /* ---------- camera ---------- */
  var stream = null, track = null, imageCapture = null, wake = null;

  Scanner.startCamera = function (video) {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      return Promise.reject(new Error('The camera needs a secure page. Open the app from https or localhost.'));
    }
    return navigator.mediaDevices.getUserMedia({
      audio: false,
      video: { facingMode: { ideal: 'environment' }, width: { ideal: 3840 }, height: { ideal: 2160 } }
    }).then(function (s) {
      stream = s;
      track = s.getVideoTracks()[0];
      video.srcObject = s;
      video.muted = true;
      video.setAttribute('playsinline', '');
      return video.play();
    }).then(function () {
      imageCapture = ('ImageCapture' in root) ? new root.ImageCapture(track) : null;
      var caps = (track.getCapabilities && track.getCapabilities()) || {};
      if (caps.focusMode && caps.focusMode.indexOf('continuous') >= 0) {
        track.applyConstraints({ advanced: [{ focusMode: 'continuous' }] }).catch(function () {});
      }
      if (navigator.wakeLock) { navigator.wakeLock.request('screen').then(function (w) { wake = w; }).catch(function () {}); }
      return { torch: !!caps.torch };
    });
  };
  Scanner.setTorch = function (on) {
    if (!track) return Promise.resolve();
    return track.applyConstraints({ advanced: [{ torch: !!on }] });
  };
  Scanner.stopCamera = function () {
    if (stream) stream.getTracks().forEach(function (t) { t.stop(); });
    stream = track = imageCapture = null;
    if (wake) { try { wake.release(); } catch (e) {} wake = null; }
  };
  function toBlob(canvas, q) {
    return new Promise(function (res) { canvas.toBlob(res, 'image/jpeg', q); });
  }
  Scanner.capture = function (video) {
    var thumb = '';
    try {
      var tc = document.createElement('canvas');
      tc.width = 72; tc.height = 96;
      var vw = video.videoWidth || 3, vh = video.videoHeight || 4;
      var sc = Math.max(72 / vw, 96 / vh);
      tc.getContext('2d').drawImage(video, (72 - vw * sc) / 2, (96 - vh * sc) / 2, vw * sc, vh * sc);
      thumb = tc.toDataURL('image/jpeg', 0.6);
    } catch (e) {}
    var grab = function () {
      var c = document.createElement('canvas');
      c.width = video.videoWidth; c.height = video.videoHeight;
      c.getContext('2d').drawImage(video, 0, 0);
      return toBlob(c, 0.92);
    };
    var p = imageCapture ? imageCapture.takePhoto().catch(grab) : grab();
    return p.then(function (blob) { return { blob: blob, thumb: thumb }; });
  };

  /* ---------- image helpers ---------- */
  function loadBitmap(blob) {
    if (root.createImageBitmap) {
      return createImageBitmap(blob, { imageOrientation: 'from-image' }).catch(function () { return viaImg(); });
    }
    return viaImg();
    function viaImg() {
      return new Promise(function (res, rej) {
        var url = URL.createObjectURL(blob), img = new Image();
        img.onload = function () { URL.revokeObjectURL(url); res(img); };
        img.onerror = function () { URL.revokeObjectURL(url); rej(new Error('Could not open the photo.')); };
        img.src = url;
      });
    }
  }
  function toCanvas(blob, max, rotate) {
    return loadBitmap(blob).then(function (bmp) {
      var w = bmp.width, h = bmp.height, s = Math.min(1, max / Math.max(w, h));
      var cw = Math.round(w * s), ch = Math.round(h * s);
      var c = document.createElement('canvas');
      var turn = (rotate || 0) % 180 !== 0;
      c.width = turn ? ch : cw; c.height = turn ? cw : ch;
      var ctx = c.getContext('2d');
      ctx.translate(c.width / 2, c.height / 2);
      ctx.rotate((rotate || 0) * Math.PI / 180);
      ctx.drawImage(bmp, -cw / 2, -ch / 2, cw, ch);
      if (bmp.close) bmp.close();
      return c;
    });
  }

  /* Clean-up: flatten shadows (divide by an estimate of the paper brightness),
     whiten the paper and darken the ink. Keeps greys so diagrams survive. */
  function enhanceCanvas(canvas) {
    var w = canvas.width, h = canvas.height, ctx = canvas.getContext('2d');
    var img = ctx.getImageData(0, 0, w, h), d = img.data, n = w * h, i, j, x, y;
    var g = new Uint8ClampedArray(n);
    for (i = 0, j = 0; j < n; i += 4, j++) g[j] = (d[i] * 77 + d[i + 1] * 150 + d[i + 2] * 29) >> 8;

    var B = 32, bw = Math.ceil(w / B), bh = Math.ceil(h / B);
    var bg = new Float32Array(bw * bh), hist = new Uint32Array(256);
    for (var by = 0; by < bh; by++) {
      for (var bx = 0; bx < bw; bx++) {
        hist.fill(0);
        var cnt = 0, y1 = Math.min(h, (by + 1) * B), x1 = Math.min(w, (bx + 1) * B);
        for (y = by * B; y < y1; y++) for (x = bx * B; x < x1; x++) { hist[g[y * w + x]]++; cnt++; }
        var acc = 0, target = cnt * 0.85, v = 255;
        for (var k = 0; k < 256; k++) { acc += hist[k]; if (acc >= target) { v = k; break; } }
        bg[by * bw + bx] = Math.max(v, 40);
      }
    }
    var out = new Uint8ClampedArray(n);
    var colIdx = new Int32Array(w), colT = new Float32Array(w);
    for (x = 0; x < w; x++) {
      var fx = x / B - 0.5, x0 = Math.floor(fx);
      colIdx[x] = Math.max(0, Math.min(bw - 2, x0)); colT[x] = Math.max(0, Math.min(1, fx - colIdx[x]));
      if (bw === 1) { colIdx[x] = 0; colT[x] = 0; }
    }
    var hs = new Uint32Array(256);
    for (y = 0; y < h; y++) {
      var fy = y / B - 0.5, y0 = Math.max(0, Math.min(bh - 2, Math.floor(fy))), ty = Math.max(0, Math.min(1, fy - y0));
      if (bh === 1) { y0 = 0; ty = 0; }
      var r0 = y0 * bw, r1 = (bh === 1 ? y0 : y0 + 1) * bw;
      for (x = 0; x < w; x++) {
        var c0 = colIdx[x], c1 = bw === 1 ? c0 : c0 + 1, tx = colT[x];
        var top = bg[r0 + c0] * (1 - tx) + bg[r0 + c1] * tx;
        var bot = bg[r1 + c0] * (1 - tx) + bg[r1 + c1] * tx;
        var b = top * (1 - ty) + bot * ty;
        var val = g[y * w + x] * 255 / b;
        if (val > 255) val = 255;
        out[y * w + x] = val;
        hs[val | 0]++;
      }
    }
    var acc2 = 0, lo = 0, tgt = n * 0.005;
    for (i = 0; i < 256; i++) { acc2 += hs[i]; if (acc2 >= tgt) { lo = i; break; } }
    lo = Math.min(lo, 140);
    var hi = 232, span = hi - lo;
    for (i = 0, j = 0; j < n; i += 4, j++) {
      var o = (out[j] - lo) * 255 / span;
      o = o < 0 ? 0 : o > 255 ? 255 : o;
      d[i] = d[i + 1] = d[i + 2] = o;
    }
    ctx.putImageData(img, 0, 0);
    return canvas;
  }
  Scanner._enhanceCanvas = enhanceCanvas;

  /* ---------- text reading (OCR) ---------- */
  function loadScript(src) {
    return new Promise(function (res, rej) {
      var s = document.createElement('script');
      s.src = src; s.onload = res;
      s.onerror = function () { rej(new Error('Could not load the text reader. Check your internet connection.')); };
      document.head.appendChild(s);
    });
  }
  var workerP = null, curProgress = null;
  function getWorker() {
    if (!workerP) {
      workerP = Promise.resolve().then(function () {
        return root.Tesseract ? null : loadScript(TESS_URL);
      }).then(function () {
        return root.Tesseract.createWorker('eng', 1, {
          logger: function (m) { if (m && m.status === 'recognizing text' && curProgress) curProgress(m.progress); }
        });
      }).catch(function (e) { workerP = null; throw e; });
    }
    return workerP;
  }
  function lowConfidenceWords(data) {
    var words = data.words;
    if (!words && data.blocks) {
      words = [];
      data.blocks.forEach(function (b) { (b.paragraphs || []).forEach(function (p) { (p.lines || []).forEach(function (l) { (l.words || []).forEach(function (w) { words.push(w); }); }); }); });
    }
    var seen = {}, out = [];
    (words || []).forEach(function (w) {
      var t = (w.text || '').replace(/^[^A-Za-z0-9]+|[^A-Za-z0-9]+$/g, '');
      if (t.length >= 4 && w.confidence < 65 && !seen[t.toLowerCase()]) { seen[t.toLowerCase()] = 1; out.push(t); }
    });
    return out.slice(0, 30);
  }

  /* Join broken lines into paragraphs, repair hyphenation, keep lists and headings. */
  function cleanOcr(raw) {
    var t = String(raw || '').replace(/\r/g, '').replace(/ﬁ/g, 'fi').replace(/ﬂ/g, 'fl')
      .replace(/[ \t]+/g, ' ').replace(/ ?\n ?/g, '\n');
    t = t.replace(/([A-Za-z])-\n(?=[a-z])/g, '$1');
    var paras = t.split(/\n{2,}/).map(function (p) { return p.trim(); }).filter(Boolean);
    return paras.map(function (p) {
      var lines = p.split('\n'), res = lines[0];
      for (var i = 1; i < lines.length; i++) {
        var prev = lines[i - 1], cur = lines[i];
        var item = /^\s*([•●▪\-*]|\(?[A-Za-z0-9]{1,3}[.)])\s+/.test(cur);
        var heading = prev.length < 60 && /[A-Z]/.test(prev) && prev === prev.toUpperCase();
        var ended = /[.:;!?]["')\]]?$/.test(prev) && /^[A-Z]/.test(cur) && prev.length < 45;
        res += (item || heading || ended) ? '\n' + cur : ' ' + cur;
      }
      return res;
    }).join('\n\n');
  }
  Scanner.cleanOcr = cleanOcr;

  Scanner.ocr = function (blob, onProgress) {
    return getWorker().then(function (w) {
      curProgress = onProgress || null;
      return w.recognize(blob, {}, { text: true, blocks: true }).then(function (r) {
        curProgress = null;
        return { text: cleanOcr(r.data.text), flags: lowConfidenceWords(r.data) };
      }, function (e) { curProgress = null; throw e; });
    });
  };

  /* ---------- upload queue ---------- */
  var queue = [], running = false, subs = [];
  function notify() { subs.forEach(function (f) { try { f(); } catch (e) { console.error(e); } }); }
  Scanner.onChange = function (fn) { subs.push(fn); return function () { subs = subs.filter(function (f) { return f !== fn; }); }; };
  Scanner.items = function () { return queue.slice(); };
  Scanner.activeIds = function () {
    return new Set(queue.filter(function (i) { return i.status !== 'done' && i.status !== 'error'; }).map(function (i) { return i.pageId; }));
  };

  Scanner.enqueue = function (o) {
    var id = uuid();
    var it = {
      pageId: id, bookId: o.bookId, pageNo: o.pageNo, uid: o.uid, raw: o.raw, thumb: o.thumb || '',
      status: 'queued', progress: 0, error: '', rowDone: false, origDone: false, enhBlob: null
    };
    queue.push(it);
    if (queue.length > 40) queue = queue.filter(function (q, ix) { return ix > queue.length - 40 || (q.status !== 'done'); });
    notify();
    pump();
    return it;
  };
  Scanner.retry = function (it) {
    if (!it || it.status !== 'error') return;
    it.status = 'queued'; it.error = ''; it.progress = 0;
    notify();
    pump();
  };

  function step(it, status) { it.status = status; it.progress = 0; notify(); }
  function runItem(it) {
    var base = it.uid + '/' + it.bookId + '/' + it.pageId;
    var origPath = base + '-original.jpg', imgPath = base + '.jpg';
    var chain = Promise.resolve();
    if (!it.rowDone) {
      chain = chain.then(function () {
        step(it, 'uploading');
        return root.Store.createPage({ id: it.pageId, book_id: it.bookId, page_no: it.pageNo, status: 'uploading', text: '' });
      }).then(function () { it.rowDone = true; });
    }
    if (!it.enhBlob) {
      chain = chain.then(function () {
        step(it, 'uploading');
        return toCanvas(it.raw, 2400, 0);
      }).then(function (canvas) {
        return toBlob(canvas, 0.85).then(function (orig) {
          return root.Store.uploadImage(origPath, orig).then(function () {
            return root.Store.updatePage(it.pageId, { original_path: origPath, status: 'uploaded' });
          });
        }).then(function () {
          step(it, 'enhancing');
          return new Promise(function (r) { setTimeout(r, 30); });
        }).then(function () {
          enhanceCanvas(canvas);
          return toBlob(canvas, 0.85);
        });
      }).then(function (enh) {
        return root.Store.uploadImage(imgPath, enh).then(function () {
          it.enhBlob = enh;
          return root.Store.updatePage(it.pageId, { image_path: imgPath, status: 'reading' });
        });
      });
    }
    return chain.then(function () {
      step(it, 'reading');
      return Scanner.ocr(it.enhBlob, function (p) { it.progress = p; notify(); });
    }).then(function (r) {
      return root.Store.updatePage(it.pageId, { text: r.text, flags: r.flags, status: 'ready' });
    }).then(function () {
      it.raw = null; it.enhBlob = null;
      step(it, 'done');
    });
  }
  function pump() {
    if (running) return;
    var it = queue.find(function (q) { return q.status === 'queued'; });
    if (!it) return;
    running = true;
    runItem(it).catch(function (e) {
      it.status = 'error';
      it.error = (e && e.message) || 'Something went wrong.';
      if (it.rowDone) root.Store.updatePage(it.pageId, { status: 'error' }).catch(function () {});
      notify();
    }).then(function () { running = false; pump(); });
  }

  /* Re-read the text of a page that is already in the cloud (optionally rotating it first). */
  Scanner.reread = function (page, opts, onProgress) {
    opts = opts || {};
    if (!page.image_path) return Promise.reject(new Error('This page has no saved photo to read.'));
    return root.Store.downloadImage(page.image_path).then(function (blob) {
      if (!opts.rotate) return blob;
      return toCanvas(blob, 2400, opts.rotate).then(function (c) { return toBlob(c, 0.85); }).then(function (rot) {
        return root.Store.uploadImage(page.image_path, rot).then(function () {
          return root.Store.forgetImage(page.image_path);
        }).then(function () { return rot; });
      });
    }).then(function (blob) {
      return Scanner.ocr(blob, onProgress);
    }).then(function (r) {
      return root.Store.updatePage(page.id, { text: r.text, flags: r.flags, status: 'ready' });
    });
  };

  root.Scanner = Scanner;
})(typeof window !== 'undefined' ? window : globalThis);
