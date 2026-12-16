(function (root) {
"use strict";

const isHi = c => c >= 0xD800 && c <= 0xDBFF;
const isLo = c => c >= 0xDC00 && c <= 0xDFFF;
const nxt = (s, x) => x < s.length ? (isHi(s.charCodeAt(x)) && x + 1 < s.length ? x + 2 : x + 1) : x;
const prv = (s, x) => {
  if (x <= 0) return 0;
  x--;
  if (isLo(s.charCodeAt(x)) && x > 0 && isHi(s.charCodeAt(x - 1))) x--;
  return x;
};
const lastX = s => s.length ? prv(s, s.length) : 0;
const indentOf = s => /^[ \t]*/.exec(s)[0];
const fnb = s => Math.min(indentOf(s).length, lastX(s));
const isWordCh = c => c !== undefined && c !== "" && (/[A-Za-z0-9_]/.test(c) || c.charCodeAt(0) > 255);
const cls = (c, big) => (c === undefined || c === "" || c === " " || c === "\t") ? 0 : big ? 1 : isWordCh(c) ? 2 : 1;
const wide = cp => cp >= 0x1100 && (cp <= 0x115f || (cp >= 0x2e80 && cp <= 0xa4cf) || (cp >= 0xac00 && cp <= 0xd7a3) || (cp >= 0xf900 && cp <= 0xfaff) || (cp >= 0xfe30 && cp <= 0xfe6f) || (cp >= 0xff00 && cp <= 0xff60) || (cp >= 0xffe0 && cp <= 0xffe6) || (cp >= 0x1f300 && cp <= 0x1f64f) || (cp >= 0x1f900 && cp <= 0x1f9ff) || (cp >= 0x20000 && cp <= 0x3fffd));
const cw = (ch, v, ts) => ch === "\t" ? ts - (v % ts) : wide(ch.codePointAt(0)) ? 2 : 1;
const vcolOf = (s, x, ts, end) => {
  let v = 0;
  for (let i = 0; i < s.length && i < x;) {
    const n = nxt(s, i);
    v += cw(s.slice(i, n), v, ts);
    i = n;
  }
  if (end && x < s.length && s[x] === "\t") v += ts - (v % ts) - 1;
  return v;
};
const xOfVcol = (s, want, ts) => {
  let v = 0, i = 0;
  while (i < s.length) {
    const n = nxt(s, i);
    const w = cw(s.slice(i, n), v, ts);
    if (want < v + w) return i;
    v += w;
    i = n;
  }
  return s.length;
};
const utf8len = s => {
  let n = 0;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    if (c < 0x80) n++;
    else if (c < 0x800) n += 2;
    else if (isHi(c) && i + 1 < s.length) { n += 4; i++; }
    else n += 3;
  }
  return n;
};
const bytesTo = (s, x) => utf8len(s.slice(0, x));
const indentCols = (s, ts) => vcolOf(s, s.length, ts);
const mkIndent = (cols, ts, et) => et ? " ".repeat(cols) : "\t".repeat(Math.floor(cols / ts)) + " ".repeat(cols % ts);
const plural = (n, a, b) => n + " " + (n === 1 ? a : b);
const swapCase = c => { const l = c.toLowerCase(); return c === l ? c.toUpperCase() : l; };
const dispName = p => p && p.indexOf("/home/user/") === 0 ? p.slice(11) : (p || "");

class Doc {
  constructor(text) {
    let t = text || "";
    this.eol = true;
    this.empty = t === "";
    if (t === "") this.lines = [""];
    else {
      if (t.endsWith("\n")) t = t.slice(0, -1); else this.eol = false;
      this.lines = t.split("\n").map(l => l.endsWith("\r") ? l.slice(0, -1) : l);
    }
    this.undo = [];
    this.redo = [];
    this.id = 0;
    this.n = 0;
    this.saved = 0;
    this.open = null;
    this.ver = 0;
    this.curFn = null;
  }
  text() {
    if (this.empty && this.lines.length === 1 && this.lines[0] === "") return "";
    return this.lines.join("\n") + "\n";
  }
  nlines() {
    return this.empty && this.lines.length === 1 && this.lines[0] === "" ? 0 : this.lines.length;
  }
  touch() {
    this.ver++;
    if (!this.open) this.open = { lines: this.lines.slice(), c: this.curFn ? this.curFn().slice() : [0, 0], em: this.empty };
    this.empty = false;
  }
  set(y, s) { this.touch(); this.lines[y] = s; }
  ins(y, arr) { this.touch(); this.lines.splice(y, 0, ...arr); }
  del(y, n) { this.touch(); this.lines.splice(y, n); if (!this.lines.length) { this.lines.push(""); this.empty = true; } }
  rep(y, n, arr) { this.touch(); this.lines.splice(y, n, ...arr); if (!this.lines.length) { this.lines.push(""); this.empty = true; } }
  commit() {
    if (!this.open) return false;
    this.undo.push({ lines: this.open.lines, c: this.open.c, id: this.id, t: Date.now(), em: this.open.em });
    if (this.undo.length > 1000) this.undo.shift();
    this.redo = [];
    this.id = ++this.n;
    this.open = null;
    return true;
  }
  dirty() { return this.open !== null || this.id !== this.saved; }
  markSaved() { this.commit(); this.saved = this.id; }
  undoOne(c) {
    this.commit();
    if (!this.undo.length) return null;
    const e = this.undo.pop();
    this.redo.push({ lines: this.lines, c, id: this.id, t: e.t, k: e.k, em: this.empty });
    const old = this.lines;
    this.empty = e.em;
    this.lines = e.lines;
    this.id = e.id;
    this.ver++;
    return { e, old, seq: this.undo.length + 1 };
  }
  redoOne(c) {
    this.commit();
    if (!this.redo.length) return null;
    const e = this.redo.pop();
    this.undo.push({ lines: this.lines, c, id: this.id, t: e.t, k: e.k, em: this.empty });
    const old = this.lines;
    this.empty = e.em;
    this.lines = e.lines;
    this.id = e.id;
    this.ver++;
    return { e, old, seq: this.undo.length };
  }
}

const vimRe = (pat, o) => {
  o = o || {};
  let ic = !!o.ic, src = "", i = 0;
  if (ic && o.scs && /[A-Z]/.test(pat.replace(/\\./g, ""))) ic = false;
  const n = pat.length;
  while (i < n) {
    const c = pat[i];
    if (c === "\\") {
      const d = pat[i + 1];
      i += 2;
      if (d === undefined) { src += "\\\\"; break; }
      if (d === "{") {
        const m = /^(-?)(\d*)(,?)(\d*)\\?\}/.exec(pat.slice(i));
        if (m) {
          i += m[0].length;
          src += (m[2] === "" && m[3] === "" ? "*" : "{" + m[2] + m[3] + m[4] + "}") + (m[1] ? "?" : "");
        } else src += "\\{";
      } else if ("()|+?}".indexOf(d) >= 0) src += d;
      else if (d === "=") src += "?";
      else if (d === "<") src += "\\b(?=\\w)";
      else if (d === ">") src += "\\b(?<=\\w)";
      else if (d === "n") src += "\\n";
      else if (d === "t") src += "\\t";
      else if ("sSdDwW".indexOf(d) >= 0) src += "\\" + d;
      else if (d === "a") src += "[A-Za-z]";
      else if (d === "l") src += "[a-z]";
      else if (d === "u") src += "[A-Z]";
      else if (d === "c") ic = true;
      else if (d === "C") ic = false;
      else if (d === "e") src += "\\x1b";
      else if (/[0-9]/.test(d)) src += "\\" + d;
      else if (d === "^" || d === "$" || d === "." || d === "*" || d === "[" || d === "]" || d === "/" || d === "\\" || d === "~") src += "\\" + d;
      else src += d.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      continue;
    }
    if ("()|+?{}".indexOf(c) >= 0) { src += "\\" + c; i++; continue; }
    if (c === "[") {
      const j = pat.indexOf("]", i + 2);
      if (j < 0) { src += "\\["; i++; continue; }
      let body = pat.slice(i + 1, j + 1 > n ? n : j);
      body = body.replace(/\\(.)/g, (m, ch) => ch === "n" ? "\\n" : ch === "t" ? "\\t" : ch === "\\" ? "\\\\" : ch === "]" ? "\\]" : ch === "^" ? "\\^" : ch === "-" ? "\\-" : ch);
      src += "[" + body + "]";
      i = j + 1;
      continue;
    }
    if (c === "^") { src += i === 0 ? "^" : "\\^"; i++; continue; }
    if (c === "$") { src += i === n - 1 ? "$" : "\\$"; i++; continue; }
    if (c === "*" && i === 0) { src += "\\*"; i++; continue; }
    src += c;
    i++;
  }
  try {
    return { re: new RegExp(src, "g" + (ic ? "i" : "")), pat };
  } catch (e) {
    return { err: "E486: Invalid pattern: " + pat };
  }
};

const KW_C = new Set("if else for while do switch case default break continue return goto sizeof typedef struct union enum static extern const volatile inline register auto restrict".split(" "));
const TY_C = new Set("void char short int long float double signed unsigned _Bool bool size_t ssize_t ptrdiff_t intptr_t uintptr_t int8_t int16_t int32_t int64_t uint8_t uint16_t uint32_t uint64_t FILE pid_t off_t time_t NULL EOF true false stdin stdout stderr".split(" "));
const KW_SH = new Set("if then else elif fi for while until do done case esac in function select return exit break continue local export readonly shift unset set source".split(" "));
const KW_PY = new Set("and as assert async await break class continue def del elif else except finally for from global if import in is lambda nonlocal not or pass raise return try while with yield".split(" "));
const TY_PY = new Set("False None True int str float list dict set tuple bool bytes object print len range self".split(" "));
const KW_MK = /^\s*(ifeq|ifneq|ifdef|ifndef|else|endif|include|-include|sinclude|define|endef|export|unexport|override|vpath)\b/;

const word = (s, i) => {
  let j = i;
  while (j < s.length && /[A-Za-z0-9_]/.test(s[j])) j++;
  return j;
};
const fillTo = (out, a, b, v) => { for (let i = a; i < b && i < out.length; i++) out[i] = v; };

const quoted = (s, i, out, q, v) => {
  let j = i + 1;
  while (j < s.length && s[j] !== q) j += s[j] === "\\" ? 2 : 1;
  j = Math.min(s.length, j + 1);
  fillTo(out, i, j, v);
  return j;
};

const hlC = (s, st) => {
  const out = new Uint8Array(s.length);
  let i = 0, inC = (st & 1) === 1, pp = (st & 2) === 2, started = false;
  if (!pp) pp = false;
  const n = s.length;
  while (i < n) {
    if (inC) {
      const j = s.indexOf("*/", i);
      if (j < 0) { fillTo(out, i, n, 4); i = n; } else { fillTo(out, i, j + 2, 4); i = j + 2; inC = false; }
      continue;
    }
    const c = s[i];
    if (c === " " || c === "\t") { if (pp) out[i] = 5; i++; continue; }
    if (c === "/" && s[i + 1] === "/") { fillTo(out, i, n, 4); i = n; break; }
    if (c === "/" && s[i + 1] === "*") { inC = true; out[i] = out[i + 1] = 4; i += 2; continue; }
    if (c === "#" && !started) { pp = true; out[i] = 5; started = true; i++; continue; }
    started = true;
    if (pp && /^\s*#\s*include\s*$/.test(s.slice(0, i)) && c === "<") {
      const j = s.indexOf(">", i);
      const e = j < 0 ? n : j + 1;
      fillTo(out, i, e, 3);
      i = e;
      continue;
    }
    if (c === '"' || c === "'") { i = quoted(s, i, out, c, 3); continue; }
    if (/[0-9]/.test(c) && (i === 0 || !/[A-Za-z0-9_]/.test(s[i - 1]))) {
      let j = i + 1;
      while (j < n && /[0-9a-zA-Z_.]/.test(s[j])) j++;
      fillTo(out, i, j, 6);
      i = j;
      continue;
    }
    if (/[A-Za-z_]/.test(c)) {
      const j = word(s, i);
      const w = s.slice(i, j);
      fillTo(out, i, j, pp ? 5 : KW_C.has(w) ? 1 : TY_C.has(w) ? 2 : 0);
      i = j;
      continue;
    }
    if (pp) out[i] = 5;
    i++;
  }
  const cont = pp && /\\\s*$/.test(s) && !inC;
  return { c: out, st: (inC ? 1 : 0) | (cont ? 2 : 0) };
};

