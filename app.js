/* app.js: screens, routing and glue. Everything the user sees lives here. */
(function () {
  'use strict';
  var cfg = window.APP_CONFIG;
  var $app = document.getElementById('app');
  var S = { user: null, quiz: null, result: null, installEvt: null };

  /* ---------- helpers ---------- */
  var esc = function (s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; });
  };
  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var ls = {
    get: function (k, d) { try { var v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set: function (k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  };
  /* ---------- theme: Auto follows the phone, Light and Dark are set in Settings ---------- */
  var THEME_BG = { light: '#E4EAFB', dark: '#141A30' };
  function applyTheme(mode) {
    var root = document.documentElement;
    if (mode === 'light' || mode === 'dark') root.setAttribute('data-theme', mode); else root.removeAttribute('data-theme');
    var dark = mode === 'dark' || (mode !== 'light' && window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches);
    var m = document.querySelector('meta[name="theme-color"]');
    if (m) m.setAttribute('content', dark ? THEME_BG.dark : THEME_BG.light);
  }
  var themeMode = function () { var t = ls.get('theme', 'auto'); return t === 'light' || t === 'dark' ? t : 'auto'; };
  if (window.matchMedia) {
    var mq = matchMedia('(prefers-color-scheme: dark)');
    var onScheme = function () { if (themeMode() === 'auto') applyTheme('auto'); };
    if (mq.addEventListener) mq.addEventListener('change', onScheme); else if (mq.addListener) mq.addListener(onScheme);
  }
  var COLORS = [
    { hex: '#2448C9', name: 'Blue' }, { hex: '#0F766E', name: 'Teal' }, { hex: '#6B3FA0', name: 'Purple' },
    { hex: '#B4491F', name: 'Rust' }, { hex: '#14181F', name: 'Black' }
  ];
  var safeColor = function (c) { return /^#[0-9a-f]{6}$/i.test(c || '') ? c : COLORS[0].hex; };
  var subjectShort = function (name) {
    var s = cfg.SUBJECTS.filter(function (x) { return x.name === name; })[0];
    return s ? s.short : '';
  };
  var coverText = function (b) {
    return subjectShort(b.subject) || (b.title || 'B').split(/\s+/).filter(Boolean).slice(0, 2).map(function (w) { return w[0]; }).join('').toUpperCase();
  };
  var plural = function (n, w) { return n + ' ' + w + (n === 1 ? '' : 's'); };
  var fmtDate = function (t) { return t ? new Date(t).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) : ''; };
  var paras = function (text) {
    return String(text || '').split(/\n{2,}/).map(function (p) { return p.trim(); }).filter(Boolean)
      .map(function (p) { return '<p>' + esc(p) + '</p>'; }).join('');
  };

  var toastT;
  /* Turn raw database errors into something that says what to do. */
  function friendlyError(msg) {
    msg = String(msg == null ? '' : msg);
    if (/permission denied for (table|schema)/i.test(msg)) return 'Supabase is blocking the app from your tables. Run the "permission to use the tables" lines from schema.sql in the Supabase SQL Editor.';
    if (/could not find the table|relation .* does not exist/i.test(msg)) return 'The tables are missing. Run schema.sql once in the Supabase SQL Editor.';
    if (/'topic' column|column "?(books\.)?topic"? /i.test(msg)) return 'One more setup line is needed. Open the Supabase SQL Editor and run: alter table public.books add column if not exists topic text;';
    if (/row-level security/i.test(msg)) return 'Supabase rejected this because of your row rules. Sign out, sign in again, and check schema.sql was run completely.';
    return msg;
  }
  function toast(msg) {
    var t = $('#toast');
    t.textContent = friendlyError(msg); t.hidden = false;
    clearTimeout(toastT);
    toastT = setTimeout(function () { t.hidden = true; }, Math.max(3200, msg.length * 55));
  }

  /* ---------- PRC TOS topic helpers ---------- */
  var topicOptions = function (subject, selected) {
    var list = TOS.forSubject(subject);
    if (!list.length) return '';
    return '<option value="">Not sure yet</option>' + list.map(function (x) {
      return '<option value="' + esc(x.id) + '"' + (x.id === selected ? ' selected' : '') + '>' + esc(x.name) + ' (' + x.weight + '% of exam)</option>';
    }).join('');
  };
  var topicChip = function (id) { var x = TOS.get(id); return x ? '<span class="chip info">' + esc(x.short) + '</span>' : ''; };

  /* ---------- icons ---------- */
  var svg = function (d, size) {
    size = size || 22;
    return '<svg width="' + size + '" height="' + size + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + '</svg>';
  };
  var I = {
    back: svg('<path d="M15 5l-7 7 7 7"/>'),
    chev: svg('<path d="M9 5l7 7-7 7"/>', 20),
    plus: svg('<path d="M12 5v14M5 12h14"/>'),
    typeIcon: svg('<path d="M5 7V5h14v2M12 5v14M9 19h6"/>'),
    camera: svg('<path d="M4 8h3l1.5-2h7L17 8h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>'),
    check: svg('<path d="M5 12.5l4.5 4.5L19 7.5"/>', 14),
    checkL: svg('<path d="M5 12.5l4.5 4.5L19 7.5"/>'),
    x: svg('<path d="M6 6l12 12M18 6L6 18"/>'),
    xs: svg('<path d="M6 6l12 12M18 6L6 18"/>', 14),
    book: svg('<path d="M4 4.5A1.5 1.5 0 0 1 5.5 3H19v16H5.5A1.5 1.5 0 0 0 4 20.5z"/><path d="M4 20.5A1.5 1.5 0 0 0 5.5 22H19"/>'),
    quiz: svg('<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.4-1 .9-1 1.7M12 17h.01"/>'),
    gear: svg('<path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/>'),
    cloud: svg('<path d="M7 18a4 4 0 0 1-.5-7.97A5.5 5.5 0 0 1 17 8.5a4.5 4.5 0 0 1 .5 9.5H7z"/>'),
    copy: svg('<rect x="8" y="8" width="11" height="12" rx="2"/><path d="M5 16V6a2 2 0 0 1 2-2h8"/>', 18),
    more: svg('<circle cx="5" cy="12" r="1.6" fill="currentColor"/><circle cx="12" cy="12" r="1.6" fill="currentColor"/><circle cx="19" cy="12" r="1.6" fill="currentColor"/>'),
    down: svg('<path d="M12 4v11M7.5 10.5L12 15l4.5-4.5M5 20h14"/>', 20),
    trash: svg('<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>', 18),
    refresh: svg('<path d="M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7"/>', 18),
    rotate: svg('<path d="M4 12a8 8 0 1 1 2.3 5.7M4 20v-7h7"/>', 18),
    up: svg('<path d="M12 19V6M6.5 11.5L12 6l5.5 5.5"/>', 14),
    bolt: svg('<path d="M13 3L5 13h6l-1 8 8-10h-6z"/>'),
    image: svg('<rect x="3.5" y="4.5" width="17" height="15" rx="2"/><circle cx="9" cy="10" r="1.5"/><path d="M4 17l5-4.5 4 3.5 3-2.5 4 3.5"/>')
  };

  /* ---------- layout pieces ---------- */
  function topbar(o) {
    var left = o.left || (o.back ? '<a class="icon-btn" href="' + o.back + '" aria-label="Back">' + I.back + '</a>' : '<span class="icon-btn spacer"></span>');
    return '<header class="top">' + left + '<div class="top-title"><h1>' + esc(o.title) + '</h1>' +
      (o.sub ? '<div class="sub">' + esc(o.sub) + '</div>' : '') + '</div><div class="top-right">' + (o.right || '<span class="icon-btn spacer"></span>') + '</div></header>';
  }
  function tabs(active) {
    var t = function (key, href, icon, label) {
      return '<a href="' + href + '"' + (active === key ? ' aria-current="page"' : '') + '>' + icon + '<span>' + label + '</span></a>';
    };
    return '<nav class="tabs" aria-label="Main">' + t('books', '#/', I.book, 'Books') + t('scan', '#/scanpick', I.camera, 'Scan') +
      t('quiz', '#/quiz', I.quiz, 'Quiz') + t('settings', '#/settings', I.gear, 'Settings') + '</nav>';
  }
  function bookTabs(id, on) {
    var a = function (key, href, label) { return '<a href="' + href + '"' + (on === key ? ' aria-current="page"' : '') + '>' + label + '</a>'; };
    return '<nav class="seg" aria-label="Book sections">' + a('pages', '#/book/' + id, 'Pages') + a('read', '#/read/' + id, 'Read') + a('quiz', '#/book/' + id + '/quiz', 'Quiz') + '</nav>';
  }
  var keepScroll = false;
  function view(html, cls) {
    var y = keepScroll ? window.scrollY : 0;
    keepScroll = false;
    delete $app.dataset.theme;
    $app.className = 'screen' + (cls ? ' ' + cls : '');
    $app.innerHTML = html;
    window.scrollTo(0, y);
  }
  var teardown = [];
  var onLeave = function (f) { teardown.push(f); };
  function cleanup() {
    while (teardown.length) { try { teardown.pop()(); } catch (e) { console.error(e); } }
    closeSheet();
    Store.revokeUrls();
  }

  /* ---------- bottom sheet ---------- */
  var sheetEl = null;
  function openSheet(html) {
    closeSheet();
    sheetEl = document.createElement('div');
    sheetEl.className = 'sheet-bg';
    sheetEl.innerHTML = '<div class="sheet" role="dialog" aria-modal="true">' + html + '</div>';
    sheetEl.addEventListener('click', function (e) { if (e.target === sheetEl) closeSheet(); });
    document.body.appendChild(sheetEl);
    var f = sheetEl.querySelector('input,textarea,button');
    if (f) f.focus();
    return sheetEl;
  }
  function closeSheet() { if (sheetEl) { sheetEl.remove(); sheetEl = null; } }
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeSheet(); });

  /* ---------- click handlers (data-act="name") ---------- */
  var A = {};
  document.addEventListener('click', function (e) {
    var el = e.target.closest('[data-act]');
    if (!el) return;
    var fn = A[el.dataset.act];
    if (fn) { e.preventDefault(); fn(el, e); }
  });
  A['close-sheet'] = closeSheet;

  /* ---------- router ---------- */
  var routeSeq = 0, current = { name: '', args: [] };
  var guard = function () { var my = routeSeq; return function () { return my === routeSeq; }; };
  var routes = [
    [/^\/?$/, 'library', libraryScreen],
    [/^\/new$/, 'new', newBookScreen],
    [/^\/scanpick$/, 'scanpick', scanPickScreen],
    [/^\/scan\/([\w-]+)$/, 'scan', scanScreen],
    [/^\/book\/([\w-]+)$/, 'book', bookScreen],
    [/^\/book\/([\w-]+)\/quiz$/, 'bookquiz', bookQuizScreen],
    [/^\/page\/([\w-]+)$/, 'page', pageScreen],
    [/^\/read\/([\w-]+)(?:\/(\d+))?$/, 'read', readScreen],
    [/^\/quiz$/, 'quiz', quizHubScreen],
    [/^\/quiz\/run$/, 'quizrun', quizRunScreen],
    [/^\/tos$/, 'tos', tosScreen],
    [/^\/quiz\/result$/, 'quizresult', quizResultScreen],
    [/^\/settings$/, 'settings', settingsScreen]
  ];
  function route() {
    var seq = ++routeSeq;
    Scanner.stopCamera();
    cleanup();
    updateQBar();
    if (!Store.configured || !Store.sbReady) return viewSetup();
    var go = function () {
      if (seq !== routeSeq) return;
      if (!S.user) return viewAuth();
      var path = location.hash.replace(/^#/, '') || '/';
      for (var i = 0; i < routes.length; i++) {
        var m = path.match(routes[i][0]);
        if (m) {
          current = { name: routes[i][1], args: m.slice(1) };
          return Promise.resolve(routes[i][2].apply(null, m.slice(1))).catch(function (e) {
            console.error(e);
            if (seq === routeSeq) viewError(e);
          });
        }
      }
      location.hash = '#/';
    };
    if (S.user) return go();
    return Store.currentUser().then(function (u) { S.user = u; go(); });
  }

  function viewError(e) {
    view(topbar({ back: '#/', title: 'Something went wrong' }) + '<div class="pad"><p class="note bad">' + esc((e && e.message) || e) + '</p><a class="btn block" href="#/">Back to my books</a></div>');
  }

  /* ---------- setup + sign in ---------- */
  function viewSetup() {
    var msg = !Store.configured
      ? 'The app does not know your Supabase project yet.'
      : 'The Supabase library could not load. Connect to the internet once and reload.';
    view('<div class="auth"><div class="logo">' + I.book + '</div><h1>Almost ready</h1><p class="muted">' + msg + '</p>' +
      '<ol class="steps"><li>Create a free project at supabase.com.</li><li>Run <b>supabase/schema.sql</b> in the SQL Editor.</li>' +
      '<li>Paste your project URL and anon key into <b>config.js</b>.</li><li>Reload this page.</li></ol>' +
      '<button class="btn primary block" data-act="reload">Reload</button></div>', 'center');
  }
  A.reload = function () { location.reload(); };

  function viewAuth(msg) {
    view('<div class="auth"><div class="logo">' + I.book + '</div><h1>Criminology Reviewer</h1>' +
      '<p class="muted">Sign in to keep your scanned books in your own private cloud library.</p>' +
      '<form id="auth-form" class="stack" novalidate>' +
      '<label class="field"><span>Email</span><input id="a-email" type="email" autocomplete="email" inputmode="email" required></label>' +
      '<label class="field"><span>Password</span><input id="a-pass" type="password" autocomplete="current-password" minlength="6" required></label>' +
      '<p id="a-msg" class="msg" role="alert">' + esc(msg || '') + '</p>' +
      '<button class="btn primary block" type="submit">Sign in</button>' +
      '<button class="btn block" type="button" data-act="signup">Create account</button></form></div>', 'center');
    $('#auth-form').onsubmit = function (e) { e.preventDefault(); doAuth('in'); };
  }
  A.signup = function () { doAuth('up'); };
  function doAuth(mode) {
    var email = $('#a-email').value.trim(), pass = $('#a-pass').value, msg = $('#a-msg');
    if (!email || pass.length < 6) { msg.textContent = 'Enter your email and a password of at least 6 characters.'; return; }
    msg.textContent = 'One moment…';
    var p = mode === 'in' ? Store.signIn(email, pass) : Store.signUp(email, pass);
    p.then(function (r) {
      if (mode === 'up' && r.needsConfirm) { msg.textContent = 'Check your email to confirm your account, then sign in.'; return; }
      return Store.currentUser().then(function (u) {
        S.user = u;
        return Store.syncAll();
      }).then(function () { route(); });
    }).catch(function (e) { msg.textContent = e && e.message ? e.message : 'Could not sign in.'; });
  }

  /* ---------- library ---------- */
  function libraryScreen() {
    var ok = guard();
    return Promise.all([Store.bookSummaries(Scanner.activeIds()), Store.offlineStats()]).then(function (r) {
      if (!ok()) return;
      var sums = r[0], off = r[1];
      var pagesTotal = sums.reduce(function (n, s) { return n + s.pages; }, 0);
      var cards = sums.map(function (s) {
        var b = s.book, chip;
        if (s.working) chip = '<span class="chip warn">' + I.up + ' Reading ' + plural(s.working, 'page') + '…</span>';
        else if (s.stuck) chip = '<span class="chip bad">' + plural(s.stuck, 'page') + ' need attention</span>';
        else chip = '<span class="chip ok">' + I.check + ' Saved to cloud</span>';
        return '<a class="book-card" href="#/book/' + esc(b.id) + '"><div class="cover" style="background:' + safeColor(b.color) + '">' + esc(coverText(b)) + '</div>' +
          '<div class="grow"><div class="book-title">' + esc(b.title) + '</div><div class="small muted">' + plural(s.pages, 'page') + ' · ' + esc(b.subject) + '</div><div class="chips">' + chip + topicChip(b.topic) + '</div></div>' + I.chev + '</a>';
      }).join('');
      view(topbar({ title: 'My books', sub: plural(sums.length, 'book') + ' · ' + plural(pagesTotal, 'page') + ' in your cloud library' }) +
        '<div class="pad stack">' +
        (sums.length ? offlineCard(off) + cards : '<div class="empty">' + I.book + '<h2>No books yet</h2><p class="muted">Make your first book, then scan its pages with the camera.</p></div>') +
        '</div><a class="fab" href="#/new">' + I.plus + ' New book</a>' + tabs('books'));
    });
  }
  function offlineCard(off) {
    if (!off.pages) return '';
    var ready = off.saved >= off.pages, mb = Math.max(1, Math.round(off.bytes / 1048576));
    return '<section class="card row offline ' + (ready ? 'ok' : '') + '"><div class="card-icon">' + (ready ? I.checkL : I.cloud) + '</div><div class="grow">' +
      '<div class="card-title">' + (ready ? 'Ready to use offline' : 'Use offline') + '</div>' +
      '<div class="small muted">' + (ready
        ? plural(off.saved, 'photo') + ' and all your text are saved on this phone (' + mb + ' MB).'
        : 'Your text and questions are already saved on this phone. Photos saved: ' + off.saved + ' of ' + off.pages + '.') + '</div></div>' +
      '<button class="btn small ' + (ready ? '' : 'primary') + '" data-act="off-save">' + (ready ? 'Update' : 'Save photos') + '</button></section>';
  }
  A['off-save'] = function (el) {
    if (!Store.online()) return toast('Connect to the internet first.');
    el.disabled = true;
    Store.saveOffline(function (d, t) { el.textContent = 'Saving ' + d + '/' + t + '…'; }).then(function () {
      toast('Saved. You can now read and take quizzes offline.');
    }).catch(function (e) { toast('Could not finish saving: ' + e.message); }).then(function () { keepScroll = true; route(); });
  };

  /* ---------- new book ---------- */
  function newBookScreen() {
    view(topbar({ back: '#/', title: 'New book', sub: 'Name it first, then scan its pages' }) +
      '<form id="nb-form" class="pad stack">' +
      '<label class="field"><span>Book title</span><input id="nb-title" type="text" maxlength="80" placeholder="e.g. CDI Reviewer, Module 1" required></label>' +
      '<fieldset class="radios"><legend>Board subject</legend>' +
      cfg.SUBJECTS.map(function (s, i) {
        return '<label class="radio"><input type="radio" name="subject" value="' + esc(s.name) + '"' + (i === 0 ? ' checked' : '') + '><span><b>' + esc(s.name) + '</b><small>' + s.weight + '% of the exam</small></span></label>';
      }).join('') +
      '<label class="radio"><input type="radio" name="subject" value="Other"><span><b>Other</b><small>Not tied to one board subject</small></span></label></fieldset>' +
      '<label class="field" id="nb-topic-wrap"><span>PRC exam topic</span><select id="nb-topic" aria-describedby="nb-topic-help"></select>' +
      '<small id="nb-topic-help" class="muted">Practice, the mock exam and the coverage map use this to follow the PRC Table of Specifications.</small></label>' +
      '<fieldset><legend>Cover color</legend><div class="swatches">' +
      COLORS.map(function (c, i) {
        return '<label class="swatch" style="--c:' + c.hex + '"><input type="radio" name="color" value="' + c.hex + '"' + (i === 0 ? ' checked' : '') + '><span aria-hidden="true">' + I.check + '</span><span class="sr">' + c.name + '</span></label>';
      }).join('') + '</div></fieldset>' +
      '<div class="note info">' + I.cloud + '<span>Each photo uploads straight to your cloud library. Your phone gallery stays clean.</span></div>' +
      '<div class="bar-bottom"><button class="btn primary block" type="submit">Start scanning</button></div></form>');
    var pre = S.newPrefill || {}; S.newPrefill = null;
    var subjectNow = function () { var r = $('#nb-form input[name=subject]:checked'); return r ? r.value : ''; };
    var fillTopics = function (selected) {
      var html = topicOptions(subjectNow(), selected), sel = $('#nb-topic');
      $('#nb-topic-wrap').hidden = !html; sel.innerHTML = html;
    };
    if (pre.subject) { var pr = $('#nb-form input[name=subject][value="' + pre.subject.replace(/"/g, '') + '"]'); if (pr) pr.checked = true; }
    if (pre.title) $('#nb-title').value = pre.title;
    fillTopics(pre.topic);
    $('#nb-form').addEventListener('change', function (e) { if (e.target.name === 'subject') fillTopics(''); });
    $('#nb-title').focus();
    $('#nb-form').onsubmit = function (e) {
      e.preventDefault();
      var title = $('#nb-title').value.trim();
      if (!title) return toast('Give your book a title first.');
      var f = new FormData(e.target), btn = $('#nb-form button[type=submit]');
      btn.disabled = true;
      Store.createBook({ title: title, subject: f.get('subject'), color: f.get('color'), topic: $('#nb-topic-wrap').hidden ? '' : $('#nb-topic').value }).then(function (b) {
        location.hash = '#/scan/' + b.id;
      }).catch(function (err) { toast(err.message); btn.disabled = false; });
    };
  }

  /* ---------- scan picker ---------- */
  function scanPickScreen() {
    var ok = guard();
    return Store.listBooks().then(function (books) {
      if (!ok()) return;
      if (books.length === 1) { location.replace('#/scan/' + books[0].id); return; }
      view(topbar({ title: 'Scan into…', sub: 'Pick a book' }) + '<div class="pad stack">' +
        (books.length ? books.map(function (b) {
          return '<a class="book-card" href="#/scan/' + esc(b.id) + '"><div class="cover" style="background:' + safeColor(b.color) + '">' + esc(coverText(b)) + '</div><div class="grow"><div class="book-title">' + esc(b.title) + '</div><div class="small muted">' + esc(b.subject) + '</div></div>' + I.chev + '</a>';
        }).join('') : '<div class="empty">' + I.camera + '<h2>Make a book first</h2><a class="btn primary" href="#/new">New book</a></div>') +
        '</div>' + tabs('scan'));
    });
  }

  /* ---------- upload queue bar ---------- */
  var STATUS = { queued: 'Waiting to upload', uploading: 'Uploading', enhancing: 'Cleaning up', reading: 'Reading text on' };
  function statusText(i) {
    if (i.status === 'reading') return 'Reading text ' + Math.round((i.progress || 0) * 100) + '%';
    if (i.status === 'error') return 'Failed: ' + i.error;
    return { queued: 'Waiting', uploading: 'Uploading to cloud', enhancing: 'Cleaning up photo', done: 'Done' }[i.status] || i.status;
  }
  function updateQBar() {
    var bar = $('#qbar');
    if (!bar) return;
    if (current.name === 'scan' && location.hash.indexOf('#/scan/') === 0) { bar.hidden = true; return; }
    var items = Scanner.items();
    var err = items.filter(function (i) { return i.status === 'error'; })[0];
    var act = items.filter(function (i) { return i.status !== 'done' && i.status !== 'error'; });
    if (err) {
      bar.hidden = false; bar.className = 'qbar bad';
      bar.innerHTML = '<span>Page ' + err.pageNo + ' failed: ' + esc(err.error) + '</span><button data-act="qretry">Retry</button>';
    } else if (act.length) {
      var it = act[0];
      bar.hidden = false; bar.className = 'qbar';
      bar.innerHTML = '<span>' + esc(STATUS[it.status] || '') + ' page ' + it.pageNo + (it.status === 'reading' ? ' (' + Math.round((it.progress || 0) * 100) + '%)' : '') +
        (act.length > 1 ? ' · ' + (act.length - 1) + ' more waiting' : '') + '</span><a href="#/book/' + esc(it.bookId) + '">Open</a>';
    } else bar.hidden = true;
  }
  A.qretry = function () { Scanner.items().forEach(function (i) { Scanner.retry(i); }); };

  /* ---------- camera ---------- */
  var camCtx = null;
  function scanScreen(bookId) {
    var ok = guard();
    return Promise.all([Store.getBook(bookId), Store.listPages(bookId)]).then(function (r) {
      if (!ok()) return;
      var book = r[0];
      if (!book) { location.hash = '#/'; return; }
      var nextNo = r[1].reduce(function (m, p) { return Math.max(m, p.page_no); }, 0) + 1;
      Scanner.items().filter(function (i) { return i.bookId === bookId; }).forEach(function (i) { nextNo = Math.max(nextNo, i.pageNo + 1); });
      view('<div class="cam"><header class="cam-top"><a class="icon-btn light" href="#/book/' + esc(bookId) + '" aria-label="Close camera">' + I.x + '</a>' +
        '<div class="cam-title"><b>' + esc(book.title) + '</b><span id="cam-no">Page ' + nextNo + '</span></div>' +
        '<button class="icon-btn light" id="torch" data-act="torch" aria-label="Flashlight" hidden>' + I.bolt + '</button></header>' +
        '<div class="cam-view" id="cam-view"><video id="cam" playsinline muted></video><div class="corners" aria-hidden="true"><i></i><i></i><i></i><i></i></div>' +
        '<p id="cam-msg" class="cam-msg" hidden></p></div>' +
        '<div id="cam-strip" class="cam-strip" aria-live="polite"></div>' +
        '<footer class="cam-foot"><div><button class="icon-btn light" data-act="pick-file" aria-label="Upload photos from files">' + I.image + '</button>' +
        '<input id="file-in" type="file" accept="image/*" multiple hidden></div>' +
        '<button class="shutter" data-act="shoot" aria-label="Take photo"><i></i></button>' +
        '<a class="btn primary" href="#/book/' + esc(bookId) + '">Done</a></footer></div>', 'cam-screen');
      camCtx = { bookId: bookId, nextNo: nextNo, video: $('#cam'), torch: false };
      onLeave(function () { camCtx = null; });
      var un = Scanner.onChange(renderStrip);
      onLeave(un);
      renderStrip();
      $('#file-in').addEventListener('change', function (e) {
        if (!Store.online()) { toast('You are offline. Connect to the internet to upload photos.'); return; }
        Array.prototype.forEach.call(e.target.files, function (f) {
          Scanner.enqueue({ uid: S.user.id, bookId: bookId, pageNo: camCtx.nextNo++, raw: f });
        });
        $('#cam-no').textContent = 'Page ' + camCtx.nextNo;
        e.target.value = '';
      });
      Scanner.startCamera(camCtx.video).then(function (caps) {
        if (caps.torch && $('#torch')) $('#torch').hidden = false;
      }).catch(function (e) {
        var m = $('#cam-msg');
        if (!m) return;
        m.hidden = false;
        m.textContent = e && e.name === 'NotAllowedError'
          ? 'The camera is blocked. Allow camera access in your browser settings, or use the picture button below to choose photos.'
          : (e && e.message) || 'The camera is not available. Use the picture button below to choose photos.';
      });
    });
  }
  function renderStrip() {
    var el = $('#cam-strip');
    if (!el || !camCtx) return;
    var items = Scanner.items().filter(function (i) { return i.bookId === camCtx.bookId; }).slice(-3).reverse();
    el.innerHTML = items.map(function (i) {
      return '<div class="strip-item ' + i.status + '">' + (i.thumb ? '<img src="' + i.thumb + '" alt="">' : '') +
        '<div class="grow"><b>Page ' + i.pageNo + '</b><span>' + esc(statusText(i)) + '</span></div>' +
        (i.status === 'error' ? '<button class="btn small" data-act="retry-item" data-id="' + esc(i.pageId) + '">Retry</button>' : (i.status === 'done' ? I.check : '')) + '</div>';
    }).join('');
  }
  A['retry-item'] = function (el) {
    Scanner.items().forEach(function (i) { if (i.pageId === el.dataset.id) Scanner.retry(i); });
  };
  A.shoot = function (el) {
    var c = camCtx;
    if (!c) return;
    if (!Store.online()) return toast('You are offline. Photos go straight to the cloud, so connect to the internet to scan.');
    if (!c.video.srcObject) return toast('The camera is not running. Use the picture button to choose photos instead.');
    el.disabled = true;
    Scanner.capture(c.video).then(function (r) {
      Scanner.enqueue({ uid: S.user.id, bookId: c.bookId, pageNo: c.nextNo++, raw: r.blob, thumb: r.thumb });
      var no = $('#cam-no'); if (no) no.textContent = 'Page ' + c.nextNo;
      var v = $('#cam-view');
      if (v) { v.classList.add('flash'); setTimeout(function () { v.classList.remove('flash'); }, 160); }
      if (navigator.vibrate) navigator.vibrate(20);
    }).catch(function () { toast('Could not take the photo. Try again.'); }).then(function () { el.disabled = false; });
  };
  A['pick-file'] = function () { var f = $('#file-in'); if (f) f.click(); };
  A.torch = function () {
    if (!camCtx) return;
    camCtx.torch = !camCtx.torch;
    Scanner.setTorch(camCtx.torch).catch(function () { toast('Flashlight is not available.'); });
    var t = $('#torch'); if (t) t.classList.toggle('on', camCtx.torch);
  };

  /* ---------- book (pages grid) ---------- */
  function bookScreen(id) {
    var ok = guard();
    return Promise.all([Store.getBook(id), Store.listPages(id)]).then(function (r) {
      if (!ok()) return;
      var book = r[0], pages = r[1];
      if (!book) { toast('Book not found.'); location.hash = '#/'; return; }
      var active = Scanner.activeIds();
      var tiles = pages.map(function (p) {
        var snip, cls = '';
        if (p.status === 'ready' || ((p.text || '').trim() && p.status !== 'error')) snip = (p.text || '').replace(/\s+/g, ' ').slice(0, 90) || 'Blank page';
        else if (p.status === 'error') { snip = 'Needs attention'; cls = ' bad'; }
        else if (active.has(p.id)) { snip = 'Reading…'; cls = ' warn'; }
        else { snip = 'Not finished. Tap to read again.'; cls = ' bad'; }
        return '<a class="tile' + cls + '" href="#/page/' + esc(p.id) + '"><span class="p-no">Page ' + p.page_no + '</span><span class="snip">' + esc(snip) + '</span></a>';
      }).join('');
      view(topbar({ back: '#/', title: book.title, sub: plural(pages.length, 'page') + ' · ' + book.subject + (TOS.get(book.topic) ? ' · ' + TOS.get(book.topic).short : ''), right: '<button class="icon-btn" data-act="book-menu" data-id="' + esc(id) + '" aria-label="Book options">' + I.more + '</button>' }) +
        bookTabs(id, 'pages') +
        '<div class="pad small muted">Tap a page to read and fix its text</div>' +
        '<div class="grid"><button class="tile scan" data-act="add-page" data-id="' + esc(id) + '">' + I.plus + '<span>Add page</span><small>Scan or type</small></button>' + tiles + '</div>' +
        '<div class="bar-bottom"><button class="btn primary block" data-act="export" data-id="' + esc(id) + '">' + I.down + ' Export ebook</button></div>');
    });
  }
  /* Add a page: scan it with the camera, or type or paste the text. */
  A['add-page'] = function (el) {
    var id = el.dataset.id;
    openSheet('<h2>Add a page</h2><div class="stack">' +
      '<button class="btn primary block" data-act="add-scan" data-id="' + esc(id) + '">' + I.camera + ' Scan with camera</button>' +
      '<button class="btn block" data-act="add-text" data-id="' + esc(id) + '">' + I.typeIcon + ' Type or paste text</button>' +
      '<button class="btn block ghost" data-act="close-sheet">Cancel</button></div>');
  };
  A['add-scan'] = function (el) { closeSheet(); location.hash = '#/scan/' + el.dataset.id; };
  A['add-text'] = function (el) {
    var id = el.dataset.id;
    Store.listPages(id).then(function (pages) {
      var nextNo = pages.reduce(function (m, p) { return Math.max(m, p.page_no); }, 0) + 1;
      Scanner.items().filter(function (i) { return i.bookId === id; }).forEach(function (i) { nextNo = Math.max(nextNo, i.pageNo + 1); });
      var s = openSheet('<h2>Add page ' + nextNo + ' as text</h2><form class="stack" id="at-form">' +
        '<label class="field"><span>Text for this page</span><textarea id="at-text" class="editor" style="min-height:200px" spellcheck="true" placeholder="Type or paste the text here"></textarea></label>' +
        '<p class="small muted">It is added after the last page. You can edit it any time.</p>' +
        '<p class="msg" id="at-msg" role="alert"></p>' +
        '<button class="btn primary block" type="submit">Add page</button>' +
        '<button class="btn block ghost" type="button" data-act="close-sheet">Cancel</button></form>');
      s.querySelector('#at-form').onsubmit = function (e) {
        e.preventDefault();
        var text = $('#at-text').value.replace(/\r\n?/g, '\n').trim();
        var msg = $('#at-msg'); msg.textContent = '';
        if (!text) { msg.textContent = 'Type or paste some text first.'; $('#at-text').focus(); return; }
        var btn = e.target.querySelector('button[type=submit]');
        btn.disabled = true;
        Promise.resolve().then(function () { return Store.createPage({ id: Scanner.uuid(), book_id: id, page_no: nextNo, status: 'ready', text: text }); }).then(function (page) {
          closeSheet();
          toast('Page ' + page.page_no + ' added.');
          if (current.name === 'book') { keepScroll = true; route(); }
        }).catch(function (er) {
          btn.disabled = false;
          msg.textContent = Store.online() ? friendlyError(er.message) : 'Adding a page needs internet. Connect and try again.';
        });
      };
    });
  };
  A['book-menu'] = function (el) {
    var id = el.dataset.id;
    openSheet('<h2>Book options</h2><div class="stack">' +
      '<button class="btn block" data-act="book-rename" data-id="' + esc(id) + '">Rename</button>' +
      '<button class="btn block" data-act="book-subject" data-id="' + esc(id) + '">Change subject</button>' +
      '<button class="btn block" data-act="book-topic" data-id="' + esc(id) + '">Change PRC exam topic</button>' +
      '<button class="btn block danger" data-act="book-delete" data-id="' + esc(id) + '">Delete book and its scans</button>' +
      '<button class="btn block ghost" data-act="close-sheet">Cancel</button></div>');
  };
  A['book-rename'] = function (el) {
    var id = el.dataset.id;
    Store.getBook(id).then(function (b) {
      var s = openSheet('<h2>Rename book</h2><form class="stack" id="rn-form"><label class="field"><span>Title</span><input id="rn-title" maxlength="80" value="' + esc(b.title) + '"></label>' +
        '<button class="btn primary block" type="submit">Save</button></form>');
      s.querySelector('#rn-form').onsubmit = function (e) {
        e.preventDefault();
        var t = $('#rn-title').value.trim();
        if (!t) return;
        Store.updateBook(id, { title: t }).then(function () { closeSheet(); route(); }).catch(function (er) { toast(er.message); });
      };
    });
  };
  A['book-subject'] = function (el) {
    var id = el.dataset.id;
    Store.getBook(id).then(function (b) {
      var s = openSheet('<h2>Change subject</h2><form class="stack" id="sj-form"><fieldset class="radios">' +
        cfg.SUBJECTS.map(function (x) { return '<label class="radio"><input type="radio" name="subject" value="' + esc(x.name) + '"' + (x.name === b.subject ? ' checked' : '') + '><span><b>' + esc(x.name) + '</b></span></label>'; }).join('') +
        '<label class="radio"><input type="radio" name="subject" value="Other"' + (b.subject === 'Other' ? ' checked' : '') + '><span><b>Other</b></span></label></fieldset>' +
        '<button class="btn primary block" type="submit">Save</button></form>');
      s.querySelector('#sj-form').onsubmit = function (e) {
        e.preventDefault();
        var subj = new FormData(e.target).get('subject'), patch = { subject: subj };
        if (b.topic && (TOS.get(b.topic) || {}).subject !== subj) patch.topic = null;   // the old topic belongs to another subject
        Store.updateBook(id, patch).then(function () { closeSheet(); route(); }).catch(function (er) { toast(er.message); });
      };
    });
  };
  A['book-topic'] = function (el) {
    var id = el.dataset.id;
    Store.getBook(id).then(function (b) {
      var opts = topicOptions(b.subject, b.topic);
      if (!opts) { closeSheet(); return toast('Pick one of the six board subjects first. "Other" has no PRC topics.'); }
      var s = openSheet('<h2>PRC exam topic</h2><form class="stack" id="tp-form"><p class="small muted">Which part of the PRC Table of Specifications does this book cover?</p>' +
        '<label class="field"><span>Topic in ' + esc(b.subject) + '</span><select id="tp-sel">' + opts + '</select></label>' +
        '<button class="btn primary block" type="submit">Save</button></form>');
      s.querySelector('#tp-form').onsubmit = function (e) {
        e.preventDefault();
        var v = $('#tp-sel').value;
        if (!v && !b.topic) { closeSheet(); return; }
        Store.updateBook(id, { topic: v || null }).then(function () { closeSheet(); route(); }).catch(function (er) { toast(er.message); });
      };
    });
  };
  A['book-delete'] = function (el) {
    var id = el.dataset.id;
    Store.getBook(id).then(function (b) {
      if (!confirm('Delete "' + b.title + '" and all of its scanned pages? This cannot be undone.')) return;
      closeSheet();
      Store.deleteBook(id).then(function () { toast('Book deleted.'); location.hash = '#/'; }).catch(function (e) { toast(e.message); });
    });
  };
  A.export = function (el) {
    var id = el.dataset.id, btn = function (fmt, label, primary) {
      return '<button class="btn block ' + (primary ? 'primary' : '') + '" data-act="do-export" data-fmt="' + fmt + '" data-id="' + esc(id) + '">' + label + '</button>';
    };
    openSheet('<h2>Export ebook</h2><p class="small muted">Uses the text on your pages, including your edits.</p><div class="stack">' +
      btn('epub', 'EPUB (for ebook reader apps)', true) + btn('pdf', 'PDF (opens print, choose Save as PDF)') + btn('txt', 'Plain text (.txt)') +
      '<button class="btn block ghost" data-act="close-sheet">Cancel</button></div>');
  };
  A['do-export'] = function (el) {
    var id = el.dataset.id, fmt = el.dataset.fmt;
    Promise.all([Store.getBook(id), Store.listPages(id)]).then(function (r) {
      closeSheet();
      var book = r[0], pages = r[1];
      if (!pages.some(function (p) { return (p.text || '').trim(); })) return toast('There is no text to export yet.');
      var name = Epub.safeName(book.title);
      if (fmt === 'epub') Epub.download(Epub.build(book, pages), name + '.epub');
      else if (fmt === 'txt') Epub.download(new Blob([Epub.toText(book, pages)], { type: 'text/plain' }), name + '.txt');
      else Epub.print(book, pages);
    });
  };

  /* ---------- one page: scan + editable text ---------- */
  var pageCtx = null;
  function pageScreen(id) {
    var ok = guard();
    return Store.getPage(id).then(function (page) {
      if (!page) { toast('Page not found.'); location.hash = '#/'; return; }
      return Promise.all([Store.getBook(page.book_id), Store.listPages(page.book_id)]).then(function (r) {
        if (!ok()) return;
        var book = r[0], pages = r[1];
        var idx = pages.findIndex(function (p) { return p.id === id; });
        var prev = pages[idx - 1], next = pages[idx + 1];
        var unfinished = page.status !== 'ready' && !Scanner.activeIds().has(id) && !(page.text || '').trim();
        var textOnly = page.status === 'ready' && !page.image_path && !page.original_path;
        view(topbar({ back: '#/book/' + book.id, title: 'Page ' + page.page_no, sub: book.title, right: '<span id="save-state" class="chip ok">' + I.check + ' Saved</span>' }) +
          '<div class="pad stack">' +
          (unfinished ? '<div class="note warn">This page did not finish reading. Tap "Read text again" below.</div>' : '') +
          (textOnly ? '' : '<div class="seg two" role="group" aria-label="Scan version"><button type="button" data-act="img-kind" data-kind="image" aria-pressed="true">Enhanced</button><button type="button" data-act="img-kind" data-kind="original" aria-pressed="false">Original</button></div>' +
          '<button type="button" class="scan-box" id="scan-box" data-act="zoom" aria-label="Open scan full size"><span class="muted small">Loading scan…</span></button>') +
          '<div class="row between"><h2 class="h2">Text from this page</h2><span id="flag-count"></span></div>' +
          '<div id="flags" class="chips"></div>' +
          '<textarea id="page-text" class="editor" spellcheck="true" aria-label="Text from this page">' + esc(page.text) + '</textarea>' +
          '<div class="row3"><button class="btn" data-act="copy-text">' + I.copy + ' Copy</button><button class="btn" data-act="select-text">Select all</button><button class="btn" data-act="undo-text">Undo</button></div>' +
          (textOnly ? '' : '<div class="row2"><button class="btn" data-act="reread" data-id="' + esc(id) + '">' + I.refresh + ' Read text again</button><button class="btn" data-act="rotate" data-id="' + esc(id) + '">' + I.rotate + ' Rotate and read</button></div>') +
          '<div class="pager">' + (prev ? '<a class="btn" href="#/page/' + esc(prev.id) + '">' + I.back + ' Page ' + prev.page_no + '</a>' : '<span></span>') +
          (next ? '<a class="btn" href="#/page/' + esc(next.id) + '">Page ' + next.page_no + ' ' + I.chev + '</a>' : '<span></span>') + '</div>' +
          '<button class="btn danger block" data-act="delete-page" data-id="' + esc(id) + '">' + I.trash + ' Delete this page</button></div>');

        var ta = $('#page-text'), saveT = null, dirty = false;
        var setState = function (html, cls) { var s = $('#save-state'); if (s) { s.className = 'chip ' + cls; s.innerHTML = html; } };
        var renderFlags = function () {
          var words = (Array.isArray(page.flags) ? page.flags : []).filter(function (w) { return ta.value.indexOf(w) >= 0; });
          $('#flags').innerHTML = words.map(function (w) { return '<button type="button" class="chip warn" data-act="goto-word" data-w="' + esc(w) + '">' + esc(w) + '</button>'; }).join('');
          $('#flag-count').innerHTML = words.length ? '<span class="chip warn">' + words.length + ' to check</span>' : '';
        };
        var save = function () {
          clearTimeout(saveT);
          if (!dirty) return;
          dirty = false;
          setState('Saving…', 'warn');
          var text = ta.value;
          Store.updatePage(id, { text: text }).then(function (res) {
            setState(I.check + (res.saved === 'cloud' ? ' Saved' : ' Saved on this phone'), 'ok');
          }).catch(function () { dirty = true; setState('Not saved', 'bad'); });
        };
        ta.addEventListener('input', function () { dirty = true; setState('Editing…', 'warn'); renderFlags(); clearTimeout(saveT); saveT = setTimeout(save, 700); });
        ta.addEventListener('blur', save);
        renderFlags();

        var state = { page: page, url: null };
        state.save = save;
        state.load = function (kind) {
          var box = $('#scan-box');
          if (!box) return;
          var path = kind === 'image' ? page.image_path : page.original_path;
          box.innerHTML = '<span class="muted small">Loading scan…</span>';
          (path ? Store.imageUrl(path) : Promise.resolve(null)).then(function (url) {
            var b = $('#scan-box');
            if (!b || pageCtx !== state) return;
            state.url = url;
            b.innerHTML = url ? '<img src="' + esc(url) + '" alt="Scan of page ' + page.page_no + '">'
              : '<span class="muted small">' + (path ? 'This photo is not saved on this phone. Connect to the internet to see it.' : 'No photo for this page.') + '</span>';
          });
        };
        pageCtx = state;
        onLeave(function () { save(); if (pageCtx === state) pageCtx = null; });
        state.load('image');
      });
    });
  }
  document.addEventListener('visibilitychange', function () { if (document.hidden && pageCtx && pageCtx.save) pageCtx.save(); });
  A['img-kind'] = function (el) {
    if (!pageCtx) return;
    Array.prototype.forEach.call(document.querySelectorAll('[data-act="img-kind"]'), function (b) { b.setAttribute('aria-pressed', b === el ? 'true' : 'false'); });
    pageCtx.load(el.dataset.kind);
  };
  A.zoom = function () {
    if (!pageCtx || !pageCtx.url) return;
    openSheet('<div class="zoom"><button class="btn small" data-act="close-sheet">' + I.xs + ' Close</button><div class="zoom-scroll"><img src="' + esc(pageCtx.url) + '" alt="Scan, full size"></div></div>');
    sheetEl.classList.add('full');
  };
  A['goto-word'] = function (el) {
    var ta = $('#page-text'), w = el.dataset.w, i = ta.value.indexOf(w);
    if (i < 0) return;
    ta.focus();
    ta.setSelectionRange(i, i + w.length);
    ta.scrollTop = Math.max(0, ta.scrollHeight * (i / ta.value.length) - ta.clientHeight / 2);
    ta.scrollIntoView({ block: 'center', behavior: 'smooth' });
  };
  A['copy-text'] = function () {
    var t = $('#page-text'), part = t.selectionStart !== t.selectionEnd;
    var txt = part ? t.value.substring(t.selectionStart, t.selectionEnd) : t.value;
    var fallback = function () { t.focus(); if (!part) t.select(); document.execCommand('copy'); toast(part ? 'Copied the selected text.' : 'Copied all the text.'); };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(txt).then(function () { toast(part ? 'Copied the selected text.' : 'Copied all the text.'); }, fallback);
    else fallback();
  };
  A['select-text'] = function () { var t = $('#page-text'); t.focus(); t.select(); };
  A['undo-text'] = function () { var t = $('#page-text'); t.focus(); document.execCommand('undo'); };
  function rereadFlow(id, rotate) {
    if (!Store.online()) return toast('Connect to the internet to read this page again.');
    if (!confirm('This replaces the text on this page with a fresh reading of the scan. Your edits on this page will be lost. Continue?')) return;
    Store.getPage(id).then(function (page) {
      openSheet('<h2>Reading text…</h2><div class="progress"><i id="rp" style="width:3%"></i></div><p class="small muted">This can take up to a minute the first time.</p>');
      return Scanner.reread(page, { rotate: rotate }, function (p) { var b = $('#rp'); if (b) b.style.width = Math.max(3, Math.round(p * 100)) + '%'; });
    }).then(function () { closeSheet(); toast('Text updated.'); route(); })
      .catch(function (e) { closeSheet(); toast(e.message); });
  }
  A.reread = function (el) { rereadFlow(el.dataset.id, 0); };
  A.rotate = function (el) { rereadFlow(el.dataset.id, 90); };
  A['delete-page'] = function (el) {
    if (!Store.online()) return toast('Connect to the internet to delete a page.');
    if (!confirm('Delete this page and its scan?')) return;
    var id = el.dataset.id;
    Store.getPage(id).then(function (p) {
      return Store.deletePage(id).then(function () { toast('Page deleted.'); location.hash = '#/book/' + p.book_id; });
    }).catch(function (e) { toast(e.message); });
  };

  /* ---------- reader ---------- */
  var readerCtx = null;
  function readScreen(id, startNo) {
    var ok = guard();
    return Promise.all([Store.getBook(id), Store.listPages(id)]).then(function (r) {
      if (!ok()) return;
      var book = r[0];
      if (!book) { location.hash = '#/'; return; }
      var pages = r[1].filter(function (p) { return (p.text || '').trim(); });
      if (!pages.length) {
        view(topbar({ back: '#/book/' + id, title: book.title }) + bookTabs(id, 'read') +
          '<div class="empty pad">' + I.book + '<h2>Nothing to read yet</h2><p class="muted">Scan a page and its text will show up here.</p><a class="btn primary" href="#/scan/' + esc(id) + '">Scan a page</a></div>');
        return;
      }
      var idx = startNo ? Math.max(0, pages.findIndex(function (p) { return p.page_no === +startNo; })) : Math.min(pages.length - 1, ls.get('read:' + id, 0));
      var prefs = Object.assign({ size: 18, theme: 'light' }, ls.get('reader', {}));
      view('<header class="top"><a class="icon-btn" href="#/book/' + esc(id) + '" aria-label="Back to book">' + I.back + '</a>' +
        '<div class="top-title"><div class="sub">' + esc(book.title) + '</div></div>' +
        '<div class="top-right"><button class="icon-btn aa" data-act="r-aa" aria-label="Text size and theme">Aa</button></div></header>' +
        '<article id="r-body" class="r-body" tabindex="-1"></article>' +
        '<footer class="r-foot"><div class="r-prog"><div class="bar"><i id="r-prog"></i></div><span id="r-count" class="small"></span></div>' +
        '<div class="r-ctrl"><button class="round" data-act="r-prev" aria-label="Previous page">' + I.back + '</button>' +
        '<button class="btn primary grow" data-act="r-quiz">' + I.quiz + ' Quiz me on this page</button>' +
        '<button class="round" data-act="r-next" aria-label="Next page">' + I.chev + '</button></div></footer>', 'reader-screen');
      $app.dataset.theme = prefs.theme;
      $app.style.setProperty('--rs', prefs.size + 'px');
      onLeave(function () { $app.style.removeProperty('--rs'); readerCtx = null; });
      var ctx = { id: id, pages: pages, idx: idx, prefs: prefs };
      ctx.paint = function () {
        var p = pages[ctx.idx];
        $('#r-body').innerHTML = '<h1>Page ' + p.page_no + '</h1>' + paras(p.text) +
          (p.image_path ? '<button class="linklike" data-act="r-scan">' + I.image + ' View original scan</button>' : '') + '<div id="r-img"></div>';
        $('#r-prog').style.width = ((ctx.idx + 1) / pages.length * 100) + '%';
        $('#r-count').textContent = 'Page ' + p.page_no + ' · ' + (ctx.idx + 1) + ' of ' + pages.length;
        ls.set('read:' + id, ctx.idx);
        window.scrollTo(0, 0);
      };
      ctx.go = function (d) {
        var n = ctx.idx + d;
        if (n < 0 || n >= pages.length) return;
        ctx.idx = n; ctx.paint();
      };
      readerCtx = ctx;
      ctx.paint();
      var sx = 0, sy = 0, body = $('#r-body');
      body.addEventListener('touchstart', function (e) { sx = e.touches[0].clientX; sy = e.touches[0].clientY; }, { passive: true });
      body.addEventListener('touchend', function (e) {
        var dx = e.changedTouches[0].clientX - sx, dy = e.changedTouches[0].clientY - sy;
        if (Math.abs(dx) > 80 && Math.abs(dy) < 50) ctx.go(dx < 0 ? 1 : -1);
      }, { passive: true });
    });
  }
  A['r-prev'] = function () { if (readerCtx) readerCtx.go(-1); };
  A['r-next'] = function () { if (readerCtx) readerCtx.go(1); };
  A['r-scan'] = function () {
    if (!readerCtx) return;
    var p = readerCtx.pages[readerCtx.idx], box = $('#r-img');
    if (box.innerHTML) { box.innerHTML = ''; return; }
    box.innerHTML = '<p class="small muted">Loading scan…</p>';
    (p.image_path ? Store.imageUrl(p.image_path) : Promise.resolve(null)).then(function (url) {
      box.innerHTML = url ? '<img class="r-scan-img" src="' + esc(url) + '" alt="Scan of page ' + p.page_no + '">' : '<p class="small muted">The scan is not available right now.</p>';
    });
  };
  A['r-aa'] = function () {
    if (!readerCtx) return;
    var pr = readerCtx.prefs, th = function (k, label) { return '<button class="btn block" data-act="r-theme" data-theme="' + k + '" aria-pressed="' + (pr.theme === k) + '">' + label + '</button>'; };
    openSheet('<h2>Reading settings</h2><div class="row2"><button class="btn" data-act="r-size" data-d="-1" aria-label="Smaller text">A−</button><button class="btn" data-act="r-size" data-d="1" aria-label="Larger text">A+</button></div>' +
      '<div class="row3 spaced">' + th('light', 'Light') + th('sepia', 'Sepia') + th('dark', 'Dark') + '</div><button class="btn block ghost" data-act="close-sheet">Done</button>');
  };
  A['r-size'] = function (el) {
    var pr = readerCtx.prefs;
    pr.size = Math.max(14, Math.min(28, pr.size + (+el.dataset.d) * 2));
    $app.style.setProperty('--rs', pr.size + 'px');
    ls.set('reader', pr);
  };
  A['r-theme'] = function (el) {
    var pr = readerCtx.prefs;
    pr.theme = el.dataset.theme;
    $app.dataset.theme = pr.theme;
    ls.set('reader', pr);
    Array.prototype.forEach.call(document.querySelectorAll('[data-act="r-theme"]'), function (b) { b.setAttribute('aria-pressed', b === el ? 'true' : 'false'); });
  };
  A['r-quiz'] = function () {
    if (!readerCtx) return;
    var p = readerCtx.pages[readerCtx.idx];
    Store.getBook(readerCtx.id).then(function (book) {
      var qs = Quiz.pick(Quiz.fromPages([p], { subject: book.subject, bookId: book.id }), 8);
      if (qs.length < 1) return toast('This page does not have enough facts to make questions. Try a book quiz instead.');
      startQuiz({ mode: 'page', title: 'Page ' + p.page_no + ' quiz', questions: qs });
    });
  };

  /* ---------- question pools ---------- */
  var poolCache = new Map();
  function bookLocalQuestions(book) {
    return Store.listPages(book.id).then(function (pages) {
      var sig = pages.length + ':' + pages.reduce(function (m, p) { return Math.max(m, p._t || 0, Date.parse(p.updated_at) || 0); }, 0);
      var key = book.id + ':' + book.subject, c = poolCache.get(key);
      if (!c || c.sig !== sig) { c = { sig: sig, qs: Quiz.fromPages(pages, { subject: book.subject, bookId: book.id }) }; poolCache.set(key, c); }
      c.qs.forEach(function (q) { q.topic = book.topic || ''; });
      return c.qs;
    });
  }
  /* saved AI and pasted-in questions, tagged with the book's PRC topic */
  function savedQs(rows, book) {
    return Quiz.fromDb(rows).map(function (q) { q.topic = (book && book.topic) || ''; return q; });
  }
  function allParts() {
    return Store.listBooks().then(function (books) {
      return Promise.all(books.map(function (b) {
        return Promise.all([bookLocalQuestions(b), Store.listQuestions(b.id)]).then(function (r) { return { b: b, local: r[0], ai: savedQs(r[1], b) }; });
      }));
    });
  }
  function startQuiz(o) {
    if (!o.questions.length) return toast('There are not enough questions yet.');
    S.quiz = { mode: o.mode, title: o.title, questions: o.questions, i: 0, answers: [], startedAt: Date.now() };
    location.hash = '#/quiz/run';
  }

  /* ---------- quiz hub ---------- */
  function quizHubScreen() {
    var ok = guard();
    return Promise.all([allParts(), Store.missed(), Store.history()]).then(function (r) {
      if (!ok()) return;
      var parts = r[0], missed = r[1], hist = r[2], per = ls.get('mockN', 20);
      var pool = function (name) { return parts.filter(function (x) { return x.b.subject === name; }).reduce(function (a, x) { return a.concat(x.local, x.ai); }, []); };
      var subj = cfg.SUBJECTS.map(function (s) { return { s: s, n: pool(s.name).length }; });
      var ready = subj.filter(function (x) { return x.n >= 3; }).length;
      var seen = {}, untagged = 0;
      parts.forEach(function (x) {
        if (TOS.get(x.b.topic)) { if (x.local.length + x.ai.length) seen[x.b.topic] = 1; } else if (TOS.forSubject(x.b.subject).length) untagged++;
      });
      var topicsWith = Object.keys(seen).length;
      view(topbar({ title: 'Quiz', sub: 'Board-style multiple choice' }) + '<div class="pad stack">' +
        '<section class="card stack"><h2 class="h2">Mock board exam</h2>' +
        '<p class="small muted">One block per subject, scored with the PRC subject weights. Inside each subject, questions follow the PRC topic weights for the books you tagged. Passing: an average of ' + cfg.PASS_AVERAGE + ' with no subject below ' + cfg.PASS_MIN_SUBJECT + '.</p>' +
        '<div class="seg three" role="group" aria-label="Questions per subject">' + [10, 20, 30].map(function (n) { return '<button type="button" data-act="mock-n" data-n="' + n + '" aria-pressed="' + (n === per) + '">' + n + ' each</button>'; }).join('') + '</div>' +
        '<ul class="subj-list">' + subj.map(function (x) {
          return '<li><span class="grow"><b>' + esc(x.s.short) + '</b> <span class="muted small">' + esc(x.s.name) + ' · ' + x.s.weight + '%</span></span><span class="chip ' + (x.n >= 3 ? 'ok' : '') + '">' + (x.n >= 3 ? x.n + ' questions' : 'No book yet') + '</span></li>';
        }).join('') + '</ul>' +
        (ready && ready < subj.length ? '<p class="small muted">Subjects without a book are left out, so the average covers ' + ready + ' of ' + subj.length + '.</p>' : '') +
        '<button class="btn primary block" data-act="mock-start"' + (ready ? '' : ' disabled') + '>Start mock exam</button></section>' +
        '<section class="card stack"><h2 class="h2">Practice by PRC topic</h2>' +
        '<a class="row-btn" href="#/tos"><span class="grow"><b>Topic coverage map</b><small>' + topicsWith + ' of ' + TOS.topics.length + ' topics have questions' + (untagged ? ' · ' + plural(untagged, 'book') + ' not tagged yet' : '') + '</small></span>' + I.chev + '</a></section>' +
        '<section class="card stack"><h2 class="h2">Practice by subject</h2>' + subj.map(function (x) {
          return '<button class="row-btn" data-act="practice-subject" data-name="' + esc(x.s.name) + '"' + (x.n < 3 ? ' disabled' : '') + '><span class="grow"><b>' + esc(x.s.name) + '</b><small>' + (x.n >= 3 ? x.n + ' questions ready' : 'Scan a book tagged with this subject') + '</small></span>' + I.chev + '</button>';
        }).join('') + '</section>' +
        (parts.length ? '<section class="card stack"><h2 class="h2">Practice by book</h2>' + parts.map(function (x) {
          var n = x.local.length + x.ai.length;
          return '<a class="row-btn" href="#/book/' + esc(x.b.id) + '/quiz"><span class="grow"><b>' + esc(x.b.title) + '</b><small>' + plural(n, 'question') + (x.ai.length ? ' · ' + x.ai.length + ' from AI' : '') + '</small></span>' + I.chev + '</a>';
        }).join('') + '</section>' : '') +
        '<section class="card stack"><h2 class="h2">Missed questions</h2><button class="row-btn" data-act="practice-missed"' + (missed.length ? '' : ' disabled') + '><span class="grow"><b>Review what you got wrong</b><small>' + (missed.length ? plural(missed.length, 'question') + ' waiting' : 'Nothing missed yet') + '</small></span>' + I.chev + '</button></section>' +
        (hist.length ? '<section class="card stack"><h2 class="h2">Recent results</h2>' + hist.slice(0, 5).map(function (h) {
          return '<div class="hist"><span class="grow"><b>' + esc(h.title) + '</b><small>' + fmtDate(h.at) + '</small></span><span class="chip ' + (h.pct >= cfg.PASS_AVERAGE ? 'ok' : '') + '">' + h.correct + '/' + h.total + ' · ' + h.pct + '%</span></div>';
        }).join('') + '</section>' : '') +
        '</div>' + tabs('quiz'));
    });
  }
  A['mock-n'] = function (el) { ls.set('mockN', +el.dataset.n); keepScroll = true; route(); };
  A['mock-start'] = function () {
    var per = ls.get('mockN', 20);
    allParts().then(function (parts) {
      var qs = [];
      cfg.SUBJECTS.forEach(function (s) {
        var p = parts.filter(function (x) { return x.b.subject === s.name; }).reduce(function (a, x) { return a.concat(x.local, x.ai); }, []);
        if (p.length >= 3) qs = qs.concat(TOS.pickWeighted(p, per));
      });
      startQuiz({ mode: 'mock', title: 'Mock board exam', questions: qs });
    });
  };
  A['practice-subject'] = function (el) {
    var name = el.dataset.name;
    allParts().then(function (parts) {
      var p = parts.filter(function (x) { return x.b.subject === name; }).reduce(function (a, x) { return a.concat(x.local, x.ai); }, []);
      startQuiz({ mode: 'subject', title: subjectShort(name) + ' practice', questions: Quiz.pick(p, 15) });
    });
  };
  A['practice-missed'] = function () {
    Store.missed().then(function (m) { startQuiz({ mode: 'missed', title: 'Missed questions', questions: Quiz.pick(m, 15) }); });
  };

  /* ---------- PRC topic practice + coverage map ---------- */
  function topicQuestions(parts, id) {
    return parts.filter(function (x) { return x.b.topic === id; }).reduce(function (a, x) { return a.concat(x.local, x.ai); }, []);
  }
  function tosScreen() {
    var ok = guard();
    return Promise.all([allParts(), Store.topicStats()]).then(function (r) {
      if (!ok()) return;
      var parts = r[0], stats = r[1], covered = 0, untagged = [];
      parts.forEach(function (x) { if (!TOS.get(x.b.topic) && TOS.forSubject(x.b.subject).length) untagged.push(x.b); });
      var cards = TOS.subjects.map(function (sj) {
        var rows = sj.topics.map(function (tp) {
          var n = topicQuestions(parts, tp.id).length, st = stats[tp.id], acc = st && st.n ? Math.round(st.c / st.n * 100) : null;
          if (n) covered++;
          var line = n ? plural(n, 'question') : 'No notes yet';
          if (acc != null) line += ' · ' + st.n + ' answered';
          else if (n) line += ' · not tried yet';
          var chip = acc == null ? '' : '<span class="chip ' + (acc >= cfg.PASS_AVERAGE ? 'ok' : acc >= cfg.PASS_MIN_SUBJECT ? 'warn' : 'bad') + '">' + acc + '%</span> ';
          var act = n >= 3
            ? '<button class="btn small primary" data-act="practice-topic" data-id="' + tp.id + '">Practice</button>'
            : '<button class="btn small" data-act="topic-add" data-id="' + tp.id + '">Add notes</button>';
          return '<li class="topic-row"><span class="grow"><b>' + esc(tp.name) + '</b><small>' + chip + tp.weight + '% of the exam · ' + esc(line) + '</small></span>' + act + '</li>';
        }).join('');
        return '<section class="card stack"><h2 class="h2">' + esc(sj.name) + '</h2><ul class="subj-list topics">' + rows + '</ul></section>';
      }).join('');
      view(topbar({ back: '#/quiz', title: 'PRC topic coverage', sub: 'Follows the PRC Table of Specifications' }) + '<div class="pad stack">' +
        '<section class="card stack"><div class="big small-big">' + covered + ' of ' + TOS.topics.length + '</div><div class="muted">topics have questions from your notes</div>' +
        '<div class="bar" aria-hidden="true"><i style="width:' + (covered / TOS.topics.length * 100) + '%"></i></div>' +
        '<p class="small muted">A topic needs 3 questions before you can practice it. The score is your running answer rate on that topic, kept on this phone. Topics and weights: ' + esc(TOS.version) + '.</p>' +
        (untagged.length ? '<div class="note info">' + I.book + '<span>' + plural(untagged.length, 'book') + ' (' + esc(untagged.slice(0, 2).map(function (b) { return b.title; }).join(', ')) + (untagged.length > 2 ? '…' : '') + ') not tagged with a topic yet, so ' + (untagged.length === 1 ? 'its questions are' : 'their questions are') + ' left out here. Open the book, tap the three dots, then Change PRC exam topic.</span></div>' : '') + '</section>' +
        cards + '</div>' + tabs('quiz'));
    });
  }
  A['practice-topic'] = function (el) {
    var id = el.dataset.id, tp = TOS.get(id);
    allParts().then(function (parts) {
      startQuiz({ mode: 'topic', title: tp ? tp.short : 'Topic practice', questions: Quiz.pick(topicQuestions(parts, id), 15) });
    });
  };
  A['topic-add'] = function (el) {
    var tp = TOS.get(el.dataset.id);
    if (!tp) return;
    S.newPrefill = { subject: tp.subject, topic: tp.id, title: tp.short + ' notes' };
    location.hash = '#/new';
  };

  /* ---------- book quiz (AI + notes questions) ---------- */
  function bookQuizScreen(id) {
    var ok = guard();
    return Promise.all([Store.getBook(id), bookLocalQuestionsById(id), Store.listQuestions(id)]).then(function (r) {
      if (!ok()) return;
      var book = r[0], local = r[1], ai = Quiz.fromDb(r[2]);
      if (!book) { location.hash = '#/'; return; }
      view(topbar({ back: '#/', title: book.title, sub: book.subject }) + bookTabs(id, 'quiz') + '<div class="pad stack">' +
        '<section class="card stack"><h2 class="h2">Practice this book</h2>' +
        '<p class="small muted">' + plural(local.length, 'question') + ' made from your notes (offline-ready) and ' + plural(ai.length, 'saved AI question') + '.</p>' +
        '<button class="btn primary block" data-act="practice-book" data-id="' + esc(id) + '"' + (local.length + ai.length ? '' : ' disabled') + '>Start 10 questions</button>' +
        (ai.length ? '<button class="btn block" data-act="practice-ai" data-id="' + esc(id) + '">Only AI questions</button>' : '') + '</section>' +
        '<section class="card stack"><h2 class="h2">Make AI questions</h2>' +
        '<p class="small muted">Claude writes board-style questions from this book\'s text and saves them so they work offline later. Needs internet and the optional setup in the README.</p>' +
        '<button class="btn block" data-act="ai-gen" data-id="' + esc(id) + '">' + I.refresh + ' Make 10 AI questions</button></section>' +
        '<p class="small muted">Questions made from your notes are quick and rough. AI questions are usually better worded.</p></div>');
    });
  }
  function bookLocalQuestionsById(id) { return Store.getBook(id).then(function (b) { return b ? bookLocalQuestions(b) : []; }); }
  A['practice-book'] = function (el) {
    var id = el.dataset.id;
    Promise.all([Store.getBook(id), bookLocalQuestionsById(id), Store.listQuestions(id)]).then(function (r) {
      startQuiz({ mode: 'book', title: r[0].title, questions: Quiz.pick(r[1].concat(savedQs(r[2], r[0])), 10) });
    });
  };
  A['practice-ai'] = function (el) {
    Promise.all([Store.getBook(el.dataset.id), Store.listQuestions(el.dataset.id)]).then(function (r) { startQuiz({ mode: 'book', title: 'AI questions', questions: Quiz.pick(savedQs(r[1], r[0]), 10) }); });
  };
  A['ai-gen'] = function (el) {
    if (!Store.online()) return toast('Connect to the internet to make AI questions.');
    el.disabled = true; el.textContent = 'Writing questions…';
    Store.getBook(el.dataset.id).then(function (b) { return Store.generateAI(el.dataset.id, 10, b && b.topic); }).then(function (n) { toast(n + ' new AI questions saved.'); }).catch(function (e) {
      var m = e && e.message || 'AI request failed.';
      toast(/not found|404|Failed to send|relay|fetch/i.test(m) ? 'AI questions are not set up yet. See step 5 in the README.' : m);
    }).then(function () { keepScroll = true; route(); });
  };

  /* ---------- quiz run + result ---------- */
  function quizRunScreen() {
    var q = S.quiz;
    if (!q) { location.replace('#/quiz'); return; }
    var cur = q.questions[q.i], n = q.questions.length, picked = q.answers[q.i], answered = picked != null;
    var right = answered && picked === cur.answer_index, last = q.i === n - 1;
    view(topbar({ left: '<button class="icon-btn" data-act="quiz-exit" aria-label="Leave quiz">' + I.x + '</button>', title: q.title, sub: 'Question ' + (q.i + 1) + ' of ' + n }) +
      '<div class="pad stack"><div class="bar"><i style="width:' + ((q.i + (answered ? 1 : 0)) / n * 100) + '%"></i></div>' +
      '<div class="chips">' + (subjectShort(cur.subject) ? '<span class="chip info">' + esc(subjectShort(cur.subject)) + '</span>' : '') + '<span class="chip">' + (cur.source === 'ai' ? 'AI question' : 'From your notes') + '</span></div>' +
      '<section class="card q"><div class="eyebrow">Question ' + (q.i + 1) + '</div><h2 class="qtext">' + esc(cur.question) + '</h2></section>' +
      '<div class="choices" role="group" aria-label="Answer choices">' + cur.choices.map(function (c, j) {
        var cls = '', tag = '';
        if (answered && j === cur.answer_index) { cls = ' right'; tag = '<span class="tag">' + I.check + ' Correct</span>'; }
        else if (answered && j === picked) { cls = ' wrong'; tag = '<span class="tag">' + I.xs + ' Your answer</span>'; }
        return '<button class="choice' + cls + '" data-act="answer" data-j="' + j + '"' + (answered ? ' disabled' : '') + '><span class="ltr">' + 'ABCD'[j] + '</span><span class="ct">' + esc(c) + '</span>' + tag + '</button>';
      }).join('') + '</div>' +
      (answered ? '<section class="card why" id="why"><b>' + (right ? 'Correct' : 'Not quite') + '</b><p>' + esc(cur.explanation || 'No explanation saved for this question.') + '</p>' +
        (cur.page_no && cur.book_id ? '<a href="#/read/' + esc(cur.book_id) + '/' + cur.page_no + '">Review page ' + cur.page_no + ' in your book ' + I.chev + '</a>' : '') + '</section>' +
        '<button class="btn primary block" data-act="quiz-next">' + (last ? 'See results' : 'Next question') + '</button>' : '') + '</div>', 'quiz-screen');
    if (answered) { var w = $('#why'); if (w && w.scrollIntoView) w.scrollIntoView({ block: 'nearest' }); }
  }
  A.answer = function (el) {
    var q = S.quiz;
    if (!q || q.answers[q.i] != null) return;
    q.answers[q.i] = +el.dataset.j;
    keepScroll = true;
    quizRunScreen();
  };
  A['quiz-exit'] = function () {
    if (!S.quiz || S.quiz.answers.length === 0 || confirm('Leave this quiz? Your answers so far will not be saved.')) { S.quiz = null; location.hash = '#/quiz'; }
  };
  A['quiz-next'] = function () {
    var q = S.quiz;
    if (!q) return;
    if (q.i < q.questions.length - 1) { q.i++; quizRunScreen(); return; }
    finishQuiz();
  };
  function finishQuiz() {
    var q = S.quiz, total = q.questions.length, correct = 0, by = {}, wrong = [], right = [];
    q.questions.forEach(function (x, i) {
      var ok = q.answers[i] === x.answer_index;
      if (ok) { correct++; right.push(x.id); } else wrong.push(x);
      var k = x.subject || 'Other';
      by[k] = by[k] || { subject: k, correct: 0, total: 0 };
      by[k].total++; if (ok) by[k].correct++;
    });
    var pct = Math.round(correct / total * 1000) / 10;
    var res = { mode: q.mode, title: q.title, total: total, correct: correct, pct: pct, wrong: wrong, by: Object.keys(by).map(function (k) { return by[k]; }) };
    if (q.mode === 'mock') res.mock = Quiz.mockResult(res.by, cfg);
    S.result = res; S.quiz = null;
    Store.addResult({ at: Date.now(), title: q.title, correct: correct, total: total, pct: pct, mode: q.mode });
    Store.addTopicStats(q.questions.map(function (x, i) { return { topic: x.topic, ok: q.answers[i] === x.answer_index }; }));
    Store.missed().then(function (m) {
      var keep = m.filter(function (x) { return right.indexOf(x.id) < 0 && !wrong.some(function (w) { return w.id === x.id; }); });
      return Store.setMissed(wrong.concat(keep));
    }).then(function () { location.hash = '#/quiz/result'; });
  }
  function quizResultScreen() {
    var r = S.result;
    if (!r) { location.replace('#/quiz'); return; }
    var mock = r.mock, body = '';
    if (mock) {
      body = '<section class="card stack"><div class="verdict ' + (mock.passed ? 'ok' : 'bad') + '"><b>' + (mock.passed ? 'Above the passing mark' : 'Below the passing mark') + '</b><span>Weighted average ' + mock.average + '</span></div>' +
        '<p class="small muted">PRC rule: average of ' + cfg.PASS_AVERAGE + ' with no subject below ' + cfg.PASS_MIN_SUBJECT + '.' + (mock.partial ? ' This mock covered ' + mock.covered + ' of ' + cfg.SUBJECTS.length + ' subjects.' : '') + '</p>' +
        '<ul class="subj-list">' + mock.subjects.map(function (s) {
          if (!s.total) return '<li><span class="grow"><b>' + esc(s.short) + '</b> <span class="muted small">' + s.weight + '%</span></span><span class="muted small">Not included</span></li>';
          var low = s.pct < cfg.PASS_MIN_SUBJECT;
          return '<li><span class="grow"><b>' + esc(s.short) + '</b> <span class="muted small">' + s.weight + '% · ' + s.correct + '/' + s.total + '</span></span><span class="chip ' + (low ? 'bad' : 'ok') + '">' + (low ? I.xs : I.check) + ' ' + s.pct + '%' + (low ? ' · below ' + cfg.PASS_MIN_SUBJECT : '') + '</span></li>';
        }).join('') + '</ul></section>';
    }
    view(topbar({ title: 'Results', sub: r.title }) + '<div class="pad stack"><section class="card center-text"><div class="big">' + r.pct + '%</div><div class="muted">' + r.correct + ' of ' + r.total + ' correct</div></section>' + body +
      '<p class="small muted">These questions come from your own notes, so treat the score as a study guide, not a prediction of your real rating.</p>' +
      (r.wrong.length ? '<button class="btn block primary" data-act="retry-wrong">Practice the ' + r.wrong.length + ' you missed</button>' : '<div class="note ok">' + I.check + '<span>No mistakes. Nice work.</span></div>') +
      '<a class="btn block" href="#/quiz">Back to quizzes</a></div>', 'result-screen');
  }
  A['retry-wrong'] = function () {
    if (!S.result) return;
    startQuiz({ mode: 'missed', title: 'Missed questions', questions: Quiz.shuffle(S.result.wrong) });
  };

  /* ---------- settings ---------- */
  function settingsScreen() {
    var ok = guard();
    return Promise.all([Store.offlineStats()]).then(function (r) {
      if (!ok()) return;
      var off = r[0], mb = Math.round(off.bytes / 1048576);
      view(topbar({ title: 'Settings' }) + '<div class="pad stack">' +
        '<section class="card stack"><h2 class="h2">Appearance</h2><div class="seg" role="group" aria-label="Theme">' +
          [['auto', 'Auto'], ['light', 'Light'], ['dark', 'Dark']].map(function (t) { return '<button data-act="theme" data-mode="' + t[0] + '" aria-pressed="' + (themeMode() === t[0]) + '">' + t[1] + '</button>'; }).join('') +
        '</div><p class="small muted">Auto follows your phone\'s light or dark setting.</p></section>' +
        '<section class="card stack"><h2 class="h2">Account</h2><p class="small muted">Signed in as <b>' + esc(S.user.email || '') + '</b>' + (S.user.offline ? ' (offline)' : '') + '</p>' +
        '<button class="btn block" data-act="sync-now">' + I.refresh + ' Sync now</button><button class="btn block danger" data-act="sign-out">Sign out</button></section>' +
        '<section class="card stack"><h2 class="h2">Offline</h2><p class="small muted">Text and questions: saved automatically' + (off.lastSync ? ' (last synced ' + new Date(off.lastSync).toLocaleString() + ')' : '') + '.<br>Photos saved on this phone: ' + off.saved + ' of ' + off.pages + (off.saved ? ' (' + Math.max(1, mb) + ' MB)' : '') + '.</p>' +
        '<button class="btn block primary" data-act="off-save">' + I.down + ' Save all photos for offline</button>' +
        (off.saved ? '<button class="btn block" data-act="off-clear">Remove photos from this phone</button>' : '') + '</section>' +
        '<section class="card stack"><h2 class="h2">Install</h2>' + (S.installEvt ? '<button class="btn block" data-act="install">Install on this phone</button>' : '<p class="small muted">In your browser menu choose "Add to Home screen" to open the reviewer like an app.</p>') + '</section>' +
        '<section class="card stack"><h2 class="h2">Exam subjects</h2><ul class="subj-list">' + cfg.SUBJECTS.map(function (s) { return '<li><span class="grow"><b>' + esc(s.short) + '</b> <span class="muted small">' + esc(s.name) + '</span></span><span class="chip">' + s.weight + '%</span></li>'; }).join('') + '</ul>' +
        '<p class="small muted">Passing: average ' + cfg.PASS_AVERAGE + ', no subject below ' + cfg.PASS_MIN_SUBJECT + '. Change these in config.js if PRC updates them.</p>' +
        '<p class="small muted">Topic list: ' + esc(TOS.version) + '. If PRC publishes a new TOS, update tos.js.</p></section>' +
        '<p class="small muted center-text">Criminology Reviewer v' + esc(cfg.APP_VERSION) + '</p></div>' + tabs('settings'));
    });
  }
  A.theme = function (el) {
    var mode = el.dataset.mode;
    ls.set('theme', mode);
    applyTheme(mode);
    Array.prototype.forEach.call(document.querySelectorAll('[data-act="theme"]'), function (b) { b.setAttribute('aria-pressed', b === el ? 'true' : 'false'); });
  };
  A['sync-now'] = function (el) {
    if (!Store.online()) return toast('You are offline.');
    el.disabled = true;
    Store.syncAll().then(function (okk) { toast(okk ? 'Everything is up to date.' : 'Could not sync. Try again.'); keepScroll = true; route(); });
  };
  A['sign-out'] = function () {
    if (!confirm('Sign out? Offline copies of your books on this phone will be removed. Your cloud library stays safe.')) return;
    Store.signOut().then(function () { S.user = null; location.hash = '#/'; route(); });
  };
  A['off-clear'] = function () {
    Store.clearOfflinePhotos().then(function () { toast('Photos removed from this phone.'); keepScroll = true; route(); });
  };
  A.install = function () {
    if (!S.installEvt) return;
    S.installEvt.prompt();
    S.installEvt.userChoice.then(function () { S.installEvt = null; keepScroll = true; route(); });
  };
  window.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); S.installEvt = e; });

  /* ---------- live refresh + network ---------- */
  var liveT;
  Store.on('change', function () {
    clearTimeout(liveT);
    liveT = setTimeout(function () {
      var ae = document.activeElement;
      if (['library', 'book'].indexOf(current.name) < 0 || sheetEl || (ae && /^(INPUT|TEXTAREA)$/.test(ae.tagName))) return;
      keepScroll = true; route();
    }, 450);
  });
  function onNet() {
    var net = $('#net');
    if (net) net.hidden = Store.online();
    if (Store.online() && S.user) Store.syncAll();
  }

  /* ---------- start ---------- */
  function boot() {
    if ('serviceWorker' in navigator && (location.protocol === 'https:' || /^(localhost|127\.0\.0\.1)$/.test(location.hostname))) {
      navigator.serviceWorker.register('sw.js').catch(function () {});
    }
    window.addEventListener('hashchange', route);
    window.addEventListener('online', onNet);
    window.addEventListener('offline', onNet);
    Scanner.onChange(updateQBar);
    onNet();
    if (!Store.configured || !Store.sbReady) { route(); return; }
    Store.currentUser().then(function (u) {
      S.user = u;
      if (u && Store.online()) {
        return Store.listBooks().then(function (b) {
          var p = Store.syncAll();
          if (!b.length) { $app.innerHTML = '<div class="loading">Loading your library…</div>'; return p; }
        });
      }
    }).then(route, route);
  }
  boot();
})();
