/* epub.js: turns a book into an EPUB file (plain zip, no libraries), a print/PDF view, or plain text. */
(function (root) {
  'use strict';
  var Epub = {};
  var enc = new TextEncoder();

  var crcTable = (function () {
    var t = new Uint32Array(256);
    for (var n = 0; n < 256; n++) {
      var c = n;
      for (var k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1;
      t[n] = c >>> 0;
    }
    return t;
  })();
  function crc32(buf) {
    var c = 0xFFFFFFFF;
    for (var i = 0; i < buf.length; i++) c = crcTable[(c ^ buf[i]) & 0xFF] ^ (c >>> 8);
    return (c ^ 0xFFFFFFFF) >>> 0;
  }
  function dosTime(d) {
    return {
      time: (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1),
      date: ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate()
    };
  }

  /* zip with "store" (no compression); the first entry must be the uncompressed mimetype */
  function zip(files) {
    var chunks = [], central = [], offset = 0, now = dosTime(new Date());
    files.forEach(function (f) {
      var name = enc.encode(f.name), data = typeof f.data === 'string' ? enc.encode(f.data) : f.data, crc = crc32(data);
      var lh = new DataView(new ArrayBuffer(30));
      lh.setUint32(0, 0x04034b50, true); lh.setUint16(4, 20, true); lh.setUint16(6, 0x0800, true); lh.setUint16(8, 0, true);
      lh.setUint16(10, now.time, true); lh.setUint16(12, now.date, true); lh.setUint32(14, crc, true);
      lh.setUint32(18, data.length, true); lh.setUint32(22, data.length, true); lh.setUint16(26, name.length, true); lh.setUint16(28, 0, true);
      chunks.push(new Uint8Array(lh.buffer), name, data);
      var ch = new DataView(new ArrayBuffer(46));
      ch.setUint32(0, 0x02014b50, true); ch.setUint16(4, 20, true); ch.setUint16(6, 20, true); ch.setUint16(8, 0x0800, true); ch.setUint16(10, 0, true);
      ch.setUint16(12, now.time, true); ch.setUint16(14, now.date, true); ch.setUint32(16, crc, true);
      ch.setUint32(20, data.length, true); ch.setUint32(24, data.length, true); ch.setUint16(28, name.length, true);
      ch.setUint16(30, 0, true); ch.setUint16(32, 0, true); ch.setUint16(34, 0, true); ch.setUint16(36, 0, true);
      ch.setUint32(38, 0, true); ch.setUint32(42, offset, true);
      central.push(new Uint8Array(ch.buffer), name);
      offset += 30 + name.length + data.length;
    });
    var cdSize = 0;
    central.forEach(function (c) { cdSize += c.length; });
    var end = new DataView(new ArrayBuffer(22));
    end.setUint32(0, 0x06054b50, true); end.setUint16(4, 0, true); end.setUint16(6, 0, true);
    end.setUint16(8, files.length, true); end.setUint16(10, files.length, true);
    end.setUint32(12, cdSize, true); end.setUint32(16, offset, true); end.setUint16(20, 0, true);
    return new Blob(chunks.concat(central, [new Uint8Array(end.buffer)]), { type: 'application/epub+zip' });
  }
  Epub._zip = zip;

  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  function paras(text) {
    return String(text || '').split(/\n{2,}/).map(function (p) { return p.trim(); }).filter(Boolean)
      .map(function (p) { return '<p>' + esc(p).replace(/\n/g, '<br/>') + '</p>'; }).join('\n');
  }
  function uuid() {
    var b = new Uint8Array(16);
    (root.crypto || {}).getRandomValues ? root.crypto.getRandomValues(b) : b.forEach(function (_, i) { b[i] = Math.floor(Math.random() * 256); });
    b[6] = (b[6] & 15) | 64; b[8] = (b[8] & 63) | 128;
    var h = Array.from(b, function (x) { return ('0' + x.toString(16)).slice(-2); }).join('');
    return h.slice(0, 8) + '-' + h.slice(8, 12) + '-' + h.slice(12, 16) + '-' + h.slice(16, 20) + '-' + h.slice(20);
  }
  var xhtml = function (title, body) {
    return '<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE html>\n<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" xml:lang="en" lang="en">\n<head><meta charset="utf-8"/><title>' + esc(title) + '</title><link rel="stylesheet" type="text/css" href="style.css"/></head>\n<body>\n' + body + '\n</body>\n</html>';
  };

  Epub.build = function (book, pages) {
    var list = pages.filter(function (p) { return (p.text || '').trim(); });
    var files = [], id = uuid();
    var stamp = new Date().toISOString().replace(/\.\d+Z$/, 'Z');
    var name = function (i) { return 'p' + String(i + 1).padStart(4, '0') + '.xhtml'; };

    files.push({ name: 'mimetype', data: 'application/epub+zip' });
    files.push({ name: 'META-INF/container.xml', data: '<?xml version="1.0" encoding="UTF-8"?>\n<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>' });
    files.push({ name: 'OEBPS/style.css', data: 'body{font-family:serif;line-height:1.55;margin:1em}h1{font-size:1.5em;margin:0 0 1em}h2{font-size:.85em;color:#666;font-weight:normal;margin:0 0 1em;border-bottom:1px solid #ccc}p{margin:0 0 1em}' });
    files.push({ name: 'OEBPS/title.xhtml', data: xhtml(book.title, '<h1>' + esc(book.title) + '</h1>\n<p>' + esc(book.subject || '') + '</p>\n<p>' + list.length + ' pages</p>') });

    var navItems = '<li><a href="title.xhtml">Title</a></li>';
    var manifest = '<item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>\n<item id="css" href="style.css" media-type="text/css"/>\n<item id="title" href="title.xhtml" media-type="application/xhtml+xml"/>';
    var spine = '<itemref idref="title"/>';
    list.forEach(function (p, i) {
      var fn = name(i);
      files.push({ name: 'OEBPS/' + fn, data: xhtml('Page ' + p.page_no, '<h2>Page ' + p.page_no + '</h2>\n' + paras(p.text)) });
      navItems += '\n<li><a href="' + fn + '">Page ' + p.page_no + '</a></li>';
      manifest += '\n<item id="p' + (i + 1) + '" href="' + fn + '" media-type="application/xhtml+xml"/>';
      spine += '\n<itemref idref="p' + (i + 1) + '"/>';
    });
    files.push({ name: 'OEBPS/nav.xhtml', data: xhtml('Contents', '<nav epub:type="toc" id="toc"><h1>Contents</h1>\n<ol>\n' + navItems + '\n</ol></nav>') });
    files.push({
      name: 'OEBPS/content.opf',
      data: '<?xml version="1.0" encoding="UTF-8"?>\n<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="bookid" xml:lang="en">\n<metadata xmlns:dc="http://purl.org/dc/elements/1.1/">\n<dc:identifier id="bookid">urn:uuid:' + id + '</dc:identifier>\n<dc:title>' + esc(book.title) + '</dc:title>\n<dc:language>en</dc:language>\n<meta property="dcterms:modified">' + stamp + '</meta>\n</metadata>\n<manifest>\n' + manifest + '\n</manifest>\n<spine>\n' + spine + '\n</spine>\n</package>'
    });
    return zip(files);
  };

  Epub.toText = function (book, pages) {
    return book.title + '\n' + (book.subject || '') + '\n\n' + pages.filter(function (p) { return (p.text || '').trim(); })
      .map(function (p) { return '--- Page ' + p.page_no + ' ---\n' + p.text.trim(); }).join('\n\n') + '\n';
  };

  Epub.print = function (book, pages) {
    var body = '<h1>' + esc(book.title) + '</h1>' + pages.filter(function (p) { return (p.text || '').trim(); })
      .map(function (p) { return '<h2>Page ' + p.page_no + '</h2>' + paras(p.text); }).join('');
    var html = '<!doctype html><html><head><meta charset="utf-8"><title>' + esc(book.title) + '</title><style>' +
      'body{font:12pt/1.55 Georgia,serif;margin:2cm;color:#111}h1{font-size:20pt;margin:0 0 14pt}' +
      'h2{font-size:10pt;color:#555;font-weight:normal;border-bottom:1px solid #ccc;margin:16pt 0 8pt;break-after:avoid}p{margin:0 0 9pt}' +
      '</style></head><body>' + body + '</body></html>';
    var f = document.createElement('iframe');
    f.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0';
    document.body.appendChild(f);
    f.onload = function () {
      try { f.contentWindow.focus(); f.contentWindow.print(); } catch (e) { console.error(e); }
      setTimeout(function () { f.remove(); }, 60000);
    };
    f.srcdoc = html;
  };

  Epub.safeName = function (s) {
    return String(s || 'book').replace(/[^\p{L}\p{N} ._-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 60) || 'book';
  };
  Epub.download = function (blob, filename) {
    var a = document.createElement('a'), url = URL.createObjectURL(blob);
    a.href = url; a.download = filename;
    document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(url); a.remove(); }, 4000);
  };

  root.Epub = Epub;
})(typeof window !== 'undefined' ? window : globalThis);