const shVars = (s, i, out, v) => {
  let j = i + 1;
  if (s[j] === "{") { const e = s.indexOf("}", j); j = e < 0 ? s.length : e + 1; }
  else if (s[j] === "(") j++;
  else if (/[A-Za-z_]/.test(s[j] || "")) j = word(s, j);
  else if (/[0-9@#?$!*-]/.test(s[j] || "")) j++;
  else return i + 1;
  fillTo(out, i, j, v);
  return j;
};

const hlSh = (s) => {
  const out = new Uint8Array(s.length);
  const n = s.length;
  let i = 0, tokStart = true;
  while (i < n) {
    const c = s[i];
    if (c === " " || c === "\t") { i++; tokStart = true; continue; }
    if (c === "#" && tokStart) { fillTo(out, i, n, /^#!/.test(s) && i === 0 ? 5 : 4); break; }
    if (c === "'") { let j = s.indexOf("'", i + 1); j = j < 0 ? n : j + 1; fillTo(out, i, j, 3); i = j; tokStart = false; continue; }
    if (c === '"') {
      let j = i + 1;
      fillTo(out, i, i + 1, 3);
      while (j < n && s[j] !== '"') {
        if (s[j] === "\\") { fillTo(out, j, j + 2, 3); j += 2; continue; }
        if (s[j] === "$") { j = shVars(s, j, out, 7); continue; }
        out[j] = 3;
        j++;
      }
      if (j < n) out[j] = 3;
      i = Math.min(n, j + 1);
      tokStart = false;
      continue;
    }
    if (c === "$") { i = shVars(s, i, out, 7); tokStart = false; continue; }
    if (/[A-Za-z_]/.test(c) && tokStart) {
      const j = word(s, i);
      const w = s.slice(i, j);
      if (s[j] === "=") fillTo(out, i, j, 7);
      else if (KW_SH.has(w)) fillTo(out, i, j, 1);
      i = j;
      tokStart = false;
      continue;
    }
    if (/[0-9]/.test(c) && tokStart) {
      let j = i;
      while (j < n && /[0-9]/.test(s[j])) j++;
      if (j >= n || /[\s;)]/.test(s[j])) fillTo(out, i, j, 6);
      i = j;
      tokStart = false;
      continue;
    }
    tokStart = /[;&|(]/.test(c);
    i++;
  }
  return { c: out, st: 0 };
};

const hlMk = (s) => {
  const out = new Uint8Array(s.length);
  const n = s.length;
  const vars = from => {
    for (let i = from; i < n;) {
      const c = s[i];
      if (c === "#") { fillTo(out, i, n, 4); break; }
      if (c === '"' || c === "'") { i = quoted(s, i, out, c, 3); continue; }
      if (c === "$") {
        if (s[i + 1] === "(" || s[i + 1] === "{") {
          const close = s[i + 1] === "(" ? ")" : "}";
          const e = s.indexOf(close, i);
          const j = e < 0 ? n : e + 1;
          fillTo(out, i, j, 7);
          i = j;
        } else if (i + 1 < n) { fillTo(out, i, i + 2, 7); i += 2; }
        else i++;
        continue;
      }
      i++;
    }
  };
  if (/^\s*#/.test(s) && s[0] !== "\t") { fillTo(out, 0, n, 4); return { c: out, st: 0 }; }
  if (s[0] === "\t") {
    let st = 1;
    while (st < n && (s[st] === "@" || s[st] === "-" || s[st] === "+")) st++;
    fillTo(out, 1, st, 8);
    vars(st);
    return { c: out, st: 0 };
  }
  const d = KW_MK.exec(s);
  if (d) { fillTo(out, 0, d[0].length, 1); vars(d[0].length); return { c: out, st: 0 }; }
  const a = /^([A-Za-z_][\w.\-]*)\s*([:+?!]?=)/.exec(s);
  if (a) { fillTo(out, 0, a[1].length, 7); vars(a[0].length); return { c: out, st: 0 }; }
  const t = /^([^:=#\s][^:=#]*?)(\s*)(::?)(?!=)/.exec(s);
  if (t) {
    const special = /^\.[A-Z_]+$/.test(t[1]);
    fillTo(out, 0, t[1].length, special ? 5 : 8);
    fillTo(out, t[1].length + t[2].length, t[1].length + t[2].length + t[3].length, 1);
    vars(t[0].length);
    return { c: out, st: 0 };
  }
  vars(0);
  return { c: out, st: 0 };
};

const hlPy = (s, st) => {
  const out = new Uint8Array(s.length);
  const n = s.length;
  let i = 0, q = st === 1 ? '"""' : st === 2 ? "'''" : null;
  while (i < n) {
    if (q) {
      const j = s.indexOf(q, i);
      if (j < 0) { fillTo(out, i, n, 3); i = n; } else { fillTo(out, i, j + 3, 3); i = j + 3; q = null; }
      continue;
    }
    const c = s[i];
    if (c === "#") { fillTo(out, i, n, 4); break; }
    if (c === '"' || c === "'") {
      const t3 = c.repeat(3);
      if (s.substr(i, 3) === t3) { q = t3; fillTo(out, i, i + 3, 3); i += 3; continue; }
      i = quoted(s, i, out, c, 3);
      continue;
    }
    if (c === "@" && /^\s*$/.test(s.slice(0, i))) { fillTo(out, i, n, 5); break; }
    if (/[0-9]/.test(c) && (i === 0 || !/[A-Za-z0-9_]/.test(s[i - 1]))) {
      let j = i + 1;
      while (j < n && /[0-9a-zA-Z_.]/.test(s[j])) j++;
      fillTo(out, i, j, 6);
      i = j;
      continue;
    }
    if (/[A-Za-z_]/.test(c)) {
      const j = word(s, i);
      const w = s.slice(i, j);
      if ((s[j] === '"' || s[j] === "'") && /^[rRbBfFuU]{1,2}$/.test(w)) { i = j; continue; }
      fillTo(out, i, j, KW_PY.has(w) ? 1 : TY_PY.has(w) ? 2 : 0);
      i = j;
      continue;
    }
    i++;
  }
  return { c: out, st: q === '"""' ? 1 : q === "'''" ? 2 : 0 };
};

const hl = (lang, s, st) => {
  if (lang === "c") return hlC(s, st || 0);
  if (lang === "sh") return hlSh(s);
  if (lang === "make") return hlMk(s);
  if (lang === "py") return hlPy(s, st || 0);
  return { c: null, st: 0 };
};

const langOf = (path, lang) => {
  if (lang) return lang;
  const b = (path || "").split("/").pop();
  if (/^(Makefile|makefile|GNUmakefile)$/.test(b) || /\.mk$/.test(b)) return "make";
  const m = /\.([A-Za-z0-9]+)$/.exec(b);
  const e = m ? m[1].toLowerCase() : "";
  if (e === "c" || e === "h") return "c";
  if (e === "sh" || e === "bash") return "sh";
  if (e === "py") return "py";
  return "text";
};

const OPS = new Set(["d", "c", "y", ">", "<", "g~", "gu", "gU"]);
const MOT = new Set(["h", "j", "k", "l", "w", "W", "b", "B", "e", "E", "0", "^", "$", "|", "G", "gg", "ge", "gE", "g_", "gj", "gk", "H", "M", "L", "f", "F", "t", "T", ";", ",", "%", "{", "}", "n", "N", "*", "#", "_", "+", "-", "<CR>", "'", "`", "<Left>", "<Right>", "<Up>", "<Down>", "<Home>", "<End>", "<BS>", " ", "<C-h>", "<C-n>", "<C-p>", "<C-j>", "<C-m>", "gm", "go"]);
const ARGK = new Set(["f", "F", "t", "T", "'", "`"]);
const INC = {};

const HELP_VIM = [
  "VIM - simulator help",
  "",
  "  Modes      i a I A o O  insert     R  replace     v V  visual",
  "             :  command line         /  ?  search",
  "  Leave      <Esc> goes back to Normal mode",
  "",
  "  Quit       :q  quit               :q!  quit and discard changes",
  "             :w  write              :wq  :x  ZZ  write and quit",
  "             ZQ  quit and discard   :e!  reload the saved file",
  "",
  "  Move       h j k l   w W b B e E   0 ^ $   gg G {n}G   H M L",
  "             f F t T ; ,   %   { }   Ctrl-F Ctrl-B Ctrl-D Ctrl-U",
  "             counts work everywhere: 3j  5x  d3w  2dd",
  "  Edit       x X dd D yy Y p P u Ctrl-R .   r J ~ >> <<",
  "             cc cw cW C S s   dw de d$ d0 dG dgg",
  "             ciw diw ci\" ci( ci{ ci[ yiw dip   (i = inner, a = around)",
  "  Visual     v or V, move, then d y c > < J ~ u U p r :",
  "  Registers  \"ayy  \"ap   (a-z, unnamed, 0-9)",
  "  Search     /pat  ?pat  n N  * #   (searches wrap round the file)",
  "  Ex         :{n} :$ :%s/old/new/g :s/old/new/ :{range}d :noh",
  "             :set nu nonu list tabstop=N shiftwidth=N expandtab",
  "",
  "  Not supported here: :!cmd, macros, folds, windows, block-visual.",
  "  Ctrl-V pastes from the clipboard.",
  "",
  "  Press q or <Esc> to leave this help."
];

class Vim {
  constructor(o) {
    this.kind = "vim";
    this.o = o;
    this.d = new Doc(o.text || "");
    this.d.curFn = () => this.cs;
    this.lang = langOf(o.path, o.lang);
    this.disp = dispName(o.path);
    this.isNew = !!o.isNew;
    this.cy = 0; this.cx = 0; this.want = 0; this.cs = [0, 0];
    this.top = 0; this.left = 0; this.rows = 24; this.cols = 80;
    this.mode = "n";
    this.pend = [];
    this.msg = ""; this.msgKind = ""; this.msgR = "";
    this.regs = {};
    this.marks = {};
    this.vs = null; this.lastVis = null;
    this.cl = null; this.clPrev = "n";
    this.hist = { ":": [], "/": [] };
    this.lastPat = null; this.lastDir = "/";
    this.lastF = null; this.lastSub = null;
    this.last = null; this.rec = null; this.replaying = false;
    this.insOnce = false; this.insKeys = []; this.insCount = 1; this.insKind = "i";
    this.aiLine = -1; this.rstack = [];
    this.prevPos = null;
    this.help = null; this.helpTop = 0;
    this.sop = null;
    this.closed = false;
    this.wrote = false;
    this.savedText = o.text || "";
    this.initText = o.text || "";
    const mk = this.lang === "make";
    this.opt = { nu: false, rnu: false, list: false, ts: mk ? 8 : 4, sw: mk ? 8 : 4, et: !mk, ai: true, hls: false, ic: false, scs: false, ws: true, so: 5, syn: true, hlon: true };
    this.onQuit = null;
    if (this.isNew) this.say("\"" + this.disp + "\" [New]");
    else {
      const n = this.d.nlines();
      this.say("\"" + this.disp + "\" " + (this.d.eol ? "" : "[noeol] ") + n + "L, " + utf8len(this.d.text()) + "B");
    }
    if (this.o.readOnly) this.msg += "  [readonly]";
  }

  get L() { return this.d.lines; }
  last_() { return this.d.lines.length - 1; }
  say(t, k) { this.msg = t; this.msgKind = k || ""; this.msgR = ""; }
  err(t) { this.say(t, "e"); }
  vis() { return this.mode === "v" || this.mode === "V"; }
  setWant() { this.want = vcolOf(this.L[this.cy], this.cx, this.opt.ts, this.mode === "n"); }
  curLine() { return this.L[this.cy]; }

  clamp() {
    const L = this.L;
    if (this.cy > L.length - 1) this.cy = L.length - 1;
    if (this.cy < 0) this.cy = 0;
    const s = L[this.cy];
    const mx = (this.mode === "i" || this.mode === "R" || this.insOnce) ? s.length : lastX(s);
    if (this.cx > mx) this.cx = mx;
    if (this.cx < 0) this.cx = 0;
    if (this.cx > 0 && this.cx < s.length && isLo(s.charCodeAt(this.cx)) && isHi(s.charCodeAt(this.cx - 1))) this.cx--;
  }

  gutter() {
    return this.opt.nu || this.opt.rnu ? Math.max(3, String(this.L.length).length) + 1 : 0;
  }

  fix() {
    if (this.help) return;
    const rows = Math.max(1, this.rows), last = this.last_();
    const so = Math.min(this.opt.so, Math.floor((rows - 1) / 2));
    let top = this.top;
    const cy = this.cy;
    if (cy < top + so) {
      const want = Math.max(0, cy - so);
      top = top - want > rows ? Math.max(0, cy - Math.floor(rows / 2)) : want;
    } else if (cy > top + rows - 1 - so) {
      const want = cy - (rows - 1 - so);
      if (want - top > rows) top = Math.min(Math.max(0, cy - Math.floor(rows / 2)), Math.max(0, last - rows + 1));
      else top = Math.max(top, Math.min(want, Math.max(0, last - rows + 1)));
    }
    this.top = Math.max(0, Math.min(top, last));
    const tc = Math.max(4, this.cols - this.gutter());
    const vc = vcolOf(this.L[this.cy], this.cx, this.opt.ts, this.mode === "n" || this.vis());
    if (vc < this.left || vc >= this.left + tc) this.left = Math.max(0, vc - Math.floor(tc / 2));
    if (this.cx === 0) this.left = 0;
  }

  post() {
    if (this.closed) return;
    if ((this.mode === "n" || this.vis()) && !this.pend.length) this.d.commit();
    this.clamp();
    this.fix();
  }

  key(k) {
    if (this.closed) return;
    if (this.mode === "i" || this.mode === "R") this.insKey(k);
    else if (this.mode === "c") this.clKey(k);
    else if (this.mode === "help") this.helpKey(k);
    else this.nKey(k);
    this.post();
  }

  paste(text) {
    if (this.closed || !text) return;
    if (this.mode === "i" || this.mode === "R") { this.insText(text); }
    else if (this.mode === "c") { this.cl.s = this.cl.s.slice(0, this.cl.p) + text.split(/\r?\n/)[0] + this.cl.s.slice(this.cl.p); this.cl.p += text.split(/\r?\n/)[0].length; }
    else if (this.mode === "n") {
      this.cs = [this.cy, this.cx];
      this.startInsert("i", 1);
      this.insText(text);
      this.leaveInsert();
    }
    this.post();
  }

  click(y, x) {
    if (this.closed || this.help) return;
    if (this.mode === "c") return;
    y = Math.max(0, Math.min(this.last_(), y));
    this.cy = y;
    this.cx = Math.min(x, this.L[y].length);
    this.pend = [];
    if (this.mode === "n" || this.mode === "v" || this.mode === "V") this.clamp();
    this.setWant();
    this.post();
  }

  wheel(n) {
    if (this.help) { this.helpTop = Math.max(0, Math.min(HELP_VIM.length - 1, this.helpTop + n)); return; }
    const last = this.last_(), rows = this.rows;
    const so = Math.min(this.opt.so, Math.floor((rows - 1) / 2));
    this.top = Math.max(0, Math.min(last, this.top + n));
    if (this.cy < this.top + so) this.cy = Math.min(last, this.top + (this.top > 0 ? so : 0));
    if (this.cy > this.top + rows - 1 - so) this.cy = Math.max(0, this.top + rows - 1 - so);
    this.cy = Math.min(this.cy, last);
    this.cx = xOfVcol(this.L[this.cy], this.want, this.opt.ts);
    this.clamp();
  }

  dirty() { return this.d.dirty(); }
  getText() { return this.d.text(); }

  nKey(k) {
    if (!this.pend.length) this.cs = [this.cy, this.cx];
    if (k === "<Esc>" || k === "<C-c>" || k === "<C-[>") {
      if (this.pend.length) this.pend = [];
      else if (this.vis()) this.exitVisual();
      return;
    }
    this.pend.push(k);
    const r = this.parse(this.pend);
    if (r === null) return;
    this.pend = [];
    if (r) r();
    if (this.insOnce && !this.pend.length) {
      if (this.mode === "n") { this.insOnce = false; this.mode = "i"; this.msg = ""; }
      else this.insOnce = false;
    }
  }

  parse(t) {
    let i = 0;
    const nx = () => { if (i >= t.length) throw INC; return t[i++]; };
    try {
      let k = nx(), reg = null, c1 = 0;
      if (k === "\"") {
        reg = nx();
        if (!/^[a-zA-Z0-9"\-_+*.]$/.test(reg)) return false;
        k = nx();
      }
      if (/^[1-9]$/.test(k)) {
        let n = "";
        while (/^[0-9]$/.test(k)) { n += k; k = nx(); }
        c1 = +n;
      }
      const sr = i - 1;
      if (k === "g" || k === "z" || k === "Z") k += nx();
      return this.dispatch(k, reg, c1, nx, () => t.slice(sr, i));
    } catch (e) {
      if (e === INC) return null;
      throw e;
    }
  }

  recd(rec, fn) {
    return () => {
      const ok = fn();
      if (ok === false || this.replaying) return;
      if (this.mode === "i" || this.mode === "R") { rec.ins = []; this.rec = rec; }
      else this.last = rec;
    };
  }

  dispatch(k, reg, c1, nx, rest) {
    const vis = this.vis(), N = c1 || 1;
    const mkRec = () => ({ reg, count: c1, rest: rest(), ins: [] });
    if (OPS.has(k)) {
      if (vis) return () => this.visOp(k, reg, c1);
      let c2 = 0, k2 = nx();
      if (/^[1-9]$/.test(k2)) {
        let n = "";
        while (/^[0-9]$/.test(k2)) { n += k2; k2 = nx(); }
        c2 = +n;
      }
      if (k2 === "g") k2 += nx();
      if (k2 === "<Esc>" || k2 === "<C-c>") return false;
      const total = (c1 || 1) * (c2 || 1), has = !!(c1 || c2);
      const dbl = k2 === k || (k.length === 2 && k2 === k[1]);
      const ch = k !== "y";
      if (dbl) { const rec = mkRec(); return ch ? this.recd(rec, () => this.execOp(k, reg, { line: true, n: total })) : () => this.execOp(k, reg, { line: true, n: total }); }
      if (k2 === "i" || k2 === "a") {
        const o = nx();
        const rec = mkRec();
        const f = () => this.execOp(k, reg, { obj: [k2, o], n: total });
        return ch ? this.recd(rec, f) : f;
      }
      if (k2 === "/" || k2 === "?") return () => this.startCl(k2, { op: k, reg, n: total });
      if (!MOT.has(k2)) return false;
      let arg = null;
      if (ARGK.has(k2)) arg = nx();
      const rec = mkRec();
      const f = () => this.execOp(k, reg, { mk: k2, arg, n: total, has });
      return ch ? this.recd(rec, f) : f;
    }
    if (MOT.has(k)) {
      let arg = null;
      if (ARGK.has(k)) arg = nx();
      return () => {
        const r = this.motion(k, c1, !!c1, null, arg);
        if (!r) return;
        this.moveTo(r);
      };
    }
    const rc = fn => this.recd(mkRec(), fn);
    switch (k) {
      case "x": case "<Del>": return vis ? () => this.visOp("d", reg, c1) : rc(() => this.execOp("d", reg, { mk: "l", n: N, has: !!c1 }));
      case "X": return vis ? () => this.visOp("D", reg, c1) : rc(() => this.execOp("d", reg, { mk: "h", n: N, has: !!c1 }));
      case "D": return vis ? () => this.visOp("D", reg, c1) : rc(() => this.execOp("d", reg, { mk: "$", n: N, has: !!c1 }));
      case "C": return vis ? () => this.visOp("C", reg, c1) : rc(() => this.execOp("c", reg, { mk: "$", n: N, has: !!c1 }));
      case "S": return vis ? () => this.visOp("C", reg, c1) : rc(() => this.execOp("c", reg, { line: true, n: N }));
      case "s": return vis ? () => this.visOp("c", reg, c1) : rc(() => {
        if (this.curLine() === "") { this.startInsert("i", 1); return; }
        return this.execOp("c", reg, { mk: "l", n: N, has: !!c1 });
      });
      case "Y": return vis ? () => this.visOp("Y", reg, c1) : () => this.execOp("y", reg, { line: true, n: N });
      case "R": return vis ? () => this.visOp("C", reg, c1) : rc(() => { this.startInsert("R", 1); });
      case "p": case "P":
        if (vis) return () => this.visPut(reg, k === "P");
        return rc(() => this.put(reg, k === "P", N));
      case "u":
        if (vis) return () => this.visOp("u", reg, c1);
        return () => this.undo(N);
      case "U":
        if (vis) return () => this.visOp("U", reg, c1);
        return () => this.err("U (line undo) is not supported; use u");
      case "<C-r>": return () => this.redo(N);
      case ".": return () => this.repeat(c1);
      case "r": {
        const ch = nx();
        if (vis) return () => this.visOp("r", reg, c1, ch);
        return rc(() => this.replaceCh(ch, N));
      }
      case "J": case "gJ":
        if (vis) return () => this.visOp(k, reg, c1);
        return rc(() => this.join(N < 2 ? 2 : N, k === "J"));
      case "~":
        if (vis) return () => this.visOp("~", reg, c1);
        return rc(() => this.tilde(N));
      case "i": case "a":
        if (vis) { const o = nx(); return () => this.visObj(k, o, N); }
        return rc(() => { this.startInsert(k, N); });
      case "I": return rc(() => { this.cx = fnb(this.curLine()); const s = this.curLine(); if (/^[ \t]*$/.test(s)) this.cx = s.length; this.startInsert("I", N); });
      case "gI": return rc(() => { this.cx = 0; this.startInsert("I", N); });
      case "A": return rc(() => { this.cx = this.curLine().length; this.startInsert("A", N); });
      case "o": case "O": return rc(() => { this.openLine(k === "o"); this.startInsert(k, N); });
      case "v": case "V":
        return () => this.toggleVisual(k);
      case "gv": return () => this.reselect();
      case "o_": return false;
      case "<C-v>": return () => this.say("Visual block is not supported in this simulator");
      case ":": return () => this.startCl(":", this.vis() ? { vis: true } : null, N);
      case "/": case "?": return () => this.startCl(k, null);
      case "ZZ": return () => this.exCmd("x");
      case "ZQ": return () => this.exCmd("q!");
      case "m": { const ch = nx(); return () => { this.marks[ch] = { y: this.cy, x: this.cx }; }; }
      case "<C-g>": return () => this.fileInfo();
      case "<C-l>": return () => { };
      case "<C-a>": return rc(() => this.incr(N));
      case "<C-x>": return rc(() => this.incr(-N));
      case "&": return rc(() => this.exCmd("s"));
      case "<C-e>": return () => this.scrollBy(N, true);
      case "<C-y>": return () => this.scrollBy(-N, true);
      case "<C-d>": return () => this.halfPage(1, c1);
      case "<C-u>": return () => this.halfPage(-1, c1);
      case "<C-f>": case "<PageDown>": return () => this.fullPage(1, N);
      case "<C-b>": case "<PageUp>": return () => this.fullPage(-1, N);
      case "zt": case "z<CR>": return () => { this.top = Math.max(0, this.cy - this.opt.so); };
      case "zz": case "z.": return () => { this.top = Math.max(0, this.cy - Math.floor(this.rows / 2)); };
      case "zb": case "z-": return () => { this.top = Math.max(0, this.cy - this.rows + 1 + this.opt.so); };
      case "<C-o>": case "g;": return () => { if (this.prevPos) { const p = [this.cy, this.cx]; this.cy = this.prevPos[0]; this.cx = this.prevPos[1]; this.prevPos = p; } };
      case "<Insert>": return () => { };
      default: return false;
    }
  }

  moveTo(r) {
    if (r.jump) this.prevPos = [this.cy, this.cx];
    this.cy = r.y;
    this.cx = r.x;
    this.clamp();
    if (r.want !== undefined) this.want = r.want;
    else if (!r.keep) this.setWant();
  }

  xAtWant(y) {
    const s = this.L[y];
    if (this.want === Infinity) return lastX(s);
    return Math.min(xOfVcol(s, this.want, this.opt.ts), lastX(s));
  }

  clsAt(p, big) {
    const s = this.L[p.y];
    return cls(p.x < s.length ? s.slice(p.x, nxt(s, p.x)) : undefined, big);
  }
  inc(p) {
    const s = this.L[p.y];
    if (p.x < s.length) { p.x = nxt(s, p.x); return p.x < s.length ? 0 : 2; }
    if (p.y < this.last_()) { p.y++; p.x = 0; return 1; }
    return -1;
  }
  dec(p) {
    if (p.x > 0) { p.x = prv(this.L[p.y], p.x); return 0; }
    if (p.y > 0) { p.y--; p.x = this.L[p.y].length; return 1; }
    return -1;
  }
  skipChars(p, c, big, fwd) {
    while (this.clsAt(p, big) === c) if ((fwd ? this.inc(p) : this.dec(p)) === -1) return true;
    return false;
  }
  fwdWord(p, n, big, eol) {
    while (--n >= 0) {
      const sc = this.clsAt(p, big);
      const lastLine = p.y === this.last_();
      let i = this.inc(p);
      if (i === -1 || (i >= 1 && lastLine)) return false;
      if (i >= 1 && eol && n === 0) return true;
      if (sc !== 0) {
        while (this.clsAt(p, big) === sc) {
          i = this.inc(p);
          if (i === -1 || (i >= 1 && eol && n === 0)) return true;
        }
      }
      while (this.clsAt(p, big) === 0) {
        if (p.x === 0 && this.L[p.y] === "") break;
        i = this.inc(p);
        if (i === -1 || (i >= 1 && lastLine)) return false;
      }
    }
    return true;
  }
  bckWord(p, n, big, stop) {
    while (--n >= 0) {
      const sc = this.clsAt(p, big);
      if (this.dec(p) === -1) return false;
      let fin = false;
      if (!stop || sc === this.clsAt(p, big) || sc === 0) {
        while (this.clsAt(p, big) === 0) {
          if (p.x === 0 && this.L[p.y] === "") { fin = true; break; }
          if (this.dec(p) === -1) return true;
        }
        if (!fin && this.skipChars(p, this.clsAt(p, big), big, false)) return true;
      }
      if (!fin) this.inc(p);
      stop = false;
    }
    return true;
  }
  endWord(p, n, big, stop, empty) {
    while (--n >= 0) {
      const sc = this.clsAt(p, big);
      if (this.inc(p) === -1) return false;
      let fin = false;
      if (this.clsAt(p, big) === sc && sc !== 0) {
        if (this.skipChars(p, sc, big, true)) return false;
      } else if (!stop || sc === 0) {
        while (this.clsAt(p, big) === 0) {
          if (empty && p.x === 0 && this.L[p.y] === "") { fin = true; break; }
          if (this.inc(p) === -1) return false;
        }
        if (!fin && this.skipChars(p, this.clsAt(p, big), big, true)) return false;
      }
      if (!fin) this.dec(p);
      stop = false;
    }
    return true;
  }
  bckendWord(p, n, big, eol) {
    while (--n >= 0) {
      const sc = this.clsAt(p, big);
      let i = this.dec(p);
      if (i === -1) return false;
      if (eol && i === 1) return true;
      if (sc !== 0) {
        while (this.clsAt(p, big) === sc) {
          i = this.dec(p);
          if (i === -1 || (eol && i === 1)) return true;
        }
      }
      while (this.clsAt(p, big) === 0) {
        if (p.x === 0 && this.L[p.y] === "") break;
        if (this.dec(p) === -1) return true;
      }
    }
    return true;
  }

  motion(k, n, has, op, arg) {
    const L = this.L, y = this.cy, x = this.cx, s = L[y], ts = this.opt.ts, N = n || 1, last = this.last_();
    switch (k) {
      case "h": case "<Left>": case "<C-h>": {
        if (x === 0) return null;
        let nx = x;
        for (let i = 0; i < N && nx > 0; i++) nx = prv(s, nx);
        return { y, x: nx };
      }
      case "<BS>": case " ": {
        let yy = y, xx = x, moved = false;
        for (let i = 0; i < N; i++) {
          if (k === " ") {
            if (xx < lastX(L[yy]) && L[yy].length) { xx = nxt(L[yy], xx); moved = true; }
            else if (yy < last) { yy++; xx = 0; moved = true; }
          } else if (xx > 0) { xx = prv(L[yy], xx); moved = true; }
          else if (yy > 0) { yy--; xx = lastX(L[yy]); moved = true; }
        }
        return moved ? { y: yy, x: xx } : null;
      }
      case "l": case "<Right>": {
        if (!s.length) return null;
        let nx = x;
        if (op) {
          for (let i = 0; i < N && nx < s.length; i++) nx = nxt(s, nx);
          return nx > x ? { y, x: nx } : null;
        }
        for (let i = 0; i < N && nxt(s, nx) < s.length; i++) nx = nxt(s, nx);
        return nx > x ? { y, x: nx } : null;
      }
      case "j": case "<Down>": case "<C-n>": case "<C-j>": case "gj": {
        if (y >= last) return null;
        const ny = Math.min(last, y + N);
        return { y: ny, x: this.xAtWant(ny), line: true, keep: true };
      }
      case "k": case "<Up>": case "<C-p>": case "gk": {
        if (y <= 0) return null;
        const ny = Math.max(0, y - N);
        return { y: ny, x: this.xAtWant(ny), line: true, keep: true };
      }
      case "0": case "<Home>": return { y, x: 0 };
      case "^": return { y, x: fnb(s) };
      case "$": case "<End>": {
        if (y + N - 1 > last) return null;
        const ny = y + N - 1;
        return { y: ny, x: lastX(L[ny]), incl: true, want: Infinity };
      }
      case "g_": {
        const ny = Math.min(last, y + N - 1);
        const t = L[ny].replace(/[ \t]+$/, "");
        return { y: ny, x: lastX(t), incl: true };
      }
      case "|": return { y, x: Math.min(xOfVcol(s, N - 1, ts), lastX(s)), want: N - 1 };
      case "G": { const ly = has ? Math.min(N, last + 1) - 1 : last; return { y: ly, x: fnb(L[ly]), line: true, jump: true }; }
      case "gg": { const ly = has ? Math.min(N, last + 1) - 1 : 0; return { y: ly, x: fnb(L[ly]), line: true, jump: true }; }
      case "_": { const ny = y + N - 1; if (ny > last) return null; return { y: ny, x: fnb(L[ny]), line: true }; }
      case "+": case "<CR>": case "<C-m>": { const ny = y + N; if (ny > last) return null; return { y: ny, x: fnb(L[ny]), line: true }; }
      case "-": { const ny = y - N; if (ny < 0) return null; return { y: ny, x: fnb(L[ny]), line: true }; }
      case "w": case "W": {
        const big = k === "W", p = { y, x };
        let incl = false;
        if (op === "c" && s.length && p.x < s.length && cls(s.slice(p.x, nxt(s, p.x)), big) !== 0) {
          const ok = this.endWord(p, N, big, true, false);
          if (!ok && p.y === y && p.x === x) return null;
          incl = true;
        } else {
          const ok = this.fwdWord(p, N, big, !!op);
          if (!ok && p.y === y && p.x === x && !op) return null;
        }
        if ((p.y > y || p.x > x) && p.x >= L[p.y].length && L[p.y].length > 0) { p.x = lastX(L[p.y]); incl = true; }
        return { y: p.y, x: p.x, incl };
      }
      case "e": case "E": {
        const p = { y, x };
        const ok = this.endWord(p, N, k === "E", false, false);
        if (!ok && p.y === y && p.x === x) return null;
        if (p.x >= L[p.y].length && L[p.y].length > 0) p.x = lastX(L[p.y]);
        return { y: p.y, x: p.x, incl: true };
      }
      case "b": case "B": {
        const p = { y, x };
        const ok = this.bckWord(p, N, k === "B", false);
        if (!ok && p.y === y && p.x === x) return null;
        return { y: p.y, x: p.x };
      }
      case "ge": case "gE": {
        const p = { y, x };
        const ok = this.bckendWord(p, N, k === "gE", false);
        if (!ok && p.y === y && p.x === x) return null;
        return { y: p.y, x: p.x, incl: true };
      }
      case "H": case "M": case "L": {
        const rows = this.rows, so = Math.min(this.opt.so, Math.floor((rows - 1) / 2));
        let ly;
        if (k === "H") ly = Math.min(last, this.top + Math.max(N - 1, this.top > 0 ? so : 0));
        else if (k === "L") {
          const bot = Math.min(last, this.top + rows - 1);
          ly = Math.max(0, bot - Math.max(N - 1, bot < last ? so : 0));
        } else ly = this.top + Math.floor((Math.min(last - this.top, rows - 1)) / 2);
        return { y: ly, x: fnb(L[ly]), line: true, jump: true };
      }
      case "f": case "F": case "t": case "T": return this.findCh(k, arg, N, false);
      case ";": case ",": {
        if (!this.lastF) return null;
        let t = this.lastF.type;
        if (k === ",") t = t === "f" ? "F" : t === "F" ? "f" : t === "t" ? "T" : "t";
        return this.findCh(t, this.lastF.ch, N, true, this.lastF);
      }
      case "%": {
        if (has) { const ly = Math.max(0, Math.min(last, Math.ceil(N * (last + 1) / 100) - 1)); return { y: ly, x: fnb(L[ly]), line: true, jump: true }; }
        const m = this.matchPair(y, x);
        return m ? { y: m.y, x: m.x, incl: true, jump: true } : null;
      }
      case "}": {
        let yy = y;
        for (let c = 0; c < N; c++) {
          if (yy >= last) break;
          while (yy < last && L[yy] === "") yy++;
          while (yy < last && L[yy] !== "") yy++;
        }
        if (yy === y && yy === last && x >= lastX(s)) return null;
        if (yy === last && L[yy] !== "") return { y: yy, x: L[yy].length, jump: true };
        return { y: yy, x: 0, jump: true };
      }
      case "{": {
        let yy = y;
        for (let c = 0; c < N; c++) {
          if (yy <= 0) break;
          while (yy > 0 && L[yy] === "") yy--;
          while (yy > 0 && L[yy] !== "") yy--;
        }
        if (yy === y && x === 0) return null;
        return { y: yy, x: 0, jump: true };
      }
      case "n": case "N": return this.searchNext(k === "n" ? this.lastDir : (this.lastDir === "/" ? "?" : "/"), N);
      case "*": case "#": return this.starSearch(k, N);
      case "'": case "`": {
        let m = this.marks[arg];
        if (arg === "'" || arg === "`") m = this.prevPos ? { y: this.prevPos[0], x: this.prevPos[1] } : null;
        if (arg === "<" || arg === ">") {
          const v = this.lastVis;
          if (v) {
            const a = v.vs, b = v.c;
            const lo = (a.y < b.y || (a.y === b.y && a.x <= b.x)) ? a : b, hi = lo === a ? b : a;
            m = arg === "<" ? { y: lo.y, x: v.mode === "V" ? 0 : lo.x } : { y: hi.y, x: hi.x };
          }
        }
        if (!m || m.y > last) return null;
        if (k === "'") return { y: m.y, x: fnb(L[m.y]), line: true, jump: true };
        return { y: m.y, x: Math.min(m.x, L[m.y].length), jump: true };
      }
      default: return null;
    }
  }

  findCh(type, ch, N, rep, prev) {
    const s = this.curLine(), x = this.cx;
    if (ch === undefined || ch === null) return null;
    this.lastF = { type, ch };
    let i = x;
    if (type === "f" || type === "t") {
      for (let c = 0; c < N; c++) {
        let from = nxt(s, i);
        if (type === "t" && rep && c === 0 && s.startsWith(ch, from)) from = nxt(s, from);
        const j = s.indexOf(ch, from);
        if (j < 0) return null;
        i = j;
      }
      return { y: this.cy, x: type === "t" ? prv(s, i) : i, incl: true };
    }
    for (let c = 0; c < N; c++) {
      if (i <= 0) return null;
      let from = prv(s, i);
      if (type === "T" && rep && c === 0 && from >= 0 && s.startsWith(ch, from)) { if (from === 0) return null; from = prv(s, from); }
      const j = s.lastIndexOf(ch, from);
      if (j < 0) return null;
      i = j;
    }
    return { y: this.cy, x: type === "T" ? nxt(s, i) : i };
  }

  matchPair(y, x) {
    const L = this.L, pairs = { "(": ")", "[": "]", "{": "}", ")": "(", "]": "[", "}": "{" };
    const s = L[y];
    let i = x;
    while (i < s.length && !pairs[s[i]]) i++;
    if (i >= s.length) return null;
    const c = s[i], m = pairs[c], fwd = "([{".indexOf(c) >= 0;
    let depth = 0, yy = y, xx = i;
    for (;;) {
      const t = L[yy];
      if (t[xx] === c) depth++;
      else if (t[xx] === m) { depth--; if (depth === 0) return { y: yy, x: xx }; }
      if (fwd) {
        xx++;
        while (xx >= L[yy].length) { yy++; xx = 0; if (yy > this.last_()) return null; if (L[yy].length) break; }
      } else {
        xx--;
        while (xx < 0) { yy--; if (yy < 0) return null; xx = L[yy].length - 1; }
      }
    }
  }

  mkRange(r, op) {
    const L = this.L;
    if (r.line) return { line: true, sy: Math.min(this.cy, r.y), ey: Math.max(this.cy, r.y) };
    let a = { y: this.cy, x: this.cx }, b = { y: r.y, x: r.x };
    if (b.y < a.y || (b.y === a.y && b.x < a.x)) { const t = a; a = b; b = t; }
    let ex;
    if (r.incl) { const s = L[b.y]; ex = b.x < s.length ? nxt(s, b.x) : s.length; } else ex = b.x;
    const e = { y: b.y, x: ex };
    if (!r.incl && e.x === 0 && e.y > a.y) {
      e.y--;
      if (/^[ \t]*$/.test(L[a.y].slice(0, a.x))) return { line: true, sy: a.y, ey: e.y };
      e.x = L[e.y].length;
    }
    return { sy: a.y, sx: a.x, ey: e.y, ex: e.x };
  }

  extract(rg) {
    const L = this.L;
    if (rg.line) return { type: "line", lines: L.slice(rg.sy, rg.ey + 1) };
    if (rg.sy === rg.ey) return { type: "char", lines: [L[rg.sy].slice(rg.sx, rg.ex)] };
    const out = [L[rg.sy].slice(rg.sx)];
    for (let y = rg.sy + 1; y < rg.ey; y++) out.push(L[y]);
    out.push(L[rg.ey].slice(0, rg.ex));
    return { type: "char", lines: out };
  }

  delRange(rg) {
    const L = this.L;
    if (rg.line) this.d.del(rg.sy, rg.ey - rg.sy + 1);
    else this.d.rep(rg.sy, rg.ey - rg.sy + 1, [L[rg.sy].slice(0, rg.sx) + (L[rg.ey] || "").slice(rg.ex)]);
  }

  regSet(name, data, kind, big) {
    const R = this.regs;
    if (name === "_") return;
    if (name && /[A-Za-z]/.test(name)) {
      const nm = name.toLowerCase();
      let v = data;
      if (name !== nm && R[nm]) {
        const o = R[nm];
        if (o.type === "line" || data.type === "line") v = { type: "line", lines: o.lines.concat(data.lines) };
        else v = { type: "char", lines: o.lines.slice(0, -1).concat([o.lines[o.lines.length - 1] + data.lines[0]], data.lines.slice(1)) };
      }
      R[nm] = v;
      R["\""] = v;
      return;
    }
    if (name && name !== "\"") {
      R[name] = data;
      R["\""] = data;
      if ((name === "+" || name === "*") && typeof navigator !== "undefined" && navigator.clipboard && navigator.clipboard.writeText) {
        try { navigator.clipboard.writeText(data.lines.join("\n") + (data.type === "line" ? "\n" : "")).catch(() => { }); } catch (e) { }
      }
      return;
    }
    R["\""] = data;
    if (kind === "y") R["0"] = data;
    else if (data.type === "line" || data.lines.length > 1 || big) {
      for (let i = 9; i > 1; i--) if (R[String(i - 1)]) R[String(i)] = R[String(i - 1)];
      R["1"] = data;
    } else R["-"] = data;
  }

  regGet(name) {
    if (!name || name === "\"") return this.regs["\""];
    return this.regs[/[A-Z]/.test(name) ? name.toLowerCase() : name];
  }

  execOp(op, reg, sp) {
    const y = this.cy, L = this.L;
    let rg;
    if (sp.line) {
      if (sp.n > 1 && y >= this.last_()) return false;
      rg = { line: true, sy: y, ey: Math.min(this.last_(), y + sp.n - 1) };
    } else if (sp.obj) {
      rg = this.textObj(sp.obj[0], sp.obj[1], sp.n);
      if (!rg) return false;
    } else {
      const r = this.motion(sp.mk, sp.n, sp.has, op, sp.arg);
      if (!r) {
        if (op === "c" && L[y] === "") { this.startInsert("i", 1); return true; }
        return false;
      }
      rg = this.mkRange(r, op);
      if (!rg.line && sp.mk && "%{}`/?nN".indexOf(sp.mk) >= 0 && sp.mk.length === 1) rg.big = true;
    }
    this.applyOp(op, reg, rg, { times: 1 });
    return true;
  }

  applyOp(op, reg, rg, opt) {
    const L = this.L;
    const nl = rg.ey - rg.sy + 1;
    if (op === "y") {
      this.regSet(reg, this.extract(rg), "y");
      this.cy = rg.sy;
      this.cx = rg.line ? Math.min(this.cx, lastX(L[rg.sy])) : rg.sx;
      if (nl > 2) this.say(nl + " lines yanked");
      return;
    }
    if (op === "d") {
      if (!rg.line && rg.sy === rg.ey && rg.sx >= rg.ex) return;
      const before = L.length;
      this.regSet(reg, this.extract(rg), "d", rg.big);
      this.delRange(rg);
      if (rg.line) { this.cy = Math.min(rg.sy, this.last_()); this.cx = fnb(this.curLine()); }
      else { this.cy = rg.sy; this.cx = rg.sx; }
      this.clamp();
      this.setWant();
      const dl = before - this.L.length;
      if (dl > 2) this.say(dl + " fewer lines");
      if (this.d.empty && this.L.length === 1 && this.L[0] === "") this.say("--No lines in buffer--");
      return;
    }
    if (op === "c") {
      this.regSet(reg, this.extract(rg), "d", rg.big);
      if (rg.line) {
        const ind = this.opt.ai ? indentOf(L[rg.sy]) : "";
        this.d.rep(rg.sy, rg.ey - rg.sy + 1, [ind]);
        this.cy = rg.sy; this.cx = ind.length;
        this.aiLine = ind ? this.cy : -1;
      } else {
        this.delRange(rg);
        this.cy = rg.sy; this.cx = rg.sx;
      }
      this.startInsert("c", 1);
      return;
    }
    if (op === ">" || op === "<") {
      this.shift(rg.sy, rg.ey, op === ">" ? 1 : -1, opt.times || 1);
      return;
    }
    const fn = op === "gu" ? s => s.toLowerCase() : op === "gU" ? s => s.toUpperCase() : s => Array.from(s).map(swapCase).join("");
    this.transform(rg, fn);
    this.cy = rg.sy;
    this.cx = rg.line ? this.cx : rg.sx;
    if (rg.line) this.cx = Math.min(this.cx, lastX(this.L[this.cy]));
    if (nl > 2) this.say(nl + " lines changed");
  }

  transform(rg, fn) {
    const L = this.L;
    for (let y = rg.sy; y <= rg.ey && y < L.length; y++) {
      const s = L[y];
      const a = rg.line || y > rg.sy ? 0 : rg.sx;
      const b = rg.line || y < rg.ey ? s.length : Math.min(rg.ex, s.length);
      if (b > a || rg.line) this.d.set(y, s.slice(0, a) + fn(s.slice(a, b)) + s.slice(b));
    }
  }

  shift(y1, y2, dir, times) {
    const L = this.L, sw = this.opt.sw, ts = this.opt.ts;
    for (let y = y1; y <= y2 && y < L.length; y++) {
      const s = L[y];
      if (s === "" && dir > 0) continue;
      const ind = indentOf(s);
      const cols = Math.max(0, indentCols(ind, ts) + dir * sw * times);
      this.d.set(y, mkIndent(cols, ts, this.opt.et) + s.slice(ind.length));
    }
    this.cy = y1;
    this.cx = fnb(this.L[y1]);
    this.setWant();
    const n = y2 - y1 + 1;
    if (n > 2) this.say(n + " lines " + (dir > 0 ? ">" : "<") + "ed " + plural(times, "time", "times"));
  }

  replaceCh(ch, N) {
    const s = this.curLine();
    let x = this.cx, end = x;
    for (let i = 0; i < N; i++) {
      if (end >= s.length) return false;
      end = nxt(s, end);
    }
    if (ch === "<CR>") {
      const ind = this.opt.ai ? indentOf(s) : "";
      this.d.rep(this.cy, 1, [s.slice(0, x), ind + s.slice(end)]);
      this.cy++; this.cx = ind.length;
      return true;
    }
    if (ch.length > 1 && ch[0] === "<") return false;
    this.d.set(this.cy, s.slice(0, x) + ch.repeat(N) + s.slice(end));
    this.cx = x + ch.length * (N - 1);
    this.setWant();
    return true;
  }

  join(n, spaces) {
    const L = this.L;
    if (this.cy >= this.last_()) return false;
    const cnt = Math.min(n, L.length - this.cy);
    let s = L[this.cy], pos = 0;
    for (let i = 1; i < cnt; i++) {
      let t = L[this.cy + i];
      if (spaces) {
        t = t.replace(/^[ \t]+/, "");
        const sep = s === "" || /[ \t]$/.test(s) || t === "" || t[0] === ")" ? "" : " ";
        pos = s.length;
        s += sep + t;
        if (!sep) pos = Math.max(0, s.length - t.length - (t === "" ? 0 : 0));
      } else { pos = s.length; s += t; }
    }
    this.d.rep(this.cy, cnt, [s]);
    this.cx = spaces ? Math.min(pos, lastX(s)) : Math.min(pos, lastX(s));
    this.setWant();
    return true;
  }

  tilde(N) {
    const s = this.curLine();
    if (!s.length) return false;
    let end = this.cx;
    for (let i = 0; i < N && end < s.length; i++) end = nxt(s, end);
    this.d.set(this.cy, s.slice(0, this.cx) + Array.from(s.slice(this.cx, end)).map(swapCase).join("") + s.slice(end));
    this.cx = Math.min(end, lastX(this.curLine()));
    this.setWant();
    return true;
  }

  incr(n) {
    const s = this.curLine();
    const re = /-?\d+/g;
    let m;
    while ((m = re.exec(s))) {
      if (m.index + m[0].length > this.cx) {
        const v = parseInt(m[0], 10) + n;
        const t = String(v);
        this.d.set(this.cy, s.slice(0, m.index) + t + s.slice(m.index + m[0].length));
        this.cx = m.index + t.length - 1;
        this.setWant();
        return true;
      }
    }
    return false;
  }

  openLine(below) {
    const s = this.curLine();
    let ind = this.opt.ai ? indentOf(s) : "";
    if (below && this.lang === "c" && /\{\s*$/.test(s)) ind = mkIndent(indentCols(ind, this.opt.ts) + this.opt.sw, this.opt.ts, this.opt.et);
    const at = below ? this.cy + 1 : this.cy;
    this.d.ins(at, [ind]);
    this.cy = at;
    this.cx = ind.length;
    this.aiLine = ind ? at : -1;
  }

  startInsert(kind, count) {
    this.mode = kind === "R" ? "R" : "i";
    this.insKind = kind;
    this.insCount = count || 1;
    this.insKeys = [];
    this.rstack = [];
    this.msg = ""; this.msgKind = ""; this.msgR = "";
    this.insStart = { y: this.cy, x: this.cx };
    if (kind === "a") { const s = this.curLine(); this.cx = nxt(s, this.cx); }
  }

  insText(text) {
    const parts = text.split(/\r\n|\r|\n/);
    const s = this.curLine();
    const head = s.slice(0, this.cx), tail = s.slice(this.cx);
    if (parts.length === 1) {
      this.d.set(this.cy, head + parts[0] + tail);
      this.cx += parts[0].length;
    } else {
      const mid = parts.slice(1);
      const lastp = mid.pop();
      this.d.rep(this.cy, 1, [head + parts[0], ...mid, lastp + tail]);
      this.cy += parts.length - 1;
      this.cx = lastp.length;
    }
    this.aiLine = -1;
    this.setWant();
    if (this.rec && !this.replaying) this.rec.ins.push(...Array.from(text).map(c => c === "\n" ? "<CR>" : c));
  }

  insKey(k) {
    if (this.rec && !this.replaying && !this.repIns && k !== "<Esc>" && k !== "<C-c>" && k !== "<C-[>") this.rec.ins.push(k);
    if (!this.repIns && k !== "<Esc>" && k !== "<C-c>" && k !== "<C-[>" && k !== "<C-o>" && k !== "<Left>" && k !== "<Right>" && k !== "<Up>" && k !== "<Down>" && k !== "<Home>" && k !== "<End>") this.insKeys.push(k);
    const L = this.L, s = L[this.cy];
    if (this.regWait) {
      this.regWait = false;
      const dt = this.regGet(k);
      if (dt) this.insText(dt.lines.join("\n") + (dt.type === "line" ? "\n" : ""));
      return;
    }
    switch (k) {
      case "<Esc>": case "<C-c>": case "<C-[>": this.leaveInsert(); return;
      case "<CR>": case "<C-m>": case "<C-j>": this.newline(); return;
      case "<BS>": case "<C-h>": this.backspace(); return;
      case "<Del>": {
        if (this.cx < s.length) this.d.set(this.cy, s.slice(0, this.cx) + s.slice(nxt(s, this.cx)));
        else if (this.cy < this.last_()) this.d.rep(this.cy, 2, [s + L[this.cy + 1]]);
        return;
      }
      case "<Tab>": case "<C-i>": {
        if (this.opt.et) {
          const vc = vcolOf(s, this.cx, this.opt.ts);
          this.typeText(" ".repeat(this.opt.ts - (vc % this.opt.ts)));
        } else this.typeText("\t");
        return;
      }
      case "<Left>": this.d.commit(); this.insKeys = []; if (this.cx > 0) this.cx = prv(s, this.cx); this.aiLine = -1; return;
      case "<Right>": this.d.commit(); this.insKeys = []; if (this.cx < s.length) this.cx = nxt(s, this.cx); this.aiLine = -1; return;
      case "<Up>": this.d.commit(); this.insKeys = []; if (this.cy > 0) { this.cy--; this.cx = Math.min(xOfVcol(L[this.cy], this.want, this.opt.ts), L[this.cy].length); } return;
      case "<Down>": this.d.commit(); this.insKeys = []; if (this.cy < this.last_()) { this.cy++; this.cx = Math.min(xOfVcol(L[this.cy], this.want, this.opt.ts), L[this.cy].length); } return;
      case "<Home>": this.d.commit(); this.insKeys = []; this.cx = 0; return;
      case "<End>": this.d.commit(); this.insKeys = []; this.cx = s.length; return;
      case "<C-w>": {
        if (this.cx === 0) { this.backspace(); return; }
        const p = { y: this.cy, x: this.cx };
        let x = this.cx;
        while (x > 0 && /[ \t]/.test(s[x - 1])) x--;
        if (x > 0) { const c = cls(s[x - 1]); while (x > 0 && cls(s[x - 1]) === c) x = prv(s, x); }
        this.d.set(this.cy, s.slice(0, x) + s.slice(this.cx));
        this.cx = x;
        return;
      }
      case "<C-u>": {
        let x = 0;
        if (this.insStart && this.insStart.y === this.cy && this.insStart.x < this.cx) x = this.insStart.x;
        else if (/^[ \t]+$/.test(s.slice(0, this.cx))) x = 0;
        else x = indentOf(s).length < this.cx ? indentOf(s).length : 0;
        this.d.set(this.cy, s.slice(0, x) + s.slice(this.cx));
        this.cx = x;
        return;
      }
      case "<C-t>": case "<C-d>": {
        const ind = indentOf(s);
        const cols = Math.max(0, indentCols(ind, this.opt.ts) + (k === "<C-t>" ? 1 : -1) * this.opt.sw);
        const ni = mkIndent(cols, this.opt.ts, this.opt.et);
        this.d.set(this.cy, ni + s.slice(ind.length));
        this.cx = Math.max(0, this.cx + ni.length - ind.length);
        return;
      }
      case "<C-o>": this.d.commit(); this.insOnce = true; this.mode = "n"; this.pend = []; return;
      case "<C-r>": this.regWait = true; return;
      default: break;
    }
    if (k.length > 1 && k[0] === "<" && k[k.length - 1] === ">") return;
    this.typeText(k);
  }

  typeText(t) {
    const s = this.curLine();
    if (this.mode === "R") {
      for (const ch of Array.from(t)) {
        const s2 = this.curLine();
        if (this.cx < s2.length) {
          const orig = s2.slice(this.cx, nxt(s2, this.cx));
          this.rstack.push(orig);
          this.d.set(this.cy, s2.slice(0, this.cx) + ch + s2.slice(this.cx + orig.length));
        } else {
          this.rstack.push(null);
          this.d.set(this.cy, s2 + ch);
        }
        this.cx += ch.length;
      }
      return;
    }
    this.d.set(this.cy, s.slice(0, this.cx) + t + s.slice(this.cx));
    this.cx += t.length;
    if (this.aiLine === this.cy && t.trim() !== "") this.aiLine = -1;
    if (t === "}" && this.lang === "c" && /^[ \t]*\}$/.test(this.curLine().slice(0, this.cx))) this.reindentClose();
    this.setWant();
  }

  reindentClose() {
    const L = this.L;
    let depth = 0, y = this.cy, x = this.cx - 1;
    for (;;) {
      x--;
      while (x < 0) { y--; if (y < 0) return; x = L[y].length - 1; }
      const c = L[y][x];
      if (c === "}") depth++;
      else if (c === "{") { if (depth === 0) break; depth--; }
    }
    const ind = indentOf(L[y]);
    const s = this.curLine();
    const rest = s.slice(indentOf(s).length);
    this.d.set(this.cy, ind + rest);
    this.cx = ind.length + 1;
  }

  newline() {
    const s = this.curLine();
    let head = s.slice(0, this.cx), tail = s.slice(this.cx);
    let ind = "";
    if (this.opt.ai) {
      ind = indentOf(s).slice(0, this.cx);
      if (this.aiLine === this.cy && /^[ \t]*$/.test(head)) { head = ""; }
      if (this.lang === "c" && /\{\s*$/.test(head)) ind = mkIndent(indentCols(ind, this.opt.ts) + this.opt.sw, this.opt.ts, this.opt.et);
      tail = tail.replace(/^[ \t]+/, "");
    }
    this.d.rep(this.cy, 1, [head, ind + tail]);
    this.cy++;
    this.cx = ind.length;
    this.aiLine = this.opt.ai && ind ? this.cy : -1;
    this.setWant();
  }

  backspace() {
    const L = this.L, s = this.curLine();
    if (this.mode === "R") {
      if (this.rstack.length) {
        const o = this.rstack.pop();
        const px = prv(s, this.cx);
        this.d.set(this.cy, o === null ? s.slice(0, px) + s.slice(this.cx) : s.slice(0, px) + o + s.slice(this.cx));
        this.cx = px;
      } else if (this.cx > 0) this.cx = prv(s, this.cx);
      return;
    }
    if (this.cx > 0) {
      const px = prv(s, this.cx);
      this.d.set(this.cy, s.slice(0, px) + s.slice(this.cx));
      this.cx = px;
    } else if (this.cy > 0) {
      const p = L[this.cy - 1];
      this.d.rep(this.cy - 1, 2, [p + s]);
      this.cy--;
      this.cx = p.length;
    }
    this.setWant();
  }

  leaveInsert() {
    if (this.repIns) return;
    const s = this.curLine();
    if (this.aiLine === this.cy && /^[ \t]+$/.test(s)) { this.d.set(this.cy, ""); this.cx = 0; }
    this.aiLine = -1;
    if (this.mode === "i" && this.insCount > 1) {
      const keys = this.insKeys.slice(), kind = this.insKind;
      this.repIns = true;
      for (let c = 1; c < this.insCount; c++) {
        if (kind === "o" || kind === "O") { this.openLine(true); }
        for (const k of keys) this.insKey(k);
      }
      this.repIns = false;
      if (this.aiLine === this.cy && /^[ \t]+$/.test(this.curLine())) { this.d.set(this.cy, ""); this.cx = 0; }
      this.aiLine = -1;
    }
    this.insCount = 1;
    this.mode = "n";
    this.rstack = [];
    if (this.cx > 0) this.cx = prv(this.curLine(), this.cx);
    this.msg = ""; this.msgKind = ""; this.msgR = "";
    if (this.rec && !this.replaying) { this.last = this.rec; }
    this.rec = null;
    this.setWant();
  }

  repeat(n) {
    const l = this.last;
    if (!l) return;
    const t = [];
    if (l.reg) t.push("\"", l.reg);
    const c = n || l.count;
    if (n) l.count = n;
    if (c) String(c).split("").forEach(d => t.push(d));
    t.push(...l.rest);
    this.replaying = true;
    try {
      for (const k of t) { this.pend.push(k); const r = this.parse(this.pend); if (r !== null) { this.pend = []; if (r) r(); } }
      if (this.mode === "i" || this.mode === "R") {
        for (const k of l.ins) this.insKey(k);
        if (this.mode === "i" || this.mode === "R") this.leaveInsert();
      }
    } finally {
      this.replaying = false;
      this.pend = [];
    }
  }

  undo(n) {
    for (let i = 0; i < n; i++) {
      const r = this.d.undoOne([this.cy, this.cx]);
      if (!r) { this.say("Already at oldest change"); return; }
      this.afterUndo(r, "before", r.old);
    }
  }
  redo(n) {
    for (let i = 0; i < n; i++) {
      const r = this.d.redoOne([this.cy, this.cx]);
      if (!r) { this.say("Already at newest change"); return; }
      this.afterUndo(r, "after", r.old);
    }
  }
  afterUndo(r, word, old) {
    const L = this.L;
    let y = 0;
    while (y < L.length && y < old.length && L[y] === old[y]) y++;
    const e = r.e;
    let cy = y;
    if (word === "before") cy = Math.min(e.c[0], L.length - 1) === y || Math.abs(e.c[0] - y) <= 0 ? e.c[0] : y;
    this.cy = Math.max(0, Math.min(cy, L.length - 1));
    this.cx = word === "before" && cy === e.c[0] ? e.c[1] : fnb(L[this.cy]);
    this.clamp();
    this.setWant();
    const diff = L.length - old.length;
    let what;
    if (diff > 0) what = diff === 1 ? "1 more line" : diff + " more lines";
    else if (diff < 0) what = diff === -1 ? "1 line less" : (-diff) + " fewer lines";
    else {
      let c = 0;
      for (let i = 0; i < L.length; i++) if (L[i] !== old[i]) c++;
      what = c <= 1 ? "1 change" : c + " changes";
    }
    const secs = Math.max(0, Math.round((Date.now() - (e.t || Date.now())) / 1000));
    this.say(what + "; " + word + " #" + r.seq + "  " + (secs === 1 ? "1 second" : secs + " seconds") + " ago");
  }

  scrollBy(n, keepCur) {
    const last = this.last_(), so = Math.min(this.opt.so, Math.floor((this.rows - 1) / 2));
    this.top = Math.max(0, Math.min(last, this.top + n));
    if (this.cy < this.top + (this.top > 0 ? so : 0)) this.cy = Math.min(last, this.top + (this.top > 0 ? so : 0));
    if (this.cy > this.top + this.rows - 1 - so) this.cy = Math.max(0, this.top + this.rows - 1 - so);
    this.cx = xOfVcol(this.L[this.cy], this.want, this.opt.ts);
  }
  halfPage(dir, c) {
    const last = this.last_(), amt = c || Math.max(1, Math.floor(this.rows / 2));
    if (dir > 0 && this.cy >= last) return;
    if (dir < 0 && this.cy <= 0) return;
    if (dir > 0) {
      const nt = Math.min(this.top + amt, Math.max(0, last - this.rows + 1));
      this.top = Math.max(this.top, nt);
      this.cy = Math.min(last, this.cy + amt);
    } else {
      this.top = Math.max(0, this.top - amt);
      this.cy = Math.max(0, this.cy - amt);
    }
    this.cx = fnb(this.curLine());
    this.setWant();
  }
  fullPage(dir, n) {
    const last = this.last_(), rows = this.rows, so = Math.min(this.opt.so, Math.floor((rows - 1) / 2));
    for (let i = 0; i < n; i++) {
      if (dir > 0) {
        if (this.top >= last) break;
        this.top = Math.min(last, this.top + Math.max(1, rows - 2));
        this.cy = Math.max(this.cy, Math.min(last, this.top + (this.top > 0 ? so : 0)));
      } else {
        if (this.top <= 0) { this.cy = 0; break; }
        this.top = Math.max(0, this.top - Math.max(1, rows - 2));
        this.cy = Math.min(this.cy, this.top + rows - 1 - so);
      }
    }
    this.cy = Math.max(0, Math.min(this.cy, last));
    this.cx = fnb(this.curLine());
    this.setWant();
  }

  fileInfo() {
    const n = this.L.length;
    const flag = this.d.dirty() ? " [Modified]" : "";
    const nw = this.isNew && !this.wrote ? " [New]" : "";
    this.say("\"" + this.disp + "\"" + nw + flag + " " + plural(n, "line", "lines") + " --" + Math.floor(100 * (this.cy + 1) / n) + "%--");
  }

  put(reg, before, N) {
    const data = this.regGet(reg);
    if (!data) { this.err("E353: Nothing in register " + (reg && reg !== "\"" ? reg : "\"")); return false; }
    return this.putData(data, before, N);
  }

  putData(data, before, N) {
    const L = this.L, y = this.cy;
    if (data.type === "line") {
      let lines = [];
      for (let i = 0; i < N; i++) lines = lines.concat(data.lines);
      const at = before ? y : y + 1;
      this.d.ins(at, lines);
      this.cy = at;
      this.cx = fnb(this.curLine());
      this.setWant();
      if (lines.length > 2) this.say(lines.length + " more lines");
      return true;
    }
    const s = L[y];
    const at = before || s === "" ? this.cx : nxt(s, this.cx);
    const head = s.slice(0, at), tail = s.slice(at);
    if (data.lines.length === 1) {
      const t = data.lines[0].repeat(N);
      this.d.set(y, head + t + tail);
      this.cx = t.length ? head.length + t.length - (isLo(t.charCodeAt(t.length - 1)) ? 2 : 1) : head.length;
      this.setWant();
      return true;
    }
    let all = data.lines.slice();
    for (let i = 1; i < N; i++) {
      all[all.length - 1] += data.lines[0];
      all = all.concat(data.lines.slice(1));
    }
    all[0] = head + all[0];
    all[all.length - 1] += tail;
    this.d.rep(y, 1, all);
    this.cx = head.length;
    this.setWant();
    if (all.length - 1 > 2) this.say((all.length - 1) + " more lines");
    return true;
  }

  visPut(reg, keep) {
    const data = this.regGet(reg);
    const rg = this.visRange();
    const mode = this.mode;
    const lastBefore = this.last_();
    this.exitVisual();
    if (!data) { this.err("E353: Nothing in register " + (reg && reg !== "\"" ? reg : "\"")); return; }
    const saved = this.regs["\""];
    this.applyOp("d", null, rg);
    if (keep) this.regs["\""] = saved;
    if (mode === "V") {
      const whole = rg.sy === 0 && rg.ey >= lastBefore;
      const atEnd = rg.ey >= lastBefore && !whole;
      this.cy = atEnd ? this.last_() : Math.min(rg.sy, this.last_());
      this.putData({ type: "line", lines: data.lines }, !atEnd, 1);
      if (whole) this.d.del(this.last_(), 1);
      return;
    }
    const s = this.curLine();
    if (data.type === "line") {
      const at = Math.min(rg.sx, s.length);
      this.d.rep(this.cy, 1, [s.slice(0, at), ...data.lines, s.slice(at)]);
      this.cy++;
      this.cx = fnb(this.curLine());
      return;
    }
    const atEnd = rg.sx >= s.length;
    this.cx = atEnd ? Math.max(0, s.length - 1) : rg.sx;
    this.putData(data, !atEnd, 1);
  }

  toggleVisual(k) {
    const m = k === "v" ? "v" : "V";
    if (this.vis()) {
      if (this.mode === m) this.exitVisual(); else this.mode = m;
      return;
    }
    this.vs = { y: this.cy, x: this.cx };
    this.mode = m;
    this.msg = ""; this.msgKind = "";
  }
  exitVisual() {
    if (!this.vis()) return;
    this.lastVis = { mode: this.mode, vs: { y: this.vs.y, x: this.vs.x }, c: { y: this.cy, x: this.cx } };
    this.mode = "n";
    this.vs = null;
    this.clamp();
    this.msg = "";
  }
  reselect() {
    const v = this.lastVis;
    if (!v) return;
    const last = this.last_();
    this.vs = { y: Math.min(v.vs.y, last), x: v.vs.x };
    this.vs.x = Math.min(this.vs.x, lastX(this.L[this.vs.y]));
    this.cy = Math.min(v.c.y, last); this.cx = v.c.x;
    this.mode = v.mode;
    this.clamp();
  }
  visRange() {
    const L = this.L, a = this.vs, b = { y: this.cy, x: this.cx };
    const fwd = a.y < b.y || (a.y === b.y && a.x <= b.x);
    const lo = fwd ? a : b, hi = fwd ? b : a;
    if (this.mode === "V") return { line: true, sy: lo.y, ey: hi.y };
    const s = L[hi.y];
    let ey = hi.y, ex;
    if (hi.x < s.length) ex = nxt(s, hi.x); else ex = s.length;
    if ((this.want === Infinity && hi === b) || s.length === 0 || (hi === a && hi.x >= s.length)) {
      if (hi.y < this.last_()) { ey = hi.y + 1; ex = 0; } else ex = s.length;
    }
    return { sy: lo.y, sx: lo.x, ey, ex };
  }
  visOp(k, reg, cnt, arg) {
    const rg = this.visRange(), mode = this.mode;
    this.lastVis = { mode, vs: { y: this.vs.y, x: this.vs.x }, c: { y: this.cy, x: this.cx } };
    const lines = { line: true, sy: rg.sy, ey: rg.ey };
    this.mode = "n";
    this.vs = null;
    this.msg = "";
    switch (k) {
      case "d": this.applyOp("d", reg, rg); break;
      case "D": this.applyOp("d", reg, lines); break;
      case "y": this.applyOp("y", reg, rg); break;
      case "Y": this.applyOp("y", reg, lines); break;
      case "c": this.applyOp("c", reg, rg); break;
      case "C": this.applyOp("c", reg, lines); break;
      case ">": case "<": this.applyOp(k, reg, lines, { times: cnt || 1 }); break;
      case "J": case "gJ": this.cy = rg.sy; this.cx = 0; this.join(Math.max(2, rg.ey - rg.sy + 1), k === "J"); break;
      case "~": this.applyOp("g~", reg, rg); break;
      case "u": this.applyOp("gu", reg, rg); break;
      case "U": this.applyOp("gU", reg, rg); break;
      case "r":
        if (arg && arg.length === 1 || (arg && Array.from(arg).length === 1)) {
          this.transform(rg, s => Array.from(s).map(() => arg).join(""));
          this.cy = rg.sy;
          this.cx = rg.line ? 0 : rg.sx;
        }
        break;
      default: break;
    }
    this.clamp();
  }
  visObj(kind, ch, N) {
    const rg = this.textObj(kind, ch, N);
    if (!rg) return;
    const L = this.L;
    if (rg.line) { this.mode = "V"; this.vs = { y: rg.sy, x: 0 }; this.cy = rg.ey; this.cx = 0; return; }
    this.vs = { y: rg.sy, x: rg.sx };
    if (rg.ex === 0 && rg.ey > rg.sy) { this.cy = rg.ey - 1; this.cx = lastX(L[this.cy]); }
    else { this.cy = rg.ey; this.cx = Math.max(0, prv(L[rg.ey], rg.ex)); }
    this.setWant();
  }

  textObj(kind, ch, N) {
    const inner = kind === "i";
    switch (ch) {
      case "w": case "W": return this.objWord(inner, ch === "W", N);
      case "\"": case "'": case "`": return this.objQuote(inner, ch);
      case "(": case ")": case "b": return this.objBlock(inner, "(", ")", N);
      case "{": case "}": case "B": return this.objBlock(inner, "{", "}", N);
      case "[": case "]": return this.objBlock(inner, "[", "]", N);
      case "<": case ">": return this.objBlock(inner, "<", ">", N);
      case "p": return this.objPara(inner, N);
      default: return null;
    }
  }
  objWord(inner, big, N) {
    const y = this.cy, s = this.curLine(), n = s.length;
    if (!n) return { sy: y, sx: 0, ey: y, ex: 0 };
    const x = this.cx;
    const c0 = cls(s[x], big);
    let sx = x, ex = nxt(s, x);
    while (sx > 0 && cls(s[prv(s, sx)], big) === c0) sx = prv(s, sx);
    while (ex < n && cls(s[ex], big) === c0) ex = nxt(s, ex);
    for (let i = 1; i < N && ex < n; i++) {
      const c = cls(s[ex], big);
      while (ex < n && cls(s[ex], big) === c) ex = nxt(s, ex);
      if (!inner && c !== 0) while (ex < n && cls(s[ex], big) === 0) ex++;
    }
    if (!inner) {
      if (c0 !== 0) {
        let e = ex;
        while (e < n && cls(s[e], big) === 0) e++;
        if (e > ex) ex = e;
        else { let b = sx; while (b > 0 && cls(s[b - 1], big) === 0) b--; sx = b; }
      } else if (ex < n) {
        const c = cls(s[ex], big);
        while (ex < n && cls(s[ex], big) === c) ex = nxt(s, ex);
      }
    }
    return { sy: y, sx, ey: y, ex };
  }
  objQuote(inner, q) {
    const y = this.cy, s = this.curLine(), x = this.cx, idx = [];
    for (let i = 0; i < s.length; i++) if (s[i] === q && (i === 0 || s[i - 1] !== "\\")) idx.push(i);
    let a = -1, b = -1;
    for (let k = 0; k + 1 < idx.length; k += 2) if (x <= idx[k + 1]) { a = idx[k]; b = idx[k + 1]; break; }
    if (a < 0) return null;
    if (inner) return { sy: y, sx: a + 1, ey: y, ex: b };
    let sx = a, ex = b + 1;
    if (ex < s.length && /[ \t]/.test(s[ex])) while (ex < s.length && /[ \t]/.test(s[ex])) ex++;
    else while (sx > 0 && /[ \t]/.test(s[sx - 1])) sx--;
    return { sy: y, sx, ey: y, ex };
  }
  objBlock(inner, open, close, N) {
    const L = this.L;
    let y = this.cy, x = this.cx, first = true, oy = -1, ox = -1;
    for (let it = 0; it < N; it++) {
      let yy = y, xx = x, depth = 0;
      if (it > 0) { xx--; while (xx < 0) { yy--; if (yy < 0) return null; xx = L[yy].length - 1; } }
      for (;;) {
        const c = L[yy][xx];
        if (c === open) { if (depth === 0) break; depth--; }
        else if (c === close && !(first && it === 0)) depth++;
        first = false;
        xx--;
        while (xx < 0) { yy--; if (yy < 0) return null; xx = L[yy].length - 1; }
      }
      oy = yy; ox = xx; y = yy; x = xx;
    }
    let depth = 0, cy = oy, cx = ox;
    for (;;) {
      const c = L[cy][cx];
      if (c === open) depth++;
      else if (c === close) { depth--; if (depth === 0) break; }
      cx++;
      while (cx >= L[cy].length) { cy++; cx = 0; if (cy > this.last_()) return null; if (L[cy].length) break; }
    }
    if (!inner) return { sy: oy, sx: ox, ey: cy, ex: cx + 1 };
    let sy = oy, sx = ox + 1, ey = cy, ex = cx;
    if (sx >= L[oy].length) { sy = oy + 1; sx = 0; }
    if (ey > sy && /^[ \t]*$/.test(L[ey].slice(0, ex))) { ex = 0; }
    if (ex === 0 && ey > sy) {
      if (/^[ \t]*$/.test(L[sy].slice(0, sx))) return { line: true, sy, ey: ey - 1 };
      ey--; ex = L[ey].length;
    }
    return { sy, sx, ey, ex };
  }
  objPara(inner, N) {
    const L = this.L, last = this.last_(), blank = i => /^\s*$/.test(L[i]);
    const y = this.cy, isb = blank(y);
    let a = y, b = y;
    while (a > 0 && blank(a - 1) === isb) a--;
    while (b < last && blank(b + 1) === isb) b++;
    for (let i = 1; i < N; i++) {
      if (b >= last) break;
      const f = blank(b + 1);
      b++;
      while (b < last && blank(b + 1) === f) b++;
    }
    if (!inner) {
      if (!isb) {
        if (b < last && blank(b + 1)) { b++; while (b < last && blank(b + 1)) b++; }
        else while (a > 0 && blank(a - 1)) a--;
      } else if (b < last) { b++; while (b < last && !blank(b + 1)) b++; }
    }
    return { line: true, sy: a, ey: b };
  }

  startCl(type, ctx, n) {
    this.clPrev = this.mode;
    let s = "";
    if (type === ":") {
      if (ctx && ctx.vis) { this.exitVisual(); s = "'<,'>"; this.clPrev = "n"; }
      else if (n && n > 1) s = ".,.+" + (n - 1);
    }
    this.sop = ctx && ctx.op ? ctx : null;
    this.cl = { t: type, s, p: s.length, hi: -1 };
    this.mode = "c";
    this.msg = ""; this.msgKind = ""; this.msgR = "";
  }
  endCl() {
    this.mode = this.clPrev === "c" ? "n" : this.clPrev;
    this.cl = null;
    this.clReg = false;
  }
  clKey(k) {
    const c = this.cl;
    if (this.clReg) {
      this.clReg = false;
      let t = "";
      if (k === "<C-w>") { const m = /[A-Za-z0-9_]+/.exec(this.curLine().slice(Math.min(this.cx, this.curLine().length))) || /[A-Za-z0-9_]+/.exec(this.curLine()); t = m ? m[0] : ""; }
      else { const d = this.regGet(k.length === 1 ? k : null); if (d) t = d.lines.join("\n"); }
      c.s = c.s.slice(0, c.p) + t + c.s.slice(c.p);
      c.p += t.length;
      return;
    }
    switch (k) {
      case "<Esc>": case "<C-c>": case "<C-[>": this.sop = null; this.endCl(); return;
      case "<CR>": case "<C-m>": case "<C-j>": {
        const s = c.s, t = c.t;
        this.endCl();
        if (s.trim() !== "" || t !== ":") {
          const h = this.hist[t === ":" ? ":" : "/"];
          if (s !== "" && h[h.length - 1] !== s) h.push(s);
        }
        if (t === ":") this.exCmd(s); else this.doSearch(t, s);
        return;
      }
      case "<BS>": case "<C-h>":
        if (!c.s.length) { this.sop = null; this.endCl(); return; }
        if (c.p > 0) { const p = prv(c.s, c.p); c.s = c.s.slice(0, p) + c.s.slice(c.p); c.p = p; }
        return;
      case "<Del>": if (c.p < c.s.length) c.s = c.s.slice(0, c.p) + c.s.slice(nxt(c.s, c.p)); return;
      case "<Left>": c.p = prv(c.s, c.p); return;
      case "<Right>": c.p = nxt(c.s, c.p); return;
      case "<Home>": case "<C-b>": c.p = 0; return;
      case "<End>": case "<C-e>": c.p = c.s.length; return;
      case "<C-u>": c.s = c.s.slice(c.p); c.p = 0; return;
      case "<C-w>": {
        let p = c.p;
        while (p > 0 && /\s/.test(c.s[p - 1])) p--;
        if (p > 0) { const cc = cls(c.s[p - 1]); while (p > 0 && cls(c.s[p - 1]) === cc) p--; }
        c.s = c.s.slice(0, p) + c.s.slice(c.p);
        c.p = p;
        return;
      }
      case "<C-r>": this.clReg = true; return;
      case "<Up>": case "<Down>": {
        const h = this.hist[c.t === ":" ? ":" : "/"];
        if (!h.length) return;
        if (c.hi < 0) c.hi = h.length;
        c.hi = Math.max(0, Math.min(h.length, c.hi + (k === "<Up>" ? -1 : 1)));
        c.s = c.hi >= h.length ? "" : h[c.hi];
        c.p = c.s.length;
        return;
      }
      default:
        if (k.length > 1 && k[0] === "<" && k[k.length - 1] === ">") return;
        c.s = c.s.slice(0, c.p) + k + c.s.slice(c.p);
        c.p += k.length;
    }
  }

  allMatches(re, s) {
    const out = [];
    re.lastIndex = 0;
    let m;
    while ((m = re.exec(s))) {
      out.push({ i: m.index, n: m[0].length });
      if (m[0] === "") re.lastIndex = m.index + 1;
      if (out.length > 5000) break;
    }
    return out;
  }
  compile(pat, ic) {
    const r = vimRe(pat, { ic: ic === undefined ? this.opt.ic : ic, scs: this.opt.scs });
    if (r.err) { this.err(r.err); return null; }
    return r.re;
  }
  findMatch(re, y, x, dir) {
    const L = this.L, n = L.length;
    if (dir === "/") {
      const m0 = this.allMatches(re, L[y]).find(m => m.i > x);
      if (m0) return { y, x: m0.i, w: false };
      for (let off = 1; off <= n; off++) {
        const yy = (y + off) % n, wrapped = y + off >= n;
        if (wrapped && !this.opt.ws) return null;
        const m = this.allMatches(re, L[yy])[0];
        if (m) return { y: yy, x: m.i, w: wrapped };
      }
      return null;
    }
    const ms0 = this.allMatches(re, L[y]).filter(m => m.i < x);
    if (ms0.length) return { y, x: ms0[ms0.length - 1].i, w: false };
    for (let off = 1; off <= n; off++) {
      const yy = ((y - off) % n + n) % n, wrapped = y - off < 0;
      if (wrapped && !this.opt.ws) return null;
      const ms = this.allMatches(re, L[yy]);
      if (ms.length) return { y: yy, x: ms[ms.length - 1].i, w: wrapped };
    }
    return null;
  }
  searchNext(dir, N) {
    if (!this.lastPat) { this.err("E35: No previous regular expression"); return null; }
    return this.searchFor(this.lastPat, dir, N);
  }
  searchFor(pat, dir, N) {
    const re = this.compile(pat);
    if (!re) return null;
    let y = this.cy, x = this.cx, wrapped = false;
    for (let c = 0; c < N; c++) {
      const f = this.findMatch(re, y, x, dir);
      if (!f) { this.err((this.opt.ws ? "E486: Pattern not found: " : (dir === "/" ? "E385: Search hit BOTTOM without match for: " : "E384: Search hit TOP without match for: ")) + pat); return null; }
      if (f.w) wrapped = true;
      y = f.y; x = f.x;
    }
    this.nohl = false;
    if (wrapped) this.say(dir === "/" ? "search hit BOTTOM, continuing at TOP" : "search hit TOP, continuing at BOTTOM", "w");
    else {
      this.say(dir + pat);
      if (this.L.length < 20000) {
        let total = 0, idx = 0;
        for (let i = 0; i < this.L.length; i++) {
          for (const m of this.allMatches(re, this.L[i])) {
            total++;
            if (i < y || (i === y && m.i <= x)) idx++;
          }
        }
        if (total) this.msgR = "[" + idx + "/" + total + "]";
      }
    }
    return { y, x, jump: true };
  }
  starSearch(k, N) {
    const s = this.curLine();
    let i = this.cx;
    while (i < s.length && !isWordCh(s[i])) i++;
    let pat, a;
    if (i >= s.length) {
      i = this.cx;
      while (i < s.length && /\s/.test(s[i])) i++;
      if (i >= s.length) { this.err("E348: No string under cursor"); return null; }
      let j = i;
      while (j < s.length && !/\s/.test(s[j])) j++;
      pat = s.slice(i, j).replace(/[\\.*\[\]^$~\/]/g, "\\$&");
      a = i;
    } else {
      a = i;
      while (a > 0 && isWordCh(s[a - 1])) a--;
      let b = i;
      while (b < s.length && isWordCh(s[b])) b++;
      pat = "\\<" + s.slice(a, b) + "\\>";
    }
    this.lastPat = pat;
    this.lastDir = k === "*" ? "/" : "?";
    const sv = this.cx;
    this.cx = a;
    const r = this.searchFor(pat, this.lastDir, N);
    this.cx = sv;
    return r;
  }
  doSearch(t, s) {
    let pat = s;
    if (pat === "") pat = this.lastPat;
    else {
      const j = (() => { for (let i = 0; i < pat.length; i++) { if (pat[i] === "\\") i++; else if (pat[i] === t) return i; } return -1; })();
      if (j >= 0) pat = pat.slice(0, j);
    }
    if (!pat) { this.err("E35: No previous regular expression"); this.sop = null; return; }
    this.lastPat = pat;
    this.lastDir = t;
    const r = this.searchFor(pat, t, 1);
    const sp = this.sop;
    this.sop = null;
    if (!r) return;
    if (sp) {
      const rg = this.mkRange({ y: r.y, x: r.x }, sp.op);
      this.applyOp(sp.op, sp.reg, rg, { times: 1 });
      return;
    }
    this.moveTo(r);
  }
  hlRegex() {
    if (!this.opt.hls || this.nohl || !this.lastPat) return null;
    if (this._hlp !== this.lastPat || this._hli !== this.opt.ic) {
      this._hlp = this.lastPat; this._hli = this.opt.ic;
      const r = vimRe(this.lastPat, { ic: this.opt.ic, scs: this.opt.scs });
      this._hlr = r.re || null;
    }
    return this._hlr;
  }

  splitBar(line) {
    if (/^(%|[\d.$,;'<>+\- ]*)(g!?|v|norm(al)?)\W/.test(line) || /^!/.test(line)) return [line];
    const out = [];
    let cur = "";
    for (let i = 0; i < line.length; i++) {
      const c = line[i];
      if (c === "\\" && i + 1 < line.length) { cur += c + line[i + 1]; i++; }
      else if (c === "|") { out.push(cur); cur = ""; }
      else cur += c;
    }
    out.push(cur);
    return out;
  }

  exCmd(line) {
    line = line.replace(/^[\s:]+/, "");
    if (line === "") return;
    for (const p of this.splitBar(line)) {
      if (this.closed) break;
      this.exOne(p.replace(/^\s+/, ""));
    }
  }

  addr(s, st) {
    let i = st.i, v = null;
    const c = s[i];
    if (c === ".") { v = this.cy; i++; }
    else if (c === "$") { v = this.last_(); i++; }
    else if (c !== undefined && /\d/.test(c)) { const m = /^\d+/.exec(s.slice(i))[0]; v = +m - 1; i += m.length; }
    else if (c === "'") {
      const mk = s[i + 1];
      i += 2;
      let p = this.marks[mk];
      if ((mk === "<" || mk === ">") && this.lastVis) {
        const a = this.lastVis.vs, b = this.lastVis.c;
        p = { y: mk === "<" ? Math.min(a.y, b.y) : Math.max(a.y, b.y) };
      }
      if (!p) throw "E20: Mark not set";
      v = p.y;
    } else if (c === "/" || c === "?") {
      let j = i + 1;
      while (j < s.length && s[j] !== c) j += s[j] === "\\" ? 2 : 1;
      const pat = s.slice(i + 1, j) || this.lastPat;
      i = Math.min(s.length, j + 1);
      if (!pat) throw "E35: No previous regular expression";
      const re = this.compile(pat);
      if (!re) throw this.msg;
      const f = this.findMatch(re, this.cy, c === "/" ? 1e9 : -1, c === "/" ? "/" : "?");
      if (!f) throw "E486: Pattern not found: " + pat;
      v = f.y;
      this.lastPat = pat;
    } else if (c === "+" || c === "-") v = this.cy;
    while (s[i] === "+" || s[i] === "-") {
      const sign = s[i] === "+" ? 1 : -1;
      i++;
      const m = /^\d+/.exec(s.slice(i));
      let n = 1;
      if (m) { n = +m[0]; i += m[0].length; }
      if (v === null) v = this.cy;
      v += sign * n;
    }
    st.i = i;
    return v;
  }

  exOne(s) {
    const orig = s;
    const st = { i: 0 };
    let lo = null, hi = null, nAddr = 0;
    try {
      while (s[st.i] === " ") st.i++;
      if (s[st.i] === "%") { lo = 0; hi = this.last_(); nAddr = 2; st.i++; }
      else {
        let a = this.addr(s, st);
        if (a !== null || s[st.i] === ",") {
          nAddr = 1;
          if (a === null) a = this.cy;
          lo = hi = a;
          while (s[st.i] === "," || s[st.i] === ";") {
            if (s[st.i] === ";") this.cy = Math.max(0, Math.min(this.last_(), a));
            st.i++;
            let b = this.addr(s, st);
            if (b === null) b = this.cy;
            lo = hi; hi = b; nAddr = 2;
            a = b;
          }
        }
      }
    } catch (e) {
      if (typeof e === "string") { this.err(e); return; }
      throw e;
    }
    if (nAddr === 2 && lo > hi) { const t = lo; lo = hi; hi = t; }
    const last = this.last_();
    s = s.slice(st.i).replace(/^\s+/, "");
    const rangeOk = () => {
      if (nAddr && (hi > last || lo < -1 || (lo < 0 && nAddr === 2))) { this.err("E16: Invalid range"); return false; }
      return true;
    };
    if (s === "") {
      if (!nAddr) return;
      const t = Math.max(0, Math.min(last, hi));
      this.cy = t; this.cx = fnb(this.L[t]); this.setWant();
      return;
    }
    if (s[0] === "!") { this.err("E492: Not an editor command: " + orig + " (shell commands are not available here)"); return; }
    let name, rest;
    if (/^[<>&=#]/.test(s)) { const m = /^(<+|>+|&&|&|=|#)/.exec(s); name = m[0]; rest = s.slice(name.length); }
    else {
      const m = /^[A-Za-z]+/.exec(s);
      if (!m) { this.err("E492: Not an editor command: " + orig); return; }
      name = m[0]; rest = s.slice(name.length);
      if (/^s[^A-Za-z]/.test(name + (rest[0] || " ")) && name.length > 1 && !/^(se|set|sy|syn|syntax|su|sub|substitute)$/.test(name)) {
        name = "s"; rest = s.slice(1);
      }
    }
    let bang = false;
    if (rest[0] === "!" && !/^[<>&=#]/.test(name)) { bang = true; rest = rest.slice(1); }
    const arg = rest.replace(/^\s+/, "").replace(/\s+$/, "");
    const cmd = this.resolveCmd(name);
    if (!cmd) { this.err("E492: Not an editor command: " + orig); return; }
    const cy = this.cy;
    const L = this.L;
    const defLo = nAddr ? lo : cy, defHi = nAddr ? hi : cy;
    switch (cmd) {
      case "write": if (this.exWrite(arg, bang)) { } return;
      case "wq": if (this.exWrite(arg, bang)) this.closeEditor(); return;
      case "xit": if (this.d.dirty() || arg) { if (!this.exWrite(arg, bang)) return; } this.closeEditor(); return;
      case "quit": case "qall":
        if (!bang && this.d.dirty()) { this.err("E37: No write since last change (add ! to override)"); return; }
        this.closeEditor();
        return;
      case "wqall": case "xall": if (this.exWrite("", bang)) this.closeEditor(); return;
      case "cquit": this.closeEditor(); return;
      case "edit": return this.exEdit(arg, bang);
      case "set": return this.exSet(arg);
      case "nohlsearch": this.nohl = true; return;
      case "help": this.help = true; this.helpTop = 0; this.mode = "help"; return;
      case "undo": this.undo(1); return;
      case "redo": this.redo(1); return;
      case "syntax": this.opt.syn = !/^off$|^clear$/.test(arg); return;
      case "filetype": return;
      case "read": this.err("E484: Can't open file " + (arg || "")); return;
      case "normal": {
        if (!rangeOk()) return;
        const run = y => { this.cy = y; this.cx = 0; for (const ch of Array.from(arg)) this.feed(ch); if (this.mode === "i" || this.mode === "R") this.leaveInsert(); this.pend = []; if (this.vis()) this.exitVisual(); };
        if (nAddr) for (let y = lo; y <= hi && y < this.L.length; y++) run(y); else run(cy);
        return;
      }
      case "mark": if (/^[a-z]$/.test(arg)) this.marks[arg] = { y: defHi, x: 0 }; return;
      case "registers": case "display": this.say("Registers: " + Object.keys(this.regs).sort().join(" ")); return;
      case "=": this.say(String(nAddr ? hi + 1 : this.L.length)); return;
      case "&": case "&&": if (!rangeOk()) return; return this.exSub(defLo, defHi, "", true);
      case "s": if (!rangeOk()) return; return this.exSub(defLo, defHi, rest.replace(/^\s+/, ""), false);
      case "global": case "vglobal": if (!rangeOk()) return; return this.exGlobal(nAddr ? lo : 0, nAddr ? hi : last, arg, cmd === "vglobal" || bang);
      case "delete": case "yank": {
        if (!rangeOk()) return;
        const m = /^([A-Za-z"])?\s*(\d+)?$/.exec(arg);
        if (!m) { this.err("E488: Trailing characters: " + arg); return; }
        let a = defLo, b = defHi;
        if (m[2]) { a = b; b = Math.min(last, a + (+m[2]) - 1); }
        const rg = { line: true, sy: a, ey: b };
        this.cy = a;
        this.applyOp(cmd === "delete" ? "d" : "y", m[1] || null, rg);
        if (cmd === "yank") this.cy = cy;
        return;
      }
      case "put": {
        if (!rangeOk()) return;
        const data = this.regGet(arg || null);
        if (!data) { this.err("E353: Nothing in register " + (arg || "\"")); return; }
        this.cy = defHi;
        this.putData({ type: "line", lines: data.lines }, bang, 1);
        return;
      }
      case "join": {
        if (!rangeOk()) return;
        const a = defLo, b = nAddr === 2 ? defHi : Math.min(last, a + 1);
        if (a >= last) return;
        this.cy = a; this.cx = 0;
        this.join(Math.max(2, b - a + 1), !bang);
        return;
      }
      case "move": case "copy": case "t": {
        if (!rangeOk()) return;
        const st2 = { i: 0 };
        let dest;
        try { dest = this.addr(arg, st2); } catch (e) { this.err(String(e)); return; }
        if (dest === null || dest > last || dest < -1) { this.err("E16: Invalid range"); return; }
        const a = defLo, b = defHi, n = b - a + 1;
        const block = L.slice(a, b + 1);
        if (cmd === "move") {
          if (dest >= a && dest < b) { this.err("E134: Cannot move a range of lines into itself"); return; }
          if (dest === b || dest === a - 1) { this.cy = b; return; }
          this.d.del(a, n);
          const nd = dest >= a ? dest - n : dest;
          this.d.ins(nd + 1, block);
          this.cy = nd + n;
        } else {
          this.d.ins(dest + 1, block);
          this.cy = dest + n;
        }
        this.cx = fnb(this.curLine());
        this.setWant();
        if (n > 2) this.say(n + " lines " + (cmd === "move" ? "moved" : "copied"));
        return;
      }
      case ">": case "<": {
        if (!rangeOk()) return;
        this.shift(defLo, defHi, name[0] === ">" ? 1 : -1, name.length);
        return;
      }
      default: this.err("E492: Not an editor command: " + orig);
    }
  }

  feed(k) {
    if (this.mode === "i" || this.mode === "R") this.insKey(k);
    else if (this.mode === "c") this.clKey(k);
    else this.nKey(k);
  }

  resolveCmd(name) {
    if (/^[<>&=#]/.test(name)) return name[0] === "<" || name[0] === ">" ? name[0] : name;
    const T = [["write", 1], ["wq", 2], ["wqall", 3], ["xit", 1], ["xall", 2], ["quit", 1], ["qall", 2], ["cquit", 2], ["edit", 1], ["set", 2], ["substitute", 1], ["delete", 1], ["yank", 1], ["put", 2], ["nohlsearch", 3], ["help", 1], ["global", 1], ["vglobal", 1], ["move", 1], ["t", 1], ["copy", 2], ["join", 1], ["normal", 4], ["undo", 1], ["redo", 3], ["syntax", 3], ["read", 1], ["mark", 2], ["registers", 3], ["display", 2], ["filetype", 5]];
    for (const [full, min] of T) if (name.length >= min && full.startsWith(name)) return full === "substitute" ? "s" : full;
    if (name === "wa" || name === "wall") return "wqall";
    return null;
  }

  bytesInfo() {
    const text = this.d.text();
    return this.d.nlines() + "L, " + utf8len(text) + "B";
  }

  exWrite(fname, bang) {
    if (this.o.readOnly && !bang && !fname) { this.err("E45: 'readonly' option is set (add ! to override)"); return false; }
    this.d.commit();
    const text = this.d.text();
    let ok = true;
    const other = fname && fname !== this.o.path && fname !== this.disp;
    try {
      ok = this.o.onSave ? (other ? this.o.onSave(text, fname) : this.o.onSave(text)) : true;
    } catch (e) { ok = false; }
    if (ok === false) { this.err("E212: Can't open file for writing"); return false; }
    if (!other) {
      this.d.markSaved();
      this.savedText = text;
      this.wrote = true;
    }
    this.say("\"" + (other ? fname : this.disp) + "\"" + ((this.isNew && !other) || other ? " [New]" : "") + " " + this.bytesInfo() + " written");
    if (!other) this.isNew = false;
    return true;
  }

  closeEditor() {
    if (this.closed) return;
    this.closed = true;
    if (this.onQuit) this.onQuit({ saved: this.wrote, text: this.wrote ? this.savedText : this.initText });
  }

  exEdit(arg, bang) {
    if (arg && arg !== this.disp && arg !== this.o.path) {
      if (!bang && this.d.dirty()) { this.err("E37: No write since last change (add ! to override)"); return; }
      this.err("E492: Opening other files is not supported in this simulator");
      return;
    }
    if (!bang && this.d.dirty()) { this.err("E37: No write since last change (add ! to override)"); return; }
    const d = new Doc(this.savedText);
    d.curFn = this.d.curFn;
    this.d = d;
    this.cy = Math.min(this.cy, this.last_());
    this.clamp();
    this.say("\"" + this.disp + "\" " + this.d.nlines() + "L, " + utf8len(this.d.text()) + "B");
  }

  exSet(arg) {
    const o = this.opt;
    const BOOL = { number: "nu", nu: "nu", relativenumber: "rnu", rnu: "rnu", list: "list", expandtab: "et", et: "et", autoindent: "ai", ai: "ai", hlsearch: "hls", hls: "hls", ignorecase: "ic", ic: "ic", smartcase: "scs", scs: "scs", wrapscan: "ws", ws: "ws" };
    const NUM = { tabstop: "ts", ts: "ts", shiftwidth: "sw", sw: "sw", scrolloff: "so", so: "so", softtabstop: "sts", sts: "sts" };
    const NAMES = { nu: "number", rnu: "relativenumber", list: "list", et: "expandtab", ai: "autoindent", hls: "hlsearch", ic: "ignorecase", scs: "smartcase", ws: "wrapscan", ts: "tabstop", sw: "shiftwidth", so: "scrolloff", sts: "softtabstop" };
    const IGN = new Set("compatible cp mouse encoding enc fileencoding fenc hidden hid backup bk swapfile swf wildmenu wmnu laststatus ls cindent cin smartindent si smarttab sta background bg paste undolevels ul backspace bs history hi ttimeout showmatch sm visualbell vb errorbells eb ruler ru showcmd sc showmode smd wrap incsearch is cursorline cul colorscheme syntax".split(" "));
    if (!arg) { this.say("--- Options ---"); return; }
    const out = [];
    for (const tok of arg.split(/\s+/)) {
      let m;
      if ((m = /^(no|inv)?([a-z]+)([?!&]?)$/.exec(tok)) && (BOOL[m[2]] || BOOL[tok] || (m[1] && BOOL[m[2]]))) {
        let key = BOOL[tok] || BOOL[m[2]];
        let neg = !!m[1] && !BOOL[tok];
        if (BOOL[tok]) { m = [tok, undefined, tok, ""]; neg = false; }
        const q = m[3];
        if (q === "?") { out.push((o[key] ? "  " : "no") + NAMES[key]); continue; }
        if (q === "!" || m[1] === "inv") o[key] = !o[key];
        else o[key] = !neg;
        if (key === "hls") this.nohl = false;
        continue;
      }
      if ((m = /^([a-z]+)([=:])(.*)$/.exec(tok)) && NUM[m[1]]) {
        const v = parseInt(m[3], 10);
        if (isNaN(v) || v < 0 || ((NUM[m[1]] === "ts") && v < 1)) { this.err("E487: Argument must be positive: " + tok); return; }
        o[NUM[m[1]]] = v;
        continue;
      }
      if ((m = /^([a-z]+)([?&]?)$/.exec(tok)) && NUM[m[1]]) { out.push("  " + NAMES[NUM[m[1]]] + "=" + o[NUM[m[1]]]); continue; }
      if ((m = /^(no|inv)?([a-z]+)[?!&=]?/.exec(tok)) && (IGN.has(m[2]) || IGN.has(tok.replace(/[=?!&].*$/, "")))) continue;
      this.err("E518: Unknown option: " + tok.replace(/^(no|inv)/, ""));
      return;
    }
    if (out.length) this.say(out.join(" "));
  }

  expandRep(rep, m) {
    let out = "", mode = null, once = null;
    const push = t => {
      if (!t) return;
      if (mode) t = mode === "U" ? t.toUpperCase() : t.toLowerCase();
      if (once) { t = (once === "u" ? t[0].toUpperCase() : t[0].toLowerCase()) + t.slice(1); once = null; }
      out += t;
    };
    for (let i = 0; i < rep.length; i++) {
      const c = rep[i];
      if (c === "\\" && i + 1 < rep.length) {
        const d = rep[++i];
        if (/[0-9]/.test(d)) push(m[+d] || "");
        else if (d === "n" || d === "r") push("\n");
        else if (d === "t") push("\t");
        else if (d === "u" || d === "l") once = d;
        else if (d === "U" || d === "L") mode = d;
        else if (d === "e" || d === "E") { mode = null; once = null; }
        else push(d);
      } else if (c === "&") push(m[0]);
      else push(c);
    }
    return out;
  }

  exSub(lo, hi, arg, amp) {
    let pat, rep, flags = "";
    if (arg === "" || amp) {
      if (!this.lastSub) { this.err("E35: No previous regular expression"); return; }
      pat = this.lastSub.pat; rep = this.lastSub.rep;
    } else {
      const d = arg[0];
      if (/[A-Za-z0-9\s"|\\]/.test(d)) { this.err("E146: Regular expressions can't be delimited by letters"); return; }
      let i = 1;
      const read = () => {
        let t = "";
        while (i < arg.length && arg[i] !== d) {
          if (arg[i] === "\\" && i + 1 < arg.length) {
            if (arg[i + 1] === d && !"/".includes(d)) { t += d; i += 2; continue; }
            t += arg[i] + arg[i + 1]; i += 2; continue;
          }
          t += arg[i++];
        }
        i++;
        return t;
      };
      pat = read();
      rep = read();
      flags = arg.slice(Math.min(i, arg.length)).trim();
      if (pat === "" ) pat = this.lastPat || "";
    }
    if (!pat) { this.err("E35: No previous regular expression"); return; }
    const g = flags.indexOf("g") >= 0, nOnly = flags.indexOf("n") >= 0, quiet = flags.indexOf("e") >= 0;
    const ic = flags.indexOf("i") >= 0 ? true : flags.indexOf("I") >= 0 ? false : undefined;
    const re = this.compile(pat, ic);
    if (!re) return;
    const L = this.L;
    let count = 0, nl = 0, lastY = -1, y = lo, end = hi;
    while (y <= end && y < this.L.length) {
      const s = this.L[y];
      re.lastIndex = 0;
      let out = "", pos = 0, m, found = false;
      while ((m = re.exec(s))) {
        found = true; count++;
        if (!nOnly) { out += s.slice(pos, m.index) + this.expandRep(rep, m); pos = m.index + m[0].length; }
        if (m[0] === "") re.lastIndex = m.index + 1;
        if (!g) break;
      }
      if (found && !nOnly) {
        out += s.slice(pos);
        const segs = out.split("\n");
        this.d.rep(y, 1, segs);
        nl++;
        lastY = y + segs.length - 1;
        y += segs.length;
        end += segs.length - 1;
      } else { if (found) nl++; y++; }
    }
    this.lastSub = { pat, rep };
    this.lastPat = pat;
    this.nohl = false;
    if (!count) { if (!quiet) this.err("E486: Pattern not found: " + pat); return; }
    if (nOnly) { this.say(plural(count, "match", "matches") + " on " + plural(nl, "line", "lines")); return; }
    this.cy = Math.max(0, Math.min(lastY, this.last_()));
    this.cx = fnb(this.curLine());
    this.setWant();
    if (count > 2) this.say(count + " substitutions on " + plural(nl, "line", "lines"));
  }

  exGlobal(lo, hi, arg, invert) {
    if (!arg) { this.err("E35: No previous regular expression"); return; }
    const d = arg[0];
    if (/[A-Za-z0-9\s"|\\]/.test(d)) { this.err("E146: Regular expressions can't be delimited by letters"); return; }
    let i = 1, pat = "";
    while (i < arg.length && arg[i] !== d) { if (arg[i] === "\\" && i + 1 < arg.length) { pat += arg[i] + arg[i + 1]; i += 2; } else pat += arg[i++]; }
    let cmd = arg.slice(i + 1).trim() || "p";
    if (!pat) pat = this.lastPat || "";
    if (!pat) { this.err("E35: No previous regular expression"); return; }
    const re = this.compile(pat);
    if (!re) return;
    this.lastPat = pat;
    const idx = [];
    for (let y = lo; y <= hi; y++) {
      const has = this.allMatches(re, this.L[y]).length > 0;
      if (has !== invert) idx.push(y);
    }
    if (!idx.length) { this.err((invert ? "E538: Pattern found in every line: " : "E486: Pattern not found: ") + pat); return; }
    if (cmd === "p") { this.cy = idx[idx.length - 1]; this.cx = 0; this.say(this.L[this.cy]); return; }
    const before0 = this.L.length;
    for (let k = 0; k < idx.length; k++) {
      if (idx[k] >= this.L.length) break;
      const before = this.L.length;
      this.cy = Math.max(0, idx[k]); this.cx = 0;
      this.exOne(cmd);
      const delta = this.L.length - before;
      if (delta) for (let j = k + 1; j < idx.length; j++) idx[j] += delta;
    }
    this.clamp();
    const dl = this.L.length - before0;
    if (dl < -2) this.say(-dl + " fewer lines");
    else if (dl > 2) this.say(dl + " more lines");
  }

  helpKey(k) {
    if (this.helpCmd !== undefined && this.helpCmd !== null) {
      if (k === "<CR>") { const c = this.helpCmd; this.helpCmd = null; if (/^(q|q!|quit|close|bd|helpclose|x)$/.test(c.trim())) this.exitHelp(); return; }
      if (k === "<Esc>") { this.helpCmd = null; return; }
      if (k === "<BS>") { this.helpCmd = this.helpCmd.slice(0, -1); return; }
      if (k.length === 1) this.helpCmd += k;
      return;
    }
    if (k === "q" || k === "<Esc>" || k === "<C-c>") { this.exitHelp(); return; }
    if (k === ":") { this.helpCmd = ""; return; }
    const page = Math.max(1, this.rows - 2);
    if (k === "j" || k === "<Down>" || k === "<CR>") this.helpTop++;
    else if (k === "k" || k === "<Up>") this.helpTop--;
    else if (k === "<C-d>" || k === "<C-f>" || k === "<PageDown>" || k === " ") this.helpTop += page;
    else if (k === "<C-u>" || k === "<C-b>" || k === "<PageUp>") this.helpTop -= page;
    else if (k === "g") this.helpTop = 0;
    else if (k === "G") this.helpTop = HELP_VIM.length;
    this.helpTop = Math.max(0, Math.min(this.helpTop, Math.max(0, HELP_VIM.length - 1)));
  }
  exitHelp() { this.help = null; this.helpCmd = null; this.mode = "n"; this.msg = ""; }

  modeLabel() {
    if (this.mode === "i") return this.insOnce ? "-- (insert) --" : "-- INSERT --";
    if (this.mode === "R") return "-- REPLACE --";
    if (this.mode === "v") return "-- VISUAL --";
    if (this.mode === "V") return "-- VISUAL LINE --";
    if (this.insOnce) return "-- (insert) --";
    return "";
  }
  showcmd() {
    if (this.vis()) {
      const rg = this.visRange();
      if (this.mode === "V" || rg.ey > rg.sy) return String(this.mode === "V" ? rg.ey - rg.sy + 1 : rg.ey - rg.sy + (rg.ex > 0 ? 1 : 0));
      return String(Array.from(this.L[rg.sy].slice(rg.sx, rg.ex)).length || 1);
    }
    return this.pend.map(k => k.length === 1 ? (k === " " ? "<20>" : k) : /^<C-(.)>$/.test(k) ? "^" + RegExp.$1.toUpperCase() : k).join("");
  }
  ruler() {
    const L = this.L, s = L[this.cy];
    let pos;
    if (this.d.nlines() === 0) pos = "0,0-1";
    else {
      const col = bytesTo(s, this.cx) + 1;
      const vc = vcolOf(s, this.cx, this.opt.ts, this.mode === "n" || this.vis()) + 1;
      pos = (this.cy + 1) + "," + (s === "" ? "0-1" : col === vc ? String(col) : col + "-" + vc);
    }
    const rows = this.rows, above = this.top, below = Math.max(0, L.length - (this.top + rows));
    const pct = below <= 0 ? (above === 0 ? "All" : "Bot") : above === 0 ? "Top" : Math.floor(above * 100 / (above + below)) + "%";
    return (pos.length >= 14 ? pos + " " : pos.padEnd(14)) + pct;
  }
}

const HELP_NANO = [
  "Main nano help text",
  "",
  " nano is a small, modeless editor: typing inserts text directly.",
  " Shortcuts use Ctrl (shown as ^) and Alt (shown as M-).",
  "",
  " ^G   Display this help text",
  " ^X   Exit (asks to save if there are unsaved changes)",
  " ^O   Write the current file to disk",
  " ^R   Insert another file (not available here)",
  " ^W   Search for a string        M-W  Repeat the last search",
  " ^\\   Replace a string",
  " ^K   Cut the current line into the cutbuffer",
  " ^U   Paste (uncut) the cutbuffer",
  " ^J   Justify the current paragraph",
  " ^T   Execute a command (disabled here)",
  " ^C   Show the cursor position",
  " ^/   Go to line and column number (also ^_ or M-G)",
  " M-U  Undo                       M-E  Redo",
  " M-A  Set the mark, then move to select, ^K cuts, M-6 copies",
  "",
  " ^A  Start of line     ^E  End of line",
  " ^B  Back a character  ^F  Forward a character",
  " ^P  Previous line     ^N  Next line",
  " ^Y  Page up           ^V  Page down",
  " M-\\  First line       M-/  Last line",
  " ^H  Backspace         ^D  Delete",
  "",
  " In prompts press Enter to accept or ^C to cancel.",
  " When asked to save, answer Y, N or ^C.",
  " Tip: if your browser grabs ^W, use F6 for Where Is.",
  "",
  " Press ^X to leave this help."
];

const NANO_VER = "7.2";

class Nano {
  constructor(o) {
    this.kind = "nano";
    this.o = o;
    const doc = new Doc(o.text || "");
    this.d = doc;
    this.phantom = !!o.text && o.text.endsWith("\n");
    if (this.phantom) doc.lines.push("");
    this.d.curFn = () => [this.cy, this.cx];
    this.lang = langOf(o.path, o.lang);
    this.syn = this.lang === "c" || this.lang === "sh" || this.lang === "py";
    this.disp = dispName(o.path);
    this.isNew = !!o.isNew;
    this.cy = 0; this.cx = 0; this.want = 0;
    this.top = 0; this.left = 0; this.rows = 20; this.cols = 80;
    this.mode = "edit";
    this.msg = "";
    this.pr = null;
    this.cutbuf = null; this.cutChain = false;
    this.mark = null;
    this.lastS = null; this.sflags = { cs: false, back: false, re: false };
    this.hlm = null;
    this.lastKind = null; this.prevKind = null; this.grpKind = "";
    this.escPrefix = false;
    this.helpTop = 0;
    this.closed = false;
    this.wrote = false;
    this.savedText = o.text || "";
    this.initText = o.text || "";
    this.rp = null;
    this.onQuit = null;
    this.ts = 8;
    if (this.isNew) this.msg = "[ New File ]";
    else {
      const n = this.nlines();
      this.msg = "[ Read " + plural(n, "line", "lines") + " ]";
    }
  }

  get L() { return this.d.lines; }
  last_() { return this.d.lines.length - 1; }
  line() { return this.d.lines[this.cy]; }
  text() {
    const L = this.d.lines;
    const l = L.length > 1 && L[L.length - 1] === "" ? L.slice(0, -1) : L;
    return l.length === 1 && l[0] === "" ? "" : l.join("\n") + "\n";
  }
  getText() { return this.text(); }
  nlines() {
    const t = this.text();
    return t === "" ? 0 : t.split("\n").length - 1;
  }
  dirty() { return this.d.dirty(); }
  title() { return this.isNew && !this.wrote ? "New Buffer" : this.disp; }
  say(t) { this.msg = t; }
  ro() {
    if (this.o.readOnly) { this.msg = "[ Key illegal in VIEW mode ]"; return true; }
    return false;
  }

  commitK() {
    if (this.d.commit()) this.d.undo[this.d.undo.length - 1].k = this.grpKind;
  }
  edit(kind) {
    if (this.prevKind !== kind || kind === "line break" || kind === "cut" || kind === "paste") this.commitK();
    this.grpKind = kind;
    this.lastKind = kind;
  }

  selRange() {
    if (!this.mark) return null;
    this.clampCur();
    const a = this.mark, b = { y: this.cy, x: this.cx };
    const fwd = a.y < b.y || (a.y === b.y && a.x <= b.x);
    const lo = fwd ? a : b, hi = fwd ? b : a;
    return { sy: lo.y, sx: lo.x, ey: hi.y, ex: hi.x };
  }

  fix() {
    const rows = Math.max(1, this.rows), last = this.last_();
    let top = this.top;
    if (this.cy < top) top = top - this.cy > rows ? Math.max(0, this.cy - Math.floor(rows / 2)) : this.cy;
    else if (this.cy > top + rows - 1) top = this.cy - top - rows + 1 > rows ? Math.max(0, this.cy - Math.floor(rows / 2)) : this.cy - rows + 1;
    this.top = Math.max(0, Math.min(top, last));
    const tc = Math.max(4, this.cols);
    const vc = vcolOf(this.line(), this.cx, this.ts);
    if (vc < this.left || vc >= this.left + tc - 1) this.left = Math.max(0, vc - Math.floor(tc / 2));
    if (this.cx === 0 && vc === 0) this.left = 0;
  }

  clampCur() {
    const L = this.L;
    this.cy = Math.max(0, Math.min(this.cy, L.length - 1));
    this.cx = Math.max(0, Math.min(this.cx, L[this.cy].length));
    if (this.mark) {
      this.mark.y = Math.min(this.mark.y, L.length - 1);
      this.mark.x = Math.min(this.mark.x, L[this.mark.y].length);
    }
    const s = L[this.cy];
    if (this.cx > 0 && this.cx < s.length && isLo(s.charCodeAt(this.cx)) && isHi(s.charCodeAt(this.cx - 1))) this.cx--;
  }

  setWant() { this.want = vcolOf(this.line(), this.cx, this.ts); }

  click(y, x) {
    if (this.closed || this.mode !== "edit") return;
    this.cy = Math.max(0, Math.min(this.last_(), y));
    this.cx = Math.min(x, this.line().length);
    this.clampCur();
    this.setWant();
    this.cutChain = false;
    this.fix();
  }
  wheel(n) {
    if (this.mode === "help") { this.helpTop = Math.max(0, Math.min(HELP_NANO.length - 1, this.helpTop + n)); return; }
    const last = this.last_();
    this.top = Math.max(0, Math.min(Math.max(0, last), this.top + n));
    if (this.cy < this.top) this.cy = this.top;
    if (this.cy > this.top + this.rows - 1) this.cy = Math.min(last, this.top + this.rows - 1);
    this.cx = Math.min(xOfVcol(this.line(), this.want, this.ts), this.line().length);
  }

  paste(text) {
    if (this.closed || !text) return;
    if (this.mode === "prompt") {
      const t = text.split(/\r?\n/)[0];
      this.pr.text = this.pr.text.slice(0, this.pr.p) + t + this.pr.text.slice(this.pr.p);
      this.pr.p += t.length;
      return;
    }
    if (this.mode !== "edit" || this.ro()) return;
    this.msg = "";
    this.prevKind = this.lastKind;
    this.edit("paste");
    this.insText(text);
    this.fix();
  }

  insText(text) {
    const parts = text.split(/\r\n|\r|\n/);
    const s = this.line();
    const head = s.slice(0, this.cx), tail = s.slice(this.cx);
    if (parts.length === 1) {
      this.d.set(this.cy, head + parts[0] + tail);
      this.cx += parts[0].length;
    } else {
      const mid = parts.slice(1);
      const lp = mid.pop();
      this.d.rep(this.cy, 1, [head + parts[0], ...mid, lp + tail]);
      this.cy += parts.length - 1;
      this.cx = lp.length;
    }
    this.setWant();
  }

  key(k) {
    if (this.closed) return;
    this.hlm = null;
    if (this.escPrefix) {
      this.escPrefix = false;
      if (k.length === 1) k = "<M-" + k.toLowerCase() + ">";
      else if (k === "<Esc>") { this.fix(); return; }
    }
    if (this.mode === "edit") {
      if (k === "<Esc>") { this.escPrefix = true; return; }
      this.prevKind = this.lastKind;
      this.lastKind = null;
      const chain = this.cutChain;
      this.cutChain = false;
      this.msg = "";
      this.editKey(k, chain);
      if (this.lastKind === null && !this.closed) this.commitK();
    } else if (this.mode === "prompt") this.promptKey(k);
    else if (this.mode === "yn") this.ynKey(k);
    else if (this.mode === "help") this.helpKey(k);
    if (!this.closed) { this.clampCur(); this.fix(); }
  }

  editKey(k, chain) {
    const L = this.L;
    switch (k) {
      case "<C-x>": case "<F2>": return this.exit();
      case "<C-o>": case "<F3>": return this.openWrite(false);
      case "<C-w>": case "<F6>": return this.openSearch(false);
      case "<M-w>": return this.findNext();
      case "<C-\\>": case "<M-r>": return this.openSearch(true);
      case "<C-/>": case "<C-_>": case "<M-g>": return this.openGoto();
      case "<C-g>": case "<F1>": this.mode = "help"; this.helpTop = 0; return;
      case "<C-c>": case "<F11>": return this.curPos();
      case "<C-k>": case "<F9>": return this.cut(chain);
      case "<C-u>": case "<F10>": return this.uncut();
      case "<C-j>": case "<F4>": return this.justify();
      case "<C-t>": this.say("[ Command execution is disabled ]"); return;
      case "<C-r>": case "<F5>": this.say("[ Insert file is not available in this simulator ]"); return;
      case "<C-a>": case "<Home>": this.cx = 0; this.setWant(); return;
      case "<C-e>": case "<End>": this.cx = this.line().length; this.setWant(); return;
      case "<C-b>": case "<Left>":
        if (this.cx > 0) this.cx = prv(this.line(), this.cx);
        else if (this.cy > 0) { this.cy--; this.cx = this.line().length; }
        this.setWant();
        return;
      case "<C-f>": case "<Right>":
        if (this.cx < this.line().length) this.cx = nxt(this.line(), this.cx);
        else if (this.cy < this.last_()) { this.cy++; this.cx = 0; }
        this.setWant();
        return;
      case "<C-p>": case "<Up>": this.vmove(-1); return;
      case "<C-n>": case "<Down>": this.vmove(1); return;
      case "<C-y>": case "<PageUp>": case "<F7>": this.page(-1); return;
      case "<C-v>": case "<PageDown>": case "<F8>": this.page(1); return;
      case "<C-Home>": case "<M-\\>": this.cy = 0; this.cx = 0; this.setWant(); return;
      case "<C-End>": case "<M-/>": this.cy = this.last_(); this.cx = 0; this.setWant(); return;
      case "<C-Left>": case "<M-b>": this.wordMove(-1); return;
      case "<C-Right>": case "<C-@>": case "<M- >": this.wordMove(1); return;
      case "<C-h>": case "<BS>": if (this.ro()) return; return this.backspace();
      case "<C-d>": case "<Del>": if (this.ro()) return; return this.del();
      case "<CR>": case "<C-m>": {
        if (this.ro()) return;
        this.edit("line break");
        const s = this.line();
        this.d.rep(this.cy, 1, [s.slice(0, this.cx), s.slice(this.cx)]);
        this.cy++; this.cx = 0;
        this.setWant();
        return;
      }
      case "<Tab>": case "<C-i>": if (this.ro()) return; return this.typeCh("\t");
      case "<M-u>": return this.undo();
      case "<M-e>": return this.redo();
      case "<M-a>": case "<C-^>":
        if (this.mark) { this.mark = null; this.say("[ Mark Unset ]"); }
        else { this.mark = { y: this.cy, x: this.cx }; this.say("[ Mark Set ]"); }
        return;
      case "<M-6>": case "<M-^>": return this.copy();
      case "<C-l>": case "<C-z>": case "<C-s>": return;
      default:
        if (!(k.length > 1 && k[0] === "<" && k[k.length - 1] === ">")) {
          if (this.ro()) return;
          this.typeCh(k);
        }
    }
  }

  typeCh(ch) {
    this.edit("addition");
    const s = this.line();
    this.d.set(this.cy, s.slice(0, this.cx) + ch + s.slice(this.cx));
    this.cx += ch.length;
    this.setWant();
  }
  backspace() {
    this.edit("deletion");
    const s = this.line();
    if (this.cx > 0) {
      const p = prv(s, this.cx);
      this.d.set(this.cy, s.slice(0, p) + s.slice(this.cx));
      this.cx = p;
    } else if (this.cy > 0) {
      this.grpKind = "line join";
      this.commitK();
      const pl = this.L[this.cy - 1];
      this.d.rep(this.cy - 1, 2, [pl + s]);
      this.cy--; this.cx = pl.length;
      this.lastKind = "line join";
    }
    this.setWant();
  }
  del() {
    this.edit("deletion");
    const s = this.line();
    if (this.cx < s.length) this.d.set(this.cy, s.slice(0, this.cx) + s.slice(nxt(s, this.cx)));
    else if (this.cy < this.last_()) {
      this.grpKind = "line join";
      this.commitK();
      this.d.rep(this.cy, 2, [s + this.L[this.cy + 1]]);
      this.lastKind = "line join";
    }
  }
  vmove(dy) {
    const ny = this.cy + dy;
    if (ny < 0 || ny > this.last_()) return;
    this.cy = ny;
    this.cx = Math.min(xOfVcol(this.line(), this.want, this.ts), this.line().length);
  }
  page(dir) {
    const n = Math.max(1, this.rows - 2), last = this.last_();
    if (dir > 0) { this.top = Math.min(last, this.top + n); this.cy = Math.min(last, this.cy + n); }
    else { this.top = Math.max(0, this.top - n); this.cy = Math.max(0, this.cy - n); }
    this.cx = Math.min(xOfVcol(this.line(), this.want, this.ts), this.line().length);
  }
  wordMove(dir) {
    let y = this.cy, x = this.cx;
    const L = this.L;
    if (dir > 0) {
      let s = L[y];
      while (x < s.length && isWordCh(s[x])) x++;
      for (;;) {
        s = L[y];
        while (x < s.length && !isWordCh(s[x])) x++;
        if (x < s.length || y >= L.length - 1) break;
        y++; x = 0;
      }
    } else {
      for (;;) {
        const s = L[y];
        while (x > 0 && !isWordCh(s[x - 1])) x--;
        if (x > 0 || y === 0) break;
        y--; x = L[y].length;
      }
      const s = L[y];
      while (x > 0 && isWordCh(s[x - 1])) x--;
    }
    this.cy = y; this.cx = Math.min(x, L[y].length);
    this.setWant();
  }

  cut(chain) {
    if (this.ro()) return;
    const sr = this.selRange();
    if (sr) {
      this.edit("cut");
      const lines = [];
      for (let y = sr.sy; y <= sr.ey; y++) {
        const s = this.L[y];
        lines.push(s.slice(y === sr.sy ? sr.sx : 0, y === sr.ey ? sr.ex : s.length));
      }
      this.cutbuf = { lines, partial: true };
      const s1 = this.L[sr.sy], s2 = this.L[sr.ey];
      this.d.rep(sr.sy, sr.ey - sr.sy + 1, [s1.slice(0, sr.sx) + s2.slice(sr.ex)]);
      this.cy = sr.sy; this.cx = sr.sx;
      this.mark = null;
      this.setWant();
      return;
    }
    if (this.cy === this.last_() && this.line() === "" && this.cy > 0 && !chain) {
      this.say("[ Nothing was cut ]");
      return;
    }
    this.edit("cut");
    if (!chain || !this.cutbuf || this.cutbuf.partial) this.cutbuf = { lines: [], partial: false };
    this.cutbuf.lines.push(this.line());
    this.d.del(this.cy, 1);
    if (this.cy > this.last_()) this.cy = this.last_();
    this.cx = 0;
    this.cutChain = true;
    this.lastKind = "cut";
    this.setWant();
  }
  copy() {
    const sr = this.selRange();
    if (sr) {
      const lines = [];
      for (let y = sr.sy; y <= sr.ey; y++) {
        const s = this.L[y];
        lines.push(s.slice(y === sr.sy ? sr.sx : 0, y === sr.ey ? sr.ex : s.length));
      }
      this.cutbuf = { lines, partial: true };
      this.mark = null;
    } else this.cutbuf = { lines: [this.line()], partial: false };
  }
  uncut() {
    if (this.ro()) return;
    if (!this.cutbuf || !this.cutbuf.lines.length) { this.say("[ The cutbuffer is empty ]"); return; }
    this.edit("paste");
    if (!this.cutbuf.partial) {
      this.d.ins(this.cy, this.cutbuf.lines);
      this.cy += this.cutbuf.lines.length;
      this.cx = 0;
      if (this.cy > this.last_()) this.cy = this.last_();
    } else this.insText(this.cutbuf.lines.join("\n"));
    this.lastKind = "paste";
    this.setWant();
  }

  justify() {
    if (this.ro()) return;
    const L = this.L, blank = i => /^\s*$/.test(L[i]);
    if (blank(this.cy)) return;
    let a = this.cy, b = this.cy;
    while (a > 0 && !blank(a - 1)) a--;
    while (b < this.last_() && !blank(b + 1)) b++;
    const ind = indentOf(L[a]);
    const words = L.slice(a, b + 1).join(" ").split(/\s+/).filter(Boolean);
    const width = Math.max(10, this.cols - 8);
    const out = [];
    let cur = ind;
    for (const w of words) {
      if (cur.trim() !== "" && cur.length + 1 + w.length > width) { out.push(cur); cur = w; }
      else cur += (cur.trim() === "" ? "" : " ") + w;
    }
    out.push(cur);
    this.edit("justification");
    this.d.rep(a, b - a + 1, out);
    this.cy = a + out.length - 1;
    this.cx = this.line().length;
    this.say("[ Justified paragraph ]");
    this.setWant();
  }

  undo() {
    if (this.ro()) return;
    this.commitK();
    const r = this.d.undoOne([this.cy, this.cx]);
    if (!r) { this.say("[ Nothing to undo ]"); return; }
    this.cy = r.e.c[0]; this.cx = r.e.c[1];
    this.clampCur();
    this.say("[ Undid action" + (r.e.k ? " (" + r.e.k + ")" : "") + " ]");
    this.mark = null;
    this.setWant();
  }
  redo() {
    if (this.ro()) return;
    this.commitK();
    const r = this.d.redoOne([this.cy, this.cx]);
    if (!r) { this.say("[ Nothing to redo ]"); return; }
    this.cy = r.e.c[0]; this.cx = r.e.c[1];
    this.clampCur();
    this.say("[ Redid action" + (r.e.k ? " (" + r.e.k + ")" : "") + " ]");
    this.mark = null;
    this.setWant();
  }

  curPos() {
    const L = this.L, s = this.line();
    const line = this.cy + 1, tl = L.length;
    const col = vcolOf(s, this.cx, this.ts) + 1, tc = vcolOf(s, s.length, this.ts) + 1;
    let ch = 0, tch = 0;
    for (let i = 0; i < L.length; i++) {
      if (i < this.cy) ch += Array.from(L[i]).length + 1;
      tch += Array.from(L[i]).length + 1;
    }
    ch += Array.from(s.slice(0, this.cx)).length + 1;
    tch = Math.max(tch - 1, 1);
    const pc = (a, b) => Math.floor(100 * a / Math.max(1, b));
    this.say("[ line " + line + "/" + tl + " (" + pc(line, tl) + "%), col " + col + "/" + tc + " (" + pc(col, tc) + "%), char " + ch + "/" + tch + " (" + pc(ch, tch) + "%) ]");
  }

  exit() {
    if (!this.d.dirty()) { this.closeEditor(); return; }
    this.mode = "yn";
    this.pr = { kind: "exit", label: "Save modified buffer?  (Answering \"No\" will DISCARD changes.) " };
  }

  openWrite(exitAfter) {
    this.mode = "prompt";
    this.pr = { kind: "write", label: "File Name to Write: ", text: this.disp, p: this.disp.length, exitAfter };
  }
  openSearch(replace) {
    this.mode = "prompt";
    const f = this.sflags;
    this.pr = { kind: replace ? "replaceS" : "search", text: "", p: 0, replace };
    this.refreshSearchLabel();
  }
  refreshSearchLabel() {
    const f = this.sflags, p = this.pr;
    const fl = (f.cs ? " [Case Sensitive]" : "") + (f.re ? " [Regexp]" : "") + (f.back ? " [Backwards]" : "");
    p.label = (p.replace ? "Search (to replace)" : "Search") + fl + (this.lastS ? " [" + this.lastS + "]" : "") + ": ";
  }
  openGoto() {
    this.mode = "prompt";
    this.pr = { kind: "goto", label: "Enter line number, column number: ", text: "", p: 0 };
  }

  closePrompt() { this.mode = "edit"; this.pr = null; }

  promptKey(k) {
    const p = this.pr;
    switch (k) {
      case "<C-c>": case "<Esc>":
        if (p.kind === "replaceQ") { this.finishReplace(); return; }
        this.closePrompt(); this.say("[ Cancelled ]"); return;
      case "<CR>": case "<C-m>": return this.promptEnter();
      case "<BS>": case "<C-h>": if (p.p > 0) { const q = prv(p.text, p.p); p.text = p.text.slice(0, q) + p.text.slice(p.p); p.p = q; } return;
      case "<Del>": case "<C-d>": if (p.p < p.text.length) p.text = p.text.slice(0, p.p) + p.text.slice(nxt(p.text, p.p)); return;
      case "<Left>": case "<C-b>": p.p = prv(p.text, p.p); return;
      case "<Right>": case "<C-f>": p.p = nxt(p.text, p.p); return;
      case "<Home>": case "<C-a>": p.p = 0; return;
      case "<End>": case "<C-e>": p.p = p.text.length; return;
      case "<C-k>": p.text = p.text.slice(0, p.p); return;
      case "<M-c>": if (p.kind === "search" || p.kind === "replaceS") { this.sflags.cs = !this.sflags.cs; this.refreshSearchLabel(); } return;
      case "<M-b>": if (p.kind === "search" || p.kind === "replaceS") { this.sflags.back = !this.sflags.back; this.refreshSearchLabel(); } return;
      case "<M-r>": if (p.kind === "search" || p.kind === "replaceS") { this.sflags.re = !this.sflags.re; this.refreshSearchLabel(); } return;
      case "<C-r>": if (p.kind === "search") { p.kind = "replaceS"; p.replace = true; this.refreshSearchLabel(); } return;
      case "<C-y>": if (p.kind === "search" || p.kind === "goto") { this.closePrompt(); this.cy = 0; this.cx = 0; this.setWant(); } return;
      case "<C-v>": if (p.kind === "search" || p.kind === "goto") { this.closePrompt(); this.cy = this.last_(); this.cx = 0; this.setWant(); } return;
      default:
        if (!(k.length > 1 && k[0] === "<" && k[k.length - 1] === ">")) {
          p.text = p.text.slice(0, p.p) + k + p.text.slice(p.p);
          p.p += k.length;
        }
    }
  }

  promptEnter() {
    const p = this.pr;
    const t = p.text;
    if (p.kind === "write") {
      this.closePrompt();
      if (t.trim() === "") { this.say("[ Cancelled ]"); return; }
      this.doWrite(t.trim(), p.exitAfter);
      return;
    }
    if (p.kind === "search") {
      this.closePrompt();
      const s = t === "" ? this.lastS : t;
      if (!s) { this.say("[ Cancelled ]"); return; }
      this.lastS = s;
      this.findNext(true);
      return;
    }
    if (p.kind === "replaceS") {
      const s = t === "" ? this.lastS : t;
      if (!s) { this.closePrompt(); this.say("[ Cancelled ]"); return; }
      this.lastS = s;
      this.pr = { kind: "replaceW", label: "Replace with: ", text: "", p: 0, s };
      return;
    }
    if (p.kind === "replaceW") {
      this.closePrompt();
      this.rp = { s: p.s, w: t, n: 0, all: false, y0: this.cy, x0: this.cx, wrapped: false, skipped: 0 };
      this.mark = null;
      this.nextReplace(true);
      return;
    }
    if (p.kind === "goto") {
      this.closePrompt();
      const m = /^\s*(\d*)\s*(?:,\s*(\d*))?\s*$/.exec(t);
      if (!m || (m[1] === "" && !m[2])) { this.say(t.trim() === "" ? "[ Cancelled ]" : "[ Invalid line or column number ]"); return; }
      if (m[1] !== "") this.cy = Math.max(0, Math.min(this.last_(), +m[1] - 1));
      if (m[2]) this.cx = Math.min(xOfVcol(this.line(), Math.max(0, +m[2] - 1), this.ts), this.line().length);
      else this.cx = 0;
      this.setWant();
      return;
    }
  }

  doWrite(name, exitAfter) {
    this.commitK();
    const text = this.text();
    const n = this.nlines();
    const other = name !== this.disp && name !== this.o.path;
    let ok = true;
    try { ok = this.o.onSave ? (other ? this.o.onSave(text, name) : this.o.onSave(text)) : true; } catch (e) { ok = false; }
    if (ok === false) { this.say("[ Error writing " + name + ": Permission denied ]"); return false; }
    if (!other) {
      this.d.markSaved();
      this.savedText = text;
      this.wrote = true;
      this.isNew = false;
    }
    this.say("[ Wrote " + plural(n, "line", "lines") + " ]");
    if (exitAfter) this.closeEditor();
    return true;
  }

  closeEditor() {
    if (this.closed) return;
    this.closed = true;
    if (this.onQuit) this.onQuit({ saved: this.wrote, text: this.wrote ? this.savedText : this.initText });
  }

  ynKey(k) {
    const p = this.pr;
    if (p.kind === "exit") {
      if (k === "y" || k === "Y") { this.mode = "prompt"; this.pr = null; this.openWrite(true); return; }
      if (k === "n" || k === "N") { this.closeEditor(); return; }
      if (k === "<C-c>" || k === "<Esc>") { this.closePrompt(); this.say("[ Cancelled ]"); }
      return;
    }
    if (p.kind === "replaceQ") {
      const r = this.rp;
      if (k === "y" || k === "Y") { this.doReplaceHere(); this.nextReplace(false); return; }
      if (k === "n" || k === "N") { r.skipped++; this.skipHere(); this.nextReplace(false); return; }
      if (k === "a" || k === "A") { r.all = true; this.doReplaceHere(); this.nextReplace(false); return; }
      if (k === "<C-c>" || k === "<Esc>") this.finishReplace();
    }
  }

  matchAt(y, x0, back) {
    const s = this.L[y], f = this.sflags, q = this.lastS;
    if (f.re) {
      let re;
      try { re = new RegExp(q, "g" + (f.cs ? "" : "i")); } catch (e) { return { err: true }; }
      const ms = [];
      let m;
      while ((m = re.exec(s))) { ms.push({ i: m.index, n: m[0].length }); if (m[0] === "") re.lastIndex++; }
      if (!back) return ms.find(m => m.i >= x0) || null;
      return ms.filter(m => m.i <= x0).pop() || null;
    }
    const hay = f.cs ? s : s.toLowerCase(), nd = f.cs ? q : q.toLowerCase();
    if (!back) { const i = hay.indexOf(nd, x0); return i < 0 ? null : { i, n: q.length }; }
    const i = hay.lastIndexOf(nd, x0);
    return i < 0 ? null : { i, n: q.length };
  }

  searchFrom(y, x, back, inclusive) {
    const L = this.L, n = L.length;
    let wrapped = false;
    if (!back) {
      let m = this.matchAt(y, inclusive ? x : x + 1, false);
      if (m && m.err) return m;
      if (m) return { y, x: m.i, n: m.n, wrapped };
      for (let off = 1; off <= n; off++) {
        const yy = (y + off) % n;
        if (y + off >= n) wrapped = true;
        m = this.matchAt(yy, 0, false);
        if (m && m.err) return m;
        if (m) return { y: yy, x: m.i, n: m.n, wrapped };
      }
      return null;
    }
    let m = x > 0 ? this.matchAt(y, inclusive ? x : x - 1, true) : null;
    if (m && m.err) return m;
    if (m) return { y, x: m.i, n: m.n, wrapped };
    for (let off = 1; off <= n; off++) {
      const yy = ((y - off) % n + n) % n;
      if (y - off < 0) wrapped = true;
      m = this.matchAt(yy, L[yy].length, true);
      if (m && m.err) return m;
      if (m) return { y: yy, x: m.i, n: m.n, wrapped };
    }
    return null;
  }

  findNext() {
    if (!this.lastS) { this.say("[ No current search pattern ]"); return; }
    const r = this.searchFrom(this.cy, this.cx, this.sflags.back, false);
    if (r && r.err) { this.say("[ Invalid regular expression ]"); return; }
    if (!r) { this.say("[ \"" + this.lastS + "\" not found ]"); return; }
    this.cy = r.y; this.cx = r.x;
    this.hlm = { y: r.y, x: r.x, n: r.n };
    this.setWant();
    if (r.wrapped) this.say("[ Search Wrapped ]");
    this.centerIf();
  }

  centerIf() {
    if (this.cy < this.top || this.cy > this.top + this.rows - 1) this.top = Math.max(0, this.cy - Math.floor(this.rows / 2));
  }

  nextReplace(first) {
    const r = this.rp;
    const from = r.pos || { y: this.cy, x: this.cx };
    const m = this.searchFrom(from.y, from.x, false, true);
    if (m && m.err) { this.finishReplace("[ Invalid regular expression ]"); return; }
    if (!m) { this.finishReplace(first ? "[ \"" + r.s + "\" not found ]" : null); return; }
    if (m.wrapped) r.wrapped = true;
    if (r.wrapped && (m.y > r.y0 || (m.y === r.y0 && m.x >= r.x0 + (r.shift || 0)))) { this.finishReplace(null); return; }
    this.cy = m.y; this.cx = m.x;
    this.hlm = { y: m.y, x: m.x, n: m.n };
    this.cur = m;
    this.setWant();
    this.centerIf();
    if (r.all) { this.doReplaceHere(); this.nextReplace(false); return; }
    this.mode = "yn";
    this.pr = { kind: "replaceQ", label: "Replace this instance? " };
  }
  doReplaceHere() {
    const r = this.rp, m = this.cur;
    this.edit("replacement");
    const s = this.L[m.y];
    this.d.set(m.y, s.slice(0, m.x) + r.w + s.slice(m.x + m.n));
    r.n++;
    if (m.y === r.y0) r.shift = (r.shift || 0) + r.w.length - m.n;
    r.pos = { y: m.y, x: m.x + Math.max(r.w.length, m.n === 0 ? 1 : 0) };
    if (r.pos.x > this.L[m.y].length + 1) r.pos = { y: m.y + 1 > this.last_() ? 0 : m.y + 1, x: 0 };
    this.cx = m.x + r.w.length;
    this.mode = "edit";
    this.pr = null;
  }
  skipHere() {
    const r = this.rp, m = this.cur;
    r.pos = { y: m.y, x: m.x + Math.max(1, m.n) };
    this.mode = "edit";
    this.pr = null;
  }
  finishReplace(msg) {
    const r = this.rp;
    this.mode = "edit";
    this.pr = null;
    this.hlm = null;
    this.commitK();
    this.lastKind = null;
    if (msg) this.say(msg);
    else this.say("[ Replaced " + plural(r.n, "occurrence", "occurrences") + " ]");
    this.rp = null;
  }

  helpKey(k) {
    if (k === "<C-x>" || k === "q" || k === "Q" || k === "<Esc>" || k === "<F2>") { this.mode = "edit"; this.msg = ""; return; }
    const page = Math.max(1, this.rows - 2);
    if (k === "<C-v>" || k === "<PageDown>" || k === " " || k === "<F8>") this.helpTop += page;
    else if (k === "<C-y>" || k === "<PageUp>" || k === "<F7>") this.helpTop -= page;
    else if (k === "<Down>" || k === "<C-n>") this.helpTop++;
    else if (k === "<Up>" || k === "<C-p>") this.helpTop--;
    this.helpTop = Math.max(0, Math.min(this.helpTop, Math.max(0, HELP_NANO.length - 1)));
  }

  bar() {
    const M = [
      [["^G", "Help", "<C-g>"], ["^O", "Write Out", "<C-o>"], ["^W", "Where Is", "<C-w>"], ["^K", "Cut", "<C-k>"], ["^T", "Execute", "<C-t>"], ["^C", "Location", "<C-c>"]],
      [["^X", "Exit", "<C-x>"], ["^R", "Read File", "<C-r>"], ["^\\", "Replace", "<C-\\>"], ["^U", "Paste", "<C-u>"], ["^J", "Justify", "<C-j>"], ["^/", "Go To Line", "<C-/>"]]
    ];
    if (this.mode === "help") return [[["^X", "Exit", "<C-x>"], ["^Y", "Prev Page", "<C-y>"], ["^V", "Next Page", "<C-v>"]], []];
    if (this.mode === "yn") {
      if (this.pr.kind === "exit") return [[["Y", "Yes", "y"]], [["N", "No", "n"], ["^C", "Cancel", "<C-c>"]]];
      return [[["Y", "Yes", "y"], ["A", "All", "a"]], [["N", "No", "n"], ["^C", "Cancel", "<C-c>"]]];
    }
    if (this.mode === "prompt") {
      const k = this.pr.kind;
      if (k === "write") return [[["^G", "Help", "<C-g>"], ["M-D", "DOS Format", ""], ["M-A", "Append", ""], ["M-B", "Backup File", ""]], [["^C", "Cancel", "<C-c>"], ["M-M", "Mac Format", ""], ["M-P", "Prepend", ""], ["^T", "Browse", ""]]];
      if (k === "goto") return [[["^G", "Help", "<C-g>"], ["^Y", "First Line", "<C-y>"], ["^T", "Go To Text", ""]], [["^C", "Cancel", "<C-c>"], ["^V", "Last Line", "<C-v>"]]];
      if (k === "replaceW") return [[["^G", "Help", "<C-g>"]], [["^C", "Cancel", "<C-c>"]]];
      return [[["^G", "Help", "<C-g>"], ["^Y", "First Line", "<C-y>"], ["^R", "Replace", "<C-r>"], ["M-C", "Case Sens", "<M-c>"], ["M-B", "Backwards", "<M-b>"]], [["^C", "Cancel", "<C-c>"], ["^V", "Last Line", "<C-v>"], ["^T", "Go To Line", ""], ["M-R", "Regexp", "<M-r>"]]];
    }
    return M;
  }
}

const CSS = [
  ".ed-root{position:absolute;inset:0;display:flex;flex-direction:column;background:var(--k-bg,#0e1116);color:var(--k-ink,#d7dae0);font:14px/20px var(--mono,ui-monospace,Menlo,Consolas,monospace);outline:none;overflow:hidden;z-index:20;user-select:none;-webkit-user-select:none;cursor:text;text-align:left;letter-spacing:0;box-sizing:border-box}",
  ".ed-root *{box-sizing:border-box}",
  ".ed-title{flex:none;height:20px;background:var(--k-accent,#6aa3ff);color:var(--k-bg,#0e1116);white-space:pre;overflow:hidden}",
  ".ed-view{flex:1;min-height:0;position:relative;overflow:hidden}",
  ".ed-row{height:20px;white-space:pre;overflow:hidden}",
  ".ed-gut{color:var(--k-warn,#e0b050)}",
  ".ed-gutc{color:var(--k-warn,#e0b050);font-weight:700}",
  ".ed-tl{color:var(--k-cyan,#4fc1e9)}",
  ".ed-hk{color:var(--k-kw,#c586c0)}",
  ".ed-ht{color:var(--k-cyan,#4fc1e9)}",
  ".ed-hs{color:var(--k-ok,#6ac36a)}",
  ".ed-hc{color:var(--k-dim,#8b93a1);font-style:italic}",
  ".ed-hp{color:var(--k-warn,#e0b050)}",
  ".ed-hn{color:var(--k-warn,#e0b050)}",
  ".ed-hv{color:var(--k-cyan,#4fc1e9)}",
  ".ed-hg{color:var(--k-kw,#c586c0);font-weight:700}",
  ".ed-hf{color:var(--k-faint,#5c6370)}",
  ".ed-sel{background:var(--k-accent,#6aa3ff);color:var(--k-bg,#0e1116)}",
  ".ed-hl{background:var(--k-warn,#e0b050);color:var(--k-bg,#0e1116)}",
  ".ed-cur{background:var(--k-ink,#d7dae0);color:var(--k-bg,#0e1116)}",
  ".ed-curi{box-shadow:inset 2px 0 0 var(--k-ink,#d7dae0)}",
  ".ed-curu{box-shadow:inset 0 -2px 0 var(--k-ink,#d7dae0)}",
  ".ed-root:not(.ed-focus) .ed-cur{background:transparent;color:inherit;box-shadow:inset 0 0 0 1px var(--k-ink,#d7dae0)}",
  ".ed-bot{flex:none;height:20px;display:flex;white-space:pre;overflow:hidden}",
  ".ed-msg{flex:1;min-width:0;overflow:hidden;white-space:pre}",
  ".ed-mr{flex:none;padding-right:2ch;color:var(--k-dim,#8b93a1)}",
  ".ed-sc{flex:none;width:11ch;overflow:hidden}",
  ".ed-ru{flex:none;width:18ch;overflow:hidden}",
  ".ed-mode{font-weight:700}",
  ".ed-e{background:var(--k-bad,#e0556a);color:var(--k-bg,#0e1116)}",
  ".ed-w{color:var(--k-warn,#e0b050)}",
  ".ed-nstat{flex:none;height:20px}",
  ".ed-nline{flex:none;height:20px;text-align:center;overflow:hidden;white-space:pre}",
  ".ed-nm{background:var(--k-ink,#d7dae0);color:var(--k-bg,#0e1116);padding:0 1ch}",
  ".ed-nprompt{flex:none;height:20px;background:var(--k-ink,#d7dae0);color:var(--k-bg,#0e1116);white-space:pre;overflow:hidden}",
  ".ed-nprompt .ed-cur{background:var(--k-bg,#0e1116);color:var(--k-ink,#d7dae0)}",
  ".ed-keys{flex:none}",
  ".ed-krow{display:flex;height:20px;white-space:pre}",
  ".ed-kc{flex:1 1 0;min-width:0;overflow:hidden;white-space:pre;text-overflow:clip;cursor:pointer}",
  ".ed-kk{background:var(--k-ink,#d7dae0);color:var(--k-bg,#0e1116)}",
  ".ed-ta{position:absolute;left:0;bottom:0;width:1px;height:1px;opacity:0;border:0;padding:0;margin:0;resize:none;overflow:hidden;font-size:16px;pointer-events:none;background:transparent;color:transparent}",
  ".ed-probe{position:absolute;left:-9999px;top:0;visibility:hidden;white-space:pre;font:inherit}"
].join("\n");

const SPECIAL = { Escape: "<Esc>", Enter: "<CR>", Backspace: "<BS>", Delete: "<Del>", Tab: "<Tab>", ArrowUp: "<Up>", ArrowDown: "<Down>", ArrowLeft: "<Left>", ArrowRight: "<Right>", Home: "<Home>", End: "<End>", PageUp: "<PageUp>", PageDown: "<PageDown>", Insert: "<Insert>" };
const CLS = ["", "ed-hk", "ed-ht", "ed-hs", "ed-hc", "ed-hp", "ed-hn", "ed-hv", "ed-hg"];

const keyToken = e => {
  const k = e.key;
  if (!k || k === "Shift" || k === "Control" || k === "Alt" || k === "Meta" || k === "CapsLock" || k === "AltGraph" || k === "Dead" || k === "Process" || k === "Unidentified" || k === "NumLock" || k === "ScrollLock" || k === "ContextMenu") return null;
  if (e.metaKey) return null;
  const altGr = e.ctrlKey && e.altKey;
  if (e.ctrlKey && !altGr) {
    if (k.length === 1) {
      const c = k.toLowerCase();
      if (/[a-z]/.test(c)) return "<C-" + c + ">";
      if (k === "[" || k === "{") return "<Esc>";
      if (k === " ") return "<C-@>";
      if (k === "^" || k === "6") return "<C-^>";
      if (k === "?" ) return "<C-/>";
      return "<C-" + k + ">";
    }
    if (SPECIAL[k]) return "<C-" + SPECIAL[k].slice(1);
    if (/^F\d{1,2}$/.test(k)) return "<" + k + ">";
    return null;
  }
  if (e.altKey && !altGr) {
    const m = /^Key([A-Z])$/.exec(e.code || "");
    if (m) return "<M-" + m[1].toLowerCase() + ">";
    const d = /^Digit(\d)$/.exec(e.code || "");
    if (d) return "<M-" + d[1] + ">";
    if (e.code === "Backslash") return "<M-\\>";
    if (e.code === "Slash") return "<M-/>";
    if (e.code === "Space") return "<M- >";
    if (SPECIAL[k]) return "<M-" + SPECIAL[k].slice(1);
    return null;
  }
  if (SPECIAL[k]) return k === "Tab" && e.shiftKey ? "<S-Tab>" : SPECIAL[k];
  if (/^F\d{1,2}$/.test(k)) return "<" + k + ">";
  if (Array.from(k).length === 1) return k;
  return null;
};

const esc = s => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

const group = cells => {
  let html = "", cur = null, buf = "";
  for (const c of cells) {
    if (c.c !== cur) {
      if (buf) html += cur ? "<span class=\"" + cur + "\">" + esc(buf) + "</span>" : esc(buf);
      cur = c.c; buf = "";
    }
    buf += c.t;
  }
  if (buf) html += cur ? "<span class=\"" + cur + "\">" + esc(buf) + "</span>" : esc(buf);
  return html;
};

const buildCells = (s, o) => {
  const cells = [];
  const ts = o.ts;
  let v = 0, cursorPlaced = false;
  for (let i = 0; i < s.length;) {
    const n = nxt(s, i);
    const ch = s.slice(i, n);
    let c = o.cls ? CLS[o.cls[i]] : "";
    if (o.sel && i >= o.sel[0] && i < o.sel[1]) c += " ed-sel";
    if (o.mask && o.mask[i]) c += " ed-hl";
    const isCur = i === o.cur;
    if (ch === "\t") {
      const w = ts - (v % ts);
      if (o.list) {
        cells.push({ t: "^", c: c + " ed-hf" + (isCur ? " " + o.curCls : "") }, { t: "I", c: c + " ed-hf" });
        for (let j = 2; j < w; j++) cells.push({ t: "", c });
      } else {
        for (let j = 0; j < w; j++) {
          const here = isCur && (o.curCls === "ed-cur" || o.curCls === "ed-curu" ? j === w - 1 : j === 0);
          cells.push({ t: " ", c: c + (here ? " " + o.curCls : "") });
        }
      }
      v += w;
    } else {
      const wd = wide(ch.codePointAt(0)) ? 2 : 1;
      cells.push({ t: ch, c: c + (isCur ? " " + o.curCls : "") });
      if (wd === 2) cells.push({ t: "", c });
      v += wd;
    }
    if (isCur) cursorPlaced = true;
    i = n;
  }
  if (o.list) cells.push({ t: "$", c: "ed-hf" });
  if (o.cur >= s.length && o.cur === s.length && o.curCls) cells.push({ t: " ", c: o.curCls });
  else if (o.selEol) cells.push({ t: " ", c: "ed-sel" });
  return cells;
};

class UI {
  constructor(host, opts) {
    this.host = host;
    this.opts = opts;
    this.kind = opts.kind === "nano" ? "nano" : "vim";
    this.core = this.kind === "nano" ? new Nano(opts) : new Vim(opts);
    this.prevFocus = typeof document !== "undefined" ? document.activeElement : null;
    this.composing = false;
    this.hlSt = []; this.hlVer = -1; this.hlDoc = null;
    this.cw = 8; this.lh = 20;
    this.build();
    this.core.onQuit = res => this.finish(res);
    this.measure();
    this.render();
    this.focus();
  }

  build() {
    const r = this.root = document.createElement("div");
    r.className = "ed-root ed-" + this.kind;
    r.tabIndex = 0;
    const parts = [];
    if (this.kind === "nano") parts.push("<div class=\"ed-title\"></div>");
    parts.push("<div class=\"ed-view\"></div>");
    if (this.kind === "nano") parts.push("<div class=\"ed-nstat\"></div><div class=\"ed-keys\"></div>");
    else parts.push("<div class=\"ed-bot\"></div>");
    parts.push("<textarea class=\"ed-ta\" autocapitalize=\"off\" autocomplete=\"off\" autocorrect=\"off\" spellcheck=\"false\" aria-label=\"editor input\"></textarea><span class=\"ed-probe\">MMMMMMMMMMMMMMMMMMMM</span>");
    r.innerHTML = parts.join("");
    this.title = r.querySelector(".ed-title");
    this.view = r.querySelector(".ed-view");
    this.bot = r.querySelector(".ed-bot");
    this.nstat = r.querySelector(".ed-nstat");
    this.keys = r.querySelector(".ed-keys");
    this.ta = r.querySelector(".ed-ta");
    this.probe = r.querySelector(".ed-probe");
    this.host.appendChild(r);
    const stop = e => e.stopPropagation();
    r.addEventListener("keydown", e => this.onKey(e));
    r.addEventListener("keyup", stop);
    r.addEventListener("keypress", stop);
    this.ta.addEventListener("input", () => this.onInput());
    this.ta.addEventListener("beforeinput", e => this.onBefore(e));
    this.ta.addEventListener("compositionstart", () => { this.composing = true; });
    this.ta.addEventListener("compositionend", e => { this.composing = false; this.takeText(e.data || this.ta.value); });
    this.ta.addEventListener("paste", e => {
      e.preventDefault();
      e.stopPropagation();
      const t = (e.clipboardData || window.clipboardData).getData("text");
      this.core.paste(t);
      this.render();
    });
    this.ta.addEventListener("focus", () => r.classList.add("ed-focus"));
    this.ta.addEventListener("blur", () => r.classList.remove("ed-focus"));
    r.addEventListener("focus", () => this.ta.focus());
    r.addEventListener("mousedown", e => this.onMouse(e));
    r.addEventListener("wheel", e => {
      e.preventDefault();
      e.stopPropagation();
      const n = Math.sign(e.deltaY) * (Math.abs(e.deltaY) > 100 ? 4 : 3);
      this.core.wheel(n);
      this.render();
    }, { passive: false });
    if (this.kind === "nano") this.keys.addEventListener("mousedown", e => {
      const c = e.target.closest(".ed-kc");
      e.preventDefault();
      e.stopPropagation();
      if (c && c.dataset.k) { this.core.key(c.dataset.k); this.render(); }
      this.ta.focus();
    });
    if (typeof ResizeObserver !== "undefined") {
      this.ro = new ResizeObserver(() => { if (!this.core.closed) { this.measure(); this.render(); } });
      this.ro.observe(r);
    } else {
      this.onWin = () => { this.measure(); this.render(); };
      window.addEventListener("resize", this.onWin);
    }
  }

  measure() {
    const pr = this.probe.getBoundingClientRect();
    if (pr.width > 0) this.cw = pr.width / 20;
    const vw = this.view.clientWidth, vh = this.view.clientHeight;
    const rows = vh > 0 ? Math.max(3, Math.floor(vh / this.lh)) : 24;
    const cols = vw > 0 ? Math.max(20, Math.floor(vw / this.cw)) : 80;
    this.core.rows = rows;
    this.core.cols = cols;
    this.core.fix();
  }

  focus() { try { this.ta.focus({ preventScroll: true }); } catch (e) { this.ta.focus(); } }

  onKey(e) {
    e.stopPropagation();
    if (this.core.closed) return;
    if (e.isComposing || this.composing) return;
    const tok = keyToken(e);
    if (tok === null) return;
    if (this.kind === "vim" && (tok === "<C-v>" || (tok === "<Insert>" && e.shiftKey))) return;
    e.preventDefault();
    this.core.key(tok);
    this.render();
  }
  onBefore(e) {
    if (this.composing || this.core.closed) return;
    if (e.inputType === "deleteContentBackward" && !this.ta.value) { e.preventDefault(); this.core.key("<BS>"); this.render(); }
    else if (e.inputType === "insertLineBreak" || e.inputType === "insertParagraph") { e.preventDefault(); this.core.key("<CR>"); this.render(); }
  }
  onInput() {
    if (this.composing) return;
    const v = this.ta.value;
    this.ta.value = "";
    this.takeText(v);
  }
  takeText(v) {
    this.ta.value = "";
    if (!v || this.core.closed) return;
    for (const ch of Array.from(v)) this.core.key(ch === "\n" ? "<CR>" : ch);
    this.render();
  }

  onMouse(e) {
    this.ta.focus();
    if (e.button !== 0) return;
    e.preventDefault();
    const c = this.core;
    if (c.closed) return;
    const rect = this.view.getBoundingClientRect();
    if (e.clientY < rect.top || e.clientY >= rect.bottom) return;
    const row = Math.floor((e.clientY - rect.top) / this.lh);
    const y = Math.min(c.top + row, c.L.length - 1);
    const gut = this.kind === "vim" ? c.gutter() : 0;
    const vc = Math.max(0, Math.floor((e.clientX - rect.left) / this.cw) - gut + c.left);
    const ts = this.kind === "vim" ? c.opt.ts : c.ts;
    c.click(y, xOfVcol(c.L[y], vc, ts));
    this.render();
  }

  stateAt(y) {
    const c = this.core;
    if (this.hlDoc !== c.d || this.hlVer !== c.d.ver) { this.hlSt = [0]; this.hlVer = c.d.ver; this.hlDoc = c.d; }
    while (this.hlSt.length <= y) {
      const i = this.hlSt.length - 1;
      this.hlSt.push(hl(c.lang, c.L[i], this.hlSt[i]).st);
    }
    return this.hlSt[y];
  }

  rowHtml(y, re) {
    const c = this.core, vim = this.kind === "vim", s = c.L[y];
    const ts = vim ? c.opt.ts : c.ts;
    let cur = -1, curCls = "";
    const showCur = vim ? c.mode !== "c" : c.mode === "edit" || c.mode === "yn" && c.pr.kind === "replaceQ";
    if (y === c.cy && showCur) {
      cur = c.cx;
      curCls = vim ? (c.mode === "i" ? "ed-curi" : c.mode === "R" ? "ed-curu" : "ed-cur") : "ed-cur";
    }
    let sel = null, selEol = false;
    if (vim && c.vis()) {
      const rg = c.visRange();
      if (y >= rg.sy && y <= rg.ey) {
        if (rg.line) { sel = [0, s.length]; selEol = s.length === 0; }
        else { sel = [y === rg.sy ? rg.sx : 0, y === rg.ey ? rg.ex : s.length]; selEol = y < rg.ey; }
      }
    } else if (!vim) {
      const rg = c.selRange();
      if (rg && y >= rg.sy && y <= rg.ey) { sel = [y === rg.sy ? rg.sx : 0, y === rg.ey ? rg.ex : s.length]; selEol = y < rg.ey; }
      if (c.hlm && c.hlm.y === y) sel = [c.hlm.x, c.hlm.x + c.hlm.n];
    }
    let mask = null;
    if (vim && re) {
      const ms = c.allMatches(re, s);
      if (ms.length) { mask = new Uint8Array(s.length); for (const m of ms) for (let i = m.i; i < m.i + Math.max(1, m.n) && i < s.length; i++) mask[i] = 1; }
    }
    let cls = null;
    const syn = vim ? c.opt.syn && c.lang !== "text" : c.syn;
    if (syn && s.length) cls = hl(c.lang, s, this.stateAt(y)).c;
    let cells = buildCells(s, { ts, cls, cur, curCls, sel, selEol, mask, list: vim && c.opt.list });
    const gut = vim ? c.gutter() : 0;
    const tc = Math.max(1, c.cols - gut);
    cells = cells.slice(c.left, c.left + tc);
    let g = "";
    if (gut) {
      const w = gut - 1;
      let num = y + 1, cl = "ed-gut";
      if (c.opt.rnu) {
        if (y === c.cy) { num = c.opt.nu ? y + 1 : 0; cl = "ed-gutc"; }
        else num = Math.abs(y - c.cy);
        g = "<span class=\"" + cl + "\">" + (y === c.cy && c.opt.nu ? String(num).padEnd(w) : String(num).padStart(w)) + " </span>";
      } else {
        if (y === c.cy) cl = "ed-gutc";
        g = "<span class=\"" + cl + "\">" + String(num).padStart(w) + " </span>";
      }
    }
    return "<div class=\"ed-row\">" + g + group(cells) + "</div>";
  }

  render() {
    const c = this.core;
    if (c.closed) return;
    const vim = this.kind === "vim";
    const rows = c.rows;
    let html = "";
    const helpOn = vim ? !!c.help : c.mode === "help";
    if (helpOn) {
      const H = vim ? HELP_VIM : HELP_NANO;
      for (let r = 0; r < rows; r++) html += "<div class=\"ed-row\">" + esc(H[c.helpTop + r] || "") + "</div>";
    } else {
      const re = vim ? c.hlRegex() : null;
      const last = c.L.length - 1;
      for (let r = 0; r < rows; r++) {
        const y = c.top + r;
        if (y > last) html += vim ? "<div class=\"ed-row\"><span class=\"ed-tl\">~</span></div>" : "<div class=\"ed-row\"></div>";
        else html += this.rowHtml(y, re);
      }
    }
    this.view.innerHTML = html;
    if (vim) this.renderVimBar(helpOn); else this.renderNano(helpOn);
  }

  renderVimBar(helpOn) {
    const c = this.core;
    if (c.mode === "c") {
      const cl = c.cl, t = cl.t + cl.s;
      const p = 1 + cl.p;
      const a = t.slice(0, p), ch = t.slice(p, nxt(t, p)) || " ", b = t.slice(nxt(t, p));
      this.bot.innerHTML = "<span class=\"ed-msg\">" + esc(a) + "<span class=\"ed-cur\">" + esc(ch) + "</span>" + esc(b) + "</span>";
      return;
    }
    if (helpOn) {
      const hc = c.helpCmd !== null && c.helpCmd !== undefined;
      this.bot.innerHTML = "<span class=\"ed-msg\">" + (hc ? esc(":" + c.helpCmd) + "<span class=\"ed-cur\"> </span>" : "help.txt [Help][RO]  (q to close)") + "</span>";
      return;
    }
    let left = c.msg, kc = "";
    if (c.msgKind === "e") kc = "ed-e";
    else if (c.msgKind === "w") kc = "ed-w";
    let lh = "";
    if (left) lh = "<span class=\"" + kc + "\">" + esc(left) + "</span>";
    else if (c.modeLabel()) lh = "<span class=\"ed-mode\">" + esc(c.modeLabel()) + "</span>";
    this.bot.innerHTML = "<span class=\"ed-msg\">" + lh + "</span>" + (left && c.msgR ? "<span class=\"ed-mr\">" + esc(c.msgR) + "</span>" : "") + "<span class=\"ed-sc\">" + esc(c.showcmd()) + "</span><span class=\"ed-ru\">" + esc(c.ruler()) + "</span>";
  }

  renderNano(helpOn) {
    const c = this.core, cols = c.cols;
    const name = helpOn ? "Main nano help text" : c.title();
    let s = "  GNU nano " + NANO_VER;
    const pos = Math.max(s.length + 1, Math.floor((cols - name.length) / 2));
    s = s.padEnd(pos) + name;
    const mod = !helpOn && c.dirty() ? "Modified " : "";
    s = s.padEnd(Math.max(s.length + 1, cols - mod.length)) + mod;
    this.title.textContent = s;
    if (c.mode === "prompt" || c.mode === "yn") {
      const p = c.pr;
      if (c.mode === "prompt" && p.text !== undefined) {
        const a = p.text.slice(0, p.p), ch = p.text.slice(p.p, nxt(p.text, p.p)) || " ", b = p.text.slice(nxt(p.text, p.p));
        this.nstat.innerHTML = "<div class=\"ed-nprompt\">" + esc(p.label) + esc(a) + "<span class=\"ed-cur\">" + esc(ch) + "</span>" + esc(b) + "</div>";
      } else this.nstat.innerHTML = "<div class=\"ed-nprompt\">" + esc(p.label) + "<span class=\"ed-cur\"> </span></div>";
    } else this.nstat.innerHTML = "<div class=\"ed-nline\">" + (c.msg ? "<span class=\"ed-nm\">" + esc(c.msg) + "</span>" : "") + "</div>";
    const bar = c.bar();
    let h = "";
    const wpc = 100 / Math.max(2, ...bar.map(r => r.length));
    for (const row of bar) {
      h += "<div class=\"ed-krow\">";
      for (const [k, d, tok] of row) h += "<span class=\"ed-kc\" style=\"flex:0 0 " + wpc + "%\" data-k=\"" + esc(tok) + "\"><span class=\"ed-kk\">" + esc(k) + "</span> " + esc(d) + "</span>";
      h += "</div>";
    }
    if (bar.length < 2) h += "<div class=\"ed-krow\"></div>";
    this.keys.innerHTML = h;
  }

  finish(res) {
    this.destroy();
    if (this.opts.onClose) this.opts.onClose(res);
  }

  destroy() {
    if (this.dead) return;
    this.dead = true;
    if (this.ro) this.ro.disconnect();
    if (this.onWin) window.removeEventListener("resize", this.onWin);
    if (this.root.parentNode) this.root.parentNode.removeChild(this.root);
    const p = this.prevFocus;
    if (p && p !== document.body && p.focus && document.contains(p)) { try { p.focus({ preventScroll: true }); } catch (e) { } }
  }
}

const Editor = {
  css: CSS,
  open(host, opts) {
    if (!document.getElementById("ed-css")) {
      const st = document.createElement("style");
      st.id = "ed-css";
      st.textContent = CSS;
      document.head.appendChild(st);
    }
    opts = opts || {};
    if (opts.text === undefined || opts.text === null) opts.text = "";
    const ui = new UI(host, opts);
    return {
      close() { ui.core.closed = true; ui.destroy(); },
      focus() { ui.focus(); },
      getText() { return ui.core.getText(); },
      isDirty() { return !!ui.core.dirty(); }
    };
  },
  _engine: { Doc, Vim, Nano, vimRe, hl, langOf, keyToken }
};

root.Editor = Editor;
if (typeof module === "object" && module && module.exports) module.exports = Editor;
})(typeof window !== "undefined" ? window : globalThis);
