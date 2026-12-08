/* quiz.js: builds board-style multiple-choice questions from your own notes (works offline),
   normalises saved AI questions, and scores practice and mock exams. */
(function (root) {
  'use strict';
  var Quiz = {};

  /* ---------- small helpers ---------- */
  function shuffle(a) {
    a = a.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }
  Quiz.shuffle = shuffle;
  Quiz.pick = function (arr, n) { return shuffle(arr).slice(0, n); };
  function hash(s) {
    var h = 5381;
    for (var i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
    return (h >>> 0).toString(36);
  }
  var wc = function (s) { return s.split(/\s+/).filter(Boolean).length; };
  var low = function (s) { return s.toLowerCase(); };

  /* ---------- sentence splitting (keeps R.A., Sec., No. etc. together) ---------- */
  var ABBR = ['R.A.', 'Sec.', 'Secs.', 'Art.', 'Arts.', 'No.', 'Nos.', 'vs.', 'Dr.', 'Mr.', 'Mrs.', 'Ms.', 'Atty.',
    'P.D.', 'B.P.', 'E.O.', 'Inc.', 'e.g.', 'i.e.', 'etc.', 'Jr.', 'Sr.', 'Gen.', 'Col.', 'Maj.', 'Capt.', 'Lt.',
    'Sgt.', 'Supt.', 'Insp.', 'Hon.', 'Rep.', 'Pres.', 'St.', 'Fr.', 'Vol.', 'Ch.', 'Par.', 'Sub.', 'cf.', 'viz.'];
  function protect(t) { ABBR.forEach(function (a) { t = t.split(a).join(a.replace(/\./g, '․')); }); return t; }
  function restore(t) { return t.replace(/․/g, '.'); }
  function sentences(text) {
    var out = [];
    String(text || '').split(/\n{2,}|\n(?=\s*(?:[-•*]|\(?[A-Za-z0-9]{1,3}[.)])\s)/).forEach(function (block) {
      var t = protect(block.replace(/\s+/g, ' ').trim());
      var parts = t.match(/[^.!?]+(?:[.!?]+["')\]]?|$)/g) || [];
      parts.forEach(function (s) {
        s = restore(s).trim();
        if (s.length >= 35 && s.length <= 260 && /[a-z]{3}/.test(s)) out.push(s);
      });
    });
    return out;
  }
  Quiz._sentences = sentences;

  /* ---------- candidate answers inside a sentence ---------- */
  var STOP = /^(The|This|That|These|Those|It|Its|They|Their|There|He|She|We|You|In|On|At|As|An|A|And|Or|But|If|When|While|Where|Which|Who|What|Whoever|For|By|With|From|To|Of|Under|Upon|Such|Any|All|Each|Every|Some|No|Not|Also|Thus|Hence|However|Section|Article|Rule|Chapter|Book|Philippines|Philippine)$/;
  var UNITS = '(hours?|days?|months?|years?|weeks?|minutes?|pesos?|percent|%|meters?|feet|inches|grams?|kilograms?|centimeters?|millimeters?|members?|persons?|officers?|years old|working days|calendar days)';

  function findCandidates(s) {
    var c = [], m, re;
    // terms introduced by "known as / called / termed"
    re = /(?:known as|called|termed|referred to as|otherwise known as)\s+(?:the\s+)?["“]?([A-Za-z][A-Za-z\-' ]{2,40}?)["”]?(?=[,.;:)]|\s+(?:which|that|when|where|is|are|and|or)\b|$)/g;
    while ((m = re.exec(s))) c.push({ text: m[1].trim(), kind: 'term', q: 5 });
    // Republic Act numbers
    re = /\b(?:Republic Act|R\.A\.|RA)\s*(?:No\.?\s*)?(\d{3,5})\b/g;
    while ((m = re.exec(s))) c.push({ text: m[1], kind: 'ra', q: 4, prefix: true });
    // numbers with a unit
    re = new RegExp('\\b(\\d{1,3}(?:,\\d{3})+|\\d+(?:\\.\\d+)?)\\s+' + UNITS + '\\b', 'gi');
    while ((m = re.exec(s))) c.push({ text: m[1] + ' ' + m[2], kind: 'num:' + low(m[2]).replace(/s$/, ''), q: 4, num: m[1], unit: m[2] });
    // years
    re = /\b(1[5-9]\d\d|20\d\d)\b/g;
    while ((m = re.exec(s))) c.push({ text: m[1], kind: 'year', q: 3 });
    // runs of capitalised words (allowing "of/the/and/for" inside)
    re = /\b([A-Z][a-z]{2,}(?:\s+(?:of the|of|the|and|for|on|de|del)\s+[A-Z][a-z]{2,}|\s+[A-Z][a-z]{2,}){0,5})\b/g;
    while ((m = re.exec(s))) {
      var t = m[1], first = m.index === 0;
      var parts = t.split(/\s+/);
      if (STOP.test(parts[0])) { parts.shift(); t = parts.join(' '); if (!t) continue; }
      if (first && parts.length === 1) continue;
      if (STOP.test(t) || t.length < 4 || t.length > 45) continue;
      c.push({ text: t, kind: 'cap', q: parts.length > 1 ? 2.5 : 2 });
    }
    return c.filter(function (x) { return s.split(x.text).length === 2; });   // answer appears exactly once
  }

  /* ---------- definition questions:  "X is/refers to/means Y." ---------- */
  var DEF_RE = /^(?:The\s+|An?\s+)?([A-Z][A-Za-z0-9'\-\/ ]{2,50}?)\s+(is defined as|are defined as|is known as|refers to|refer to|means|is|are)\s+(.{25,230}?)[.;:]?$/;
  var BAD_TERM = /^(This|That|These|Those|It|Its|They|There|He|She|We|You|Which|What|When|Where|Who|Whoever|Any|Each|Every|Such|If|Section|Article|Rule|One|Another)\b/;
  function definitionOf(s) {
    var m = DEF_RE.exec(s);
    if (!m) return null;
    var term = m[1].trim(), verb = m[2], def = m[3].trim();
    if (BAD_TERM.test(term) || wc(term) > 6 || /\b(which|that|who|when|where|while|because|although)\b/i.test(term)) return null;
    if (low(def).indexOf(low(term)) >= 0) return null;
    if (wc(def) < 5) return null;
    return { term: term, verb: verb, def: def };
  }

  /* ---------- distractor choosing ---------- */
  function sameKindPool(pool, cand) {
    var seen = {}, out = [];
    pool.forEach(function (p) {
      var k = low(p.text);
      if (k === low(cand.text) || seen[k]) return;
      if (p.kind !== cand.kind) return;
      if (low(p.text).indexOf(low(cand.text)) >= 0 || low(cand.text).indexOf(low(p.text)) >= 0) return;
      seen[k] = 1; out.push(p.text);
    });
    return out;
  }
  function nearNumbers(cand) {
    var raw = String(cand.num || cand.text).replace(/,/g, ''), n = parseFloat(raw);
    if (!isFinite(n) || n <= 0) return [];
    var vs = n >= 10 ? [n * 2, Math.round(n / 2), n + 10, n + 5, n - 5, n * 3] : [n + 1, n + 2, n * 2, n + 3, n + 5, Math.max(1, n - 1)];
    var seen = {}, out = [];
    vs.forEach(function (v) {
      if (v <= 0 || v === n) return;
      v = Math.round(v * 100) / 100;
      var txt = (Math.abs(n) >= 1000 ? v.toLocaleString('en-US') : String(v)) + (cand.unit ? ' ' + cand.unit : '');
      if (!seen[txt] && txt !== cand.text) { seen[txt] = 1; out.push(txt); }
    });
    return out;
  }
  function closestByLength(list, target) {
    return list.slice().sort(function (a, b) { return Math.abs(wc(a) - wc(target)) - Math.abs(wc(b) - wc(target)); });
  }

  function build(base, answer, distractors) {
    var choices = shuffle([answer].concat(distractors.slice(0, 3)));
    base.choices = choices;
    base.answer_index = choices.indexOf(answer);
    return base;
  }

  /* ---------- main generator ---------- */
  Quiz.fromPages = function (pages, meta) {
    meta = meta || {};
    var items = [];   // {sentence, page_no}
    pages.forEach(function (p) {
      sentences(p.text).forEach(function (s) { items.push({ s: s, page_no: p.page_no }); });
    });
    var defs = [], candsBySentence = [], pool = [];
    items.forEach(function (it, idx) {
      var d = definitionOf(it.s);
      if (d) defs.push({ idx: idx, d: d });
      var cs = findCandidates(it.s);
      candsBySentence[idx] = cs;
      cs.forEach(function (c) { pool.push(c); });
    });
    defs.forEach(function (x) { pool.push({ text: x.d.term, kind: 'cap' }); });

    var qs = [], used = {};
    function add(q) {
      if (used[q.id]) return;
      used[q.id] = 1;
      q.subject = meta.subject || 'Other';
      q.book_id = meta.bookId || null;
      q.source = 'notes';
      qs.push(q);
    }

    // 1) definition questions (answer = the term)
    var termPool = defs.map(function (x) { return x.d.term; });
    defs.forEach(function (x) {
      var others = termPool.filter(function (t) { return low(t) !== low(x.d.term) && low(t).indexOf(low(x.d.term)) < 0 && low(x.d.term).indexOf(low(t)) < 0; });
      others = Array.from(new Set(others));
      if (others.length < 3) return;
      var dis = closestByLength(shuffle(others).slice(0, 14), x.d.term).slice(0, 3);
      var it = items[x.idx];
      var stem = 'Which of the following ' + x.d.verb + ' ' + x.d.def.replace(/[.;:]+$/, '') + '?';
      var q = build({
        id: 'L' + hash(stem + x.d.term),
        question: stem,
        explanation: 'From your notes (page ' + it.page_no + '): “' + it.s + '”',
        page_no: it.page_no
      }, x.d.term, dis);
      add(q);
    });

    // 2) fill-in-the-blank questions
    items.forEach(function (it, idx) {
      var cs = candsBySentence[idx];
      if (!cs.length) return;
      if (definitionOf(it.s) && used['L' + hash('x')] === undefined && defs.some(function (d) { return d.idx === idx; })) {
        // sentences already used for a definition question get a second chance only if very rich
        if (cs.length < 2) return;
      }
      var best = cs.slice().sort(function (a, b) { return b.q - a.q; })[0];
      var answer = best.text;
      var blank = it.s.replace(best.text, '_______');
      var sLow = low(it.s);
      // a distractor that already appears in the sentence would give the answer away or confuse
      var fresh = function (e) { return sLow.indexOf(low(e)) < 0; };
      var dis = closestByLength(shuffle(sameKindPool(pool, best).filter(fresh)).slice(0, 14), answer).slice(0, 3);
      if (dis.length < 3 && /^num:|^year$/.test(best.kind)) {
        var extra = best.kind === 'year' ? [String(+best.text + 1), String(+best.text - 1), String(+best.text + 5), String(+best.text - 10)] : nearNumbers(best);
        extra.forEach(function (e) { if (dis.length < 3 && dis.indexOf(e) < 0 && e !== answer && fresh(e)) dis.push(e); });
      }
      if (best.kind === 'ra' && dis.length < 3) {
        [String(+best.text + 11), String(+best.text - 7), String(+best.text + 100)].forEach(function (e) { if (dis.length < 3 && dis.indexOf(e) < 0 && fresh(e)) dis.push(e); });
      }
      if (dis.length < 3) return;
      var stem = 'Complete the statement: ' + blank;
      var q = build({
        id: 'L' + hash(stem + answer),
        question: stem,
        explanation: 'From your notes (page ' + it.page_no + '): “' + it.s + '”',
        page_no: it.page_no
      }, answer, dis);
      add(q);
    });

    return shuffle(qs);
  };

  /* ---------- saved AI question rows -> same shape ---------- */
  Quiz.fromDb = function (rows) {
    return rows.filter(function (r) { return r && Array.isArray(r.choices) && r.choices.length === 4; }).map(function (r) {
      return {
        id: r.id, question: r.question, choices: r.choices, answer_index: r.answer_index,
        explanation: r.explanation || '', page_no: r.page_no, subject: r.subject || 'Other',
        book_id: r.book_id, source: r.source || 'ai'
      };
    });
  };

  /* ---------- pasted questions ----------
     Q: question text
     A) choice   B) choice   C) choice   D) choice
     Answer: B
     Why: optional explanation
     Separate questions with a blank line. */
  Quiz.parseImport = function (text) {
    var items = [], skipped = 0;
    String(text || '').replace(/\r/g, '').split(/\n\s*\n/).forEach(function (block) {
      block = block.trim();
      if (!block) return;
      var q = [], choices = {}, ans = null, why = '', mode = 'q', m;
      block.split('\n').forEach(function (raw) {
        var line = raw.trim();
        if (!line) return;
        if ((m = /^(?:answer|ans|correct)\s*[:=\-]\s*\(?([A-Da-d])\)?/i.exec(line))) { ans = m[1].toUpperCase(); mode = 'x'; return; }
        if ((m = /^(?:why|explanation|rationale|note)\s*[:=\-]\s*(.*)$/i.exec(line))) { why = m[1]; mode = 'w'; return; }
        if ((m = /^\(?([A-Da-d])[\).:]\s*(.+)$/.exec(line)) && mode !== 'w') { choices[m[1].toUpperCase()] = m[2].trim(); mode = 'c'; return; }
        if (mode === 'w') { why += ' ' + line; return; }
        if (mode === 'c') { return; }
        q.push(line.replace(/^(?:q(?:uestion)?\s*\d*\s*[:.)\-]\s*|\d+\s*[.)]\s*)/i, ''));
      });
      var question = q.join(' ').trim();
      var list = ['A', 'B', 'C', 'D'].map(function (k) { return choices[k]; });
      if (!question || list.some(function (c) { return !c; }) || !ans || new Set(list.map(function (c) { return c.toLowerCase(); })).size < 4) { skipped++; return; }
      items.push({ question: question, choices: list, answer_index: 'ABCD'.indexOf(ans), explanation: why.trim() });
    });
    return { items: items, skipped: skipped };
  };

  /* ---------- scoring ---------- */
  Quiz.mockResult = function (rows, cfg) {
    // rows: [{subject, correct, total}]
    var subs = [], wsum = 0, acc = 0, failed = [];
    cfg.SUBJECTS.forEach(function (s) {
      var r = rows.find(function (x) { return x.subject === s.name; });
      if (!r || !r.total) { subs.push({ name: s.name, short: s.short, weight: s.weight, total: 0, correct: 0, pct: null }); return; }
      var pct = Math.round(r.correct / r.total * 1000) / 10;
      subs.push({ name: s.name, short: s.short, weight: s.weight, total: r.total, correct: r.correct, pct: pct });
      wsum += s.weight; acc += pct * s.weight;
      if (pct < cfg.PASS_MIN_SUBJECT) failed.push(s.name);
    });
    var average = wsum ? Math.round(acc / wsum * 10) / 10 : 0;
    var covered = subs.filter(function (s) { return s.total; }).length;
    return {
      subjects: subs, average: average, failedSubjects: failed, covered: covered,
      partial: covered < cfg.SUBJECTS.length,
      passed: wsum > 0 && average >= cfg.PASS_AVERAGE && failed.length === 0
    };
  };

  root.Quiz = Quiz;
})(typeof window !== 'undefined' ? window : globalThis);
