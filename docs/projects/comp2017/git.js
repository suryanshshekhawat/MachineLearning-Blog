(function (g) {
"use strict";

var VERSION = "git version 2.43.0";
var DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
var MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function utf8(s) {
  var out = [], i, c, d;
  for (i = 0; i < s.length; i++) {
    c = s.charCodeAt(i);
    if (c >= 0xd800 && c < 0xdc00 && i + 1 < s.length) {
      d = s.charCodeAt(i + 1);
      if (d >= 0xdc00 && d < 0xe000) { c = 0x10000 + ((c - 0xd800) << 10) + (d - 0xdc00); i++; }
    }
    if (c < 0x80) out.push(c);
    else if (c < 0x800) out.push(0xc0 | (c >> 6), 0x80 | (c & 63));
    else if (c < 0x10000) out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
    else out.push(0xf0 | (c >> 18), 0x80 | ((c >> 12) & 63), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
  }
  return out;
}

function sha1(bytes) {
  var h0 = 0x67452301, h1 = 0xefcdab89 | 0, h2 = 0x98badcfe | 0, h3 = 0x10325476, h4 = 0xc3d2e1f0 | 0;
  var n = bytes.length, total = ((n + 9 + 63) >> 6) << 6;
  var buf = new Uint8Array(total), w = new Int32Array(80), bits = n * 8, hi = Math.floor(bits / 4294967296), lo = bits >>> 0;
  var off, i, t, a, b, c, d, e, f, k;
  buf.set(bytes);
  buf[n] = 0x80;
  buf[total - 8] = hi >>> 24; buf[total - 7] = hi >>> 16; buf[total - 6] = hi >>> 8; buf[total - 5] = hi;
  buf[total - 4] = lo >>> 24; buf[total - 3] = lo >>> 16; buf[total - 2] = lo >>> 8; buf[total - 1] = lo;
  for (off = 0; off < total; off += 64) {
    for (i = 0; i < 16; i++) w[i] = (buf[off + 4 * i] << 24) | (buf[off + 4 * i + 1] << 16) | (buf[off + 4 * i + 2] << 8) | buf[off + 4 * i + 3];
    for (i = 16; i < 80; i++) { t = w[i - 3] ^ w[i - 8] ^ w[i - 14] ^ w[i - 16]; w[i] = (t << 1) | (t >>> 31); }
    a = h0; b = h1; c = h2; d = h3; e = h4;
    for (i = 0; i < 80; i++) {
      if (i < 20) { f = (b & c) | (~b & d); k = 0x5a827999; }
      else if (i < 40) { f = b ^ c ^ d; k = 0x6ed9eba1; }
      else if (i < 60) { f = (b & c) | (b & d) | (c & d); k = 0x8f1bbcdc | 0; }
      else { f = b ^ c ^ d; k = 0xca62c1d6 | 0; }
      t = (((a << 5) | (a >>> 27)) + f + e + k + w[i]) | 0;
      e = d; d = c; c = (b << 30) | (b >>> 2); b = a; a = t;
    }
    h0 = (h0 + a) | 0; h1 = (h1 + b) | 0; h2 = (h2 + c) | 0; h3 = (h3 + d) | 0; h4 = (h4 + e) | 0;
  }
  return [h0, h1, h2, h3, h4].map(function (h) { return ("00000000" + (h >>> 0).toString(16)).slice(-8); }).join("");
}

function hexBytes(h) {
  var o = [], i;
  for (i = 0; i < h.length; i += 2) o.push(parseInt(h.substr(i, 2), 16));
  return o;
}
function hashBytes(type, bytes) { return sha1(utf8(type + " " + bytes.length + "\0").concat(bytes)); }
function hashText(type, text) { return hashBytes(type, utf8(text)); }

function treeHash(files, collect) {
  var root = {};
  Object.keys(files).forEach(function (p) {
    var segs = p.split("/"), n = root, i;
    for (i = 0; i < segs.length - 1; i++) {
      if (typeof n[segs[i]] !== "object") n[segs[i]] = {};
      n = n[segs[i]];
    }
    n[segs[segs.length - 1]] = files[p];
  });
  function enc(node) {
    var names = Object.keys(node).sort(function (a, b) {
      var x = typeof node[a] === "string" ? a : a + "/", y = typeof node[b] === "string" ? b : b + "/";
      return x < y ? -1 : x > y ? 1 : 0;
    });
    var bytes = [], h;
    names.forEach(function (nm) {
      var v = node[nm], isFile = typeof v === "string", id = isFile ? v : enc(v);
      bytes = bytes.concat(utf8((isFile ? "100644 " : "40000 ") + nm + "\0"), hexBytes(id));
    });
    h = hashBytes("tree", bytes);
    if (collect) collect.push(h);
    return h;
  }
  return enc(root);
}

function normPath(p) {
  var parts = [];
  p.split("/").forEach(function (s) {
    if (!s || s === ".") return;
    if (s === "..") parts.pop(); else parts.push(s);
  });
  return "/" + parts.join("/");
}
function joinPath(a, b) { return b.charAt(0) === "/" ? normPath(b) : normPath(a + "/" + b); }
function dirname(p) { var i = p.lastIndexOf("/"); return i <= 0 ? "/" : p.slice(0, i); }
function baseName(p) { return p.slice(p.lastIndexOf("/") + 1); }
function relDir(rel) { var i = rel.lastIndexOf("/"); return i < 0 ? "" : rel.slice(0, i); }
function pad2(n) { return n < 10 ? "0" + n : "" + n; }
function plural(n, one, many) { return n + " " + (n === 1 ? one : many || one + "s"); }
function strCmp(a, b) { return a < b ? -1 : a > b ? 1 : 0; }
function uniq(a) { var s = {}; return a.filter(function (x) { if (s[x]) return false; s[x] = 1; return true; }); }

function tzMinutes(sec) {
  var std = sec + 600 * 60, d = new Date(std * 1000), y = d.getUTCFullYear();
  function firstSunday(m) { var x = new Date(Date.UTC(y, m, 1)); return 1 + ((7 - x.getUTCDay()) % 7); }
  var start = Date.UTC(y, 9, firstSunday(9), 2) / 1000, end = Date.UTC(y, 3, firstSunday(3), 2) / 1000;
  return std >= start || std < end ? 660 : 600;
}
function tzString(sec) { var m = tzMinutes(sec); return "+" + pad2(Math.floor(m / 60)) + pad2(m % 60); }
function tzToMin(z) { var s = z.charAt(0) === "-" ? -1 : 1; return s * (parseInt(z.slice(1, 3), 10) * 60 + parseInt(z.slice(3, 5), 10)); }
function fmtDate(sec, tz, style) {
  var d = new Date((sec + tzToMin(tz) * 60) * 1000);
  var ymd = d.getUTCFullYear() + "-" + pad2(d.getUTCMonth() + 1) + "-" + pad2(d.getUTCDate());
  var hms = pad2(d.getUTCHours()) + ":" + pad2(d.getUTCMinutes()) + ":" + pad2(d.getUTCSeconds());
  if (style === "short") return ymd;
  if (style === "iso") return ymd + " " + hms + " " + tz;
  if (style === "iso-strict") return ymd + "T" + hms + tz.slice(0, 3) + ":" + tz.slice(3);
  if (style === "unix") return "" + sec;
  if (style === "raw") return sec + " " + tz;
  return DAYS[d.getUTCDay()] + " " + MONTHS[d.getUTCMonth()] + " " + d.getUTCDate() + " " + hms + " " + d.getUTCFullYear() + " " + tz;
}
function relTime(then, now) {
  var s = Math.max(0, now - then), n;
  if (s < 90) return plural(s, "second") + " ago";
  n = Math.round(s / 60);
  if (n < 90) return plural(n, "minute") + " ago";
  n = Math.round(n / 60);
  if (n < 36) return plural(n, "hour") + " ago";
  n = Math.round(n / 24);
  if (n < 14) return plural(n, "day") + " ago";
  if (n < 70) return plural(Math.round(n / 7), "week") + " ago";
  if (n < 365) return plural(Math.round(n / 30), "month") + " ago";
  return plural(Math.round(n / 365), "year") + " ago";
}

function splitKey(name) {
  var parts = name.split("."), sec, key, sub;
  if (parts.length < 2) return { err: "key does not contain a section: " + name };
  sec = parts[0].toLowerCase();
  key = parts[parts.length - 1];
  sub = parts.length > 2 ? parts.slice(1, -1).join(".") : null;
  if (!/^[A-Za-z][A-Za-z0-9-]*$/.test(key) || !/^[A-Za-z0-9-]+$/.test(sec)) return { err: "invalid key: " + name };
  return { sec: sec, sub: sub, key: key.toLowerCase(), raw: key };
}
function cfgParse(text) {
  var entries = [], sec = null, sub = null;
  (text || "").split("\n").forEach(function (line) {
    var l = line.trim(), m, v;
    if (!l || l.charAt(0) === "#" || l.charAt(0) === ";") return;
    m = /^\[([A-Za-z0-9.-]+)(?:\s+"((?:[^"\\]|\\.)*)")?\]$/.exec(l);
    if (m) { sec = m[1].toLowerCase(); sub = m[2] === undefined ? null : m[2].replace(/\\(.)/g, "$1"); return; }
    m = /^([A-Za-z][A-Za-z0-9-]*)\s*(?:=\s*(.*))?$/.exec(l);
    if (m && sec) {
      v = m[2] === undefined ? "true" : m[2].trim();
      if (v.length > 1 && v.charAt(0) === '"' && v.charAt(v.length - 1) === '"') v = v.slice(1, -1).replace(/\\(.)/g, "$1");
      entries.push({ sec: sec, sub: sub, key: m[1].toLowerCase(), raw: m[1], val: v });
    }
  });
  return entries;
}
function cfgSerialize(entries) {
  var out = [], ps = null, pb = null;
  entries.forEach(function (en) {
    var v = en.val;
    if (en.sec !== ps || en.sub !== pb) { out.push("[" + en.sec + (en.sub !== null ? ' "' + en.sub.replace(/(["\\])/g, "\\$1") + '"' : "") + "]"); ps = en.sec; pb = en.sub; }
    if (/^\s|\s$|[#;"]/.test(v)) v = '"' + v.replace(/(["\\])/g, "\\$1") + '"';
    out.push("\t" + en.raw + " = " + v);
  });
  return out.length ? out.join("\n") + "\n" : "";
}
function cfgMatch(en, k) { return en.sec === k.sec && en.sub === k.sub && en.key === k.key; }
function cfgSet(entries, k, val, add) {
  var i, last = -1, hit = -1, en;
  for (i = 0; i < entries.length; i++) {
    if (entries[i].sec === k.sec && entries[i].sub === k.sub) last = i;
    if (cfgMatch(entries[i], k)) hit = i;
  }
  if (hit >= 0 && !add) { entries[hit].val = val; return; }
  en = { sec: k.sec, sub: k.sub, key: k.key, raw: k.raw, val: val };
  if (last >= 0) entries.splice(last + 1, 0, en); else entries.push(en);
}

function esc(c) { return /[.*+?^${}()|[\]\\\/-]/.test(c) ? "\\" + c : c; }
function globRe(p, deepStar) {
  var re = "", i = 0, c, j, cls, prev, star = deepStar ? ".*" : "[^/]*";
  while (i < p.length) {
    c = p.charAt(i);
    if (c === "*") {
      if (p.charAt(i + 1) === "*") {
        prev = i === 0 || p.charAt(i - 1) === "/";
        if (prev && p.charAt(i + 2) === "/") { re += "(?:.*/)?"; i += 3; continue; }
        if (prev && i + 2 >= p.length) { re += ".*"; i += 2; continue; }
        re += star; i += 2; continue;
      }
      re += star; i++;
    } else if (c === "?") { re += deepStar ? "." : "[^/]"; i++; }
    else if (c === "[") {
      j = p.indexOf("]", i + 2);
      if (j < 0) { re += "\\["; i++; }
      else {
        cls = p.slice(i + 1, j);
        if (cls.charAt(0) === "!") cls = "^" + cls.slice(1);
        re += "[" + cls.replace(/\\/g, "\\\\") + "]";
        i = j + 1;
      }
    } else if (c === "\\" && i + 1 < p.length) { re += esc(p.charAt(i + 1)); i += 2; }
    else { re += esc(c); i++; }
  }
  return new RegExp("^" + re + "$");
}
function ignoreRules(text, base) {
  var rules = [];
  (text || "").split("\n").forEach(function (line) {
    var p = line.replace(/\r$/, ""), r = { base: base, neg: false, dirOnly: false, anchored: false };
    p = p.replace(/(^|[^\\])\s+$/, "$1");
    if (!p || p.charAt(0) === "#") return;
    if (p.charAt(0) === "!") { r.neg = true; p = p.slice(1); }
    if (p.charAt(0) === "\\" && (p.charAt(1) === "#" || p.charAt(1) === "!")) p = p.slice(1);
    if (p.charAt(p.length - 1) === "/") { r.dirOnly = true; p = p.slice(0, -1); }
    if (!p) return;
    if (p.indexOf("/") >= 0) { r.anchored = true; if (p.charAt(0) === "/") p = p.slice(1); }
    r.re = globRe(p, false);
    rules.push(r);
  });
  return rules;
}

function mkSpec(defs) {
  var m = {};
  defs.forEach(function (d) {
    var toks = d.split(" "), kt = toks.pop(), def = { k: kt, v: false, multi: false }, i;
    if (kt.charAt(0) === "=") { def.v = true; def.k = kt.slice(1); }
    if (def.k.slice(-1) === "*") { def.multi = true; def.k = def.k.slice(0, -1); }
    for (i = 0; i < toks.length; i++) m[toks[i]] = def;
  });
  return m;
}
function parseOpts(args, spec) {
  var opts = {}, pos = [], after = [], hasDD = false, i, a, eq, name, s, val, j, ch;
  function store(def, v) {
    if (def.multi) (opts[def.k] = opts[def.k] || []).push(v); else opts[def.k] = v;
  }
  for (i = 0; i < args.length; i++) {
    a = args[i];
    if (hasDD) { after.push(a); continue; }
    if (a === "--") { hasDD = true; continue; }
    if (a.length > 1 && a.charAt(0) === "-") {
      if (a.charAt(1) === "-") {
        eq = a.indexOf("=");
        name = eq < 0 ? a : a.slice(0, eq);
        s = spec[name];
        if (!s) return { bad: a, long: true };
        if (s.v) {
          val = eq >= 0 ? a.slice(eq + 1) : args[++i];
          if (val === undefined) return { missing: name.slice(2) };
        } else val = true;
        store(s, val);
      } else if (spec[a] && !spec[a].v) {
        store(spec[a], true);
      } else {
        for (j = 1; j < a.length; j++) {
          ch = "-" + a.charAt(j);
          s = spec[ch];
          if (!s) return { bad: a.charAt(j), long: false };
          if (s.v) {
            val = j + 1 < a.length ? a.slice(j + 1) : args[++i];
            if (val === undefined) return { missing: a.charAt(j) };
            store(s, val);
            break;
          }
          store(s, true);
        }
      }
    } else pos.push(a);
  }
  return { opts: opts, pos: pos, after: hasDD ? after : null };
}

function splitLines(text) {
  var out = [], i = 0, n, j;
  if (!text) return out;
  n = text.length;
  while (i < n) {
    j = text.indexOf("\n", i);
    if (j < 0) { out.push(text.slice(i)); break; }
    out.push(text.slice(i, j + 1));
    i = j + 1;
  }
  return out;
}

function myers(a, b) {
  var n = a.length, m = b.length, max = Math.min(n + m, 3000), off = max + 2;
  var v = new Int32Array(2 * max + 5), trace = [], d, k, x, y, ops, px, py, pk, vv, found = false;
  for (d = 0; d <= max && !found; d++) {
    trace.push(v.slice(off - d - 1, off + d + 2));
    for (k = -d; k <= d; k += 2) {
      if (k === -d || (k !== d && v[off + k - 1] < v[off + k + 1])) x = v[off + k + 1]; else x = v[off + k - 1] + 1;
      y = x - k;
      while (x < n && y < m && a[x] === b[y]) { x++; y++; }
      v[off + k] = x;
      if (x >= n && y >= m) { found = true; break; }
    }
  }
  if (!found) return null;
  ops = [];
  x = n; y = m;
  for (d = trace.length - 1; d >= 0; d--) {
    vv = trace[d];
    k = x - y;
    if (k === -d || (k !== d && vv[k - 1 + d + 1] < vv[k + 1 + d + 1])) pk = k + 1; else pk = k - 1;
    px = vv[pk + d + 1]; py = px - pk;
    while (x > px && y > py) { ops.push(["=", x - 1, y - 1]); x--; y--; }
    if (d > 0) {
      if (x === px) ops.push(["+", x, y - 1]); else ops.push(["-", x - 1, y]);
      x = px; y = py;
    }
  }
  return ops.reverse();
}

function diffOps(a, b) {
  var p = 0, s = 0, n = a.length, m = b.length, ops = [], mid, i, ai, bi, ac = 0, bc = 0;
  while (p < n && p < m && a[p] === b[p]) p++;
  while (s < n - p && s < m - p && a[n - 1 - s] === b[m - 1 - s]) s++;
  for (i = 0; i < p; i++) ops.push(["=", i, i, a[i]]);
  mid = myers(a.slice(p, n - s), b.slice(p, m - s));
  if (!mid) {
    mid = [];
    for (i = p; i < n - s; i++) mid.push(["-", i - p, 0]);
    for (i = p; i < m - s; i++) mid.push(["+", 0, i - p]);
  }
  mid.forEach(function (o) {
    if (o[0] === "=") { ai = o[1] + p; bi = o[2] + p; ops.push(["=", ai, bi, a[ai]]); }
    else if (o[0] === "-") { ai = o[1] + p; ops.push(["-", ai, 0, a[ai]]); }
    else { bi = o[2] + p; ops.push(["+", 0, bi, b[bi]]); }
  });
  for (i = 0; i < s; i++) ops.push(["=", n - s + i, m - s + i, a[n - s + i]]);
  ops.forEach(function (o) {
    o[1] = ac; o[2] = bc;
    if (o[0] !== "+") ac++;
    if (o[0] !== "-") bc++;
  });
  return ops;
}

function countChanges(oldText, newText) {
  var ins = 0, del = 0;
  diffOps(splitLines(oldText || ""), splitLines(newText || "")).forEach(function (o) {
    if (o[0] === "+") ins++; else if (o[0] === "-") del++;
  });
  return [ins, del];
}

function hunkRange(start, count) { return count === 1 ? "" + start : start + "," + count; }
function unifiedHunks(oldText, newText, ctxN) {
  var a = splitLines(oldText || ""), b = splitLines(newText || ""), ops = diffOps(a, b), groups = [], out = [];
  ops.forEach(function (o, i) {
    if (o[0] === "=") return;
    var gl = groups[groups.length - 1];
    if (gl && i - gl.end - 1 <= 2 * ctxN) gl.end = i; else groups.push({ start: i, end: i });
  });
  groups.forEach(function (gr) {
    var s = Math.max(0, gr.start - ctxN), e = Math.min(ops.length - 1, gr.end + ctxN), oc = 0, nc = 0, lines = [], i, o, os, ns, fn = "", j, t;
    for (i = s; i <= e; i++) {
      o = ops[i];
      if (o[0] !== "+") oc++;
      if (o[0] !== "-") nc++;
      t = o[3].charAt(o[3].length - 1) === "\n" ? o[3].slice(0, -1) : o[3] + "\n\\ No newline at end of file";
      lines.push((o[0] === "=" ? " " : o[0]) + t);
    }
    os = ops[s][1]; ns = ops[s][2];
    for (j = os - 1; j >= 0; j--) {
      if (/^[A-Za-z_$]/.test(a[j])) { fn = " " + a[j].replace(/\s+$/, "").slice(0, 80); break; }
    }
    out.push("@@ -" + hunkRange(oc > 0 ? os + 1 : os, oc) + " +" + hunkRange(nc > 0 ? ns + 1 : ns, nc) + " @@" + fn + "\n" + lines.join("\n") + "\n");
  });
  return out.join("");
}

function merge3(base, ours, theirs, label) {
  function regions(ops) {
    var rs = [], cur = null;
    ops.forEach(function (o) {
      if (o[0] === "=") { cur = null; return; }
      if (!cur) { cur = { bs: o[1], be: o[1], os: o[2], oe: o[2] }; rs.push(cur); }
      if (o[0] === "-") cur.be = o[1] + 1;
      else cur.oe = o[2] + 1;
    });
    return rs;
  }
  var A = regions(diffOps(base, ours)), B = regions(diffOps(base, theirs));
  var out = [], pos = 0, ia = 0, ib = 0, dA = 0, dB = 0, conflict = false, ra, rb;
  function ensureNl(arr) {
    if (arr.length && arr[arr.length - 1].slice(-1) !== "\n") { arr = arr.slice(); arr[arr.length - 1] += "\n"; }
    return arr;
  }
  function same(x, y) { return x.length === y.length && x.every(function (l, i) { return l === y[i]; }); }
  function delta(r) { return (r.oe - r.os) - (r.be - r.bs); }
  while (ia < A.length || ib < B.length) {
    ra = A[ia]; rb = B[ib];
    if (!rb || (ra && ra.be < rb.bs)) {
      out = out.concat(base.slice(pos, ra.bs), ours.slice(ra.os, ra.oe));
      pos = ra.be; dA += delta(ra); ia++;
      continue;
    }
    if (!ra || rb.be < ra.bs) {
      out = out.concat(base.slice(pos, rb.bs), theirs.slice(rb.os, rb.oe));
      pos = rb.be; dB += delta(rb); ib++;
      continue;
    }
    var cs = Math.min(ra.bs, rb.bs), ce = Math.max(ra.be, rb.be), a0 = dA, b0 = dB, ch = true;
    dA += delta(ra); dB += delta(rb);
    ia++; ib++;
    while (ch) {
      ch = false;
      if (A[ia] && A[ia].bs <= ce) { ce = Math.max(ce, A[ia].be); dA += delta(A[ia]); ia++; ch = true; }
      if (B[ib] && B[ib].bs <= ce) { ce = Math.max(ce, B[ib].be); dB += delta(B[ib]); ib++; ch = true; }
    }
    var bc = base.slice(cs, ce), oc = ours.slice(cs + a0, ce + dA), tc = theirs.slice(cs + b0, ce + dB);
    out = out.concat(base.slice(pos, cs));
    pos = ce;
    if (same(oc, tc)) out = out.concat(oc);
    else if (same(oc, bc)) out = out.concat(tc);
    else if (same(tc, bc)) out = out.concat(oc);
    else {
      var p = 0, s = 0;
      while (p < oc.length && p < tc.length && oc[p] === tc[p]) p++;
      while (s < oc.length - p && s < tc.length - p && oc[oc.length - 1 - s] === tc[tc.length - 1 - s]) s++;
      out = out.concat(oc.slice(0, p));
      out.push("<<<<<<< HEAD\n");
      out = out.concat(ensureNl(oc.slice(p, oc.length - s)));
      out.push("=======\n");
      out = out.concat(ensureNl(tc.slice(p, tc.length - s)));
      out.push(">>>>>>> " + label + "\n");
      out = out.concat(oc.slice(oc.length - s));
      conflict = true;
    }
  }
  out = out.concat(base.slice(pos));
  return { text: out.join(""), conflict: conflict };
}

function editDistance(a, b) {
  var prev = [], cur, i, j;
  for (j = 0; j <= b.length; j++) prev[j] = j;
  for (i = 1; i <= a.length; i++) {
    cur = [i];
    for (j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a.charAt(i - 1) === b.charAt(j - 1) ? 0 : 1));
    prev = cur;
  }
  return prev[b.length];
}

function fmtSize(bytes) {
  if (bytes < 1024) return bytes + " bytes | " + bytes.toFixed(2) + " KiB/s";
  var k = bytes / 1024;
  return k.toFixed(2) + " KiB | " + k.toFixed(2) + " MiB/s";
}

function Session(fs, io) {
  var cwd = fs.cwd || "/", home = fs.home || "/home/user";
  var gd = null, top = null, bare = false, cwdRel = "", found = false;
  var objCache = {}, idx = null, ignoreCache = {}, ignoreMemo = {}, decoCache = null;

  function Exit(code) { this.code = code; }
  function o(s) { io.out(s + "\n"); }
  function e(s) { io.err(s + "\n"); }
  function die(code, msg) { if (msg) e(msg); throw new Exit(code); }
  function fatal(msg) { die(128, "fatal: " + msg); }
  function put(path, text) { fs.mkdirp(dirname(path)); fs.write(path, text); }
  function nowSec() { return Math.floor(io.now() / 1000); }
  function abbr(id) { return id.slice(0, 7); }

  function findRepo() {
    var d = cwd, dd;
    if (found) return true;
    for (;;) {
      dd = d === "/" ? "" : d;
      if (fs.isDir(dd + "/.git")) { top = dd; gd = dd + "/.git"; bare = false; found = true; break; }
      if (fs.isDir(d + "/objects") && fs.isDir(d + "/refs") && fs.exists(d + "/HEAD")) { top = null; gd = d; bare = true; found = true; break; }
      if (d === "/") break;
      d = dirname(d);
    }
    if (found && top !== null) cwdRel = cwd === (top || "/") ? "" : cwd.slice(top.length + 1);
    return found;
  }
  function needRepo(wt) {
    if (!findRepo()) fatal("not a git repository (or any of the parent directories): .git");
    if (wt !== false && bare) fatal("this operation must be run in a work tree");
  }
  function relFromTop(p) {
    var abs = joinPath(cwd, p);
    if (abs === (top || "/")) return "";
    if (abs.indexOf(top + "/") !== 0) fatal(p + ": '" + p + "' is outside repository at '" + (top || "/") + "'");
    return abs.slice(top.length + 1);
  }
  function disp(rel) {
    var tr = rel.slice(-1) === "/", c, r, i = 0, res;
    if (tr) rel = rel.slice(0, -1);
    c = cwdRel ? cwdRel.split("/") : [];
    r = rel.split("/");
    while (i < c.length && i < r.length - (tr ? 0 : 1) && c[i] === r[i]) i++;
    res = c.slice(i).map(function () { return ".."; }).concat(r.slice(i)).join("/");
    return (res || ".") + (tr ? "/" : "");
  }
  function wtPath(rel) { return rel ? top + "/" + rel : top || "/"; }
  function readWork(rel) { return fs.read(wtPath(rel)); }

  function readCfg(path) { return cfgParse(fs.read(path)); }
  function cfgEntries() { return readCfg(home + "/.gitconfig").concat(gd ? readCfg(gd + "/config") : []); }
  function cfgGet(name) {
    var k = splitKey(name), v = null;
    if (k.err) return null;
    cfgEntries().forEach(function (en) { if (cfgMatch(en, k)) v = en.val; });
    return v;
  }
  function cfgWriteLocal(name, val) {
    var k = splitKey(name), en = readCfg(gd + "/config");
    cfgSet(en, k, val);
    put(gd + "/config", cfgSerialize(en));
  }
  function cfgRemoveLocal(match) {
    var en = readCfg(gd + "/config");
    en = en.filter(function (x) { return !match(x); });
    put(gd + "/config", cfgSerialize(en));
  }
  function remoteNames() {
    var n = [];
    readCfg(gd + "/config").forEach(function (en) { if (en.sec === "remote" && en.sub !== null) n.push(en.sub); });
    return uniq(n);
  }

  function objFile(gdir, id) { return gdir + "/objects/" + id.slice(0, 2) + "/" + id.slice(2); }
  function getObjAt(gdir, id) {
    var k = gdir + "#" + id, c = objCache[k], t, nl;
    if (c !== undefined) return c;
    t = fs.read(objFile(gdir, id));
    if (t === null) return null;
    nl = t.indexOf("\n");
    c = { type: t.slice(0, nl), body: t.slice(nl + 1) };
    objCache[k] = c;
    return c;
  }
  function putObjAt(gdir, id, type, body) {
    var f = objFile(gdir, id);
    if (!fs.exists(f)) put(f, type + "\n" + body);
  }
  function hasObjAt(gdir, id) { return fs.exists(objFile(gdir, id)); }
  function commitAt(gdir, id) {
    var ob = id ? getObjAt(gdir, id) : null;
    if (!ob || ob.type !== "commit") return null;
    if (!ob.c) { ob.c = JSON.parse(ob.body); ob.c.id = id; }
    return ob.c;
  }
  function commit(id) { return commitAt(gd, id); }
  function blobText(id) { var ob = getObjAt(gd, id); return ob ? ob.body : ""; }
  function blobTextAt(gdir, id) { var ob = getObjAt(gdir, id); return ob ? ob.body : ""; }
  function putBlob(text) { var id = hashText("blob", text); putObjAt(gd, id, "blob", text); return id; }
  function identStr(a) { return a.n + " <" + a.e + "> " + a.t + " " + a.z; }
  function makeCommit(gdir, c) {
    var tree = treeHash(c.files);
    var raw = "tree " + tree + "\n" + c.parents.map(function (p) { return "parent " + p + "\n"; }).join("") +
      "author " + identStr(c.author) + "\ncommitter " + identStr(c.committer) + "\n\n" + c.msg;
    var id = hashText("commit", raw);
    putObjAt(gdir, id, "commit", JSON.stringify({ tree: tree, parents: c.parents, author: c.author, committer: c.committer, msg: c.msg, files: c.files }));
    return id;
  }
  function findPrefix(gdir, pre) {
    var d = gdir + "/objects/" + pre.slice(0, 2), out = [];
    if (!fs.isDir(d)) return out;
    fs.list(d).forEach(function (n) { if ((pre.slice(0, 2) + n).indexOf(pre) === 0) out.push(pre.slice(0, 2) + n); });
    return out;
  }

  function readRefAt(gdir, name, depth) {
    var t = fs.read(gdir + "/" + name);
    if (t === null) return null;
    t = t.trim();
    if (t.indexOf("ref: ") === 0) return (depth || 0) > 5 ? null : readRefAt(gdir, t.slice(5), (depth || 0) + 1);
    return t || null;
  }
  function readRef(name) { return readRefAt(gd, name); }
  function writeRefAt(gdir, name, id) { put(gdir + "/" + name, id + "\n"); }
  function writeRef(name, id) { writeRefAt(gd, name, id); }
  function delRef(name) { if (fs.exists(gd + "/" + name)) fs.remove(gd + "/" + name); }
  function listRefsAt(gdir, prefix) {
    var out = [];
    (function walk(rel) {
      if (!fs.isDir(gdir + "/" + rel)) return;
      fs.list(gdir + "/" + rel).forEach(function (n) {
        var r = rel + "/" + n, t;
        if (fs.isDir(gdir + "/" + r)) { walk(r); return; }
        t = fs.read(gdir + "/" + r);
        if (t && t.indexOf("ref:") !== 0 && t.trim()) out.push({ name: r, id: t.trim() });
      });
    })(prefix);
    out.sort(function (a, b) { return strCmp(a.name, b.name); });
    return out;
  }
  function listRefs(prefix) { return listRefsAt(gd, prefix); }
  function branches() { return listRefs("refs/heads").map(function (r) { return { name: r.name.slice(11), id: r.id }; }); }
  function head() {
    var t = fs.read(gd + "/HEAD"), ref;
    t = t ? t.trim() : "ref: refs/heads/main";
    if (t.indexOf("ref: ") === 0) {
      ref = t.slice(5);
      return { ref: ref, branch: ref.replace(/^refs\/heads\//, ""), id: readRef(ref), detached: false };
    }
    return { ref: null, branch: null, id: t, detached: true };
  }
  function headId() { return head().id; }
  function setHeadBranch(name) { put(gd + "/HEAD", "ref: refs/heads/" + name + "\n"); }
  function setHeadDetached(id) { put(gd + "/HEAD", id + "\n"); }
  function moveHead(id) {
    var h = head();
    if (h.detached) setHeadDetached(id); else writeRef(h.ref, id);
  }

  function loadIndex() {
    var t, j;
    if (idx) return idx;
    idx = { e: {}, u: {} };
    t = fs.read(gd + "/index");
    if (t) { try { j = JSON.parse(t); idx.e = j.entries || {}; idx.u = j.unmerged || {}; } catch (x) { idx = { e: {}, u: {} }; } }
    return idx;
  }
  function saveIndex() { put(gd + "/index", JSON.stringify({ version: 2, entries: idx.e, unmerged: idx.u })); }
  function filesOf(id) { var c = id ? commit(id) : null; return c ? c.files : {}; }
  function hasUnmerged() { return Object.keys(loadIndex().u).length > 0; }

  function peel(id) {
    var ob = getObjAt(gd, id);
    while (ob && ob.type === "tag") { id = JSON.parse(ob.body).object; ob = getObjAt(gd, id); }
    return ob && ob.type === "commit" ? id : null;
  }
  function resolveBase(name) {
    var cands, i, id, f, c;
    if (name === "HEAD" || name === "@") return headId();
    if (name === "ORIG_HEAD" || name === "MERGE_HEAD" || name === "FETCH_HEAD") {
      f = fs.read(gd + "/" + name);
      return f ? f.trim().split(/\s/)[0] : null;
    }
    if (/^[0-9a-f]{40}$/.test(name) && hasObjAt(gd, name)) return name;
    if (!name || /\s|\.\.|^-/.test(name)) return null;
    cands = ["refs/" + name, "refs/tags/" + name, "refs/heads/" + name, "refs/remotes/" + name, "refs/remotes/" + name + "/HEAD"];
    if (name.indexOf("refs/") === 0) cands.unshift(name);
    for (i = 0; i < cands.length; i++) {
      id = readRef(cands[i]);
      if (id && hasObjAt(gd, id)) return id;
    }
    if (/^[0-9a-f]{4,39}$/.test(name)) {
      c = findPrefix(gd, name).filter(function (x) { var ob = getObjAt(gd, x); return ob && (ob.type === "commit" || ob.type === "tag"); });
      if (c.length === 1) return c[0];
    }
    return null;
  }
  function revParse(spec) {
    var m = /^([^~^]*)((?:[~^]\d*)*)(\^\{commit\})?$/.exec(spec), id, re = /([~^])(\d*)/g, op, n, c, k;
    if (!m) return null;
    id = resolveBase(m[1]);
    if (!id) return null;
    id = peel(id);
    while (id && (op = re.exec(m[2]))) {
      n = op[2] === "" ? 1 : parseInt(op[2], 10);
      c = commit(id);
      if (!c) return null;
      if (op[1] === "~") { for (k = 0; k < n && id; k++) { c = commit(id); id = c.parents[0] || null; } }
      else if (n > 0) id = c.parents[n - 1] || null;
    }
    return id;
  }
  function badRev(spec) {
    die(128, "fatal: ambiguous argument '" + spec + "': unknown revision or path not in the working tree.\nUse '--' to separate paths from revisions, like this:\n'git <command> [<revision>...] -- [<file>...]'");
  }

  function ancestorSet(id) {
    var seen = {}, st = [id], x;
    if (!id) return seen;
    seen[id] = 1;
    while (st.length) {
      x = st.pop();
      (commit(x) ? commit(x).parents : []).forEach(function (p) { if (!seen[p]) { seen[p] = 1; st.push(p); } });
    }
    return seen;
  }
  function isAncestor(a, b) { return !!ancestorSet(b)[a]; }
  function mergeBase(a, b) {
    var A = ancestorSet(a), seen = {}, q = [b], cands = [], x, best = null;
    seen[b] = 1;
    while (q.length) {
      x = q.shift();
      if (A[x]) { cands.push(x); continue; }
      commit(x).parents.forEach(function (p) { if (!seen[p]) { seen[p] = 1; q.push(p); } });
    }
    cands = cands.filter(function (c) { return !cands.some(function (d) { return d !== c && ancestorSet(d)[c]; }); });
    cands.forEach(function (c) { if (!best || commit(c).committer.t > commit(best).committer.t) best = c; });
    return best;
  }
  function logWalk(starts, hide) {
    var seen = {}, q = [], seq = 0, out = [], bi, i, it;
    function add(id) {
      if (!id || seen[id] || (hide && hide[id]) || !commit(id)) return;
      seen[id] = 1;
      q.push({ id: id, seq: seq++, t: commit(id).committer.t });
    }
    starts.forEach(add);
    while (q.length) {
      bi = 0;
      for (i = 1; i < q.length; i++) if (q[i].t > q[bi].t || (q[i].t === q[bi].t && q[i].seq < q[bi].seq)) bi = i;
      it = q.splice(bi, 1)[0];
      out.push(it.id);
      commit(it.id).parents.forEach(add);
    }
    return out;
  }

  function identity() {
    var n = cfgGet("user.name"), em = cfgGet("user.email"), t;
    if (io.user) { n = n || io.user.name; em = em || io.user.email; }
    if (!em || !n) {
      e("Author identity unknown\n\n*** Please tell me who you are.\n\nRun\n\n  git config --global user.email \"you@example.com\"\n  git config --global user.name \"Your Name\"\n\nto set your account's default identity.\nOmit --global to set the identity only in this repository.\n");
      if (!em) fatal("unable to auto-detect email address (got 'user@host.(none)')");
      fatal("empty ident name (for <" + em + ">) not allowed");
    }
    t = nowSec();
    return { n: n, e: em, t: t, z: tzString(t) };
  }

  function upstream(branch) {
    var remote = cfgGet("branch." + branch + ".remote"), mref = cfgGet("branch." + branch + ".merge"), b;
    if (!remote || !mref) return null;
    b = mref.replace(/^refs\/heads\//, "");
    if (remote === ".") return { remote: ".", name: b, branch: b, ref: mref, local: true };
    return { remote: remote, branch: b, name: remote + "/" + b, ref: "refs/remotes/" + remote + "/" + b };
  }
  function aheadBehind(a, b) {
    var A = ancestorSet(a), B = ancestorSet(b), ahead = 0, behind = 0;
    Object.keys(A).forEach(function (k) { if (!B[k]) ahead++; });
    Object.keys(B).forEach(function (k) { if (!A[k]) behind++; });
    return [ahead, behind];
  }

  function decorations() {
    var map = {}, h = head(), all = [];
    if (decoCache) return decoCache;
    function add(id, label) { if (id) (map[id] = map[id] || []).push(label); }
    branches().forEach(function (b) { if (b.name !== h.branch || h.detached) all.push({ ref: "refs/heads/" + b.name, id: b.id, label: b.name }); });
    listRefs("refs/remotes").forEach(function (r) { all.push({ ref: r.name, id: r.id, label: r.name.slice(13) }); });
    if (fs.isDir(gd + "/refs/remotes")) fs.list(gd + "/refs/remotes").forEach(function (rn) {
      var id = readRef("refs/remotes/" + rn + "/HEAD");
      if (id && fs.exists(gd + "/refs/remotes/" + rn + "/HEAD")) all.push({ ref: "refs/remotes/" + rn + "/HEAD", id: id, label: rn + "/HEAD" });
    });
    listRefs("refs/tags").forEach(function (r) { all.push({ ref: r.name, id: peel(r.id), label: "tag: " + r.name.slice(10) }); });
    all.sort(function (a, b) { return strCmp(a.ref, b.ref); });
    if (h.id) add(h.id, h.detached ? "HEAD" : "HEAD -> " + h.branch);
    all.reverse().forEach(function (x) { add(x.id, x.label); });
    decoCache = map;
    return map;
  }
  function decoStr(id) { var d = decorations()[id]; return d ? " (" + d.join(", ") + ")" : ""; }

  function ruleList(dir) {
    var r, t;
    if (ignoreCache[dir]) return ignoreCache[dir];
    r = [];
    if (dir === "") r = r.concat(ignoreRules(fs.read(gd + "/info/exclude"), ""));
    t = fs.read(wtPath(dir ? dir + "/.gitignore" : ".gitignore"));
    r = r.concat(ignoreRules(t, dir));
    ignoreCache[dir] = r;
    return r;
  }
  function ignoredOne(path, isDir) {
    var segs = path.split("/"), res = false, dirs = [""], d = "", i;
    for (i = 0; i < segs.length - 1; i++) { d = d ? d + "/" + segs[i] : segs[i]; dirs.push(d); }
    dirs.forEach(function (dir) {
      ruleList(dir).forEach(function (r) {
        if (r.dirOnly && !isDir) return;
        var sub = dir ? path.slice(dir.length + 1) : path, tgt = r.anchored ? sub : sub.slice(sub.lastIndexOf("/") + 1);
        if (r.re.test(tgt)) res = !r.neg;
      });
    });
    return res;
  }
  function ignored(rel, isDir) {
    var key = rel + (isDir ? "/" : ""), segs, i, path;
    if (ignoreMemo[key] !== undefined) return ignoreMemo[key];
    segs = rel.split("/");
    ignoreMemo[key] = false;
    for (i = 0; i < segs.length; i++) {
      path = segs.slice(0, i + 1).join("/");
      if (ignoredOne(path, i < segs.length - 1 || isDir)) { ignoreMemo[key] = true; break; }
    }
    return ignoreMemo[key];
  }
  function listDir(rel) {
    var abs = wtPath(rel);
    return fs.isDir(abs) ? fs.list(abs).slice().sort() : [];
  }
  function isRepoDir(rel) { return rel !== "" && fs.exists(wtPath(rel) + "/.git"); }
  function allFiles(rel, skipIgnored) {
    var out = [];
    (function walk(dir) {
      listDir(dir).forEach(function (n) {
        var r = dir ? dir + "/" + n : n;
        if (r === ".git") return;
        if (fs.isDir(wtPath(r))) {
          if (isRepoDir(r)) return;
          if (skipIgnored && ignored(r, true)) return;
          walk(r);
        } else if (!skipIgnored || !ignored(r, false)) out.push(r);
      });
    })(rel);
    return out;
  }
  function trackedDirs() {
    var I = loadIndex(), m = {};
    function addp(p) { var d = relDir(p); while (d && !m[d]) { m[d] = 1; d = relDir(d); } }
    Object.keys(I.e).forEach(addp);
    Object.keys(I.u).forEach(addp);
    return m;
  }
  function untrackedList(includeIgnored) {
    var I = loadIndex(), td = trackedDirs(), res = [];
    function tracked(p) { return I.e[p] !== undefined || I.u[p] !== undefined; }
    function anyVisible(dir) {
      return listDir(dir).some(function (n) {
        var r = dir + "/" + n;
        if (fs.isDir(wtPath(r))) return !isRepoDir(r) && (includeIgnored || !ignored(r, true)) && anyVisible(r);
        return includeIgnored || !ignored(r, false);
      });
    }
    (function walk(dir) {
      listDir(dir).forEach(function (n) {
        var r = dir ? dir + "/" + n : n;
        if (r === ".git") return;
        if (fs.isDir(wtPath(r))) {
          if (isRepoDir(r)) { if (!ignored(r, true)) res.push(r + "/"); return; }
          if (!includeIgnored && ignored(r, true)) return;
          if (td[r]) walk(r); else if (anyVisible(r)) res.push(r + "/");
        } else if (!tracked(r) && (includeIgnored || !ignored(r, false))) res.push(r);
      });
    })("");
    return res.sort(strCmp);
  }
  function pruneDirs(rel) {
    var d = relDir(rel);
    while (d && fs.isDir(wtPath(d)) && fs.list(wtPath(d)).length === 0) { fs.remove(wtPath(d)); d = relDir(d); }
  }

  function mkSpecObj(s) {
    var rel, re;
    if (/[*?\[]/.test(s)) {
      rel = (cwdRel ? cwdRel + "/" : "") + s.replace(/^\.\//, "");
      re = globRe(rel, true);
      return { raw: s, glob: true, test: function (p) { return re.test(p); } };
    }
    rel = relFromTop(s);
    return { raw: s, glob: false, rel: rel, test: function (p) { return rel === "" || p === rel || p.indexOf(rel + "/") === 0; } };
  }
  function mkSpecs(list) {
    var specs = list.map(mkSpecObj);
    return { all: specs, none: specs.length === 0, test: function (p) { return !specs.length || specs.some(function (s) { return s.test(p); }); } };
  }

  function mapDiff(A, B) {
    var keys = {}, ch = [];
    Object.keys(A).forEach(function (k) { keys[k] = 1; });
    Object.keys(B).forEach(function (k) { keys[k] = 1; });
    Object.keys(keys).sort().forEach(function (p) {
      var a = A[p], b = B[p];
      if (a === b) return;
      ch.push({ path: p, st: !a ? "A" : !b ? "D" : "M", aid: a || null, bid: b || null });
    });
    return ch;
  }
  function fillTexts(ch) {
    ch.forEach(function (c) {
      if (c.a === undefined) c.a = c.aid ? blobText(c.aid) : null;
      if (c.b === undefined) c.b = c.bid ? blobText(c.bid) : null;
    });
  }
  function similarity(a, b) {
    var la = splitLines(a), lb = splitLines(b), cnt = {}, common = 0;
    la.forEach(function (l) { cnt[l] = (cnt[l] || 0) + 1; });
    lb.forEach(function (l) { if (cnt[l] > 0) { cnt[l]--; common += l.length; } });
    return Math.floor(100 * common / Math.max(a.length, b.length));
  }
  function detectRenames(ch) {
    var dels = ch.filter(function (c) { return c.st === "D"; }), adds = ch.filter(function (c) { return c.st === "A"; });
    var used = {}, cand = [];
    if (!dels.length || !adds.length) return ch;
    fillTexts(dels); fillTexts(adds);
    adds.forEach(function (a) {
      if (!a.b) return;
      for (var i = 0; i < dels.length; i++) {
        if (!used[dels[i].path] && dels[i].aid === a.bid) { used[dels[i].path] = 1; a.rn = { from: dels[i], sim: 100 }; break; }
      }
    });
    if (adds.length * dels.length <= 2500) {
      adds.forEach(function (a) {
        if (a.rn || !a.b) return;
        dels.forEach(function (d) {
          if (used[d.path] || !d.a) return;
          var s = similarity(d.a, a.b);
          if (s >= 50) cand.push({ a: a, d: d, s: s });
        });
      });
      cand.sort(function (x, y) { return y.s - x.s; });
      cand.forEach(function (c) {
        if (!c.a.rn && !used[c.d.path]) { used[c.d.path] = 1; c.a.rn = { from: c.d, sim: c.s }; }
      });
    }
    return ch.filter(function (c) { return !(c.st === "D" && used[c.path]); }).map(function (c) {
      if (!c.rn) return c;
      return { path: c.path, oldPath: c.rn.from.path, st: "R", aid: c.rn.from.aid, bid: c.bid, a: c.rn.from.a, b: c.b, sim: c.rn.sim };
    });
  }
  function treeDiff(A, B, noRename) {
    var ch = mapDiff(A, B);
    return noRename ? ch : detectRenames(ch);
  }

  function fmtChange(c, ctxN) {
    var A = "a/" + (c.oldPath || c.path), B = "b/" + c.path, s = "diff --git " + A + " " + B + "\n";
    var ai = c.aid ? abbr(c.aid) : "0000000", bi = c.bid ? abbr(c.bid) : "0000000";
    if (c.st === "A") {
      s += "new file mode 100644\nindex 0000000.." + bi + "\n";
      if (!c.b) return s;
      s += "--- /dev/null\n+++ " + B + "\n";
    } else if (c.st === "D") {
      s += "deleted file mode 100644\nindex " + ai + "..0000000\n";
      if (!c.a) return s;
      s += "--- " + A + "\n+++ /dev/null\n";
    } else if (c.st === "R") {
      s += "similarity index " + c.sim + "%\nrename from " + c.oldPath + "\nrename to " + c.path + "\n";
      if (c.aid === c.bid) return s;
      s += "index " + ai + ".." + bi + " 100644\n--- " + A + "\n+++ " + B + "\n";
    } else s += "index " + ai + ".." + bi + " 100644\n--- " + A + "\n+++ " + B + "\n";
    return s + unifiedHunks(c.a || "", c.b || "", ctxN);
  }
  function renameName(a, b) {
    var i, pl = 0, sl = 0, min = Math.min(a.length, b.length);
    for (i = 0; i < min && a.charAt(i) === b.charAt(i); i++) if (a.charAt(i) === "/") pl = i + 1;
    for (i = 0; i < min - pl && a.charAt(a.length - 1 - i) === b.charAt(b.length - 1 - i); i++) if (a.charAt(a.length - 1 - i) === "/") sl = i + 1;
    if (!pl && !sl) return a + " => " + b;
    return a.slice(0, pl) + "{" + a.slice(pl, a.length - sl) + " => " + b.slice(pl, b.length - sl) + "}" + a.slice(a.length - sl);
  }
  function scaleLin(it, w, max) { return it ? 1 + Math.floor(it * (w - 1) / max) : 0; }
  function statBlock(changes, modes, noFiles) {
    var rows, maxName = 0, maxChange = 0, numW, graphW, nameW, lines = [], ti = 0, td = 0, cap, sum;
    fillTexts(changes);
    rows = changes.map(function (c) {
      var n = countChanges(c.a, c.b);
      ti += n[0]; td += n[1];
      return { name: c.st === "R" ? renameName(c.oldPath, c.path) : c.path, ins: n[0], del: n[1] };
    });
    rows.forEach(function (r) { maxName = Math.max(maxName, r.name.length); maxChange = Math.max(maxChange, r.ins + r.del); });
    numW = ("" + maxChange).length;
    graphW = maxChange; nameW = maxName;
    if (nameW + numW + 6 + graphW > 80) {
      cap = Math.floor(80 * 3 / 8) - numW - 6;
      if (graphW > cap) graphW = Math.max(cap, 6);
      if (nameW > 80 - numW - 6 - graphW) nameW = 80 - numW - 6 - graphW; else graphW = 80 - numW - 6 - nameW;
    }
    if (!noFiles) rows.forEach(function (r) {
      var add = r.ins, del = r.del, total, nm = r.name, sl;
      if (graphW <= maxChange) {
        total = scaleLin(add + del, graphW, maxChange);
        if (total < 2 && add && del) total = 2;
        if (add < del) { add = scaleLin(add, graphW, maxChange); del = total - add; }
        else { del = scaleLin(del, graphW, maxChange); add = total - del; }
      }
      if (nm.length > nameW) {
        nm = "..." + nm.slice(nm.length - (nameW - 3));
        sl = nm.indexOf("/");
        if (sl >= 0) nm = "..." + nm.slice(sl);
      }
      while (nm.length < nameW) nm += " ";
      lines.push(" " + nm + " | " + ("          " + (r.ins + r.del)).slice(-numW) + (r.ins + r.del ? " " + new Array(add + 1).join("+") + new Array(del + 1).join("-") : ""));
    });
    sum = " " + plural(changes.length, "file") + " changed";
    if (ti || !td) sum += ", " + plural(ti, "insertion") + "(+)";
    if (td || !ti) sum += ", " + plural(td, "deletion") + "(-)";
    lines.push(sum);
    if (modes) changes.forEach(function (c) {
      if (c.st === "A") lines.push(" create mode 100644 " + c.path);
      else if (c.st === "D") lines.push(" delete mode 100644 " + c.path);
      else if (c.st === "R") lines.push(" rename " + renameName(c.oldPath, c.path) + " (" + c.sim + "%)");
    });
    return lines.join("\n");
  }

  var USAGE = {
    add: "usage: git add [<options>] [--] <pathspec>...",
    commit: "usage: git commit [-a | --interactive | --patch] [-s] [-v] [-u<mode>] [--amend]\n                  [--dry-run] [(-c | -C | --fixup) <commit> | -m <msg> | -F <file> | -t <template>]\n                  [--allow-empty] [--allow-empty-message] [--no-verify] [-e] [--author=<author>]\n                  [--date=<date>] [--cleanup=<mode>] [--[no-]status]\n                  [-i | -o] [--pathspec-from-file=<file> [--pathspec-file-nul]]\n                  [(--trailer <token>[(=|:)<value>])...] [-S[<keyid>]]\n                  [--] [<pathspec>...]",
    status: "usage: git status [<options>] [--] [<pathspec>...]",
    log: "usage: git log [<options>] [<revision-range>] [[--] <path>...]",
    diff: "usage: git diff [<options>] [<commit>] [--] [<path>...]",
    branch: "usage: git branch [<options>] [-r | -a] [--merged] [--no-merged]",
    checkout: "usage: git checkout [<options>] <branch>",
    switch: "usage: git switch [<options>] [<branch>]",
    restore: "usage: git restore [<options>] [--source=<tree>] [--staged] [--worktree] [--] <pathspec>...",
    reset: "usage: git reset [--mixed | --soft | --hard | --merge | --keep] [-q] [<commit>]",
    merge: "usage: git merge [<options>] [<commit>...]",
    push: "usage: git push [<options>] [<repository> [<refspec>...]]",
    pull: "usage: git pull [<options>] [<repository> [<refspec>...]]",
    fetch: "usage: git fetch [<options>] [<repository> [<refspec>...]]",
    clone: "usage: git clone [<options>] [--] <repo> [<dir>]",
    init: "usage: git init [-q | --quiet] [--bare] [--template=<template-directory>]\n                [--separate-git-dir <git-dir>] [--object-format=<format>]\n                [-b <branch-name> | --initial-branch=<branch-name>]\n                [--shared[=<permissions>]] [<directory>]",
    rm: "usage: git rm [<options>] [--] [<file>...]",
    mv: "usage: git mv [<options>] <source>... <destination>",
    tag: "usage: git tag [-a | -s | -u <key-id>] [-f] [-m <msg> | -F <file>] <tagname> [<commit> | <object>]",
    remote: "usage: git remote [-v | --verbose]",
    stash: "usage: git stash list [<log-options>]",
    clean: "usage: git clean [-d] [-f] [-i] [-n] [-q] [-e <pattern>] [-x | -X] [--] [<pathspec>...]",
    show: "usage: git show [<options>] [<object>...]",
    config: "usage: git config [<options>]"
  };
  function options(cmd, args, defs) {
    var r = parseOpts(args, mkSpec(defs));
    if (r.bad) {
      e("error: unknown " + (r.long ? "option `" + r.bad.replace(/^--/, "").replace(/=.*$/, "") : "switch `" + r.bad) + "'");
      die(129, USAGE[cmd] || "usage: git " + cmd + " [<options>]");
    }
    if (r.missing) die(129, "error: option `" + r.missing + "' requires a value");
    return r;
  }
  function pad(s, n) { while (s.length < n) s += " "; return s; }
  function subj(id) { return msgLines(commit(id).msg)[0]; }
  function msgLines(msg) { return msg.replace(/\n+$/, "").split("\n"); }

  function pathLabel(st) { return { A: "new file:   ", M: "modified:   ", D: "deleted:    ", R: "renamed:    " }[st]; }
  function unmergedKind(u) {
    var b = !!u.b, ou = !!u.o, t = !!u.t;
    if (b && !ou && !t) return { l: "both deleted:", s: "DD" };
    if (!b && ou && !t) return { l: "added by us:", s: "AU" };
    if (b && ou && !t) return { l: "deleted by them:", s: "UD" };
    if (!b && !ou && t) return { l: "added by them:", s: "UA" };
    if (b && !ou && t) return { l: "deleted by us:", s: "DU" };
    if (!b && ou && t) return { l: "both added:", s: "AA" };
    return { l: "both modified:", s: "UU" };
  }
  function statusData(untrackedMode, specs) {
    var I = loadIndex(), H = headId(), sd = { staged: [], unstaged: [], unmerged: [], untracked: [] }, keep = specs ? specs.test : function () { return true; };
    sd.staged = treeDiff(filesOf(H), I.e).filter(function (c) { return keep(c.path) && !I.u[c.path] && !I.u[c.oldPath || ""]; });
    Object.keys(I.e).sort().forEach(function (p) {
      var t;
      if (!keep(p)) return;
      t = readWork(p);
      if (t === null) sd.unstaged.push({ path: p, st: "D" });
      else if (t !== blobText(I.e[p])) sd.unstaged.push({ path: p, st: "M" });
    });
    Object.keys(I.u).sort().forEach(function (p) { if (keep(p)) sd.unmerged.push({ path: p, kind: unmergedKind(I.u[p]) }); });
    if (untrackedMode !== "no") sd.untracked = untrackedList(false).filter(function (p) { return keep(p.replace(/\/$/, "")); });
    return sd;
  }
  function trackingLines(branch) {
    var up = upstream(branch), h = head(), ab, L = [];
    if (!up || up.local) return L;
    if (!readRef(up.ref)) {
      L.push("Your branch is based on '" + up.name + "', but the upstream is gone.", "  (use \"git branch --unset-upstream\" to fixup)", "");
      return L;
    }
    if (!h.id) return L;
    ab = aheadBehind(h.id, readRef(up.ref));
    if (!ab[0] && !ab[1]) L.push("Your branch is up to date with '" + up.name + "'.");
    else if (ab[0] && !ab[1]) L.push("Your branch is ahead of '" + up.name + "' by " + plural(ab[0], "commit") + ".", "  (use \"git push\" to publish your local commits)");
    else if (!ab[0] && ab[1]) L.push("Your branch is behind '" + up.name + "' by " + plural(ab[1], "commit") + ", and can be fast-forwarded.", "  (use \"git pull\" to update your local branch)");
    else L.push("Your branch and '" + up.name + "' have diverged,", "and have " + ab[0] + " and " + ab[1] + " different commits each, respectively.", "  (use \"git pull\" to merge the remote branch into yours)");
    L.push("");
    return L;
  }
  function statusLong(sd) {
    var L = [], h = head(), unborn = !h.id, merging = fs.exists(gd + "/MERGE_HEAD"), anyDel;
    L.push(h.detached ? "HEAD detached at " + abbr(h.id) : "On branch " + h.branch);
    if (!h.detached) L = L.concat(trackingLines(h.branch));
    if (unborn) L.push("", "No commits yet", "");
    if (merging) {
      if (sd.unmerged.length) L.push("You have unmerged paths.", "  (fix conflicts and run \"git commit\")", "  (use \"git merge --abort\" to abort the merge)", "");
      else L.push("All conflicts fixed but you are still merging.", "  (use \"git commit\" to conclude merge)", "");
    }
    if (sd.staged.length) {
      L.push("Changes to be committed:", unborn ? "  (use \"git rm --cached <file>...\" to unstage)" : "  (use \"git restore --staged <file>...\" to unstage)");
      sd.staged.forEach(function (c) { L.push("\t" + pathLabel(c.st) + (c.st === "R" ? disp(c.oldPath) + " -> " + disp(c.path) : disp(c.path))); });
      L.push("");
    }
    if (sd.unmerged.length) {
      L.push("Unmerged paths:", sd.unmerged.every(function (u) { return /deleted by/.test(u.kind.l); }) ? "  (use \"git add/rm <file>...\" as appropriate to mark resolution)" : "  (use \"git add <file>...\" to mark resolution)");
      sd.unmerged.forEach(function (u) { L.push("\t" + pad(u.kind.l, 17) + disp(u.path)); });
      L.push("");
    }
    if (sd.unstaged.length) {
      anyDel = sd.unstaged.some(function (c) { return c.st === "D"; });
      L.push("Changes not staged for commit:", anyDel ? "  (use \"git add/rm <file>...\" to update what will be committed)" : "  (use \"git add <file>...\" to update what will be committed)", "  (use \"git restore <file>...\" to discard changes in working directory)");
      sd.unstaged.forEach(function (c) { L.push("\t" + pathLabel(c.st) + disp(c.path)); });
      L.push("");
    }
    if (sd.untracked.length) {
      L.push("Untracked files:", "  (use \"git add <file>...\" to include in what will be committed)");
      sd.untracked.forEach(function (p) { L.push("\t" + disp(p)); });
      L.push("");
    }
    if (!sd.staged.length) {
      if (sd.unstaged.length || sd.unmerged.length) L.push("no changes added to commit (use \"git add\" and/or \"git commit -a\")");
      else if (sd.untracked.length) L.push("nothing added to commit but untracked files present (use \"git add\" to track)");
      else if (unborn) L.push("nothing to commit (create/copy files and use \"git add\" to track)");
      else L.push("nothing to commit, working tree clean");
    }
    return L.join("\n");
  }
  function statusShort(sd, withBranch) {
    var L = [], m = {}, h = head(), up, ab, s;
    if (withBranch) {
      if (h.detached) s = "## HEAD (no branch)";
      else if (!h.id) s = "## No commits yet on " + h.branch;
      else {
        s = "## " + h.branch;
        up = upstream(h.branch);
        if (up && !up.local) {
          s += "..." + up.name;
          if (!readRef(up.ref)) s += " [gone]";
          else {
            ab = aheadBehind(h.id, readRef(up.ref));
            if (ab[0] || ab[1]) s += " [" + (ab[0] ? "ahead " + ab[0] : "") + (ab[0] && ab[1] ? ", " : "") + (ab[1] ? "behind " + ab[1] : "") + "]";
          }
        }
      }
      L.push(s);
    }
    sd.staged.forEach(function (c) { m[c.path] = { x: c.st, y: " ", old: c.oldPath }; });
    sd.unstaged.forEach(function (c) { (m[c.path] = m[c.path] || { x: " ", y: " " }).y = c.st; });
    sd.unmerged.forEach(function (u) { m[u.path] = { x: u.kind.s.charAt(0), y: u.kind.s.charAt(1) }; });
    Object.keys(m).sort().forEach(function (p) { L.push(m[p].x + m[p].y + " " + (m[p].old ? disp(m[p].old) + " -> " : "") + disp(p)); });
    sd.untracked.forEach(function (p) { L.push("?? " + disp(p)); });
    return L.join("\n");
  }
  function cmdStatus(args) {
    var r = options("status", args, ["-s --short short", "-b --branch branch", "--porcelain porcelain", "--long long", "-u --untracked-files untracked", "-uno unoMode", "-unormal unNormal", "-uall unAll", "--no-color nocolor", "--ignored ignored", "-v --verbose v"]), sd, txt, specs;
    needRepo();
    specs = mkSpecs(r.pos.concat(r.after || []));
    sd = statusData(r.opts.unoMode || r.opts.untracked === "no" ? "no" : "yes", specs);
    if (r.opts.short || r.opts.porcelain) txt = statusShort(sd, r.opts.branch);
    else txt = statusLong(sd);
    if (txt !== "") o(txt);
    return 0;
  }

  function stageFile(p) {
    var I = loadIndex(), t = readWork(p);
    if (t === null) return false;
    I.e[p] = putBlob(t);
    delete I.u[p];
    return true;
  }
  function cmdAdd(args) {
    var r = options("add", args, ["-A --all all", "-u --update update", "-f --force force", "-n --dry-run dry", "-v --verbose verbose", "-p --patch patch", "-i --interactive inter", "-N --intent-to-add intent", "--ignore-errors ie", "--no-all noall", "--renormalize ren", "--no-warn-embedded-repo nw"]);
    var I, list = r.pos.concat(r.after || []), specs, tracked, work = {}, bad = [], ign = [], changed = false, say;
    needRepo();
    if (r.opts.patch || r.opts.inter) die(1, "error: interactive add (-p/-i) is not supported in this simulator");
    if (!list.length && !r.opts.all && !r.opts.update) {
      e("Nothing specified, nothing added.\nhint: Maybe you wanted to say 'git add .'?\nhint: Turn this message off by running\nhint: \"git config advice.addEmptyPathspec false\"");
      return 0;
    }
    I = loadIndex();
    specs = list.length ? list.map(mkSpecObj) : [{ raw: "", glob: false, rel: "", test: function () { return true; } }];
    tracked = uniq(Object.keys(I.e).concat(Object.keys(I.u)));
    say = function (verb, p) { if (r.opts.dry || r.opts.verbose) o(verb + " '" + disp(p) + "'"); };
    specs.forEach(function (s) {
      var tm = tracked.filter(function (p) { return s.test(p); }), found = tm.length > 0, files = [], abs;
      if (!r.opts.update) {
        if (s.glob) {
          files = allFiles("", true).filter(function (p) { return s.test(p); });
          if (files.length) found = true;
        } else {
          abs = wtPath(s.rel);
          if (fs.isDir(abs)) {
            if (s.rel === "" || r.opts.force || tm.length || !ignored(s.rel, true)) { files = allFiles(s.rel, !r.opts.force); found = true; }
            else { ign.push(s.raw); return; }
          } else if (fs.exists(abs)) {
            found = true;
            if (!r.opts.force && !I.e[s.rel] && !I.u[s.rel] && ignored(s.rel, false)) ign.push(s.raw); else files = [s.rel];
          }
        }
      }
      if (!found) bad.push(s.raw);
      files.forEach(function (p) { work[p] = 1; });
    });
    if (bad.length && !r.opts.ie) fatal("pathspec '" + bad[0] + "' did not match any files");
    tracked.forEach(function (p) {
      var t;
      if (!specs.some(function (s) { return s.test(p); })) return;
      t = readWork(p);
      if (t === null) {
        say("remove", p);
        if (!r.opts.dry) { delete I.e[p]; delete I.u[p]; changed = true; }
      } else if (I.u[p] || I.e[p] === undefined || t !== blobText(I.e[p])) {
        say("add", p);
        if (!r.opts.dry) { stageFile(p); changed = true; }
      }
    });
    Object.keys(work).sort().forEach(function (p) {
      if (I.e[p] !== undefined || I.u[p]) return;
      say("add", p);
      if (!r.opts.dry) { stageFile(p); changed = true; }
    });
    if (changed) saveIndex();
    if (ign.length) {
      e("The following paths are ignored by one of your .gitignore files:\n" + ign.join("\n") + "\nhint: Use -f if you really want to add them.\nhint: Turn this message off by running\nhint: \"git config advice.addIgnoredFile false\"");
      return 1;
    }
    return 0;
  }

  function cmdRm(args) {
    var r = options("rm", args, ["--cached cached", "-r rec", "-f --force force", "-n --dry-run dry", "-q --quiet quiet", "--ignore-unmatch iu"]), list = r.pos.concat(r.after || []);
    var I, H, specs, paths = [], local = [], staged = [], both = [], dirNeedsR = null, bad = null;
    needRepo();
    if (!list.length) die(129, USAGE.rm);
    I = loadIndex(); H = filesOf(headId());
    specs = list.map(mkSpecObj);
    specs.forEach(function (s) {
      var m = Object.keys(I.e).concat(Object.keys(I.u).filter(function (p) { return !I.e[p]; })).filter(function (p) { return s.test(p); });
      if (!m.length) { if (!bad && !r.opts.iu) bad = s.raw; return; }
      if (!s.glob && !(m.length === 1 && m[0] === s.rel) && !r.opts.rec && !dirNeedsR) dirNeedsR = s.raw;
      m.forEach(function (p) { if (paths.indexOf(p) < 0) paths.push(p); });
    });
    if (bad) fatal("pathspec '" + bad + "' did not match any files");
    if (dirNeedsR) fatal("not removing '" + dirNeedsR + "' recursively without -r");
    paths.sort();
    if (!r.opts.force) paths.forEach(function (p) {
      if (I.u[p]) return;
      var w = readWork(p), modW = w !== null && w !== blobText(I.e[p]), modI = I.e[p] !== H[p];
      if (r.opts.cached) { if (modW && modI && w !== (H[p] ? blobText(H[p]) : null)) both.push(p); }
      else if (modW && modI) both.push(p);
      else if (modW) local.push(p);
      else if (modI) staged.push(p);
    });
    function list4(a) { return a.map(function (p) { return "    " + p; }).join("\n"); }
    if (both.length) die(1, "error: the following file" + (both.length > 1 ? "s have" : " has") + " staged content different from both the\nfile and the HEAD:\n" + list4(both) + "\n(use -f to force removal)");
    if (staged.length) die(1, "error: the following file" + (staged.length > 1 ? "s have" : " has") + " changes staged in the index:\n" + list4(staged) + "\n(use --cached to keep the file, or -f to force removal)");
    if (local.length) die(1, "error: the following file" + (local.length > 1 ? "s have" : " has") + " local modifications:\n" + list4(local) + "\n(use --cached to keep the file, or -f to force removal)");
    paths.forEach(function (p) {
      if (!r.opts.quiet) o("rm '" + p + "'");
      if (r.opts.dry) return;
      delete I.e[p];
      delete I.u[p];
      if (!r.opts.cached && fs.exists(wtPath(p))) { fs.remove(wtPath(p)); pruneDirs(p); }
    });
    if (!r.opts.dry) saveIndex();
    return 0;
  }

  function cmdMv(args) {
    var r = options("mv", args, ["-f --force force", "-n --dry-run dry", "-k keep", "-v --verbose verbose"]), list = r.pos.concat(r.after || []), I, dest, srcs, destRel, destIsDir;
    needRepo();
    if (list.length < 2) die(129, USAGE.mv);
    I = loadIndex();
    dest = list[list.length - 1]; srcs = list.slice(0, -1);
    destRel = relFromTop(dest);
    destIsDir = fs.isDir(wtPath(destRel));
    if (srcs.length > 1 && !destIsDir) fatal("destination '" + dest + "' is not a directory");
    srcs.forEach(function (s) {
      var sr = relFromTop(s), to = destIsDir ? destRel + "/" + baseName(sr) : destRel, files;
      if (!fs.exists(wtPath(sr))) fatal("bad source, source=" + s + ", destination=" + dest);
      if (fs.exists(wtPath(to)) && !r.opts.force) fatal("destination exists, source=" + s + ", destination=" + dest);
      files = Object.keys(I.e).filter(function (p) { return p === sr || p.indexOf(sr + "/") === 0; });
      if (!files.length) fatal("not under version control, source=" + s + ", destination=" + dest);
      if (r.opts.verbose || r.opts.dry) o("Renaming " + sr + " to " + to);
      if (r.opts.dry) return;
      files.forEach(function (p) {
        var np = to + p.slice(sr.length), t = readWork(p);
        if (t !== null) put(wtPath(np), t);
        I.e[np] = I.e[p]; delete I.e[p];
        if (t !== null) { fs.remove(wtPath(p)); pruneDirs(p); }
      });
      if (fs.isDir(wtPath(sr)) && fs.list(wtPath(sr)).length === 0) fs.remove(wtPath(sr));
    });
    if (!r.opts.dry) saveIndex();
    return 0;
  }

  function stageTracked(specs) {
    var I = loadIndex(), t;
    Object.keys(I.e).forEach(function (p) {
      if (specs && !specs.test(p)) return;
      t = readWork(p);
      if (t === null) delete I.e[p];
      else if (t !== blobText(I.e[p])) I.e[p] = putBlob(t);
    });
    saveIndex();
  }
  function cleanMsg(m, stripComments) {
    var lines = m.replace(/\r/g, "").split("\n");
    if (stripComments) lines = lines.filter(function (l) { return l.charAt(0) !== "#"; });
    lines = lines.map(function (l) { return l.replace(/\s+$/, ""); });
    return lines.join("\n").replace(/^\n+/, "").replace(/\n{3,}/g, "\n\n").replace(/\s+$/, "");
  }
  function parseAuthor(s) {
    var m = /^(.*?)\s*<(.*)>$/.exec(s), t = nowSec();
    if (!m) fatal("--author '" + s + "' is not 'Name <email>' and matches no existing author");
    return { n: m[1], e: m[2], t: t, z: tzString(t) };
  }
  function cmdCommit(args) {
    var r = options("commit", args, ["-m --message =msg*", "-a --all all", "--amend amend", "--allow-empty allowEmpty", "--allow-empty-message allowEmptyMsg", "-q --quiet quiet", "--no-edit noEdit", "-e --edit edit", "-v --verbose verbose", "-s --signoff signoff", "--author =author", "-F --file =file", "-n --no-verify nv", "--dry-run dry", "-o --only only", "--date =date", "-S --gpg-sign gpg", "--no-gpg-sign nogpg", "--cleanup =cleanup", "--no-status nostatus", "--status status"]);
    var I, h, H, merging, ch, msg, committer, author, parents, old, id, label, subject, mh, list = r.pos.concat(r.after || []), parentFiles;
    needRepo();
    I = loadIndex(); h = head(); H = h.id;
    if (Object.keys(I.u).length) {
      die(128, "error: Committing is not possible because you have unmerged files.\nhint: Fix them up in the work tree, and then use 'git add/rm <file>'\nhint: as appropriate to mark resolution and make a commit.\nfatal: Exiting because of an unresolved conflict.");
    }
    if (r.opts.amend && !H) fatal("You have nothing to amend.");
    merging = fs.exists(gd + "/MERGE_HEAD");
    if (r.opts.amend && merging) fatal("You are in the middle of a merge -- cannot amend.");
    if (r.opts.all) stageTracked(null);
    else if (list.length) {
      list.forEach(function (s) {
        var sp = mkSpecObj(s);
        if (!Object.keys(I.e).some(function (p) { return sp.test(p); })) die(1, "error: pathspec '" + s + "' did not match any file(s) known to git");
      });
      stageTracked(mkSpecs(list));
    }
    ch = treeDiff(filesOf(H), I.e);
    if (!ch.length && !r.opts.allowEmpty && !r.opts.amend && !merging) {
      o(statusLong(statusData("yes", null)));
      return 1;
    }
    old = r.opts.amend ? commit(H) : null;
    if (r.opts.msg) msg = r.opts.msg.join("\n\n");
    else if (r.opts.file) { msg = fs.read(joinPath(cwd, r.opts.file)); if (msg === null) fatal("could not read log file '" + r.opts.file + "': No such file or directory"); }
    else if (merging) msg = fs.read(gd + "/MERGE_MSG") || "";
    else if (old) msg = old.msg;
    else die(128, "hint: Waiting for your editor to close the file...\nfatal: this simulator has no editor; use git commit -m \"message\"");
    msg = cleanMsg(msg, !r.opts.msg && !r.opts.file && !old);
    committer = identity();
    author = r.opts.author ? parseAuthor(r.opts.author) : old ? old.author : committer;
    if (!msg && !r.opts.allowEmptyMsg) { e("Aborting commit due to empty commit message."); return 1; }
    if (r.opts.dry) { o(statusLong(statusData("yes", null))); return 0; }
    parents = old ? old.parents.slice() : H ? [H] : [];
    if (merging) {
      mh = fs.read(gd + "/MERGE_HEAD").trim().split("\n");
      parents = parents.concat(mh);
    }
    id = makeCommit(gd, { files: I.e, parents: parents, author: author, committer: committer, msg: msg ? msg + "\n" : "" });
    if (h.detached) setHeadDetached(id); else writeRef(h.ref, id);
    ["MERGE_HEAD", "MERGE_MSG", "MERGE_MODE"].forEach(function (n) { if (fs.exists(gd + "/" + n)) fs.remove(gd + "/" + n); });
    put(gd + "/COMMIT_EDITMSG", msg + "\n");
    decoCache = null;
    if (r.opts.quiet) return 0;
    subject = msg.split("\n")[0];
    label = h.detached ? "detached HEAD" : h.branch + (!parents.length ? " (root-commit)" : "");
    o("[" + label + " " + abbr(id) + "] " + subject);
    if (old) o(" Date: " + fmtDate(author.t, author.z));
    if (parents.length < 2) {
      parentFiles = parents.length ? filesOf(parents[0]) : {};
      ch = treeDiff(parentFiles, I.e);
      if (ch.length) o(statBlock(ch, true, true));
    }
    return 0;
  }

  function cmdInit(args) {
    var r = options("init", args, ["-q --quiet quiet", "-b =branch", "--initial-branch =branch", "--bare bare", "--template =tpl", "--shared shared"]);
    var dir = r.pos[0] ? joinPath(cwd, r.pos[0]) : cwd, gdir = r.opts.bare ? dir : (dir === "/" ? "" : dir) + "/.git", branch = r.opts.branch || null, existing;
    if (!fs.isDir(dir)) fs.mkdirp(dir);
    existing = fs.exists(gdir + "/HEAD");
    if (!existing) {
      if (!branch) readCfg(home + "/.gitconfig").forEach(function (en) { if (en.sec === "init" && en.key === "defaultbranch") branch = en.val; });
      makeGitDir(gdir, branch || "main", !!r.opts.bare);
    }
    if (!r.opts.quiet) o((existing ? "Reinitialized existing" : "Initialized empty") + " Git repository in " + gdir + "/");
    return 0;
  }

  function cmdConfig(args) {
    var r = options("config", args, ["--global global", "--local local", "--system system", "-l --list list", "--get get", "--get-all getall", "--unset unset", "--unset-all unsetall", "--add add", "-e --edit edit", "--show-origin origin", "--bool bool", "--int int", "--name-only nameonly", "--remove-section rmsec", "--replace-all repall", "-f --file =file", "--no-includes noinc", "--includes inc"]), pos = r.pos.concat(r.after || []);
    var scopeGlobal = !!r.opts.global, file, entries, k, out = [], vals = [], hit;
    findRepo();
    if (r.opts.system) die(255, "error: could not lock config file /etc/gitconfig: Permission denied");
    if (r.opts.edit) die(1, "error: this simulator cannot open an editor for git config -e");
    function fmtEntry(en, f) {
      return (r.opts.origin ? "file:" + f + "\t" : "") + en.sec + (en.sub !== null ? "." + en.sub : "") + "." + en.key + (r.opts.nameonly ? "" : "=" + en.val);
    }
    function target() { return scopeGlobal ? home + "/.gitconfig" : (gd ? gd + "/config" : fatal("not in a git directory")); }
    if (r.opts.list) {
      if (!scopeGlobal && !r.opts.local) {
        readCfg(home + "/.gitconfig").forEach(function (en) { out.push(fmtEntry(en, home + "/.gitconfig")); });
        if (gd) readCfg(gd + "/config").forEach(function (en) { out.push(fmtEntry(en, gd + "/config")); });
      } else if (scopeGlobal) readCfg(home + "/.gitconfig").forEach(function (en) { out.push(fmtEntry(en, home + "/.gitconfig")); });
      else {
        if (!gd) fatal("--local can only be used inside a git repository");
        readCfg(gd + "/config").forEach(function (en) { out.push(fmtEntry(en, gd + "/config")); });
      }
      if (out.length) o(out.join("\n"));
      return 0;
    }
    if (r.opts.rmsec) {
      file = target();
      entries = readCfg(file);
      k = splitKey(pos[0] + ".x");
      hit = entries.length;
      entries = entries.filter(function (en) { return !(en.sec === k.sec && en.sub === k.sub); });
      if (entries.length === hit) fatal("no such section: " + pos[0]);
      put(file, cfgSerialize(entries));
      return 0;
    }
    if (!pos.length) die(129, USAGE.config);
    k = splitKey(pos[0]);
    if (k.err) die(1, "error: " + k.err);
    if (r.opts.unset || r.opts.unsetall) {
      file = target();
      entries = readCfg(file);
      hit = entries.filter(function (en) { return cfgMatch(en, k); }).length;
      if (!hit) return 5;
      if (hit > 1 && !r.opts.unsetall) die(5, "warning: " + pos[0] + " has multiple values\nerror: cannot unset '" + pos[0] + "': " + pos[0] + " has multiple values");
      put(file, cfgSerialize(entries.filter(function (en) { return !cfgMatch(en, k); })));
      return 0;
    }
    if (pos.length >= 2 && !r.opts.get && !r.opts.getall) {
      file = target();
      entries = readCfg(file);
      if (r.opts.repall) entries = entries.filter(function (en) { return !cfgMatch(en, k); });
      cfgSet(entries, k, pos[1], !!r.opts.add);
      put(file, cfgSerialize(entries));
      return 0;
    }
    entries = scopeGlobal ? readCfg(home + "/.gitconfig") : r.opts.local ? (gd ? readCfg(gd + "/config") : []) : cfgEntries();
    entries.forEach(function (en) { if (cfgMatch(en, k)) vals.push(en.val); });
    if (!vals.length) return 1;
    if (r.opts.getall) o(vals.join("\n")); else o(vals[vals.length - 1]);
    return 0;
  }

  function dateOf(a, style) {
    if (style === "relative") return relTime(a.t, nowSec());
    return fmtDate(a.t, a.z, style);
  }
  function formatCommit(c, fmt, o2) {
    var lines = msgLines(c.msg), subject = lines[0], body = lines.slice(1).join("\n").replace(/^\n+/, ""), id = c.id, ds = o2.date;
    var map = {
      H: id, h: abbr(id), T: c.tree, t: abbr(c.tree), P: c.parents.join(" "), p: c.parents.map(abbr).join(" "),
      an: c.author.n, ae: c.author.e, ad: dateOf(c.author, ds), aD: fmtDate(c.author.t, c.author.z), ar: relTime(c.author.t, nowSec()), at: "" + c.author.t, ai: fmtDate(c.author.t, c.author.z, "iso"), as: fmtDate(c.author.t, c.author.z, "short"),
      cn: c.committer.n, ce: c.committer.e, cd: dateOf(c.committer, ds), cD: fmtDate(c.committer.t, c.committer.z), cr: relTime(c.committer.t, nowSec()), ct: "" + c.committer.t, ci: fmtDate(c.committer.t, c.committer.z, "iso"),
      s: subject, b: body ? body + "\n" : "", B: msgLines(c.msg).join("\n") + "\n", d: o2.deco ? decoStr(id) : "", D: o2.deco && decorations()[id] ? decorations()[id].join(", ") : "", n: "\n", "%": "%"
    };
    return fmt.replace(/%(C\([^)]*\)|C[a-z]+|an|ae|ad|aD|ar|at|ai|as|cn|ce|cd|cD|cr|ct|ci|[HhTtPpsbBdDn%])/g, function (m, k) {
      return k.charAt(0) === "C" ? "" : map[k];
    });
  }
  function commitHeader(c, o2) {
    var L = ["commit " + c.id + (o2.deco ? decoStr(c.id) : "")];
    if (c.parents.length > 1) L.push("Merge: " + c.parents.map(abbr).join(" "));
    L.push("Author: " + c.author.n + " <" + c.author.e + ">", "Date:   " + dateOf(c.author, o2.date), "");
    msgLines(c.msg).forEach(function (l) { L.push(l ? "    " + l : ""); });
    return L.join("\n");
  }
  function commitChanges(c) {
    if (c.parents.length > 1) return [];
    return treeDiff(c.parents.length ? filesOf(c.parents[0]) : {}, c.files);
  }
  function hideOf(id, hide) { Object.keys(ancestorSet(id)).forEach(function (k) { hide[k] = 1; }); }
  function gatherRevs(pos, after) {
    var starts = [], hide = {}, paths = after ? after.slice() : [], i, a, m, id, b, mb;
    for (i = 0; i < pos.length; i++) {
      a = pos[i];
      if (a.indexOf("...") > 0) {
        m = a.split("...");
        id = revParse(m[0] || "HEAD"); b = revParse(m[1] || "HEAD");
        if (!id || !b) badRev(a);
        starts.push(id, b);
        mb = mergeBase(id, b);
        if (mb) hideOf(mb, hide);
      } else if (a.indexOf("..") > 0 || a.slice(0, 2) === "..") {
        m = a.split("..");
        id = revParse(m[0] || "HEAD"); b = revParse(m[1] || "HEAD");
        if (!id || !b) badRev(a);
        starts.push(b);
        hideOf(id, hide);
      } else if (a.charAt(0) === "^" && revParse(a.slice(1))) {
        hideOf(revParse(a.slice(1)), hide);
      } else {
        id = revParse(a);
        if (id) starts.push(id);
        else if (after === null && (fs.exists(wtPath(relFromTop(a))) || loadIndex().e[relFromTop(a)] !== undefined)) paths.push(a);
        else badRev(a);
      }
    }
    return { starts: starts, hide: hide, paths: paths };
  }

  function graphRender(ids, textFor) {
    var cols = [], out = [];
    ids.forEach(function (id) {
      var c = commit(id), i = cols.indexOf(id), extra, parts, line, rest, k, a, b, lines, ps = c.parents, gap;
      if (i < 0) { cols.push(id); i = cols.length - 1; }
      extra = Math.max(0, ps.length - 1);
      gap = new Array(extra * 2 + 1).join(" ");
      parts = cols.map(function (x, n) { return n === i ? "*" : "|"; });
      line = parts.slice(0, i + 1).join(" ") + gap + (parts.length > i + 1 ? " " + parts.slice(i + 1).join(" ") : "");
      rest = cols.map(function () { return "|"; }).join(" ");
      lines = textFor(id);
      lines.forEach(function (t, n) { out.push((n === 0 ? line : rest + gap) + " " + t); });
      if (ps.length === 0) cols.splice(i, 1);
      else {
        cols[i] = ps[0];
        if (extra) {
          out.push(cols.slice(0, i).map(function () { return "|"; }).join(" ") + (i ? " " : "") + "|\\" + (cols.length > i + 1 ? " " + cols.slice(i + 1).map(function () { return "|"; }).join(" ") : "  "));
          for (k = 1; k < ps.length; k++) if (cols.indexOf(ps[k]) < 0) cols.splice(i + k, 0, ps[k]);
        }
      }
      for (a = 0; a < cols.length; a++) {
        for (b = a + 1; b < cols.length; b++) {
          if (cols[a] === cols[b]) {
            out.push(cols.map(function (x, n) { return (n === 0 || n === b ? "" : " ") + (n === b ? "/" : "|"); }).join(""));
            cols.splice(b, 1);
            b--;
          }
        }
      }
    });
    return out;
  }

  function parseWhen(s) {
    var m, units = { second: 1, minute: 60, hour: 3600, day: 86400, week: 604800, month: 2592000, year: 31536000 };
    if (!s) return null;
    if (s === "yesterday") return nowSec() - 86400;
    if (s === "now") return nowSec();
    m = /^(\d+)\s*(second|minute|hour|day|week|month|year)s?\s*ago$/.exec(s);
    if (m) return nowSec() - parseInt(m[1], 10) * units[m[2]];
    m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
    if (m) return Math.floor(Date.UTC(+m[1], +m[2] - 1, +m[3]) / 1000) - 11 * 3600;
    return null;
  }
  function cmdLog(args, isShow) {
    var a2 = args.map(function (x) { return /^-\d+$/.test(x) ? "--max-count=" + x.slice(1) : x; });
    var r = options(isShow ? "show" : "log", a2, ["--oneline oneline", "-n --max-count =max", "--graph graph", "--all all", "--stat stat", "-p -u --patch patch", "--format =fmt", "--pretty =fmt", "--decorate decorate", "--no-decorate nodeco", "--author =author", "--grep =grep", "--reverse reverse", "--no-merges nomerges", "--merges merges", "--name-only nameonly", "--name-status namestatus", "--abbrev-commit abbrev", "--date =date", "--first-parent fp", "-s --no-patch nopatch", "--no-color nocolor", "--color color", "--follow follow", "--numstat numstat", "--shortstat shortstat", "-U =U", "--skip =skip", "--branches branches", "--tags tags", "--no-abbrev-commit noabbrev", "--since --after =since", "--until --before =until"]);
    var st, ids, specs, fmt = null, o2, h, patch, prevPatch = false, hasBody, curTip, keepSet;
    needRepo(false);
    h = head();
    o2 = { deco: !r.opts.nodeco, date: r.opts.date ? r.opts.date.replace(/^format:.*/, "") : null };
    if (r.opts.fmt) {
      fmt = r.opts.fmt;
      if (fmt === "oneline") fmt = "%h%d %s";
      else if (/^t?format:/.test(fmt)) fmt = fmt.replace(/^t?format:/, "");
      else if (fmt === "short" || fmt === "medium" || fmt === "full" || fmt === "fuller") fmt = null;
    }
    if (r.opts.oneline) fmt = "%h%d %s";
    st = gatherRevs(r.pos, r.after);
    if (r.opts.all || r.opts.branches || r.opts.tags) {
      if (r.opts.all || r.opts.branches) branches().forEach(function (b) { st.starts.push(b.id); });
      if (r.opts.all || r.opts.tags) listRefs("refs/tags").forEach(function (t) { var p = peel(t.id); if (p) st.starts.push(p); });
      if (r.opts.all) { listRefs("refs/remotes").forEach(function (t) { st.starts.push(t.id); }); if (h.id) st.starts.push(h.id); }
    }
    if (!st.starts.length) {
      if (!h.id) fatal("your current branch '" + h.branch + "' does not have any commits yet");
      st.starts = [h.id];
    }
    if (isShow) {
      ids = [];
      r.pos.forEach(function (x) { var id = revParse(x); if (id) ids.push(id); });
      if (!ids.length) ids = [h.id];
    } else ids = logWalk(st.starts, st.hide);
    if (r.opts.fp && !isShow) {
      keepSet = {}; curTip = st.starts[0];
      while (curTip && commit(curTip)) { keepSet[curTip] = 1; curTip = commit(curTip).parents[0]; }
      ids = ids.filter(function (x) { return keepSet[x]; });
    }
    specs = st.paths.length ? mkSpecs(st.paths) : null;
    ids = ids.filter(function (id) {
      var c0 = commit(id), mine, par;
      if (r.opts.nomerges && c0.parents.length > 1) return false;
      if (r.opts.merges && c0.parents.length < 2) return false;
      if (r.opts.author && (c0.author.n + " <" + c0.author.e + ">").indexOf(r.opts.author) < 0) return false;
      if (r.opts.grep && c0.msg.indexOf(r.opts.grep) < 0) return false;
      if (specs) {
        mine = c0.files;
        par = c0.parents.length ? c0.parents.map(function (p) { return filesOf(p); }) : [{}];
        return par.every(function (pf) {
          var k = {};
          Object.keys(mine).concat(Object.keys(pf)).forEach(function (p) { if (specs.test(p) && mine[p] !== pf[p]) k[p] = 1; });
          return Object.keys(k).length > 0;
        });
      }
      return true;
    });
    var since = parseWhen(r.opts.since), until = parseWhen(r.opts.until);
    if (since !== null) ids = ids.filter(function (id) { return commit(id).committer.t >= since; });
    if (until !== null) ids = ids.filter(function (id) { return commit(id).committer.t <= until; });
    if (r.opts.skip) ids = ids.slice(parseInt(r.opts.skip, 10));
    if (r.opts.max !== undefined) ids = ids.slice(0, parseInt(r.opts.max, 10));
    if (r.opts.reverse) ids.reverse();
    patch = isShow ? !(r.opts.nopatch || r.opts.stat || r.opts.nameonly || r.opts.namestatus || r.opts.numstat || r.opts.shortstat) : !!(r.opts.patch && !r.opts.nopatch);
    hasBody = patch || r.opts.stat || r.opts.nameonly || r.opts.namestatus || r.opts.numstat || r.opts.shortstat;
    function bodyFor(id) {
      var c0 = commit(id), ch0 = specs ? commitChanges(c0).filter(function (x) { return specs.test(x.path); }) : commitChanges(c0), s = "";
      if (!ch0.length) return "";
      if (r.opts.nameonly) s = ch0.map(function (x) { return x.path; }).join("\n") + "\n";
      else if (r.opts.namestatus) s = ch0.map(function (x) { return x.st === "R" ? "R" + (x.sim < 100 ? "0" + x.sim : x.sim) + "\t" + x.oldPath + "\t" + x.path : x.st + "\t" + x.path; }).join("\n") + "\n";
      else if (r.opts.numstat) { fillTexts(ch0); s = ch0.map(function (x) { var n = countChanges(x.a, x.b); return n[0] + "\t" + n[1] + "\t" + x.path; }).join("\n") + "\n"; }
      else if (r.opts.stat) s = statBlock(ch0, false) + "\n";
      else if (r.opts.shortstat) s = statBlock(ch0, false, true) + "\n";
      else if (patch) { fillTexts(ch0); s = ch0.map(function (x) { return fmtChange(x, r.opts.U ? parseInt(r.opts.U, 10) : 3); }).join(""); }
      return s;
    }
    function textFor(id) {
      var c0 = commit(id), t, b;
      if (fmt !== null) {
        t = formatCommit(c0, fmt, o2);
        b = hasBody ? bodyFor(id) : "";
        return (t + (b ? "\n" + b.replace(/\n$/, "") : "")).split("\n");
      }
      return commitHeader(c0, o2).split("\n");
    }
    if (r.opts.graph) {
      graphRender(ids, textFor).forEach(function (l) { o(l); });
      return 0;
    }
    ids.forEach(function (id, n) {
      var c0 = commit(id), t, b;
      if (fmt !== null) {
        t = formatCommit(c0, fmt, o2);
        b = hasBody ? bodyFor(id) : "";
        o(t);
        if (b) io.out(b);
        return;
      }
      t = commitHeader(c0, o2);
      b = hasBody ? bodyFor(id) : "";
      if (n > 0 && !prevPatch) o("");
      o(t);
      if (b) {
        o("");
        io.out(b);
        prevPatch = patch;
      } else prevPatch = false;
    });
    return 0;
  }

  function showTag(name, tid) {
    var t = JSON.parse(getObjAt(gd, tid).body);
    o("tag " + name);
    o("Tagger: " + t.tagger.n + " <" + t.tagger.e + ">");
    o("Date:   " + fmtDate(t.tagger.t, t.tagger.z));
    o("");
    o(t.msg.replace(/\n+$/, ""));
    o("");
  }
  function cmdShow(args) {
    var i, spec, m, id, files, path, ref, ob;
    needRepo(false);
    for (i = 0; i < args.length; i++) {
      spec = args[i];
      if (spec.charAt(0) === "-") continue;
      m = /^([^:]*):(.*)$/.exec(spec);
      if (m) {
        id = revParse(m[1] || "HEAD");
        if (!id) badRev(spec);
        path = m[2].replace(/^\.\//, "");
        files = filesOf(id);
        if (files[path] === undefined) fatal("path '" + path + "' does not exist in '" + (m[1] || "HEAD") + "'");
        io.out(blobText(files[path]));
        return 0;
      }
      ref = resolveBase(spec);
      ob = ref ? getObjAt(gd, ref) : null;
      if (ob && ob.type === "tag") showTag(spec, ref);
    }
    return cmdLog(args, true);
  }

  function cmdDiff(args) {
    var r = options("diff", args, ["--cached --staged staged", "--stat stat", "--name-only nameonly", "--name-status namestatus", "--numstat numstat", "--shortstat shortstat", "-U --unified =U", "--exit-code ec", "--quiet quiet", "--no-color nocolor", "--color color", "-p --patch patch", "--no-renames noren", "-M --find-renames fr", "--no-ext-diff ned", "-w --ignore-all-space ws", "--summary summary"]);
    var revs = [], paths = r.after ? r.after.slice() : [], A, B, I, H, ch, specs, ctxN, unm = [];
    needRepo();
    I = loadIndex(); H = headId();
    r.pos.forEach(function (x) {
      var m, id, id2, rel;
      if (r.after === null && revs.length < 2 && x.indexOf("...") > 0) { m = x.split("..."); id = revParse(m[0] || "HEAD"); id2 = revParse(m[1] || "HEAD"); if (!id || !id2) badRev(x); revs.push(mergeBase(id, id2), id2); return; }
      if (r.after === null && revs.length < 2 && x.indexOf("..") > 0) { m = x.split(".."); id = revParse(m[0] || "HEAD"); id2 = revParse(m[1] || "HEAD"); if (!id || !id2) badRev(x); revs.push(id, id2); return; }
      id = revs.length < 2 ? revParse(x) : null;
      if (id) { revs.push(id); return; }
      rel = relFromTop(x);
      if (r.after === null && (fs.exists(wtPath(rel)) || Object.keys(I.e).some(function (p) { return p === rel || p.indexOf(rel + "/") === 0; }))) paths.push(x);
      else badRev(x);
    });
    specs = paths.length ? mkSpecs(paths) : null;
    function keep(p) { return !specs || specs.test(p); }
    function workSide(Amap, candidates) {
      var res = [];
      candidates.sort().forEach(function (p) {
        var w, aid, bid;
        if (!keep(p) || I.u[p]) return;
        w = readWork(p);
        aid = Amap[p] || null;
        if (w === null) { if (aid) res.push({ path: p, st: "D", aid: aid, bid: null }); return; }
        bid = aid && blobText(aid) === w ? aid : hashText("blob", w);
        if (aid === bid) return;
        res.push({ path: p, st: aid ? "M" : "A", aid: aid, bid: bid, b: w });
      });
      return res;
    }
    if (revs.length >= 2) { A = filesOf(revs[0]); B = filesOf(revs[1]); ch = treeDiff(A, B, r.opts.noren); }
    else if (r.opts.staged) { A = revs.length ? filesOf(revs[0]) : filesOf(H); ch = treeDiff(A, I.e, r.opts.noren); }
    else if (revs.length === 1) {
      A = filesOf(revs[0]);
      ch = workSide(A, uniq(Object.keys(A).concat(Object.keys(I.e))));
      if (!r.opts.noren) ch = detectRenames(ch);
    } else {
      ch = workSide(I.e, Object.keys(I.e));
      Object.keys(I.u).sort().forEach(function (p) { if (keep(p)) unm.push(p); });
    }
    ch = ch.filter(function (c) { return keep(c.path); });
    if (r.opts.quiet) return ch.length ? 1 : 0;
    ctxN = r.opts.U !== undefined ? parseInt(r.opts.U, 10) : 3;
    unm.forEach(function (p) { o("* Unmerged path " + p); });
    if (!ch.length) return r.opts.ec && unm.length ? 1 : 0;
    if (r.opts.nameonly) o(ch.map(function (c) { return c.path; }).join("\n"));
    else if (r.opts.namestatus) o(ch.map(function (c) { return c.st === "R" ? "R" + (c.sim < 100 ? "0" + c.sim : c.sim) + "\t" + c.oldPath + "\t" + c.path : c.st + "\t" + c.path; }).join("\n"));
    else if (r.opts.numstat) { fillTexts(ch); o(ch.map(function (c) { var n = countChanges(c.a, c.b); return n[0] + "\t" + n[1] + "\t" + c.path; }).join("\n")); }
    else if (r.opts.stat) o(statBlock(ch, !!r.opts.summary));
    else if (r.opts.shortstat) o(statBlock(ch, false, true));
    else { fillTexts(ch); io.out(ch.map(function (c) { return fmtChange(c, ctxN); }).join("")); }
    return r.opts.ec ? 1 : 0;
  }

  function validRefName(n) { return /^[^\s~^:?*\[\\]+$/.test(n) && !/\.\.|\/$|^\/|\.lock$|^-/.test(n); }
  function cmdBranch(args) {
    var r = options("branch", args, ["-d --delete del", "-D delF", "-m --move mv", "-M mvF", "-a --all all", "-r --remotes remotes", "-v -vv --verbose verbose", "-f --force force", "--show-current showCurrent", "-u --set-upstream-to =upstream", "--unset-upstream unsetUp", "--list -l list", "-q --quiet quiet", "-c --copy copy", "--merged merged", "--no-merged nomerged", "--contains =contains", "-t --track track", "--no-track notrack"]);
    var pos = r.pos.concat(r.after || []), h, list, width = 0, out = [], vv = args.indexOf("-vv") >= 0;
    needRepo(false);
    h = head();
    if (r.opts.showCurrent) { if (!h.detached) o(h.branch); return 0; }
    if (r.opts.upstream !== undefined) {
      var bn = pos[0] || h.branch, upn = r.opts.upstream, rr = upn.split("/");
      if (!bn || !readRef("refs/heads/" + bn)) fatal("branch '" + bn + "' does not exist");
      if (!readRef("refs/remotes/" + upn) && !readRef("refs/heads/" + upn)) fatal("the requested upstream branch '" + upn + "' does not exist");
      if (readRef("refs/remotes/" + upn)) { cfgWriteLocal("branch." + bn + ".remote", rr[0]); cfgWriteLocal("branch." + bn + ".merge", "refs/heads/" + rr.slice(1).join("/")); }
      else { cfgWriteLocal("branch." + bn + ".remote", "."); cfgWriteLocal("branch." + bn + ".merge", "refs/heads/" + upn); }
      o("branch '" + bn + "' set up to track '" + upn + "'.");
      return 0;
    }
    if (r.opts.unsetUp) {
      var ub = pos[0] || h.branch;
      cfgRemoveLocal(function (en) { return en.sec === "branch" && en.sub === ub && (en.key === "remote" || en.key === "merge"); });
      return 0;
    }
    if (r.opts.del || r.opts.delF) {
      var rc = 0;
      if (!pos.length) fatal("branch name required");
      pos.forEach(function (n) {
        var id = readRef("refs/heads/" + n);
        if (r.opts.remotes) {
          id = readRef("refs/remotes/" + n);
          if (!id) { e("error: remote-tracking branch '" + n + "' not found."); rc = 1; return; }
          delRef("refs/remotes/" + n);
          o("Deleted remote-tracking branch " + n + " (was " + abbr(id) + ").");
          return;
        }
        if (!id) { e("error: branch '" + n + "' not found."); rc = 1; return; }
        if (!h.detached && h.branch === n) { e("error: cannot delete branch '" + n + "' used by worktree at '" + (top || gd) + "'"); rc = 1; return; }
        if (!r.opts.delF && !r.opts.force && !(h.id && isAncestor(id, h.id))) {
          e("error: the branch '" + n + "' is not fully merged\nhint: If you are sure you want to delete it, run 'git branch -D " + n + "'\nhint: Disable this message with \"git config advice.forceDeleteBranch false\"");
          rc = 1; return;
        }
        delRef("refs/heads/" + n);
        cfgRemoveLocal(function (en) { return en.sec === "branch" && en.sub === n; });
        o("Deleted branch " + n + " (was " + abbr(id) + ").");
      });
      return rc;
    }
    if (r.opts.mv || r.opts.mvF) {
      var oldn = pos.length > 1 ? pos[0] : h.branch, newn = pos.length > 1 ? pos[1] : pos[0], oid, ce;
      if (!newn) fatal("branch name required");
      oid = readRef("refs/heads/" + oldn);
      if (!oid) {
        if (h.branch === oldn && !h.id) { setHeadBranch(newn); return 0; }
        e("error: refname refs/heads/" + oldn + " not found");
        die(128, "fatal: Branch rename failed");
      }
      if (readRef("refs/heads/" + newn) && !r.opts.mvF && !r.opts.force) fatal("a branch named '" + newn + "' already exists");
      writeRef("refs/heads/" + newn, oid);
      if (oldn !== newn) delRef("refs/heads/" + oldn);
      if (!h.detached && h.branch === oldn) setHeadBranch(newn);
      ce = readCfg(gd + "/config");
      ce.forEach(function (en) { if (en.sec === "branch" && en.sub === oldn) en.sub = newn; });
      put(gd + "/config", cfgSerialize(ce));
      return 0;
    }
    if (r.opts.copy) {
      var src = pos.length > 1 ? pos[0] : h.branch, dst = pos.length > 1 ? pos[1] : pos[0];
      if (!readRef("refs/heads/" + src)) fatal("no branch named '" + src + "'");
      writeRef("refs/heads/" + dst, readRef("refs/heads/" + src));
      return 0;
    }
    if (pos.length && !r.opts.list && !r.opts.merged && !r.opts.nomerged && !r.opts.contains) {
      var name = pos[0], startRef = pos[1] || null, sid;
      if (!validRefName(name)) fatal("'" + name + "' is not a valid branch name");
      if (readRef("refs/heads/" + name) && !r.opts.force) fatal("a branch named '" + name + "' already exists");
      sid = startRef ? revParse(startRef) : h.id;
      if (!sid) fatal("not a valid object name: '" + (startRef || h.branch) + "'");
      writeRef("refs/heads/" + name, sid);
      if (startRef && !r.opts.notrack && readRef("refs/remotes/" + startRef)) {
        var sp = startRef.split("/");
        cfgWriteLocal("branch." + name + ".remote", sp[0]); cfgWriteLocal("branch." + name + ".merge", "refs/heads/" + sp.slice(1).join("/"));
        o("branch '" + name + "' set up to track '" + startRef + "'.");
      }
      return 0;
    }
    list = [];
    if (!r.opts.remotes) branches().forEach(function (x) { list.push({ name: x.name, id: x.id, cur: !h.detached && x.name === h.branch, show: x.name }); });
    if (r.opts.remotes || r.opts.all) {
      listRefs("refs/remotes").forEach(function (x) { list.push({ name: x.name.slice(13), id: x.id, show: (r.opts.all ? "remotes/" : "") + x.name.slice(13), remote: true }); });
      (fs.isDir(gd + "/refs/remotes") ? fs.list(gd + "/refs/remotes") : []).forEach(function (rn) {
        var t = fs.read(gd + "/refs/remotes/" + rn + "/HEAD");
        if (t && t.indexOf("ref: ") === 0) list.push({ name: rn + "/HEAD", id: null, show: (r.opts.all ? "remotes/" : "") + rn + "/HEAD -> " + t.trim().replace(/^ref: refs\/remotes\//, ""), remote: true, sym: true });
      });
    }
    list.sort(function (a, b) {
      if (!!a.remote !== !!b.remote) return a.remote ? 1 : -1;
      return strCmp(a.show.replace(/^remotes\//, ""), b.show.replace(/^remotes\//, ""));
    });
    if (r.opts.list && pos.length) list = list.filter(function (x) { return globRe(pos[0], true).test(x.name); });
    if (r.opts.merged || r.opts.nomerged) {
      var mt = pos[0] ? revParse(pos[0]) : h.id;
      list = list.filter(function (x) { return x.id && ((mt && isAncestor(x.id, mt)) === !!r.opts.merged); });
    }
    if (r.opts.contains) { var cid = revParse(r.opts.contains); list = list.filter(function (x) { return x.id && cid && isAncestor(cid, x.id); }); }
    if (h.detached && !r.opts.remotes) list.unshift({ show: "(HEAD detached at " + abbr(h.id) + ")", cur: true, id: h.id, name: "", det: true });
    list.forEach(function (x) { width = Math.max(width, x.show.length); });
    list.forEach(function (x) {
      var line = (x.cur ? "* " : "  ") + x.show, c, up, info = "", ab;
      if (r.opts.verbose && !x.sym) {
        c = commit(x.id);
        up = !x.remote && !x.det ? upstream(x.name) : null;
        if (up && vv && !up.local) {
          if (readRef(up.ref)) {
            ab = aheadBehind(x.id, readRef(up.ref));
            info = "[" + up.name + (ab[0] || ab[1] ? ": " + (ab[0] ? "ahead " + ab[0] : "") + (ab[0] && ab[1] ? ", " : "") + (ab[1] ? "behind " + ab[1] : "") : "") + "] ";
          } else info = "[" + up.name + ": gone] ";
        }
        line = (x.cur ? "* " : "  ") + pad(x.show, width) + " " + abbr(x.id) + " " + info + msgLines(c.msg)[0];
      }
      out.push(line);
    });
    if (out.length) o(out.join("\n"));
    return 0;
  }

  function cmdTag(args) {
    var r = options("tag", args, ["-a --annotate annotate", "-d --delete del", "-l --list list", "-m --message =msg*", "-f --force force", "-n =n", "-F --file =file", "-s sign", "--sort =sort", "-v verify", "--contains =contains", "-i ci", "--points-at =pointsAt"]);
    var pos = r.pos.concat(r.after || []), name, target, tags, rc = 0, h, existing, tid, tagger, msg, raw, cid;
    needRepo(false);
    h = head();
    if (r.opts.del) {
      pos.forEach(function (n) {
        var id = readRef("refs/tags/" + n);
        if (!id) { e("error: tag '" + n + "' not found."); rc = 1; return; }
        delRef("refs/tags/" + n);
        o("Deleted tag '" + n + "' (was " + abbr(id) + ")");
      });
      return rc;
    }
    if (!pos.length || r.opts.list) {
      tags = listRefs("refs/tags").map(function (t) { return t.name.slice(10); });
      if (pos.length) tags = tags.filter(function (t) { return globRe(pos[0], true).test(t); });
      if (r.opts.contains) {
        cid = revParse(r.opts.contains);
        tags = tags.filter(function (t) { var p = peel(readRef("refs/tags/" + t)); return p && cid && isAncestor(cid, p); });
      }
      if (r.opts.n !== undefined) {
        tags.forEach(function (t) {
          var id = readRef("refs/tags/" + t), ob = getObjAt(gd, id), m;
          m = ob && ob.type === "tag" ? msgLines(JSON.parse(ob.body).msg)[0] : msgLines(commit(id).msg)[0];
          o(pad(t, Math.max(16, t.length + 1)) + m);
        });
        return 0;
      }
      if (tags.length) o(tags.join("\n"));
      return 0;
    }
    name = pos[0];
    if (!validRefName(name)) fatal("'" + name + "' is not a valid tag name.");
    existing = readRef("refs/tags/" + name);
    if (existing && !r.opts.force) fatal("tag '" + name + "' already exists");
    target = pos[1] ? revParse(pos[1]) : h.id;
    if (!target) fatal(pos[1] ? "Failed to resolve '" + pos[1] + "' as a valid ref." : "Failed to resolve 'HEAD' as a valid ref.");
    if (r.opts.annotate || r.opts.msg || r.opts.file || r.opts.sign) {
      if (r.opts.msg) msg = r.opts.msg.join("\n\n");
      else if (r.opts.file) msg = fs.read(joinPath(cwd, r.opts.file)) || "";
      else die(128, "hint: Waiting for your editor to close the file...\nfatal: this simulator has no editor; use git tag -a " + name + " -m \"message\"");
      tagger = identity();
      msg = cleanMsg(msg, false) + "\n";
      raw = "object " + target + "\ntype commit\ntag " + name + "\ntagger " + identStr(tagger) + "\n\n" + msg;
      tid = hashText("tag", raw);
      putObjAt(gd, tid, "tag", JSON.stringify({ object: target, name: name, tagger: tagger, msg: msg }));
      writeRef("refs/tags/" + name, tid);
    } else writeRef("refs/tags/" + name, target);
    if (existing && r.opts.force) o("Updated tag '" + name + "' (was " + abbr(existing) + ")");
    decoCache = null;
    return 0;
  }

  function trackingNote(branch) {
    var L = trackingLines(branch);
    if (L.length && L[L.length - 1] === "") L.pop();
    if (L.length) e(L.join("\n"));
  }
  function applyTree(T, mode, verb) {
    var I = loadIndex(), H = filesOf(headId()), force = mode === "force";
    var keys = uniq(Object.keys(H).concat(Object.keys(T), force ? Object.keys(I.e) : [])), bad = [], untr = [], msg = [], tail;
    if (!force) keys.forEach(function (p) {
      var iv, w, wm;
      if (H[p] === T[p]) return;
      iv = I.e[p]; w = readWork(p);
      wm = iv === undefined ? w === null : (w !== null && w === blobText(iv));
      if (iv === T[p] && wm) return;
      if (iv === undefined && H[p] === undefined) { if (w !== null && T[p] !== undefined && w !== blobText(T[p])) untr.push(p); return; }
      if (iv !== H[p] || !wm) bad.push(p);
    });
    tail = verb === "merge" ? "merge." : "switch branches.";
    if (bad.length) msg.push("error: Your local changes to the following files would be overwritten by " + verb + ":\n\t" + bad.map(disp).join("\n\t") + "\nPlease commit your changes or stash them before you " + tail);
    if (untr.length) msg.push("error: The following untracked working tree files would be overwritten by " + verb + ":\n\t" + untr.map(disp).join("\n\t") + "\nPlease move or remove them before you " + tail);
    if (msg.length) { e(msg.join("\n") + "\nAborting"); return false; }
    keys.forEach(function (p) {
      var w;
      if (!force && H[p] === T[p]) return;
      if (T[p] !== undefined) {
        w = readWork(p);
        if (w === null || w !== blobText(T[p])) { if (fs.isDir(wtPath(p))) fs.remove(wtPath(p)); put(wtPath(p), blobText(T[p])); }
        I.e[p] = T[p];
      } else {
        if (fs.exists(wtPath(p)) && !fs.isDir(wtPath(p))) fs.remove(wtPath(p));
        delete I.e[p];
        pruneDirs(p);
      }
      delete I.u[p];
    });
    if (force) Object.keys(I.u).forEach(function (p) { delete I.u[p]; });
    saveIndex();
    return true;
  }
  function requireResolved() {
    var p;
    if (hasUnmerged()) {
      p = Object.keys(loadIndex().u).sort();
      die(1, p.map(function (x) { return disp(x) + ": needs merge"; }).join("\n") + "\nerror: you need to resolve your current index first");
    }
  }
  function markPrev() {
    var h = head();
    put(gd + "/PREV_HEAD", h.detached ? h.id : h.branch);
  }
  function prevNote(h) { if (h.detached && h.id && commit(h.id)) e("Previous HEAD position was " + abbr(h.id) + " " + subj(h.id)); }
  function enterBranch(name) {
    var h = head(), tid = readRef("refs/heads/" + name);
    requireResolved();
    if (!h.detached && h.branch === name) { e("Already on '" + name + "'"); trackingNote(name); return 0; }
    if (!applyTree(filesOf(tid), "switch", "checkout")) return 1;
    prevNote(h);
    markPrev();
    setHeadBranch(name);
    decoCache = null;
    e("Switched to branch '" + name + "'");
    trackingNote(name);
    return 0;
  }
  function createBranch(name, startSpec, force, track) {
    var h = head(), sid, exists = readRef("refs/heads/" + name), sp;
    requireResolved();
    if (!validRefName(name)) fatal("'" + name + "' is not a valid branch name");
    if (exists && !force) fatal("a branch named '" + name + "' already exists");
    sid = startSpec ? revParse(startSpec) : h.id;
    if (startSpec && !sid) fatal("invalid reference: " + startSpec);
    if (sid) {
      if (!applyTree(filesOf(sid), "switch", "checkout")) return 1;
      writeRef("refs/heads/" + name, sid);
    }
    prevNote(h);
    markPrev();
    setHeadBranch(name);
    decoCache = null;
    if (startSpec && track !== false && readRef("refs/remotes/" + startSpec)) {
      sp = startSpec.split("/");
      cfgWriteLocal("branch." + name + ".remote", sp[0]);
      cfgWriteLocal("branch." + name + ".merge", "refs/heads/" + sp.slice(1).join("/"));
      o("branch '" + name + "' set up to track '" + startSpec + "'.");
    }
    e("Switched to a new branch '" + name + "'");
    return 0;
  }
  function detachTo(id, quiet) {
    var h = head(), old = h.id;
    requireResolved();
    if (!applyTree(filesOf(id), "switch", "checkout")) return 1;
    markPrev();
    setHeadDetached(id);
    decoCache = null;
    if (quiet) return 0;
    if (h.detached && old && old !== id) e("Previous HEAD position was " + abbr(old) + " " + subj(old));
    else if (!h.detached) e("Note: switching to '" + abbr(id) + "'.\n\nYou are in 'detached HEAD' state. You can look around, make experimental\nchanges and commit them, and you can discard any commits you make in this\nstate without impacting any branches by switching back to a branch.\n\nIf you want to create a new branch to retain commits you create, you may\ndo so (now or later) by using -c with the switch command. Example:\n\n  git switch -c <new-branch-name>\n\nOr undo this operation with:\n\n  git switch -\n\nTurn off this advice by setting config variable advice.detachedHead to false\n");
    e("HEAD is now at " + abbr(id) + " " + subj(id));
    return 0;
  }
  function remoteBranchFor(name) {
    var hits = [];
    remoteNames().forEach(function (rn) { if (readRef("refs/remotes/" + rn + "/" + name)) hits.push(rn + "/" + name); });
    return hits.length === 1 ? hits[0] : null;
  }

  function restoreFiles(src, list, doIndex, doWork, from) {
    var I = loadIndex(), specs = list.map(mkSpecObj), keys = uniq(Object.keys(src).concat(from === "index" ? [] : Object.keys(I.e))), matched = {}, n = 0;
    specs.forEach(function (s) {
      var m = keys.filter(function (p) { return s.test(p); });
      if (!m.length) die(1, "error: pathspec '" + s.raw + "' did not match any file(s) known to git");
      m.forEach(function (p) { matched[p] = 1; });
    });
    Object.keys(matched).sort().forEach(function (p) {
      var w;
      if (I.u[p] && from === "index" && doWork) die(1, "error: path '" + disp(p) + "' is unmerged");
      if (src[p] !== undefined) {
        if (doIndex) { I.e[p] = src[p]; delete I.u[p]; }
        if (doWork) {
          w = readWork(p);
          if (w === null || w !== blobText(src[p])) { if (fs.isDir(wtPath(p))) fs.remove(wtPath(p)); put(wtPath(p), blobText(src[p])); }
        }
      } else {
        if (doIndex) delete I.e[p];
        if (doWork && fs.exists(wtPath(p))) { fs.remove(wtPath(p)); pruneDirs(p); }
      }
      n++;
    });
    saveIndex();
    return n;
  }

  function cmdCheckout(args) {
    var r = options("checkout", args, ["-b =newb", "-B =newB", "-f --force force", "-q --quiet quiet", "--detach detach", "-t --track track", "--no-track notrack", "--ours ours", "--theirs theirs", "-m --merge merge", "-p --patch patch", "--orphan =orphan"]);
    var pos = r.pos, after = r.after, tgt, id, rb, n, src;
    needRepo();
    if (r.opts.patch) die(1, "error: interactive checkout (-p) is not supported in this simulator");
    if (after !== null) {
      src = pos[0] ? revParse(pos[0]) : null;
      if (pos[0] && !src) badRev(pos[0]);
      if (!after.length) fatal("you must specify path(s) to restore");
      n = restoreFiles(src ? filesOf(src) : loadIndex().e, after, true, true, src ? "tree" : "index");
      if (!r.opts.quiet) e("Updated " + plural(n, "path") + " from " + (src ? abbr(src) : "the index"));
      return 0;
    }
    if (r.opts.newb !== undefined || r.opts.newB !== undefined) return createBranch(r.opts.newb !== undefined ? r.opts.newb : r.opts.newB, pos[0] || null, r.opts.newB !== undefined, !r.opts.notrack);
    if (r.opts.orphan !== undefined) fatal("--orphan is not supported in this simulator");
    if (!pos.length) return 0;
    tgt = pos[0];
    if (readRef("refs/heads/" + tgt) && !/^refs\//.test(tgt)) {
      if (pos.length > 1) { id = revParse(tgt); n = restoreFiles(filesOf(id), pos.slice(1), true, true, "tree"); e("Updated " + plural(n, "path") + " from " + abbr(id)); return 0; }
      return enterBranch(tgt);
    }
    rb = pos.length === 1 && remoteBranchFor(tgt);
    if (rb) return createBranch(tgt, rb, false, true);
    id = revParse(tgt);
    if (id && !(pos.length === 1 && loadIndex().e[relFromTop(tgt)] !== undefined && !/^[0-9a-f]{7,40}$/.test(tgt))) {
      if (pos.length > 1) { n = restoreFiles(filesOf(id), pos.slice(1), true, true, "tree"); e("Updated " + plural(n, "path") + " from " + abbr(id)); return 0; }
      return detachTo(id, r.opts.quiet);
    }
    n = restoreFiles(loadIndex().e, pos, false, true, "index");
    if (!r.opts.quiet) e("Updated " + plural(n, "path") + " from the index");
    return 0;
  }

  function cmdSwitch(args) {
    var r = options("switch", args, ["-c --create =create", "-C --force-create =forceCreate", "--detach -d detach", "-f --force force", "-q --quiet quiet", "-t --track track", "--no-track notrack", "--orphan =orphan", "--discard-changes force"]);
    var pos = r.pos, name = pos[0], id, rb, prev;
    needRepo();
    if (r.opts.create !== undefined || r.opts.forceCreate !== undefined) return createBranch(r.opts.create !== undefined ? r.opts.create : r.opts.forceCreate, pos[0] || null, r.opts.forceCreate !== undefined, !r.opts.notrack);
    if (!name) fatal("missing branch or commit argument");
    if (name === "-") {
      prev = fs.read(gd + "/PREV_HEAD");
      if (!prev) fatal("invalid reference: @{-1}");
      prev = prev.trim();
      if (readRef("refs/heads/" + prev)) return enterBranch(prev);
      return detachTo(prev);
    }
    if (r.opts.detach) {
      id = revParse(name);
      if (!id) fatal("invalid reference: " + name);
      return detachTo(id);
    }
    if (readRef("refs/heads/" + name)) return enterBranch(name);
    rb = remoteBranchFor(name);
    if (rb) return createBranch(name, rb, false, true);
    id = revParse(name);
    if (id) die(128, "fatal: a branch is expected, got " + (readRef("refs/tags/" + name) ? "tag" : "commit") + " '" + name + "'\nhint: If you want to detach HEAD at the commit, try again with the --detach option.");
    fatal("invalid reference: " + name);
  }

  function cmdRestore(args) {
    var r = options("restore", args, ["-s --source =source", "-S --staged staged", "-W --worktree worktree", "-q --quiet quiet", "-p --patch patch", "--ours ours", "--theirs theirs", "--no-overlay noov", "--overlay ov"]);
    var list = r.pos.concat(r.after || []), src, doIdx = !!r.opts.staged, doWork = !!r.opts.worktree || !r.opts.staged, srcFiles, from;
    needRepo();
    if (r.opts.patch) die(1, "error: interactive restore (-p) is not supported in this simulator");
    if (!list.length) fatal("you must specify path(s) to restore");
    if (r.opts.source) {
      src = revParse(r.opts.source);
      if (!src) fatal("could not resolve " + r.opts.source);
      srcFiles = filesOf(src); from = "tree";
    } else if (doIdx) { srcFiles = filesOf(headId()); from = "tree"; }
    else { srcFiles = loadIndex().e; from = "index"; }
    restoreFiles(srcFiles, list, doIdx, doWork, from);
    return 0;
  }

  function unstagedLines() {
    var I = loadIndex(), L = [];
    Object.keys(I.e).sort().forEach(function (p) {
      var t = readWork(p);
      if (t === null) L.push("D\t" + p); else if (t !== blobText(I.e[p])) L.push("M\t" + p);
    });
    return L;
  }
  function removeMergeState() {
    ["MERGE_HEAD", "MERGE_MSG", "MERGE_MODE"].forEach(function (n) { if (fs.exists(gd + "/" + n)) fs.remove(gd + "/" + n); });
  }
  function cmdReset(args) {
    var r = options("reset", args, ["--soft soft", "--mixed mixed", "--hard hard", "--merge merge", "--keep keep", "-q --quiet quiet", "-p --patch patch", "-N intent", "--no-refresh nr"]);
    var pos = r.pos, paths = r.after ? r.after.slice() : [], revSpec = null, target, I, H, h, F, mode, lines, rel;
    needRepo();
    if (r.opts.patch) die(1, "error: interactive reset (-p) is not supported in this simulator");
    I = loadIndex(); h = head(); H = h.id;
    if (r.after !== null) { if (pos[0]) revSpec = pos[0]; }
    else if (pos.length) {
      rel = relFromTop(pos[0]);
      if (revParse(pos[0])) { revSpec = pos[0]; paths = pos.slice(1); }
      else if (fs.exists(wtPath(rel)) || I.e[rel] !== undefined || Object.keys(I.e).some(function (p) { return p.indexOf(rel + "/") === 0; }) || (H && filesOf(H)[rel] !== undefined)) paths = pos;
      else badRev(pos[0]);
    }
    mode = r.opts.hard ? "hard" : r.opts.soft ? "soft" : r.opts.merge ? "merge" : r.opts.keep ? "keep" : "mixed";
    if (revSpec) { target = revParse(revSpec); if (!target) badRev(revSpec); } else target = H;
    if (paths.length) {
      if (mode === "soft" || mode === "hard") fatal("Cannot do " + mode + " reset with paths.");
      restoreFiles(target ? filesOf(target) : {}, paths, true, false, "tree");
      lines = unstagedLines();
      if (!r.opts.quiet && lines.length) o("Unstaged changes after reset:\n" + lines.join("\n"));
      return 0;
    }
    if (!target) {
      if (mode === "mixed" && !H) return 0;
      fatal("Failed to resolve '" + (revSpec || "HEAD") + "' as a valid ref.");
    }
    if (H) put(gd + "/ORIG_HEAD", H + "\n");
    F = filesOf(target);
    if (mode === "hard" || mode === "merge" || mode === "keep") {
      applyTree(F, "force", "reset");
      removeMergeState();
    } else if (mode === "mixed") {
      I.e = {};
      Object.keys(F).forEach(function (p) { I.e[p] = F[p]; });
      I.u = {};
      saveIndex();
    }
    moveHead(target);
    decoCache = null;
    if (mode === "hard") { if (!r.opts.quiet) o("HEAD is now at " + abbr(target) + " " + subj(target)); }
    else if (mode === "mixed" && !r.opts.quiet) {
      lines = unstagedLines();
      if (lines.length) o("Unstaged changes after reset:\n" + lines.join("\n"));
    }
    return 0;
  }

  function cmdClean(args) {
    var r = options("clean", args, ["-n --dry-run dry", "-f --force force", "-d dirs", "-x x", "-X X", "-q --quiet quiet", "-i --interactive inter", "-e --exclude =exclude*"]);
    var list, ign, specs;
    needRepo();
    if (r.opts.inter) die(1, "error: interactive clean is not supported in this simulator");
    if (!r.opts.force && !r.opts.dry) die(128, "fatal: clean.requireForce defaults to true and neither -i, -n, nor -f given; refusing to clean");
    if (r.opts.X) {
      ign = {};
      untrackedList(false).forEach(function (p) { ign[p] = 1; });
      list = untrackedList(true).filter(function (p) { return !ign[p]; });
    } else list = untrackedList(!!r.opts.x);
    specs = mkSpecs(r.pos.concat(r.after || []));
    list = list.filter(function (p) {
      var q = p.replace(/\/$/, "");
      if (!r.pos.length && !r.after && cwdRel && q !== cwdRel && q.indexOf(cwdRel + "/") !== 0) return false;
      return specs.test(q);
    });
    list.forEach(function (p) {
      var isDir = p.slice(-1) === "/", q = p.replace(/\/$/, "");
      if (isDir && !r.opts.dirs) return;
      if (r.opts.dry) { o("Would remove " + disp(p)); return; }
      fs.remove(wtPath(q));
      pruneDirs(q);
      if (!r.opts.quiet) o("Removing " + disp(p));
    });
    return 0;
  }

  function loadStash() {
    var t = fs.read(gd + "/stash.json");
    try { return t ? JSON.parse(t) : []; } catch (x) { return []; }
  }
  function saveStash(list) {
    put(gd + "/stash.json", JSON.stringify(list));
    if (list.length) writeRef("refs/stash", list[0].id); else delRef("refs/stash");
  }
  function stashIndex(spec) {
    var m = /^(?:stash@\{)?(\d+)\}?$/.exec(spec || "0");
    return m ? parseInt(m[1], 10) : -1;
  }
  function stashFinal(st) {
    var F = {};
    Object.keys(st.idx).forEach(function (k) { F[k] = st.idx[k]; });
    Object.keys(st.work).forEach(function (k) { if (st.work[k] === null) delete F[k]; else F[k] = st.work[k]; });
    return F;
  }
  function stashPush(rest, sub, list, h, I, H) {
    var r = options("stash", rest, ["-m --message =msg", "-u --include-untracked untracked", "-a --all all", "-q --quiet quiet", "-k --keep-index keep"]);
    var message = r.opts.msg || (sub === "save" && r.pos.length ? r.pos.join(" ") : null), work = {}, untr = {}, changed = false, label, st, bname = h.detached ? "(no branch)" : h.branch;
    if (!H) die(1, "error: You do not have the initial commit yet");
    requireResolved();
    Object.keys(I.e).forEach(function (p) {
      var t = readWork(p);
      if (t === null) { work[p] = null; changed = true; }
      else if (t !== blobText(I.e[p])) { work[p] = putBlob(t); changed = true; }
    });
    if (treeDiff(filesOf(H), I.e).length) changed = true;
    if (r.opts.untracked || r.opts.all) untrackedList(!!r.opts.all).forEach(function (p) {
      if (p.slice(-1) === "/") allFiles(p.slice(0, -1), !r.opts.all).forEach(function (q) { untr[q] = putBlob(readWork(q)); changed = true; });
      else { untr[p] = putBlob(readWork(p)); changed = true; }
    });
    if (!changed) { o("No local changes to save"); return 0; }
    label = message ? "On " + bname + ": " + message : "WIP on " + bname + ": " + abbr(H) + " " + subj(H);
    st = { msg: label, base: H, branch: h.branch, idx: JSON.parse(JSON.stringify(I.e)), work: work, untracked: untr, t: nowSec() };
    st.id = sha1(utf8(JSON.stringify(st)));
    list.unshift(st);
    saveStash(list);
    if (!r.opts.keep) applyTree(filesOf(H), "force", "reset");
    Object.keys(untr).forEach(function (p) { if (fs.exists(wtPath(p))) { fs.remove(wtPath(p)); pruneDirs(p); } });
    o("Saved working directory and index state " + label);
    if (!r.opts.quiet) o("HEAD is now at " + abbr(H) + " " + subj(H));
    return 0;
  }
  function stashApply(st, I, H) {
    var F = stashFinal(st), base = filesOf(st.base), cur = filesOf(H), changedPaths, dirty = [], conflicts = [];
    changedPaths = uniq(Object.keys(F).concat(Object.keys(base))).filter(function (p) { return F[p] !== base[p]; });
    changedPaths.forEach(function (p) {
      var w = readWork(p), iv = I.e[p], clean = iv === cur[p] && (iv === undefined ? w === null : w === blobText(iv));
      if (!clean) dirty.push(p);
    });
    if (dirty.length) {
      e("error: Your local changes to the following files would be overwritten by merge:\n\t" + dirty.map(disp).join("\n\t") + "\nPlease commit your changes or stash them before you merge.\nAborting");
      return false;
    }
    changedPaths.forEach(function (p) {
      var t = F[p] !== undefined ? blobText(F[p]) : null, m;
      if (cur[p] !== base[p] && cur[p] !== F[p]) {
        m = merge3(base[p] ? splitLines(blobText(base[p])) : [], splitLines(readWork(p) || ""), splitLines(t || ""), "Stashed changes");
        put(wtPath(p), m.text);
        o("Auto-merging " + disp(p));
        if (m.conflict) { conflicts.push(p); o("CONFLICT (content): Merge conflict in " + disp(p)); }
        return;
      }
      if (t === null) { if (fs.exists(wtPath(p))) { fs.remove(wtPath(p)); pruneDirs(p); } return; }
      put(wtPath(p), t);
      if (base[p] === undefined) I.e[p] = F[p];
    });
    Object.keys(st.untracked || {}).forEach(function (p) { put(wtPath(p), blobText(st.untracked[p])); });
    saveIndex();
    if (conflicts.length) { e("The stash entry is kept in case you need it again."); return false; }
    return true;
  }
  function cmdStash(args) {
    var named = args[0] && args[0].charAt(0) !== "-", sub = named ? args[0] : "push", rest = named ? args.slice(1) : args, list, h, I, H, st, n, pos2, ch;
    needRepo();
    list = loadStash(); h = head(); I = loadIndex(); H = h.id;
    if (sub === "list") { if (list.length) o(list.map(function (s, i) { return "stash@{" + i + "}: " + s.msg; }).join("\n")); return 0; }
    if (sub === "clear") { saveStash([]); return 0; }
    if (sub === "push" || sub === "save") return stashPush(rest, sub, list, h, I, H);
    if (sub === "pop" || sub === "apply" || sub === "drop" || sub === "show") {
      pos2 = rest.filter(function (x) { return x.charAt(0) !== "-"; });
      n = stashIndex(pos2[0]);
      if (!list.length) die(1, "No stash entries found.");
      if (n < 0 || n >= list.length) die(1, "error: " + pos2[0] + " is not a valid reference");
      st = list[n];
      if (sub === "drop") { list.splice(n, 1); saveStash(list); o("Dropped refs/stash@{" + n + "} (" + st.id + ")"); return 0; }
      if (sub === "show") {
        ch = treeDiff(filesOf(st.base), stashFinal(st));
        if (rest.indexOf("-p") >= 0 || rest.indexOf("--patch") >= 0) { fillTexts(ch); io.out(ch.map(function (c) { return fmtChange(c, 3); }).join("")); }
        else if (ch.length) o(statBlock(ch, false));
        return 0;
      }
      if (!stashApply(st, I, H)) return 1;
      o(statusLong(statusData("yes", null)));
      if (sub === "pop") { list.splice(n, 1); saveStash(list); o("Dropped refs/stash@{" + n + "} (" + st.id + ")"); }
      return 0;
    }
    die(129, "error: unknown subcommand: " + sub + "\n" + USAGE.stash);
  }

  function makeGitDir(gdir, branch, isBare) {
    ["branches", "hooks", "info", "objects/info", "objects/pack", "refs/heads", "refs/tags"].forEach(function (d) { fs.mkdirp(gdir + "/" + d); });
    put(gdir + "/HEAD", "ref: refs/heads/" + branch + "\n");
    put(gdir + "/description", "Unnamed repository; edit this file 'description' to name the repository.\n");
    put(gdir + "/info/exclude", "# git ls-files --others --exclude-from=.git/info/exclude\n# Lines that start with '#' are comments.\n# For a project mostly in C, the following would be a good set of\n# exclude patterns (uncomment them if you want to use them):\n# *.[oa]\n# *~\n");
    put(gdir + "/config", "[core]\n\trepositoryformatversion = 0\n\tfilemode = true\n\tbare = " + (isBare ? "true" : "false") + "\n" + (isBare ? "" : "\tlogallrefupdates = true\n"));
  }

  function mergeDefaultMsg(spec, tid) {
    var rb = /^refs\/remotes\//.test(spec) ? spec.slice(13) : spec;
    if (readRef("refs/heads/" + spec)) return "Merge branch '" + spec + "'";
    if (readRef("refs/remotes/" + spec)) return "Merge remote-tracking branch '" + spec + "'";
    if (readRef("refs/tags/" + spec)) return "Merge tag '" + spec + "'";
    return "Merge commit '" + spec + "'";
  }
  function withInto(msg) {
    var h = head();
    return !h.detached && h.branch !== "main" && h.branch !== "master" ? msg + " into " + h.branch : msg;
  }
  function doMerge(tid, label, defMsg, opts) {
    var h = head(), cur = h.id, I = loadIndex(), base, B, O, T, paths, plan = {}, conflicts = [], notes = [], bad = [], untr = [], author, ch, id, F, msg;
    if (!cur) {
      if (!applyTree(filesOf(tid), "merge", "merge")) return 1;
      moveHead(tid);
      return 0;
    }
    if (cur === tid || isAncestor(tid, cur)) { o("Already up to date."); return 0; }
    if (isAncestor(cur, tid) && !opts.noff) {
      o("Updating " + abbr(cur) + ".." + abbr(tid));
      if (!applyTree(filesOf(tid), "merge", "merge")) return 1;
      put(gd + "/ORIG_HEAD", cur + "\n");
      moveHead(tid);
      o("Fast-forward");
      ch = treeDiff(filesOf(cur), filesOf(tid));
      if (ch.length) o(statBlock(ch, true));
      return 0;
    }
    if (opts.ffonly) { e("fatal: Not possible to fast-forward, aborting."); return 128; }
    base = mergeBase(cur, tid);
    B = filesOf(base); O = filesOf(cur); T = filesOf(tid);
    paths = uniq(Object.keys(B).concat(Object.keys(O), Object.keys(T))).sort();
    paths.forEach(function (p) {
      var b = B[p], a = O[p], t = T[p], m, step = { res: undefined, text: null, u: null, msgs: [] };
      if (a === t) step.res = a;
      else if (b === a) step.res = t;
      else if (b === t) step.res = a;
      else if (a && t) {
        m = merge3(b ? splitLines(blobText(b)) : [], splitLines(blobText(a)), splitLines(blobText(t)), label);
        step.msgs.push("Auto-merging " + disp(p));
        if (m.conflict) {
          step.text = m.text; step.u = { b: b || null, o: a, t: t };
          step.msgs.push("CONFLICT (" + (b ? "content" : "add/add") + "): Merge conflict in " + disp(p));
        } else step.res = putBlob(m.text);
      } else if (!a) {
        step.text = blobText(t); step.u = { b: b, o: null, t: t };
        step.msgs.push("CONFLICT (modify/delete): " + disp(p) + " deleted in HEAD and modified in " + label + ".  Version " + label + " of " + disp(p) + " left in tree.");
      } else {
        step.text = blobText(a); step.u = { b: b, o: a, t: null };
        step.msgs.push("CONFLICT (modify/delete): " + disp(p) + " deleted in " + label + " and modified in HEAD.  Version HEAD of " + disp(p) + " left in tree.");
      }
      plan[p] = step;
    });
    paths.forEach(function (p) {
      var s = plan[p], w, iv = I.e[p];
      if (!s.u && s.res === O[p]) return;
      w = readWork(p);
      if (iv === undefined && O[p] === undefined) { if (w !== null) untr.push(p); return; }
      if (iv !== O[p] || w === null || w !== blobText(iv)) { if (!(iv === undefined && w === null && O[p] === undefined)) bad.push(p); }
    });
    if (bad.length || untr.length) {
      var em = [];
      if (bad.length) em.push("error: Your local changes to the following files would be overwritten by merge:\n\t" + bad.map(disp).join("\n\t") + "\nPlease commit your changes or stash them before you merge.");
      if (untr.length) em.push("error: The following untracked working tree files would be overwritten by merge:\n\t" + untr.map(disp).join("\n\t") + "\nPlease move or remove them before you merge.");
      e(em.join("\n") + "\nAborting");
      return 1;
    }
    paths.forEach(function (p) {
      var s = plan[p];
      s.msgs.forEach(function (mm) { o(mm); });
      if (s.u) {
        put(wtPath(p), s.text);
        delete I.e[p];
        I.u[p] = s.u;
        conflicts.push(p);
      } else if (s.res !== O[p]) {
        if (s.res === undefined) { if (fs.exists(wtPath(p))) { fs.remove(wtPath(p)); pruneDirs(p); } delete I.e[p]; }
        else { put(wtPath(p), blobText(s.res)); I.e[p] = s.res; }
      }
    });
    saveIndex();
    put(gd + "/ORIG_HEAD", cur + "\n");
    msg = opts.msg || withInto(defMsg);
    if (conflicts.length) {
      put(gd + "/MERGE_HEAD", tid + "\n");
      put(gd + "/MERGE_MODE", "no-ff\n");
      put(gd + "/MERGE_MSG", msg + "\n\n# Conflicts:\n" + conflicts.map(function (p) { return "#\t" + p + "\n"; }).join(""));
      o("Automatic merge failed; fix conflicts and then commit the result.");
      return 1;
    }
    F = {};
    Object.keys(I.e).forEach(function (p) { F[p] = I.e[p]; });
    if (opts.nocommit) {
      put(gd + "/MERGE_HEAD", tid + "\n");
      put(gd + "/MERGE_MODE", "no-ff\n");
      put(gd + "/MERGE_MSG", msg + "\n");
      o("Automatic merge went well; stopped before committing as requested");
      return 0;
    }
    put(gd + "/MERGE_HEAD", tid + "\n");
    put(gd + "/MERGE_MODE", "no-ff\n");
    put(gd + "/MERGE_MSG", msg + "\n");
    author = identity();
    id = makeCommit(gd, { files: F, parents: [cur, tid], author: author, committer: author, msg: msg + "\n" });
    removeMergeState();
    moveHead(id);
    decoCache = null;
    o("Merge made by the 'ort' strategy.");
    ch = treeDiff(O, F);
    if (ch.length) o(statBlock(ch, true));
    return 0;
  }
  function cmdMerge(args) {
    var r = options("merge", args, ["--abort abort", "--continue cont", "--no-ff noff", "--ff-only ffonly", "--ff ff", "-m --message =msg*", "--no-commit nocommit", "--commit commit", "--squash squash", "-q --quiet quiet", "--no-edit noedit", "-e --edit edit", "-s --strategy =strategy", "-X --strategy-option =xopt", "--stat stat", "--no-stat nostat", "-n nostat2", "--log log", "--no-log nolog", "-v --verbose verbose"]);
    var spec = r.pos[0], tid, h, I, H, B, rc;
    needRepo();
    h = head(); I = loadIndex(); H = h.id;
    if (r.opts.abort) {
      if (!fs.exists(gd + "/MERGE_HEAD")) fatal("There is no merge to abort (MERGE_HEAD missing).");
      var HF = filesOf(H);
      uniq(Object.keys(I.e).concat(Object.keys(I.u), Object.keys(HF))).forEach(function (p) {
        if (!I.u[p] && I.e[p] === HF[p]) return;
        if (HF[p] !== undefined) { put(wtPath(p), blobText(HF[p])); I.e[p] = HF[p]; }
        else { if (fs.exists(wtPath(p))) { fs.remove(wtPath(p)); pruneDirs(p); } delete I.e[p]; }
        delete I.u[p];
      });
      saveIndex();
      removeMergeState();
      return 0;
    }
    if (r.opts.cont) {
      if (!fs.exists(gd + "/MERGE_HEAD")) fatal("There is no merge in progress (MERGE_HEAD missing).");
      return cmdCommit([]);
    }
    if (r.opts.squash) die(1, "error: merge --squash is not supported in this simulator");
    if (fs.exists(gd + "/MERGE_HEAD")) fatal("You have not concluded your merge (MERGE_HEAD exists).\nPlease, commit your changes before you merge.");
    if (hasUnmerged()) die(128, "error: Merging is not possible because you have unmerged files.\nhint: Fix them up in the work tree, and then use 'git add/rm <file>'\nhint: as appropriate to mark resolution and make a commit.\nfatal: Exiting because of an unresolved conflict.");
    if (!spec) {
      var up = !h.detached ? upstream(h.branch) : null;
      if (!up) fatal(h.detached ? "No current branch." : "No remote for the current branch.");
      spec = up.local ? up.name : up.remote + "/" + up.branch;
    }
    tid = revParse(spec);
    if (!tid) { e("merge: " + spec + " - not something we can merge"); return 1; }
    return doMerge(tid, spec, mergeDefaultMsg(spec, tid), { noff: r.opts.noff, ffonly: r.opts.ffonly, nocommit: r.opts.nocommit, msg: r.opts.msg ? r.opts.msg.join("\n\n") : null });
  }

  function urlOf(name) { return cfgGet("remote." + name + ".url"); }
  function serverDir(url) {
    var p;
    if (/^(\/|\.\.?\/|~|file:\/\/)/.test(url) || url === "." || url === "..") {
      p = url.replace(/^file:\/\//, "");
      if (p.charAt(0) === "~") p = home + p.slice(1);
      p = joinPath(cwd, p);
      if (fs.isDir(p + "/.git")) return p + "/.git";
      if (fs.isDir(p + "/objects") && fs.exists(p + "/HEAD")) return p;
    }
    return "/srv/git/" + url.replace(/[\/:]/g, "_");
  }
  function dispUrl(url, keepGit) {
    var u = url.replace(/^[^@\/:]+@([^\/:]+:)/, "$1");
    if (!keepGit) u = u.replace(/\/+$/, "").replace(/\.git$/, "");
    return u;
  }
  function notARepo(url) {
    die(128, "fatal: '" + url + "' does not appear to be a git repository\nfatal: Could not read from remote repository.\n\nPlease make sure you have the correct access rights\nand the repository exists.");
  }
  function copyCommits(srcGd, dstGd, tip) {
    var q = [tip], seen = {}, newCommits = [], known = {}, stats = { commits: 0, blobs: 0, trees: 0, bytes: 0, mod: 0 }, treeNew = {}, treeOld = {};
    var blobSeen = {};
    while (q.length) {
      var id = q.shift(), c, ob;
      if (!id || seen[id]) continue;
      seen[id] = 1;
      if (hasObjAt(dstGd, id)) { known[id] = 1; continue; }
      c = commitAt(srcGd, id);
      if (!c) continue;
      newCommits.push(c);
      c.parents.forEach(function (p) { q.push(p); });
    }
    newCommits.forEach(function (c) {
      var t = [], parentFiles;
      ob = fs.read(objFile(srcGd, c.id));
      put(objFile(dstGd, c.id), ob);
      stats.commits++; stats.bytes += 180 + c.msg.length;
      treeHash(c.files, t);
      t.forEach(function (x) { treeNew[x] = 1; });
      parentFiles = c.parents.length ? (commitAt(srcGd, c.parents[0]) || { files: {} }).files : {};
      Object.keys(c.files).forEach(function (p) {
        var bid = c.files[p];
        if (blobSeen[bid]) return;
        blobSeen[bid] = 1;
        if (!hasObjAt(dstGd, bid)) {
          put(objFile(dstGd, bid), fs.read(objFile(srcGd, bid)));
          stats.blobs++;
          stats.bytes += 30 + Math.floor(blobTextAt(srcGd, bid).length * 0.6);
          if (parentFiles[p] !== undefined) stats.mod++;
        }
      });
    });
    Object.keys(known).forEach(function (id) {
      var c = commitAt(dstGd, id), t = [];
      if (c) { treeHash(c.files, t); t.forEach(function (x) { treeOld[x] = 1; }); }
    });
    Object.keys(treeNew).forEach(function (x) { if (!treeOld[x]) stats.trees++; });
    stats.bytes += stats.trees * 40;
    return stats;
  }
  function copyTagObj(srcGd, dstGd, id) {
    var ob = getObjAt(srcGd, id);
    if (ob && ob.type === "tag") { putObjAt(dstGd, id, "tag", ob.body); var t = JSON.parse(ob.body); if (!hasObjAt(dstGd, t.object)) copyCommits(srcGd, dstGd, t.object); }
    else if (ob && ob.type === "commit" && !hasObjAt(dstGd, id)) copyCommits(srcGd, dstGd, id);
  }

  function fetchRemote(rname, url, only, opts) {
    var sd = serverDir(url), lines = [], rbs, width = 10, items = [], changed = false, tagItems = [];
    if (!fs.exists(sd + "/HEAD")) notARepo(url);
    rbs = listRefsAt(sd, "refs/heads");
    if (only) {
      rbs = rbs.filter(function (b) { return only.indexOf(b.name.slice(11)) >= 0; });
      only.forEach(function (n) { if (!rbs.some(function (b) { return b.name === "refs/heads/" + n; })) fatal("couldn't find remote ref " + n); });
    }
    rbs.forEach(function (b) {
      var n = b.name.slice(11), local = "refs/remotes/" + rname + "/" + n, old = readRef(local), item;
      if (!hasObjAt(gd, b.id)) copyCommits(sd, gd, b.id);
      item = { from: n, to: rname + "/" + n };
      if (!old) { item.flag = "*"; item.sum = "[new branch]"; }
      else if (old === b.id) return;
      else if (hasObjAt(gd, old) && isAncestor(old, b.id)) { item.flag = " "; item.sum = abbr(old) + ".." + abbr(b.id); }
      else { item.flag = "+"; item.sum = abbr(old) + "..." + abbr(b.id); item.forced = true; }
      writeRef(local, b.id);
      items.push(item);
      changed = true;
    });
    if (opts && opts.prune) {
      listRefs("refs/remotes/" + rname).forEach(function (rr) {
        var n = rr.name.slice(("refs/remotes/" + rname + "/").length);
        if (!rbs.some(function (b) { return b.name === "refs/heads/" + n; }) && !(only)) {
          delRef(rr.name);
          items.push({ flag: "-", sum: "[deleted]", from: "(none)", to: rname + "/" + n });
        }
      });
    }
    listRefsAt(sd, "refs/tags").forEach(function (t) {
      var n = t.name.slice(10);
      if (readRef(t.name) === undefined || readRef(t.name) === null) {
        copyTagObj(sd, gd, t.id);
        writeRef(t.name, t.id);
        items.push({ flag: "*", sum: "[new tag]", from: n, to: n });
      }
    });
    if (only && rbs.length) {
      var fh = rbs.map(function (b) { return b.id + "\t\tbranch '" + b.name.slice(11) + "' of " + dispUrl(url); }).join("\n") + "\n";
      put(gd + "/FETCH_HEAD", fh);
      rbs.forEach(function (b) { items.unshift({ flag: "*", sum: "branch", from: b.name.slice(11), to: "FETCH_HEAD" }); });
      items.sort(function (a, b) { return (a.to === "FETCH_HEAD" ? 0 : 1) - (b.to === "FETCH_HEAD" ? 0 : 1); });
    }
    items.forEach(function (it) { width = Math.max(width, it.from.length); });
    items.forEach(function (it) { lines.push(" " + it.flag + " " + pad(it.sum, 17) + " " + pad(it.from, width) + " -> " + it.to + (it.forced ? "  (forced update)" : "")); });
    if (lines.length && !(opts && opts.quiet)) e("From " + dispUrl(url) + "\n" + lines.join("\n"));
    decoCache = null;
    return { changed: changed || items.length > 0, branches: rbs };
  }
  function pickRemote(pos0) {
    var h = head(), up = !h.detached ? upstream(h.branch) : null, name, url;
    if (pos0) {
      url = urlOf(pos0);
      if (url) return { name: pos0, url: url };
      if (/[\/:.]/.test(pos0)) return { name: null, url: pos0 };
      notARepo(pos0);
    }
    name = up && !up.local ? up.remote : (urlOf("origin") ? "origin" : null);
    if (!name) fatal("No remote repository specified.  Please, specify either a URL or a\nremote name from which new revisions should be fetched.");
    return { name: name, url: urlOf(name) };
  }
  function cmdFetch(args) {
    var r = options("fetch", args, ["--all all", "-p --prune prune", "-q --quiet quiet", "-v --verbose verbose", "--tags tags", "--no-tags notags", "-f --force force", "--depth =depth", "-a --append append", "--dry-run dry"]);
    var pos = r.pos.concat(r.after || []), rm, names;
    needRepo();
    if (r.opts.all) {
      names = remoteNames();
      names.forEach(function (n) { fetchRemote(n, urlOf(n), null, { prune: r.opts.prune, quiet: r.opts.quiet }); });
      return 0;
    }
    rm = pickRemote(pos[0]);
    fetchRemote(rm.name || "origin", rm.url, pos.length > 1 ? pos.slice(1).map(function (x) { return x.replace(/^\+?(refs\/heads\/)?/, "").split(":")[0]; }) : null, { prune: r.opts.prune, quiet: r.opts.quiet });
    return 0;
  }

  function cmdPull(args) {
    var r = options("pull", args, ["--ff-only ffonly", "--no-ff noff", "--ff ff", "--rebase -r rebaseOpt", "--no-rebase norebase", "-q --quiet quiet", "-v --verbose verbose", "--no-edit noedit", "--edit edit", "--squash squash", "--no-commit nocommit", "--commit commit", "-p --prune prune", "--all all", "--autostash autostash", "--stat stat", "--no-stat nostat", "-s --strategy =strat", "--tags tags", "-f --force force", "--depth =depth"]);
    var pos = r.pos.concat(r.after || []), h, rm, up, bname, tip, res, cur, rebaseCfg, ffCfg, mergeLabel, only = null, fetchSpecific;
    needRepo();
    h = head();
    if (r.opts.squash) die(1, "error: pull --squash is not supported in this simulator");
    rm = pickRemote(pos[0]);
    up = !h.detached ? upstream(h.branch) : null;
    fetchSpecific = pos.length > 1;
    if (fetchSpecific) only = pos.slice(1).map(function (x) { return x.replace(/^\+?(refs\/heads\/)?/, "").split(":")[0]; });
    res = fetchRemote(rm.name || "origin", rm.url, only, { prune: r.opts.prune, quiet: r.opts.quiet });
    if (h.detached) die(1, "You are not currently on a branch.\nPlease specify which branch you want to merge with.\nSee git-pull(1) for details.\n\n    git pull <remote> <branch>\n");
    if (fetchSpecific) {
      bname = only[0];
      tip = res.branches.length ? res.branches[0].id : null;
      mergeLabel = bname;
    } else if (!up || up.local) {
      die(1, "There is no tracking information for the current branch.\nPlease specify which branch you want to merge with.\nSee git-pull(1) for details.\n\n    git pull <remote> <branch>\n\nIf you wish to set tracking information for this branch you can do so with:\n\n    git branch --set-upstream-to=" + (rm.name || "origin") + "/<branch> " + h.branch + "\n");
    } else {
      tip = readRef(up.ref);
      bname = up.branch;
      mergeLabel = bname;
      if (!tip) die(1, "Your configuration specifies to merge with the ref 'refs/heads/" + up.branch + "'\nfrom the remote, but no such ref was fetched.");
    }
    cur = h.id;
    rebaseCfg = cfgGet("pull.rebase");
    ffCfg = cfgGet("pull.ff");
    if (cur && tip && cur !== tip && !isAncestor(tip, cur) && !isAncestor(cur, tip)) {
      if (r.opts.rebaseOpt || (rebaseCfg && rebaseCfg !== "false" && !r.opts.norebase)) die(1, "error: pull --rebase is not supported in this simulator, use git pull --no-rebase");
      if (r.opts.ffonly || (ffCfg === "only" && !r.opts.norebase)) fatal("Not possible to fast-forward, aborting.");
      if (!r.opts.norebase && rebaseCfg !== "false" && !r.opts.noff) {
        die(128, "hint: You have divergent branches and need to specify how to reconcile them.\nhint: You can do so by running one of the following commands sometime before\nhint: your next pull:\nhint: \nhint:   git config pull.rebase false  # merge (the default strategy)\nhint:   git config pull.rebase true   # rebase\nhint:   git config pull.ff only       # fast-forward only\nhint: \nhint: You can replace \"git config\" with \"git config --global\" to set a default\nhint: preference for all repositories. You can also pass --rebase, --no-rebase,\nhint: or --ff-only on the command line to override the configured default per\nhint: invocation.\nfatal: Need to specify how to reconcile divergent branches.");
      }
    }
    return doMerge(tip, mergeLabel, "Merge branch '" + bname + "' of " + dispUrl(rm.url), { noff: r.opts.noff, ffonly: r.opts.ffonly, nocommit: r.opts.nocommit });
  }

  function remoteUp(sd) { return fs.exists(sd + "/HEAD"); }
  function cmdPush(args) {
    var r = options("push", args, ["-u --set-upstream setUp", "-f --force force", "--force-with-lease fwl", "--tags tags", "--all all", "--delete -d delete", "-q --quiet quiet", "-v --verbose verbose", "-n --dry-run dry", "--follow-tags ft", "--no-verify nv", "--porcelain porcelain", "--mirror mirror", "--atomic atomic", "--no-thin nothin", "--progress progress"]);
    var pos = r.pos.concat(r.after || []), h, rm, up, specs = [], remName, url, sd, created = false, updates = [], rejected = [], rc = 0, newObjs = { commits: 0, blobs: 0, trees: 0, bytes: 0, mod: 0 }, tips = [], anyUpToDate = false, existed;
    needRepo();
    h = head();
    up = !h.detached ? upstream(h.branch) : null;
    if (!pos.length) {
      remName = up && !up.local ? up.remote : "origin";
      url = urlOf(remName);
      if (!url) die(128, "fatal: No configured push destination.\nEither specify the URL from the command-line or configure a remote repository using\n\n    git remote add <name> <url>\n\nand then push using the remote name\n\n    git push <name>\n");
    } else {
      remName = pos[0];
      url = urlOf(remName);
      if (!url) {
        if (/[\/:.]/.test(remName)) { url = remName; remName = null; } else notARepo(remName);
      }
    }
    if (pos.length <= 1 && !r.opts.all && !r.opts.tags) {
      if (h.detached) die(128, "fatal: You are not currently on a branch.\nTo push the history leading to the current (detached HEAD)\nstate now, use\n\n    git push " + (remName || url) + " HEAD:<name-of-remote-branch>\n");
      if (!pos.length && !up) {
        die(128, "fatal: The current branch " + h.branch + " has no upstream branch.\nTo push the current branch and set the remote as upstream, use\n\n    git push --set-upstream " + remName + " " + h.branch + "\n\nTo have this happen automatically for branches without a tracking\nupstream, see 'push.autoSetupRemote' in 'git help config'.\n");
      }
      if (!pos.length && up.branch !== h.branch) {
        die(128, "fatal: The upstream branch of your current branch does not match\nthe name of your current branch.  To push to the upstream branch\non the remote, use\n\n    git push " + remName + " HEAD:" + up.branch + "\n\nTo push to the branch of the same name on the remote, use\n\n    git push " + remName + " HEAD\n\nTo choose either option permanently, see push.default in 'git help config'.\n");
      }
      specs.push({ src: h.branch, dst: h.branch });
    }
    if (r.opts.all) branches().forEach(function (b) { specs.push({ src: b.name, dst: b.name }); });
    if (r.opts.tags) listRefs("refs/tags").forEach(function (t) { specs.push({ src: t.name.slice(10), dst: t.name.slice(10), tag: true }); });
    pos.slice(1).forEach(function (s) {
      var force = s.charAt(0) === "+", p, src, dst;
      if (force) s = s.slice(1);
      p = s.split(":");
      src = p[0]; dst = p.length > 1 ? p[1] : p[0];
      if (r.opts.delete) { specs.push({ src: "", dst: src, del: true }); return; }
      if (src === "") { specs.push({ src: "", dst: dst, del: true }); return; }
      if (src === "HEAD") { if (h.detached && p.length < 2) fatal("You are not currently on a branch."); if (p.length < 2) dst = h.branch; src = h.detached ? h.id : h.branch; }
      specs.push({ src: src, dst: dst.replace(/^refs\/(heads|tags)\//, ""), force: force, tag: !readRef("refs/heads/" + src) && !!readRef("refs/tags/" + src.replace(/^refs\/tags\//, "")), raw: s });
    });
    sd = serverDir(url);
    existed = remoteUp(sd);
    var dispU = dispUrl(url, true), pending = [];
    specs.forEach(function (s) {
      var srcId, dstRef, old, item, local;
      if (s.del) {
        if (!existed || !readRefAt(sd, "refs/heads/" + s.dst)) { e("error: unable to delete '" + s.dst + "': remote ref does not exist"); rc = 1; rejected.push(null); return; }
        pending.push({ del: true, dst: s.dst, old: readRefAt(sd, "refs/heads/" + s.dst) });
        return;
      }
      s.src = s.src.replace(/^refs\/(heads|tags)\//, "");
      if (s.tag) srcId = readRef("refs/tags/" + s.src);
      else srcId = /^[0-9a-f]{40}$/.test(s.src) ? s.src : readRef("refs/heads/" + s.src);
      if (!srcId) {
        e("error: src refspec " + s.src + " does not match any\nerror: failed to push some refs to '" + dispU + "'");
        rc = 1; rejected.push(null); throw new Exit(1);
      }
      dstRef = (s.tag ? "refs/tags/" : "refs/heads/") + s.dst;
      old = existed ? readRefAt(sd, dstRef) : null;
      item = { src: s.src, dst: s.dst, id: srcId, old: old, tag: s.tag, ref: dstRef };
      if (old === srcId) { anyUpToDate = true; item.same = true; pending.push(item); return; }
      if (!old) { item.kind = "new"; pending.push(item); return; }
      if (s.tag) {
        if (!(r.opts.force || s.force)) { item.rej = "already exists"; } else item.kind = "forced";
        pending.push(item); return;
      }
      if (!hasObjAt(gd, old)) { if (r.opts.force || s.force) item.kind = "forced"; else item.rej = "fetch first"; }
      else if (isAncestor(old, srcId)) item.kind = "ff";
      else if (r.opts.force || s.force || r.opts.fwl) item.kind = "forced";
      else item.rej = "non-fast-forward";
      pending.push(item);
    });
    var accepted = pending.filter(function (p) { return !p.same && !p.rej; });
    if (!accepted.length && !pending.some(function (p) { return p.rej; })) {
      if (!r.opts.quiet) e("Everything up-to-date");
      if (r.opts.setUp && !h.detached && pending.length) setUpstreamFor(h.branch, remName, h.branch);
      return rc;
    }
    if (accepted.some(function (p) { return !p.del; }) && !r.opts.dry) {
      if (!existed) {
        makeGitDir(sd, "main", true);
        created = true;
        var firstBranch = accepted.filter(function (p) { return !p.tag && !p.del; })[0];
        if (firstBranch) put(sd + "/HEAD", "ref: refs/heads/" + firstBranch.dst + "\n");
      }
      accepted.forEach(function (p) {
        var st;
        if (p.del) return;
        if (p.tag) copyTagObj(gd, sd, p.id);
        else {
          st = copyCommits(gd, sd, p.id);
          ["commits", "blobs", "trees", "bytes", "mod"].forEach(function (k) { newObjs[k] += st[k]; });
        }
      });
    }
    var total = newObjs.commits + newObjs.blobs + newObjs.trees;
    if (accepted.some(function (p) { return !p.del; }) && !r.opts.quiet && !r.opts.porcelain) {
      if (total > 0) {
        var lines = ["Enumerating objects: " + total + ", done.", "Counting objects: 100% (" + total + "/" + total + "), done."];
        var comp = newObjs.blobs + (newObjs.trees > 1 ? newObjs.trees - 1 : 0);
        if (total > 3 && comp > 0) lines.push("Delta compression using up to 8 threads", "Compressing objects: 100% (" + comp + "/" + comp + "), done.");
        lines.push("Writing objects: 100% (" + total + "/" + total + "), " + fmtSize(Math.max(newObjs.bytes, 60)) + ", done.");
        lines.push("Total " + total + " (delta " + newObjs.mod + "), reused 0 (delta 0), pack-reused 0");
        e(lines.join("\n"));
      } else e("Total 0 (delta 0), reused 0 (delta 0), pack-reused 0");
    }
    if (!r.opts.quiet) e("To " + dispU);
    pending.forEach(function (p) {
      var line;
      if (p.same) return;
      if (p.del) line = " - [deleted]         " + p.dst;
      else if (p.rej) line = " ! [rejected]        " + p.src + " -> " + p.dst + " (" + p.rej + ")";
      else if (p.kind === "new") line = " * [new " + (p.tag ? "tag]         " : "branch]      ") + p.src + " -> " + p.dst;
      else if (p.kind === "forced") line = " + " + pad(abbr(p.old) + "..." + abbr(p.id), 17) + " " + p.src + " -> " + p.dst + " (forced update)";
      else line = "   " + pad(abbr(p.old) + ".." + abbr(p.id), 17) + " " + p.src + " -> " + p.dst;
      if (!r.opts.quiet) e(line);
    });
    var anyRej = pending.some(function (p) { return p.rej; });
    if (!r.opts.dry) pending.forEach(function (p) {
      if (p.same || p.rej) return;
      if (p.del) {
        fs.remove(sd + "/refs/heads/" + p.dst);
        if (remName) delRef("refs/remotes/" + remName + "/" + p.dst);
        return;
      }
      writeRefAt(sd, p.ref, p.id);
      if (!p.tag && remName) writeRef("refs/remotes/" + remName + "/" + p.dst, p.id);
    });
    if (anyRej) {
      var kinds = pending.filter(function (p) { return p.rej; }).map(function (p) { return p.rej; });
      e("error: failed to push some refs to '" + dispU + "'");
      if (kinds.indexOf("fetch first") >= 0) e("hint: Updates were rejected because the remote contains work that you do not\nhint: have locally. This is usually caused by another repository pushing to\nhint: the same ref. If you want to integrate the remote changes, use\nhint: 'git pull' before pushing again.\nhint: See the 'Note about fast-forwards' in 'git push --help' for details.");
      else if (kinds.indexOf("non-fast-forward") >= 0) e("hint: Updates were rejected because the tip of your current branch is behind\nhint: its remote counterpart. If you want to integrate the remote changes,\nhint: use 'git pull' before pushing again.\nhint: See the 'Note about fast-forwards' in 'git push --help' for details.");
      else e("hint: Updates were rejected because the tag already exists in the remote.");
      rc = 1;
    }
    if (r.opts.setUp && remName && !r.opts.dry) {
      pending.forEach(function (p) {
        if (p.rej || p.tag || p.del) return;
        if (!h.detached && p.src === h.branch) setUpstreamFor(h.branch, remName, p.dst);
      });
    }
    decoCache = null;
    return rc;
  }
  function setUpstreamFor(branch, remName, rbranch) {
    cfgWriteLocal("branch." + branch + ".remote", remName);
    cfgWriteLocal("branch." + branch + ".merge", "refs/heads/" + rbranch);
    o("branch '" + branch + "' set up to track '" + remName + "/" + rbranch + "'.");
  }

  function cmdRemote(args) {
    var r = options("remote", args, ["-v --verbose verbose", "-f fetch", "-t =track", "-m =master", "--tags tags", "-n no"]);
    var pos = r.pos.concat(r.after || []), sub = pos[0], names, name, url, en, rn, sd;
    needRepo(false);
    names = remoteNames();
    if (!sub) {
      if (r.opts.verbose) { names.forEach(function (n) { o(n + "\t" + urlOf(n) + " (fetch)"); o(n + "\t" + urlOf(n) + " (push)"); }); }
      else if (names.length) o(names.join("\n"));
      return 0;
    }
    if (sub === "-v") return 0;
    if (sub === "add") {
      name = pos[1]; url = pos[2];
      if (!name || !url) die(129, "usage: git remote add [<options>] <name> <url>");
      if (names.indexOf(name) >= 0) die(3, "error: remote " + name + " already exists.");
      en = readCfg(gd + "/config");
      cfgSet(en, { sec: "remote", sub: name, key: "url", raw: "url" }, url);
      cfgSet(en, { sec: "remote", sub: name, key: "fetch", raw: "fetch" }, "+refs/heads/*:refs/remotes/" + name + "/*");
      put(gd + "/config", cfgSerialize(en));
      return 0;
    }
    if (sub === "remove" || sub === "rm") {
      name = pos[1];
      if (!name) die(129, "usage: git remote remove <name>");
      if (names.indexOf(name) < 0) die(2, "error: No such remote: '" + name + "'");
      en = readCfg(gd + "/config");
      var gone = {};
      en.forEach(function (x) { if (x.sec === "branch" && x.key === "remote" && x.val === name) gone[x.sub] = 1; });
      en = en.filter(function (x) { return !((x.sec === "remote" && x.sub === name) || (x.sec === "branch" && gone[x.sub] && (x.key === "remote" || x.key === "merge"))); });
      put(gd + "/config", cfgSerialize(en));
      if (fs.exists(gd + "/refs/remotes/" + name)) fs.remove(gd + "/refs/remotes/" + name);
      return 0;
    }
    if (sub === "rename") {
      name = pos[1]; rn = pos[2];
      if (!name || !rn) die(129, "usage: git remote rename <old> <new>");
      if (names.indexOf(name) < 0) die(2, "error: No such remote: '" + name + "'");
      if (names.indexOf(rn) >= 0) die(3, "error: remote " + rn + " already exists.");
      en = readCfg(gd + "/config");
      en.forEach(function (x) {
        if (x.sec === "remote" && x.sub === name) { x.sub = rn; if (x.key === "fetch") x.val = "+refs/heads/*:refs/remotes/" + rn + "/*"; }
        if (x.sec === "branch" && x.key === "remote" && x.val === name) x.val = rn;
      });
      put(gd + "/config", cfgSerialize(en));
      listRefs("refs/remotes/" + name).forEach(function (x) { writeRef("refs/remotes/" + rn + "/" + x.name.slice(("refs/remotes/" + name + "/").length), x.id); });
      if (fs.exists(gd + "/refs/remotes/" + name)) fs.remove(gd + "/refs/remotes/" + name);
      return 0;
    }
    if (sub === "get-url") {
      name = pos[1];
      if (!urlOf(name)) die(2, "error: No such remote '" + name + "'");
      o(urlOf(name));
      return 0;
    }
    if (sub === "set-url") {
      name = pos[1]; url = pos[2];
      if (names.indexOf(name) < 0) die(2, "error: No such remote '" + name + "'");
      cfgWriteLocal("remote." + name + ".url", url);
      return 0;
    }
    if (sub === "show") {
      name = pos[1] || "origin";
      if (names.indexOf(name) < 0) die(128, "fatal: '" + name + "' does not appear to be a git repository\nfatal: Could not read from remote repository.\n\nPlease make sure you have the correct access rights\nand the repository exists.");
      url = urlOf(name); sd = serverDir(url);
      if (!remoteUp(sd)) notARepo(url);
      var hb = readRefAt(sd, "HEAD") ? (fs.read(sd + "/HEAD") || "").replace(/^ref: refs\/heads\//, "").trim() : "(unknown)";
      var L = ["* remote " + name, "  Fetch URL: " + url, "  Push  URL: " + url, "  HEAD branch: " + hb, "  Remote branch" + (listRefsAt(sd, "refs/heads").length > 1 ? "es:" : ":")];
      listRefsAt(sd, "refs/heads").forEach(function (b) { var n = b.name.slice(11); L.push("    " + n + " " + (readRef("refs/remotes/" + name + "/" + n) ? "tracked" : "new (next fetch will store in remotes/" + name + ")")); });
      var pl = [];
      branches().forEach(function (b) { var u = upstream(b.name); if (u && u.remote === name) pl.push(b); });
      if (pl.length) {
        L.push("  Local branch" + (pl.length > 1 ? "es" : "") + " configured for 'git pull':");
        pl.forEach(function (b) { L.push("    " + b.name + " merges with remote " + upstream(b.name).branch); });
        L.push("  Local ref" + (pl.length > 1 ? "s" : "") + " configured for 'git push':");
        pl.forEach(function (b) { var u = upstream(b.name), rid = readRefAt(sd, "refs/heads/" + u.branch); L.push("    " + b.name + " pushes to " + u.branch + " (" + (rid === b.id ? "up to date" : rid ? "fast-forwardable" : "local out of date") + ")"); });
      }
      o(L.join("\n"));
      return 0;
    }
    die(129, "error: Unknown subcommand: " + sub + "\n" + USAGE.remote);
  }

  function cmdClone(args) {
    var r = options("clone", args, ["-b --branch =branch", "--depth =depth", "-q --quiet quiet", "--bare bare", "--single-branch sb", "-o --origin =origin", "-n --no-checkout nocheckout", "--recurse-submodules rs", "-v --verbose verbose", "--progress progress", "--no-tags notags", "--mirror mirror"]);
    var pos = r.pos.concat(r.after || []), url = pos[0], dirName, target, sd, rname = r.opts.origin || "origin", hb, rbs, tip, branch, files, I, hdText, fresh, parts;
    if (!url) die(129, "fatal: You must specify a repository to clone.\n\n" + USAGE.clone);
    parts = url.replace(/\/+$/, "").split(/[\/:]/);
    dirName = pos[1] || parts[parts.length - 1].replace(/\.git$/, "") + (r.opts.bare ? ".git" : "");
    if (!dirName) fatal("could not guess the directory name from '" + url + "'");
    target = joinPath(cwd, dirName);
    if (fs.isDir(target) && fs.list(target).length) fatal("destination path '" + dirName + "' already exists and is not an empty directory.");
    if (fs.exists(target) && !fs.isDir(target)) fatal("destination path '" + dirName + "' already exists and is not an empty directory.");
    if (!r.opts.quiet) e("Cloning into " + (r.opts.bare ? "bare repository " : "") + "'" + dirName + "'...");
    sd = serverDir(url);
    if (!fs.exists(sd + "/HEAD")) fatal("repository '" + url + "' does not exist");
    fs.mkdirp(target);
    gd = r.opts.bare ? target : target + "/.git"; top = r.opts.bare ? null : target; bare = !!r.opts.bare; found = true; cwdRel = ""; idx = null; objCache = {}; ignoreCache = {}; ignoreMemo = {};
    hdText = (fs.read(sd + "/HEAD") || "").trim();
    hb = hdText.indexOf("ref: refs/heads/") === 0 ? hdText.slice(16) : "main";
    makeGitDir(gd, hb, !!r.opts.bare);
    rbs = listRefsAt(sd, "refs/heads");
    rbs.forEach(function (b) {
      copyCommits(sd, gd, b.id);
      if (r.opts.bare) writeRef("refs/heads/" + b.name.slice(11), b.id); else writeRef("refs/remotes/" + rname + "/" + b.name.slice(11), b.id);
    });
    listRefsAt(sd, "refs/tags").forEach(function (t) { copyTagObj(sd, gd, t.id); writeRef(t.name, t.id); });
    var en = readCfg(gd + "/config");
    if (!r.opts.bare) {
      cfgSet(en, { sec: "remote", sub: rname, key: "url", raw: "url" }, url);
      cfgSet(en, { sec: "remote", sub: rname, key: "fetch", raw: "fetch" }, "+refs/heads/*:refs/remotes/" + rname + "/*");
    }
    if (r.opts.branch) {
      if (!rbs.some(function (b) { return b.name === "refs/heads/" + r.opts.branch; })) { fs.remove(target); die(128, "fatal: Remote branch " + r.opts.branch + " not found in upstream " + rname); }
      hb = r.opts.branch;
    }
    tip = readRefAt(sd, "refs/heads/" + hb);
    put(gd + "/HEAD", "ref: refs/heads/" + hb + "\n");
    if (!rbs.length) {
      put(gd + "/config", cfgSerialize(en));
      e("warning: You appear to have cloned an empty repository.");
      return 0;
    }
    if (!tip) {
      put(gd + "/config", cfgSerialize(en));
      e("warning: remote HEAD refers to nonexistent ref, unable to checkout.");
      return 0;
    }
    if (!r.opts.bare) {
      cfgSet(en, { sec: "branch", sub: hb, key: "remote", raw: "remote" }, rname);
      cfgSet(en, { sec: "branch", sub: hb, key: "merge", raw: "merge" }, "refs/heads/" + hb);
      put(gd + "/refs/remotes/" + rname + "/HEAD", "ref: refs/remotes/" + rname + "/" + hb + "\n");
      writeRef("refs/heads/" + hb, tip);
    }
    put(gd + "/config", cfgSerialize(en));
    if (!r.opts.bare) {
      files = filesOf(tip);
      I = loadIndex();
      Object.keys(files).forEach(function (p) { if (!r.opts.nocheckout) put(target + "/" + p, blobText(files[p])); I.e[p] = files[p]; });
      saveIndex();
    }
    if (!r.opts.quiet) e("done.");
    return 0;
  }

  function cmdLsRemote(args) {
    var pos = args.filter(function (a) { return a.charAt(0) !== "-"; }), rm, sd, L = [], hid;
    needRepo(false);
    rm = pickRemote(pos[0]);
    sd = serverDir(rm.url);
    if (!remoteUp(sd)) notARepo(rm.url);
    e("From " + rm.url);
    hid = readRefAt(sd, "HEAD");
    if (hid) L.push(hid + "\tHEAD");
    listRefsAt(sd, "refs/heads").concat(listRefsAt(sd, "refs/tags")).forEach(function (x) { L.push(x.id + "\t" + x.name); });
    if (L.length) o(L.join("\n"));
    return 0;
  }
  function cmdRevParse(args) {
    var pos = args.filter(function (a) { return a.charAt(0) !== "-"; }), flags = args.filter(function (a) { return a.charAt(0) === "-"; }), out = [], h;
    needRepo(false);
    h = head();
    if (flags.indexOf("--show-toplevel") >= 0) { if (bare) fatal("this operation must be run in a work tree"); o(top || "/"); return 0; }
    if (flags.indexOf("--git-dir") >= 0) { o(gd === (top || "") + "/.git" && cwd === (top || "/") ? ".git" : gd); return 0; }
    if (flags.indexOf("--is-inside-work-tree") >= 0) { o(bare ? "false" : "true"); return 0; }
    if (flags.indexOf("--is-bare-repository") >= 0) { o(bare ? "true" : "false"); return 0; }
    if (flags.indexOf("--show-prefix") >= 0) { o(cwdRel ? cwdRel + "/" : ""); return 0; }
    if (flags.indexOf("--show-cdup") >= 0) { o(cwdRel ? cwdRel.split("/").map(function () { return ".."; }).join("/") + "/" : ""); return 0; }
    pos.forEach(function (a) {
      var id = revParse(a);
      if (flags.indexOf("--abbrev-ref") >= 0) {
        if (a === "HEAD" || a === "@") { out.push(h.detached ? "HEAD" : h.branch); return; }
        if (id) { out.push(a); return; }
      }
      if (!id) { if (flags.indexOf("--verify") >= 0) die(128, "fatal: Needed a single revision"); badRev(a); }
      out.push(flags.some(function (f) { return f === "--short" || f.indexOf("--short=") === 0; }) ? abbr(id) : id);
    });
    if (out.length) o(out.join("\n"));
    return 0;
  }
  function cmdLsFiles(args) {
    var flags = args.filter(function (a) { return a.charAt(0) === "-"; }), pos = args.filter(function (a) { return a.charAt(0) !== "-"; }), I, L = [], specs;
    needRepo();
    I = loadIndex();
    specs = mkSpecs(pos);
    if (flags.indexOf("-o") >= 0 || flags.indexOf("--others") >= 0) {
      untrackedList(false).forEach(function (p) { if (p.slice(-1) === "/") allFiles(p.slice(0, -1), true).forEach(function (q) { L.push(q); }); else L.push(p); });
      L = L.filter(function (p) { return specs.test(p); });
      L.sort(); if (L.length) o(L.map(disp).join("\n"));
      return 0;
    }
    Object.keys(I.e).sort().forEach(function (p) {
      if (!specs.test(p)) return;
      if (flags.indexOf("-m") >= 0 && readWork(p) === blobText(I.e[p])) return;
      if (flags.indexOf("-d") >= 0 && readWork(p) !== null) return;
      L.push(flags.indexOf("-s") >= 0 || flags.indexOf("--stage") >= 0 ? "100644 " + I.e[p] + " 0\t" + disp(p) : disp(p));
    });
    if (L.length) o(L.join("\n"));
    return 0;
  }

  var COMMANDS = {
    init: cmdInit, config: cmdConfig, add: cmdAdd, rm: cmdRm, mv: cmdMv, status: cmdStatus, commit: cmdCommit,
    log: function (a) { return cmdLog(a, false); }, show: cmdShow, diff: cmdDiff, branch: cmdBranch, tag: cmdTag,
    checkout: cmdCheckout, switch: cmdSwitch, restore: cmdRestore, reset: cmdReset, clean: cmdClean, stash: cmdStash,
    merge: cmdMerge, remote: cmdRemote, push: cmdPush, fetch: cmdFetch, pull: cmdPull, clone: cmdClone,
    "rev-parse": cmdRevParse, "ls-files": cmdLsFiles, "ls-remote": cmdLsRemote
  };
  var UNSUPPORTED = ["rebase", "cherry-pick", "revert", "bisect", "grep", "blame", "reflog", "submodule", "worktree", "apply", "am", "format-patch", "describe", "archive", "gc", "fsck", "prune", "notes", "bundle", "shortlog", "difftool", "mergetool", "request-pull", "send-email", "filter-branch", "cat-file", "hash-object", "update-index", "count-objects", "whatchanged", "maintenance", "sparse-checkout", "range-diff", "show-branch", "show-ref", "ls-tree", "name-rev", "annotate", "bugreport", "citool", "gitk", "gui", "instaweb", "stage", "verify-commit", "diff-tree", "for-each-ref", "symbolic-ref", "update-ref", "write-tree", "commit-tree", "pack-refs", "repack", "svn", "daemon", "fast-export", "fast-import", "rerere", "replace", "credential", "mailinfo", "merge-base", "var", "tools", "hook"];
  var HELP = "usage: git [-v | --version] [-h | --help] [-C <path>] [-c <name>=<value>]\n           [--exec-path[=<path>]] [--html-path] [--man-path] [--info-path]\n           [-p | --paginate | -P | --no-pager] [--no-replace-objects] [--bare]\n           [--git-dir=<path>] [--work-tree=<path>] [--namespace=<name>]\n           [--config-env=<name>=<envvar>] <command> [<args>]\n\nThese are common Git commands used in various situations:\n\nstart a working area (see also: git help tutorial)\n   clone     Clone a repository into a new directory\n   init      Create an empty Git repository or reinitialize an existing one\n\nwork on the current change (see also: git help everything)\n   add       Add file contents to the index\n   mv        Move or rename a file, a directory, or a symlink\n   restore   Restore working tree files\n   rm        Remove files from the working tree and from the index\n\nexamine the history and state (see also: git help revisions)\n   bisect    Use binary search to find the commit that introduced a bug\n   diff      Show changes between commits, commit and working tree, etc\n   grep      Print lines matching a pattern\n   log       Show commit logs\n   show      Show various types of objects\n   status    Show the working tree status\n\ngrow, mark and tweak your common history\n   branch    List, create, or delete branches\n   commit    Record changes to the repository\n   merge     Join two or more development histories together\n   rebase    Reapply commits on top of another base\n   reset     Reset current HEAD to the specified state\n   switch    Switch branches\n   tag       Create, list, delete or verify a tag object signed with GPG\n\ncollaborate (see also: git help workflows)\n   fetch     Download objects and refs from another repository\n   pull      Fetch from and integrate with another repository or a local branch\n   push      Update remote refs along with associated objects\n\n'git help -a' and 'git help -g' list available subcommands and some\nconcept guides. See 'git help <command>' and 'git help <concept>'\nto read about a specific subcommand or concept.\nSee 'git help git' for an overview of the system.";

  function suggest(cmd) {
    var all = Object.keys(COMMANDS).concat(UNSUPPORTED, ["version", "help"]), best = 99, hits = [];
    all.forEach(function (c) {
      var d = editDistance(cmd, c);
      if (c.indexOf(cmd) === 0 && cmd.length >= 2) d = Math.min(d, 1);
      if (d < best) { best = d; hits = [c]; } else if (d === best) hits.push(c);
    });
    return best <= Math.max(2, Math.floor(cmd.length / 3)) && best < cmd.length ? hits.filter(function (c) { return COMMANDS[c] || c === "version" || c === "help" || UNSUPPORTED.indexOf(c) >= 0; }) : [];
  }

  this.main = function (argv) {
    var args = argv.slice(), cmd, rc, ali, sug, i;
    while (args.length && args[0].charAt(0) === "-") {
      if (args[0] === "-C") {
        if (args.length < 2) die(129, "error: switch `C' requires a value");
        cwd = joinPath(cwd, args[1]);
        if (!fs.isDir(cwd)) fatal("cannot change to '" + args[1] + "': No such file or directory");
        args.splice(0, 2);
      } else if (args[0] === "-c") { args.splice(0, 2); }
      else if (args[0] === "--no-pager" || args[0] === "-p" || args[0] === "--paginate" || args[0] === "-P" || args[0] === "--bare") args.shift();
      else if (args[0] === "--version" || args[0] === "-v") { o(VERSION); return 0; }
      else if (args[0] === "--help" || args[0] === "-h") { o(HELP); return 0; }
      else { e("unknown option: " + args[0]); die(129, "usage: git [-v | --version] [-h | --help] [-C <path>] [-c <name>=<value>]\n           [--exec-path[=<path>]] [--html-path] [--man-path] [--info-path]\n           [-p | --paginate | -P | --no-pager] [--no-replace-objects] [--bare]\n           [--git-dir=<path>] [--work-tree=<path>] [--namespace=<name>]\n           [--config-env=<name>=<envvar>] <command> [<args>]"); }
    }
    if (!args.length) { o(HELP); return 1; }
    cmd = args.shift();
    findRepo();
    ali = !COMMANDS[cmd] && cfgGet("alias." + cmd);
    if (ali && ali.charAt(0) !== "!") { args = ali.split(/\s+/).filter(Boolean).concat(args); cmd = args.shift(); }
    if (cmd === "version") { o(VERSION); return 0; }
    if (cmd === "help") {
      if (args[0] && USAGE[args[0]]) { o(USAGE[args[0]]); return 0; }
      o(HELP); return 0;
    }
    if (!COMMANDS[cmd]) {
      if (UNSUPPORTED.indexOf(cmd) >= 0) die(1, "error: 'git " + cmd + "' is not supported in this simulator");
      e("git: '" + cmd + "' is not a git command. See 'git --help'.");
      sug = suggest(cmd);
      if (sug.length) e("\nThe most similar command" + (sug.length > 1 ? "s are" : " is") + "\n\t" + sug.join("\n\t"));
      return 1;
    }
    if (args.indexOf("--help") >= 0 && USAGE[cmd]) { o(USAGE[cmd]); return 0; }
    if (args.length === 1 && args[0] === "-h" && USAGE[cmd]) die(129, USAGE[cmd]);
    rc = COMMANDS[cmd](args);
    return typeof rc === "number" ? rc : 0;
  };
}

function run(args, fs, io) {
  var s = new Session(fs, io);
  try {
    return s.main(args || []);
  } catch (x) {
    if (x && typeof x.code === "number" && !(x instanceof Error)) return x.code;
    io.err("fatal: internal error: " + (x && x.message ? x.message : x) + "\n");
    return 128;
  }
}

g.Git = { run: run, version: VERSION };
if (typeof module !== "undefined") module.exports = g.Git;
})(typeof window !== "undefined" ? window : globalThis);
