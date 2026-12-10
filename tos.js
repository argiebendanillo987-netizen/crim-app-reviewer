/* tos.js: the PRC Table of Specifications for the Criminologist Licensure Examination.
   Topic names, items and weights follow the PRC Enhanced TOS (Jan 22, 2024), amended June 2025.
   Every subject has 100 items. "weight" is the topic's share of the WHOLE exam (in %),
   "items" is its share of its own subject (out of 100).
   "sub" is a plain-language list of focus areas used to aim practice and AI questions.
   It is a summary written for this app, so check the official PRC TOS for the exact wording.
   If PRC publishes a new TOS, edit this file only. */
(function (root) {
  'use strict';
  var T = {};
  T.version = 'PRC Enhanced TOS (Jan 22, 2024), amended June 2025';

  function t(id, name, short, weight, items, sub) {
    return { id: id, name: name, short: short, weight: weight, items: items, sub: sub };
  }

  T.subjects = [
    { short: 'CLJ', name: 'Criminal Law and Jurisprudence', topics: [
      t('CLJ-1', 'Introduction to the Criminal Justice System', 'Criminal Justice System', 1, 5,
        ['five pillars of the criminal justice system', 'role of each pillar and its agencies']),
      t('CLJ-2', 'Human Rights Education', 'Human Rights', 1, 5,
        ['human rights concepts and history', 'constitutional Bill of Rights', 'international human rights instruments', 'rights of vulnerable sectors']),
      t('CLJ-3', 'Criminal Law Book 1', 'Criminal Law Book 1', 4, 20,
        ['general provisions of the Revised Penal Code', 'felonies and stages of execution', 'circumstances affecting criminal liability', 'persons criminally liable', 'penalties and how they are applied', 'extinction of criminal liability', 'civil liability']),
      t('CLJ-4', 'Criminal Law Book 2', 'Criminal Law Book 2', 6, 30,
        ['crimes against persons', 'crimes against property', 'crimes against personal liberty and security', 'crimes against honor and chastity', 'other felonies', 'special penal laws']),
      t('CLJ-5', 'Criminal Evidence', 'Criminal Evidence', 3.6, 18,
        ['admissibility of evidence', 'object, documentary and testimonial evidence', 'burden of proof and quantum of evidence', 'hearsay and its exceptions', 'privileged communications', 'weight and sufficiency of evidence']),
      t('CLJ-6', 'Criminal Procedure and Court Testimony', 'Criminal Procedure', 4.4, 22,
        ['jurisdiction and prosecution of offenses', 'arrest, search and seizure', 'bail', 'preliminary investigation', 'arraignment, trial and judgment', 'court testimony and conduct of a witness'])
    ] },
    { short: 'LEA', name: 'Law Enforcement Administration', topics: [
      t('LEA-1', 'Law Enforcement Organization and Administration', 'LE Organization and Administration', 1.2, 8,
        ['principles of police organization', 'PNP structure and functions', 'police personnel administration', 'police planning, finance and logistics']),
      t('LEA-2', 'Comparative Models in Policing', 'Comparative Policing', 0.75, 5,
        ['policing models of other countries', 'international police cooperation', 'comparison with Philippine policing']),
      t('LEA-3', 'Introduction to Industrial Security Concepts', 'Industrial Security', 1.05, 7,
        ['physical security', 'personnel security', 'document and information security', 'security surveys and inspections', 'private security industry law']),
      t('LEA-4', 'Law Enforcement Operations and Planning with Crime Mapping', 'LE Operations and Crime Mapping', 4.5, 30,
        ['patrol operations', 'police operational procedures', 'police intelligence', 'operational planning', 'crime mapping and analysis']),
      t('LEA-5', 'Character Formation 1 (Nationalism and Patriotism)', 'Nationalism and Patriotism', 3, 20,
        ['nationalism and patriotism', 'Filipino values and culture', 'national history and symbols', 'civic duty and ethics of public service']),
      t('LEA-6', 'Character Formation 2 (Leadership, Decision Making and Management)', 'Leadership and Management', 4.5, 30,
        ['leadership theories and styles', 'decision making', 'management functions', 'discipline and ethical conduct of personnel'])
    ] },
    { short: 'CDI', name: 'Crime Detection and Investigation', topics: [
      t('CDI-1', 'Fundamentals of Criminal Investigation and Intelligence', 'Investigation and Intelligence', 3, 15,
        ['principles of criminal investigation', 'crime scene processing', 'tracing, surveillance and undercover work', 'informants and intelligence']),
      t('CDI-2', 'Specialized Crime Investigation 1 (with Legal Medicine)', 'Specialized Investigation 1', 2, 10,
        ['investigating crimes against persons and property', 'death investigation', 'legal medicine: wounds, asphyxia, postmortem changes', 'medico-legal findings in sexual offenses']),
      t('CDI-3', 'Specialized Crime Investigation 2 (Interview and Interrogation)', 'Interview and Interrogation', 2, 10,
        ['interview and interrogation techniques', 'rights of persons under custodial investigation', 'confessions and admissions']),
      t('CDI-4', 'Traffic Management and Accident Investigation', 'Traffic and Accidents', 3, 15,
        ['land transportation and traffic law', 'traffic engineering, education and enforcement', 'traffic accident investigation', 'traffic direction and control']),
      t('CDI-5', 'Fire Protection and Arson Investigation', 'Fire and Arson', 3, 15,
        ['fire science', 'fire prevention and suppression', 'fire code', 'arson law', 'fire investigation']),
      t('CDI-6', 'Vice and Drug Education and Control', 'Vice and Drugs', 3, 15,
        ['vices and their control', 'dangerous drugs law', 'drug abuse and dependence', 'chain of custody of seized drugs']),
      t('CDI-7', 'Technical Writing 1 and 2', 'Technical Writing', 2, 10,
        ['police and investigative reports', 'affidavits and legal forms', 'writing mechanics and style']),
      t('CDI-8', 'Introduction to Cybercrime and Environmental Laws', 'Cybercrime and Environmental Laws', 2, 10,
        ['Cybercrime Prevention Act', 'digital evidence', 'major environmental laws'])
    ] },
    { short: 'FS', name: 'Forensic Science', topics: [
      t('FS-1', 'Personal Identification Techniques', 'Personal Identification', 3, 20,
        ['fingerprints: ridge patterns and classification', 'dental, DNA and other identification methods', 'anthropometry and forensic anthropology']),
      t('FS-2', 'Forensic Photography', 'Forensic Photography', 3, 20,
        ['camera parts and exposure', 'crime scene and evidence photography', 'lighting', 'special photography']),
      t('FS-3', 'Forensic Chemistry and Toxicology', 'Forensic Chemistry', 1.2, 8,
        ['chemical analysis of evidence', 'drug analysis', 'poisons and toxicology']),
      t('FS-4', 'Questioned Documents Examination', 'Questioned Documents', 2.4, 16,
        ['handwriting and signature comparison', 'forgery and alterations', 'ink, paper and typewriting examination']),
      t('FS-5', 'Lie Detection Techniques', 'Lie Detection', 2.1, 14,
        ['history of lie detection', 'the polygraph instrument', 'pre-test, test and post-test phases', 'chart interpretation']),
      t('FS-6', 'Forensic Ballistics', 'Forensic Ballistics', 3, 20,
        ['firearms and ammunition', 'interior, exterior and terminal ballistics', 'comparison microscopy', 'firearms law']),
      t('FS-7', 'Forensic Report Writing and Laboratory Safety', 'Forensic Reports and Safety', 0.3, 2,
        ['forensic report writing', 'laboratory safety'])
    ] },
    { short: 'CRIM', name: 'Criminology', topics: [
      t('CRIM-1', 'Introduction to Criminology', 'Intro to Criminology', 2, 10,
        ['definitions and scope of criminology', 'history and schools of thought', 'crime and criminal typologies']),
      t('CRIM-2', 'Theories of Crime Causation', 'Crime Causation', 2, 10,
        ['classical and positivist theories', 'biological and psychological theories', 'sociological theories']),
      t('CRIM-3', 'Human Behavior and Victimology', 'Behavior and Victimology', 3, 15,
        ['personality and abnormal behavior', 'mental disorders', 'victim typologies', 'rights and protection of victims']),
      t('CRIM-4', 'Professional Conduct and Ethical Standards', 'Professional Conduct', 3, 15,
        ['Code of Ethical and Professional Conduct of Philippine Registered Criminologists', 'Philippine Criminology Profession Act', 'ethics in the profession']),
      t('CRIM-5', 'Juvenile Delinquency and Juvenile Justice', 'Juvenile Justice', 3, 15,
        ['Child and Youth Welfare Code', 'child abuse law', 'Juvenile Justice and Welfare Act', 'causes and prevention of delinquency']),
      t('CRIM-6', 'Dispute Resolution and Crisis/Incident Management', 'Dispute and Crisis Management', 3, 15,
        ['barangay justice system', 'alternative dispute resolution', 'crisis and hostage management', 'incident command']),
      t('CRIM-7', 'Criminological Research 1 and 2', 'Criminological Research', 4, 20,
        ['research process and design', 'sampling and data gathering', 'basic statistics', 'crime statistics and research ethics'])
    ] },
    { short: 'CA', name: 'Correctional Administration', topics: [
      t('CA-1', 'Institutional Correction', 'Institutional Correction', 4, 40,
        ['penology and history of corrections', 'jail and prison operations', 'inmate classification, custody and discipline', 'inmate rights and welfare', 'facility emergencies and crises']),
      t('CA-2', 'Non-Institutional Correction', 'Non-Institutional Correction', 4, 40,
        ['probation', 'parole and the indeterminate sentence', 'executive clemency', 'time allowances', 'community-based programs']),
      t('CA-3', 'Therapeutic Modalities', 'Therapeutic Modalities', 2, 20,
        ['counseling and psychotherapy', 'rehabilitation programs', 'educational, vocational and religious programs', 'behavior modification'])
    ] }
  ];

  var index = {};
  T.topics = [];
  T.subjects.forEach(function (s) {
    s.topics.forEach(function (x) {
      x.subject = s.name; x.code = s.short;
      index[x.id] = x; T.topics.push(x);
    });
  });

  T.get = function (id) { return (id && index[id]) || null; };
  T.forSubject = function (subjectName) {
    for (var i = 0; i < T.subjects.length; i++) if (T.subjects[i].name === subjectName) return T.subjects[i].topics;
    return [];
  };
  T.label = function (id) { var x = T.get(id); return x ? x.short : ''; };

  /* ---------- sharing out a number of questions by TOS weight ----------
     groups: [{key, w, cap}]. Gives each group a share of `total` in proportion to w,
     never more than cap. Rounding uses the largest remainder, and the share a full
     group cannot take is passed on to the others. Returns {key: count}. */
  T.allocate = function (total, groups) {
    var out = {}, active = [];
    groups.forEach(function (g) { out[g.key] = 0; if (g.w > 0 && g.cap > 0) active.push(g); });
    var left = Math.max(0, Math.floor(total));
    while (left > 0 && active.length) {
      var sumW = active.reduce(function (n, g) { return n + g.w; }, 0);
      var rows = active.map(function (g) {
        var q = left * g.w / sumW;
        return { g: g, q: q, n: Math.min(Math.floor(q + 1e-9), g.cap - out[g.key]) };
      });
      var used = 0;
      rows.forEach(function (r) { out[r.g.key] += r.n; used += r.n; });
      var rem = left - used;
      rows.sort(function (a, b) {
        return (b.q - Math.floor(b.q + 1e-9)) - (a.q - Math.floor(a.q + 1e-9)) || b.g.w - a.g.w;
      });
      for (var i = 0; i < rows.length && rem > 0; i++) {
        var g = rows[i].g;
        if (out[g.key] < g.cap) { out[g.key]++; rem--; used++; }
      }
      if (!used) break;
      left -= used;
      active = active.filter(function (g) { return out[g.key] < g.cap; });
    }
    return out;
  };

  function shuffle(a, rnd) {
    a = a.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(rnd() * (i + 1)), x = a[i]; a[i] = a[j]; a[j] = x;
    }
    return a;
  }

  /* Pick `total` questions so the topics appear in the proportion of the TOS.
     Topics you have no questions for are skipped and their share goes to the others.
     Questions without a topic only fill in if the tagged ones run out. */
  T.pickWeighted = function (qs, total, rnd) {
    rnd = rnd || Math.random;
    var groups = {}, rest = [];
    qs.forEach(function (q) {
      var tp = T.get(q.topic);
      if (tp) (groups[tp.id] = groups[tp.id] || []).push(q); else rest.push(q);
    });
    var keys = Object.keys(groups);
    var alloc = T.allocate(total, keys.map(function (k) { return { key: k, w: index[k].items, cap: groups[k].length }; }));
    var picked = [], left = [];
    keys.forEach(function (k) {
      var s = shuffle(groups[k], rnd);
      picked = picked.concat(s.slice(0, alloc[k]));
      left = left.concat(s.slice(alloc[k]));
    });
    if (picked.length < total) picked = picked.concat(shuffle(left.concat(rest), rnd).slice(0, total - picked.length));
    return shuffle(picked, rnd);
  };

  /* questions per topic: {id: count}, plus untagged count */
  T.counts = function (qs) {
    var c = { untagged: 0 };
    qs.forEach(function (q) {
      if (T.get(q.topic)) c[q.topic] = (c[q.topic] || 0) + 1; else c.untagged++;
    });
    return c;
  };

  /* running score per topic: stats = {id: {n, c}}; items = [{topic, ok}] */
  T.tally = function (stats, items) {
    stats = stats || {};
    items.forEach(function (it) {
      if (!T.get(it.topic)) return;
      var s = stats[it.topic] || (stats[it.topic] = { n: 0, c: 0 });
      s.n++; if (it.ok) s.c++;
    });
    return stats;
  };

  /* A short line telling the AI which part of the TOS a book belongs to. */
  T.focus = function (id) {
    var x = T.get(id);
    return x ? { id: x.id, name: x.name, subject: x.subject, sub: x.sub.slice() } : null;
  };

  root.TOS = T;
})(typeof window !== 'undefined' ? window : globalThis);
