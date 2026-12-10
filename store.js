/* store.js: data layer.
   Online  -> Supabase (database + private storage bucket for the scans).
   Offline -> an IndexedDB copy of your books, page text and questions.
   Photos are only copied to this device when you press "Save photos for offline". */
(function (root) {
  'use strict';
  var cfg = root.APP_CONFIG || {};
  // The dashboard shows ".../rest/v1/" next to the project URL. The app needs only the part before it.
  var url = String(cfg.SUPABASE_URL || '').trim().replace(/\/(rest|auth|storage|functions|realtime)\/v1.*$/i, '').replace(/\/+$/, '');
  var key = String(cfg.SUPABASE_ANON_KEY || '').trim();
  var configured = !!(url && !/PASTE_/.test(url) && key && !/PASTE_/.test(key));
  var sb = configured && root.supabase ? root.supabase.createClient(url, key) : null;

  var Store = { configured: configured, sbReady: !!sb };

  /* ---------- tiny event bus ---------- */
  var listeners = {};
  Store.on = function (ev, fn) { (listeners[ev] = listeners[ev] || []).push(fn); };
  function emit(ev, d) { (listeners[ev] || []).forEach(function (f) { try { f(d); } catch (e) { console.error(e); } }); }
  Store.emit = emit;

  var online = function () { return navigator.onLine !== false; };
  Store.online = online;

  /* ---------- IndexedDB helpers ---------- */
  var dbp;
  function openDB() {
    if (!dbp) {
      dbp = new Promise(function (res, rej) {
        var r = indexedDB.open('crimrev', 1);
        r.onupgradeneeded = function () {
          var d = r.result;
          ['books', 'pages', 'questions'].forEach(function (n) { d.createObjectStore(n, { keyPath: 'id' }); });
          d.createObjectStore('blobs', { keyPath: 'path' });
          d.createObjectStore('meta', { keyPath: 'key' });
        };
        r.onsuccess = function () { res(r.result); };
        r.onerror = function () { rej(r.error); };
      });
    }
    return dbp;
  }
  function run(store, mode, fn) {
    return openDB().then(function (d) {
      return new Promise(function (res, rej) {
        var t = d.transaction(store, mode);
        var out;
        try { out = fn(t.objectStore(store)); } catch (e) { rej(e); return; }
        t.oncomplete = function () { res(out && typeof out === 'object' && 'result' in out ? out.result : out); };
        t.onerror = function () { rej(t.error); };
        t.onabort = function () { rej(t.error); };
      });
    });
  }
  var idbAll = function (s) { return run(s, 'readonly', function (st) { return st.getAll(); }); };
  var idbGet = function (s, k) { return run(s, 'readonly', function (st) { return st.get(k); }); };
  var idbPut = function (s, v) { return run(s, 'readwrite', function (st) { return st.put(v); }); };
  var idbDel = function (s, k) { return run(s, 'readwrite', function (st) { return st.delete(k); }); };
  var idbClear = function (s) { return run(s, 'readwrite', function (st) { return st.clear(); }); };
  var idbReplace = function (s, arr) {
    return run(s, 'readwrite', function (st) { st.clear(); arr.forEach(function (v) { st.put(v); }); });
  };
  var getMeta = function (k, def) { return idbGet('meta', k).then(function (r) { return r ? r.value : def; }); };
  var setMeta = function (k, v) { return idbPut('meta', { key: k, value: v }); };
  Store.getMeta = getMeta;
  Store.setMeta = setMeta;

  function need() {
    if (!sb) throw new Error('The app is not connected to Supabase yet.');
    if (!online()) throw new Error('You are offline. Connect to the internet and try again.');
  }

  /* ---------- auth ---------- */
  Store.currentUser = function () {
    if (!sb) {
      if (online()) return Promise.resolve(null);
      return getMeta('user', null).then(function (c) { return c ? { id: c.id, email: c.email, offline: true } : null; });
    }
    return sb.auth.getSession().then(function (r) {
      var u = r && r.data && r.data.session && r.data.session.user;
      if (u) return setMeta('user', { id: u.id, email: u.email }).then(function () { return u; });
      return null;
    }).catch(function () { return null; }).then(function (u) {
      if (u) return u;
      if (!online()) {
        return getMeta('user', null).then(function (c) { return c ? { id: c.id, email: c.email, offline: true } : null; });
      }
      return null;
    });
  };
  Store.signIn = function (email, password) {
    need();
    return sb.auth.signInWithPassword({ email: email, password: password }).then(function (r) {
      if (r.error) throw r.error;
      return r.data.user;
    });
  };
  Store.signUp = function (email, password) {
    need();
    return sb.auth.signUp({ email: email, password: password }).then(function (r) {
      if (r.error) throw r.error;
      return { user: r.data.user, needsConfirm: !r.data.session };
    });
  };
  Store.signOut = function () {
    var p = sb ? sb.auth.signOut().catch(function () {}) : Promise.resolve();
    return p.then(function () {
      return Promise.all(['books', 'pages', 'questions', 'blobs', 'meta'].map(idbClear));
    });
  };

  /* ---------- sync (server -> device) ---------- */
  function fetchAll(table) {
    var out = [], step = 1000;
    function next(from) {
      return sb.from(table).select('*').order('created_at', { ascending: true }).order('id', { ascending: true })
        .range(from, from + step - 1).then(function (r) {
          if (r.error) throw r.error;
          out.push.apply(out, r.data);
          return r.data.length < step ? out : next(from + step);
        });
    }
    return next(0);
  }
  function mergeStore(name, serverRows, t0) {
    return idbAll(name).then(function (local) {
      var lm = new Map(local.map(function (r) { return [r.id, r]; }));
      var keep = new Map();
      serverRows.forEach(function (r) {
        var l = lm.get(r.id);
        keep.set(r.id, l && (l._dirty || (l._t || 0) >= t0) ? l : r);
      });
      local.forEach(function (l) {
        if (!keep.has(l.id) && (l._dirty || (l._t || 0) >= t0)) keep.set(l.id, l);
      });
      return idbReplace(name, Array.from(keep.values()));
    });
  }
  function pushDirty() {
    if (!sb || !online()) return Promise.resolve();
    return idbAll('pages').then(function (pages) {
      return pages.filter(function (p) { return p._dirty; }).reduce(function (chain, p) {
        return chain.then(function () {
          return sb.from('pages').update(p._patch).eq('id', p.id).then(function (r) {
            if (r.error) return;
            return idbGet('pages', p.id).then(function (cur) {
              if (cur && JSON.stringify(cur._patch) === JSON.stringify(p._patch)) {
                delete cur._dirty; delete cur._patch;
                return idbPut('pages', cur);
              }
            });
          });
        });
      }, Promise.resolve());
    });
  }
  var syncing = null;
  Store.syncAll = function () {
    if (!sb || !online()) return Promise.resolve(false);
    if (syncing) return syncing;
    var t0 = Date.now();
    syncing = pushDirty().then(function () {
      return Promise.all([fetchAll('books'), fetchAll('pages'), fetchAll('questions')]);
    }).then(function (all) {
      return mergeStore('books', all[0], t0)
        .then(function () { return mergeStore('pages', all[1], t0); })
        .then(function () { return mergeStore('questions', all[2], t0); });
    }).then(function () {
      return setMeta('lastSync', Date.now());
    }).then(function () {
      emit('change', { type: 'sync' });
      return true;
    }).catch(function (e) {
      console.warn('sync failed', e);
      return false;
    }).then(function (ok) { syncing = null; return ok; });
    return syncing;
  };
  Store.pushDirty = pushDirty;
  Store.lastSync = function () { return getMeta('lastSync', 0); };

  /* ---------- reading data (always from the device copy) ---------- */
  function sortBy(arr, f, dir) {
    return arr.sort(function (a, b) { return (a[f] > b[f] ? 1 : a[f] < b[f] ? -1 : 0) * dir; });
  }
  Store.listBooks = function () { return idbAll('books').then(function (a) { return sortBy(a, 'created_at', -1); }); };
  Store.getBook = function (id) { return idbGet('books', id); };
  Store.getPage = function (id) { return idbGet('pages', id); };
  Store.listPages = function (bookId) {
    return idbAll('pages').then(function (all) {
      return all.filter(function (p) { return p.book_id === bookId; }).sort(function (a, b) { return a.page_no - b.page_no; });
    });
  };
  Store.listQuestions = function (bookId) {
    return idbAll('questions').then(function (all) {
      return bookId ? all.filter(function (q) { return q.book_id === bookId; }) : all;
    });
  };
  var IN_PROGRESS = { uploading: 1, uploaded: 1, reading: 1 };
  Store.bookSummaries = function (activeIds) {
    activeIds = activeIds || new Set();
    return Promise.all([Store.listBooks(), idbAll('pages')]).then(function (r) {
      var m = new Map(r[0].map(function (b) { return [b.id, { book: b, pages: 0, working: 0, stuck: 0 }]; }));
      r[1].forEach(function (p) {
        var s = m.get(p.book_id);
        if (!s) return;
        s.pages++;
        if (IN_PROGRESS[p.status]) { if (activeIds.has(p.id)) s.working++; else s.stuck++; }
        else if (p.status === 'error') s.stuck++;
      });
      return r[0].map(function (b) { return m.get(b.id); });
    });
  };

  /* ---------- writing data ---------- */
  Store.createBook = function (b) {
    need();
    var row = { title: b.title, subject: b.subject, color: b.color };
    if (b.topic) row.topic = b.topic;   // left out when empty so it still works before the topic column exists
    return sb.from('books').insert(row).select().single().then(function (r) {
      if (r.error) throw r.error;
      r.data._t = Date.now();
      return idbPut('books', r.data).then(function () { emit('change', { type: 'book' }); return r.data; });
    });
  };
  Store.updateBook = function (id, patch) {
    need();
    return sb.from('books').update(patch).eq('id', id).select().single().then(function (r) {
      if (r.error) throw r.error;
      r.data._t = Date.now();
      return idbPut('books', r.data).then(function () { emit('change', { type: 'book' }); return r.data; });
    });
  };
  Store.deleteBook = function (id) {
    need();
    return Store.listPages(id).then(function (pages) {
      var paths = [];
      pages.forEach(function (p) { if (p.image_path) paths.push(p.image_path); if (p.original_path) paths.push(p.original_path); });
      var rm = paths.length ? sb.storage.from('scans').remove(paths) : Promise.resolve({});
      return rm.then(function () { return sb.from('books').delete().eq('id', id); }).then(function (r) {
        if (r.error) throw r.error;
        return Promise.all(pages.map(function (p) { return idbDel('pages', p.id); }).concat(paths.map(function (pp) { return Store.forgetImage(pp); })));
      });
    }).then(function () {
      return Store.listQuestions(id).then(function (qs) { return Promise.all(qs.map(function (q) { return idbDel('questions', q.id); })); });
    }).then(function () { return idbDel('books', id); }).then(function () { emit('change', { type: 'book' }); });
  };
  Store.createPage = function (row) {
    need();
    return sb.from('pages').insert(row).select().single().then(function (r) {
      if (r.error) throw r.error;
      r.data._t = Date.now();
      return idbPut('pages', r.data).then(function () { emit('change', { type: 'page' }); return r.data; });
    });
  };
  Store.updatePage = function (id, patch) {
    function toDevice() {
      return idbGet('pages', id).then(function (cur) {
        if (!cur) throw new Error('Page not found.');
        var next = Object.assign({}, cur, patch, { _dirty: true, _patch: Object.assign({}, cur._patch || {}, patch), _t: Date.now() });
        return idbPut('pages', next).then(function () { emit('change', { type: 'page', id: id }); return { saved: 'device', page: next }; });
      });
    }
    if (sb && online()) {
      return sb.from('pages').update(patch).eq('id', id).select().single().then(function (r) {
        if (r.error) throw r.error;
        r.data._t = Date.now();
        return idbPut('pages', r.data).then(function () { emit('change', { type: 'page', id: id }); return { saved: 'cloud', page: r.data }; });
      }).catch(function (e) { console.warn('save to cloud failed, keeping on device', e); return toDevice(); });
    }
    return toDevice();
  };
  Store.deletePage = function (id) {
    need();
    return idbGet('pages', id).then(function (p) {
      if (!p) return;
      var paths = [p.image_path, p.original_path].filter(Boolean);
      var rm = paths.length ? sb.storage.from('scans').remove(paths) : Promise.resolve({});
      return rm.then(function () { return sb.from('pages').delete().eq('id', id); }).then(function (r) {
        if (r.error) throw r.error;
        return Promise.all([idbDel('pages', id)].concat(paths.map(function (pp) { return Store.forgetImage(pp); })));
      });
    }).then(function () { emit('change', { type: 'page' }); });
  };

  /* ---------- images (private bucket, straight from the camera) ---------- */
  Store.uploadImage = function (path, blob) {
    need();
    return sb.storage.from('scans').upload(path, blob, { contentType: 'image/jpeg', upsert: true }).then(function (r) {
      if (r.error) throw r.error;
      return path;
    });
  };
  Store.downloadImage = function (path) {
    return idbGet('blobs', path).then(function (b) {
      if (b && b.blob) return b.blob;
      need();
      return sb.storage.from('scans').download(path).then(function (r) {
        if (r.error) throw r.error;
        return r.data;
      });
    });
  };
  var urlCache = new Map(), objUrls = [];
  Store.imageUrl = function (path) {
    if (!path) return Promise.resolve(null);
    return idbGet('blobs', path).then(function (b) {
      if (b && b.blob) { var u = URL.createObjectURL(b.blob); objUrls.push(u); return u; }
      if (!sb || !online()) return null;
      var c = urlCache.get(path);
      if (c && c.exp > Date.now()) return c.url;
      return sb.storage.from('scans').createSignedUrl(path, 3600).then(function (r) {
        if (r.error || !r.data) return null;
        urlCache.set(path, { url: r.data.signedUrl, exp: Date.now() + 3000000 });
        return r.data.signedUrl;
      });
    });
  };
  Store.revokeUrls = function () { while (objUrls.length) URL.revokeObjectURL(objUrls.pop()); };
  Store.forgetImage = function (path) {
    urlCache.delete(path);
    return idbDel('blobs', path).then(function () {
      return getMeta('offlineIndex', {}).then(function (ix) {
        if (ix[path]) { delete ix[path]; return setMeta('offlineIndex', ix); }
      });
    });
  };

  /* ---------- offline photos (only when you ask) ---------- */
  Store.offlineStats = function () {
    return Promise.all([idbAll('pages'), getMeta('offlineIndex', {}), getMeta('offlineSavedAt', 0), Store.lastSync()]).then(function (r) {
      var withImg = r[0].filter(function (p) { return p.image_path; });
      var saved = withImg.filter(function (p) { return r[1][p.image_path]; }).length;
      var bytes = Object.keys(r[1]).reduce(function (n, k) { return n + (r[1][k] || 0); }, 0);
      return { pages: withImg.length, saved: saved, bytes: bytes, savedAt: r[2], lastSync: r[3] };
    });
  };
  Store.saveOffline = function (onProgress) {
    need();
    if (navigator.storage && navigator.storage.persist) { try { navigator.storage.persist(); } catch (e) {} }
    return Store.syncAll().then(function () {
      return Promise.all([idbAll('pages'), getMeta('offlineIndex', {})]);
    }).then(function (r) {
      var index = r[1];
      var todo = r[0].filter(function (p) { return p.image_path && !index[p.image_path]; });
      var done = 0, i = 0, failed = null;
      function worker() {
        if (failed || i >= todo.length) return Promise.resolve();
        var p = todo[i++];
        return sb.storage.from('scans').download(p.image_path).then(function (d) {
          if (d.error) throw d.error;
          return idbPut('blobs', { path: p.image_path, blob: d.data }).then(function () {
            index[p.image_path] = d.data.size;
            done++;
            if (onProgress) onProgress(done, todo.length);
          });
        }).catch(function (e) { failed = e; }).then(worker);
      }
      return Promise.all([worker(), worker(), worker()]).then(function () {
        return setMeta('offlineIndex', index);
      }).then(function () {
        if (failed) throw failed;
        return setMeta('offlineSavedAt', Date.now());
      }).then(function () { return todo.length; });
    });
  };
  Store.clearOfflinePhotos = function () {
    return idbClear('blobs').then(function () { return setMeta('offlineIndex', {}); });
  };

  /* ---------- questions ---------- */
  Store.refreshQuestions = function () {
    if (!sb || !online()) return Promise.resolve();
    var t0 = Date.now();
    return fetchAll('questions').then(function (rows) { return mergeStore('questions', rows, t0); });
  };
  Store.generateAI = function (bookId, count, topicId) {
    need();
    var body = { book_id: bookId, count: count }, focus = root.TOS && root.TOS.focus(topicId);
    if (focus) body.topic = focus;   // the PRC topic and its focus areas, so questions aim at the TOS
    return sb.functions.invoke(cfg.AI_FUNCTION, { body: body }).then(function (r) {
      if (r.error) {
        var ctx = r.error.context;
        var p = ctx && typeof ctx.json === 'function' ? ctx.json().catch(function () { return null; }) : Promise.resolve(null);
        return p.then(function (j) { throw new Error((j && j.error) || r.error.message || 'AI request failed.'); });
      }
      if (r.data && r.data.error) throw new Error(r.data.error);
      return Store.refreshQuestions().then(function () { return (r.data && r.data.inserted) || 0; });
    });
  };
  Store.deleteQuestion = function (id) {
    need();
    return sb.from('questions').delete().eq('id', id).then(function (r) {
      if (r.error) throw r.error;
      return idbDel('questions', id);
    });
  };
  /* questions the user pasted in: [{question, choices, answer_index, explanation}] */
  Store.addQuestions = function (bookId, subject, items) {
    need();
    if (!items.length) return Promise.resolve(0);
    var rows = items.map(function (x) {
      return { book_id: bookId, subject: subject, question: x.question, choices: x.choices, answer_index: x.answer_index, explanation: x.explanation || '', source: 'added' };
    });
    return sb.from('questions').insert(rows).select().then(function (r) {
      if (r.error) throw r.error;
      return Store.refreshQuestions().then(function () { return r.data.length; });
    });
  };

  /* ---------- game progress (copied to the cloud so it follows you across phones) ---------- */
  Store.fetchGame = function () {
    if (!sb || !online()) return Promise.resolve(null);
    return sb.from('game_state').select('data,updated_at').maybeSingle().then(function (r) {
      return r.error ? null : r.data;
    });
  };
  Store.pushGame = function (userId, data, stamp) {
    if (!sb || !online()) return Promise.resolve();
    return sb.from('game_state').upsert({ user_id: userId, data: data, updated_at: new Date(stamp || Date.now()).toISOString() }, { onConflict: 'user_id' })
      .then(function (r) { if (r.error) console.warn('game push failed', r.error.message); }, function () {});
  };

  /* ---------- quiz history and missed questions (kept on this device) ---------- */
  Store.addResult = function (res) {
    return getMeta('history', []).then(function (h) { h.unshift(res); return setMeta('history', h.slice(0, 30)); });
  };
  Store.history = function () { return getMeta('history', []); };
  Store.missed = function () { return getMeta('missed', []); };
  Store.setMissed = function (list) { return setMeta('missed', list.slice(0, 300)); };

  /* score per PRC TOS topic, kept on this device: {topicId: {n: answered, c: correct}} */
  Store.topicStats = function () { return getMeta('topicStats', {}); };
  Store.addTopicStats = function (items) {
    return getMeta('topicStats', {}).then(function (st) { return setMeta('topicStats', root.TOS ? root.TOS.tally(st, items) : st); });
  };

  root.Store = Store;
})(typeof window !== 'undefined' ? window : globalThis);
