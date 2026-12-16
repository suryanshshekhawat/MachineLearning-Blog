(function (g) {
"use strict";

const VERSION = "1.0.0";
const MAXS = 9007199254740991;
const BMAXS = 9007199254740991n;
const TWO64 = 1n << 64n;

const STD_HEADERS = ["stdio.h", "stdlib.h", "string.h", "ctype.h", "math.h", "unistd.h", "sys/wait.h", "sys/types.h", "signal.h", "stdint.h", "stdbool.h", "assert.h", "errno.h", "fcntl.h", "limits.h", "time.h", "stddef.h", "pthread.h", "semaphore.h", "inttypes.h", "strings.h", "float.h", "sys/stat.h", "sys/time.h", "sys/mman.h", "sched.h", "stdatomic.h", "stdarg.h", "setjmp.h", "locale.h", "sys/select.h", "sys/uio.h", "poll.h", "dirent.h", "termios.h", "sys/socket.h", "netinet/in.h", "arpa/inet.h", "netdb.h", "sys/resource.h", "stdnoreturn.h", "iso646.h", "complex.h", "wchar.h", "wctype.h", "sys/ioctl.h", "libgen.h", "getopt.h", "regex.h"];
const UNSUPPORTED_HEADERS = { "sys/socket.h": "sockets", "netinet/in.h": "sockets", "arpa/inet.h": "sockets", "netdb.h": "sockets", "complex.h": "complex numbers", "wchar.h": "wide characters", "wctype.h": "wide characters", "regex.h": "regular expressions", "termios.h": "terminal control", "poll.h": "poll", "dirent.h": "directory access", "setjmp.h": "setjmp/longjmp", "stdarg.h": "variadic user functions" };

function norm(v) { return (v >= -BMAXS && v <= BMAXS) ? Number(v) : v; }
function big(v) { return typeof v === "bigint" ? v : BigInt(v); }
function utf8bytes(str) {
  const out = [];
  for (let i = 0; i < str.length; i++) {
    let c = str.charCodeAt(i);
    if (c >= 0xd800 && c < 0xdc00 && i + 1 < str.length) { const d = str.charCodeAt(i + 1); if (d >= 0xdc00 && d < 0xe000) { c = 0x10000 + ((c - 0xd800) << 10) + (d - 0xdc00); i++; } }
    if (c < 0x80) out.push(c);
    else if (c < 0x800) out.push(0xc0 | (c >> 6), 0x80 | (c & 63));
    else if (c < 0x10000) out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
    else out.push(0xf0 | (c >> 18), 0x80 | ((c >> 12) & 63), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
  }
  return out;
}
function binToStr(bin) {
  let ascii = true;
  for (let i = 0; i < bin.length; i++) if (bin.charCodeAt(i) > 127) { ascii = false; break; }
  if (ascii) return bin;
  let out = "";
  for (let i = 0; i < bin.length;) {
    const c = bin.charCodeAt(i);
    let n = 0, cp = 0;
    if (c < 0x80) { out += bin[i++]; continue; }
    else if (c >= 0xc2 && c < 0xe0) { n = 1; cp = c & 31; }
    else if (c >= 0xe0 && c < 0xf0) { n = 2; cp = c & 15; }
    else if (c >= 0xf0 && c < 0xf5) { n = 3; cp = c & 7; }
    else { out += "\ufffd"; i++; continue; }
    let good = i + n < bin.length;
    if (good) for (let k = 1; k <= n; k++) { const d = bin.charCodeAt(i + k); if ((d & 0xc0) !== 0x80) { good = false; break; } cp = (cp << 6) | (d & 63); }
    if (!good) { out += "\ufffd"; i++; continue; }
    out += String.fromCodePoint(cp);
    i += n + 1;
  }
  return out;
}
function strToBin(s) {
  let ascii = true;
  for (let i = 0; i < s.length; i++) if (s.charCodeAt(i) > 127) { ascii = false; break; }
  if (ascii) return s;
  return String.fromCharCode.apply(null, utf8bytes(s));
}

class Diag {
  constructor(flags) { this.errors = []; this.warnings = []; this.details = []; this.sources = {}; this.flags = flags || []; this.seen = new Set(); this.limit = 10; this.suppressed = 0; }
  add(kind, file, line, col, msg) {
    const key = kind + file + line + ":" + col + msg;
    if (this.seen.has(key)) return;
    this.seen.add(key);
    const loc = file ? (file + ":" + (line || 1) + ":" + (col || 1) + ": ") : "";
    const text = loc + kind + ": " + msg;
    if (kind === "warning") this.warnings.push(text);
    else { if (this.errors.length >= this.limit) { this.suppressed++; return; } this.errors.push(text); }
    this.details.push({ kind, file, line, col, msg, text, snippet: this.snippet(file, line, col) });
  }
  error(file, line, col, msg) { this.add("error", file, line, col, msg); }
  warn(file, line, col, msg) { this.add("warning", file, line, col, msg); }
  fatal(file, line, col, msg) { this.add("fatal error", file, line, col, msg); if (!this.errors.length) this.errors.push(file + ":" + line + ":" + col + ": fatal error: " + msg); this.errors.push("compilation terminated."); this.fatalHit = true; }
  snippet(file, line, col) {
    const src = this.sources[file];
    if (!src || !line) return "";
    const ln = src.split("\n")[line - 1];
    if (ln === undefined) return "";
    const num = String(line);
    return " " + num + " | " + ln.replace(/\r$/, "") + "\n " + " ".repeat(num.length) + " | " + " ".repeat(Math.max(0, (col || 1) - 1)) + "^";
  }
  has(flag) { return this.flags.indexOf(flag) >= 0; }
}

function lexPP(text, file) {
  const toks = [];
  let i = 0, line = 1, col = 1, bol = true, sp = false;
  const n = text.length;
  const bump = c => { col = c === "\t" ? ((col - 1) / 8 | 0) * 8 + 9 : col + 1; };
  const P3 = new Set(["...", "<<=", ">>="]);
  const P2 = new Set(["->", "++", "--", "<<", ">>", "<=", ">=", "==", "!=", "&&", "||", "+=", "-=", "*=", "/=", "%=", "&=", "|=", "^=", "##"]);
  const push = (k, s, l, c, extra) => { const t = { k, s, line: l, col: c, bol, sp, file }; if (extra) t.bad = extra; toks.push(t); bol = false; sp = false; };
  while (i < n) {
    const c = text[i];
    if (c === "\n") { i++; line++; col = 1; bol = true; sp = false; continue; }
    if (c === "\r") { i++; continue; }
    if (c === "\\" && (text[i + 1] === "\n" || (text[i + 1] === "\r" && text[i + 2] === "\n"))) { i += text[i + 1] === "\n" ? 2 : 3; line++; col = 1; continue; }
    if (c === " " || c === "\t" || c === "\f" || c === "\v") { bump(c); i++; sp = true; continue; }
    if (c === "/" && text[i + 1] === "/") { while (i < n && text[i] !== "\n") i++; sp = true; continue; }
    if (c === "/" && text[i + 1] === "*") {
      let j = text.indexOf("*/", i + 2);
      let unterminated = false;
      if (j < 0) { unterminated = true; j = n - 2; }
      for (let k = i; k < j + 2 && k < n; k++) { if (text[k] === "\n") { line++; col = 1; } else bump(text[k]); }
      if (unterminated) push("p", "", line, col, "unterminated comment");
      i = j + 2; sp = true; continue;
    }
    const start = i, sl = line, sc = col;
    if (/[A-Za-z_$]/.test(c)) {
      i++;
      while (i < n && /[A-Za-z0-9_$]/.test(text[i])) i++;
      col += i - start;
      if ((text[i] === '"' || text[i] === "'") && /^(L|u8|u|U)$/.test(text.slice(start, i))) { col -= i - start; i = start; } else { push("id", text.slice(start, i), sl, sc); continue; }
    }
    if (c >= "0" && c <= "9" || (c === "." && text[i + 1] >= "0" && text[i + 1] <= "9")) {
      i++;
      while (i < n) {
        const d = text[i];
        if (/[0-9A-Za-z_.]/.test(d)) i++;
        else if ((d === "+" || d === "-") && /[eEpP]/.test(text[i - 1]) && !/^0[xX]/.test(text.slice(start, i)) || (d === "+" || d === "-") && /[pP]/.test(text[i - 1])) i++;
        else break;
      }
      col += i - start;
      push("num", text.slice(start, i), sl, sc);
      continue;
    }
    if (c === '"' || c === "'") {
      let j = i + 1, bad = null;
      while (true) {
        if (j >= n || text[j] === "\n") { bad = c === '"' ? 'missing terminating " character' : "missing terminating ' character"; break; }
        if (text[j] === "\\") { j += (text[j + 1] === "\r" ? 3 : 2); if (text[j - 1] === "\n") { line++; col = 1; } continue; }
        if (text[j] === c) { j++; break; }
        j++;
      }
      const s = text.slice(start, j);
      for (let k = start; k < j; k++) { if (text[k] === "\n") { col = 1; } else bump(text[k]); }
      i = j;
      push(c === '"' ? "str" : "chr", s, sl, sc, bad);
      continue;
    }
    const t3 = text.substr(i, 3), t2 = text.substr(i, 2);
    let len = P3.has(t3) ? 3 : P2.has(t2) ? 2 : 1;
    if (len === 1 && !/[-+*\/%&|^~!<>=?:;,.(){}\[\]#]/.test(c)) { i++; col++; push("p", c, sl, sc, "stray '" + c + "' in program"); continue; }
    i += len; col += len;
    push("p", text.substr(start, len), sl, sc);
  }
  return toks;
}

const PREDEF = [
  "NULL ((void *)0)", "EOF (-1)", "INT_MAX 2147483647", "INT_MIN (-2147483647-1)", "UINT_MAX 4294967295U", "LONG_MAX 9223372036854775807L", "LONG_MIN (-9223372036854775807L-1)", "ULONG_MAX 18446744073709551615UL",
  "LLONG_MAX 9223372036854775807LL", "LLONG_MIN (-9223372036854775807LL-1)", "ULLONG_MAX 18446744073709551615ULL", "SHRT_MAX 32767", "SHRT_MIN (-32768)", "USHRT_MAX 65535", "CHAR_BIT 8", "CHAR_MAX 127", "CHAR_MIN (-128)", "SCHAR_MAX 127", "SCHAR_MIN (-128)", "UCHAR_MAX 255",
  "RAND_MAX 2147483647", "EXIT_SUCCESS 0", "EXIT_FAILURE 1", "true 1", "false 0", "bool _Bool", "__bool_true_false_are_defined 1",
  "SIGHUP 1", "SIGINT 2", "SIGQUIT 3", "SIGILL 4", "SIGTRAP 5", "SIGABRT 6", "SIGBUS 7", "SIGFPE 8", "SIGKILL 9", "SIGUSR1 10", "SIGSEGV 11", "SIGUSR2 12", "SIGPIPE 13", "SIGALRM 14", "SIGTERM 15", "SIGCHLD 17", "SIGCONT 18", "SIGSTOP 19", "SIGTSTP 20", "SIGTTIN 21", "SIGTTOU 22",
  "SIG_DFL ((void (*)(int))0)", "SIG_IGN ((void (*)(int))1)", "SIG_ERR ((void (*)(int))-1)", "SA_RESTART 0x10000000", "SA_NOCLDSTOP 1", "SA_SIGINFO 4", "SA_NODEFER 0x40000000", "SA_RESETHAND 0x80000000", "SIG_BLOCK 0", "SIG_UNBLOCK 1", "SIG_SETMASK 2",
  "STDIN_FILENO 0", "STDOUT_FILENO 1", "STDERR_FILENO 2", "O_RDONLY 0", "O_WRONLY 1", "O_RDWR 2", "O_CREAT 0100", "O_EXCL 0200", "O_TRUNC 01000", "O_APPEND 02000", "O_NONBLOCK 04000", "O_CLOEXEC 02000000",
  "SEEK_SET 0", "SEEK_CUR 1", "SEEK_END 2", "WNOHANG 1", "WUNTRACED 2", "BUFSIZ 8192", "FILENAME_MAX 4096", "PATH_MAX 4096", "CLOCKS_PER_SEC 1000000L", "PIPE_BUF 4096",
  "WIFEXITED(s) (((s) & 0x7f) == 0)", "WEXITSTATUS(s) (((s) & 0xff00) >> 8)", "WIFSIGNALED(s) (((signed char)(((s) & 0x7f) + 1) >> 1) > 0)", "WTERMSIG(s) ((s) & 0x7f)", "WIFSTOPPED(s) (((s) & 0xff) == 0x7f)", "WCOREDUMP(s) ((s) & 0x80)",
  "EPERM 1", "ENOENT 2", "ESRCH 3", "EINTR 4", "EIO 5", "ENXIO 6", "E2BIG 7", "ENOEXEC 8", "EBADF 9", "ECHILD 10", "EAGAIN 11", "EWOULDBLOCK 11", "ENOMEM 12", "EACCES 13", "EFAULT 14", "EBUSY 16", "EEXIST 17", "ENOTDIR 20", "EISDIR 21", "EINVAL 22", "ENFILE 23", "EMFILE 24", "ENOTTY 25", "EFBIG 27", "ENOSPC 28", "ESPIPE 29", "EROFS 30", "EMLINK 31", "EPIPE 32", "EDOM 33", "ERANGE 34", "EDEADLK 35", "ENAMETOOLONG 36", "ENOSYS 38", "ETIMEDOUT 110",
  "errno (*__errno_location())", "M_PI 3.14159265358979323846", "M_E 2.7182818284590452354", "M_PI_2 1.57079632679489661923", "M_SQRT2 1.41421356237309504880", "M_LN2 0.69314718055994530942", "INFINITY (1e9999f)", "NAN (__builtin_nan(\"\"))", "HUGE_VAL (1e9999)", "DBL_MAX 1.7976931348623157e308", "DBL_MIN 2.2250738585072014e-308", "DBL_EPSILON 2.220446049250313e-16", "FLT_MAX 3.40282347e+38F", "FLT_EPSILON 1.19209290e-7F", "DBL_DIG 15", "FLT_DIG 6",
  "INT8_MAX 127", "INT8_MIN (-128)", "INT16_MAX 32767", "INT16_MIN (-32768)", "INT32_MAX 2147483647", "INT32_MIN (-2147483647-1)", "INT64_MAX 9223372036854775807L", "INT64_MIN (-9223372036854775807L-1)", "UINT8_MAX 255", "UINT16_MAX 65535", "UINT32_MAX 4294967295U", "UINT64_MAX 18446744073709551615UL", "SIZE_MAX 18446744073709551615UL", "SSIZE_MAX 9223372036854775807L", "INTPTR_MAX 9223372036854775807L",
  "PTHREAD_MUTEX_INITIALIZER {0}", "PTHREAD_COND_INITIALIZER {0}", "PTHREAD_RWLOCK_INITIALIZER {0}", "PTHREAD_CREATE_JOINABLE 0", "PTHREAD_CREATE_DETACHED 1", "PTHREAD_MUTEX_NORMAL 0", "PTHREAD_MUTEX_RECURSIVE 1", "PTHREAD_MUTEX_ERRORCHECK 2", "PTHREAD_BARRIER_SERIAL_THREAD (-1)", "SEM_FAILED ((sem_t *)0)",
  "PROT_NONE 0", "PROT_READ 1", "PROT_WRITE 2", "PROT_EXEC 4", "MAP_SHARED 1", "MAP_PRIVATE 2", "MAP_ANONYMOUS 0x20", "MAP_ANON 0x20", "MAP_FAILED ((void *)-1)",
  "S_IRUSR 0400", "S_IWUSR 0200", "S_IXUSR 0100", "S_IRWXU 0700", "S_IRGRP 040", "S_IWGRP 020", "S_IROTH 04", "S_IWOTH 02", "S_IRWXG 070", "S_IRWXO 07", "S_IFMT 0170000", "S_IFREG 0100000", "S_IFDIR 0040000", "S_IFIFO 0010000", "S_ISREG(m) (((m) & 0170000) == 0100000)", "S_ISDIR(m) (((m) & 0170000) == 0040000)", "S_ISFIFO(m) (((m) & 0170000) == 0010000)",
  "F_OK 0", "R_OK 4", "W_OK 2", "X_OK 1", "CLOCK_REALTIME 0", "CLOCK_MONOTONIC 1", "offsetof(t, m) __builtin_offsetof(t, m)", "__STDC__ 1", "__STDC_VERSION__ 201112L", "__linux__ 1", "__x86_64__ 1", "__GNUC__ 13", "__CHAR_BIT__ 8", "__SIZEOF_INT__ 4", "__SIZEOF_LONG__ 8", "__SIZEOF_POINTER__ 8", "unix 1", "linux 1",
  "isnan(x) __builtin_isnan(x)", "isinf(x) __builtin_isinf(x)", "isfinite(x) __builtin_isfinite(x)", "signbit(x) __builtin_signbit(x)", "va_list __builtin_va_list", "noreturn _Noreturn", "alignof _Alignof", "static_assert _Static_assert", "ATOMIC_VAR_INIT(x) (x)", "memory_order_seq_cst 5", "memory_order_relaxed 0", "memory_order_consume 1", "memory_order_acquire 2", "memory_order_release 3", "memory_order_acq_rel 4", "__ATOMIC_RELAXED 0", "__ATOMIC_CONSUME 1", "__ATOMIC_ACQUIRE 2", "__ATOMIC_RELEASE 3", "__ATOMIC_ACQ_REL 4", "__ATOMIC_SEQ_CST 5",
  "assert(e) ((e) ? (void)0 : __assert_fail(#e, __FILE__, __LINE__, __func__))", "FD_SETSIZE 1024", "CLOCK_PROCESS_CPUTIME_ID 2", "TIMER_ABSTIME 1", "LC_ALL 6", "ENOTEMPTY 39", "ENOTSUP 95", "ENOSPC_ 28", "EINPROGRESS 115", "SA_ONSTACK 0x08000000", "SIGWINCH 28", "SIGXCPU 24", "SIGVTALRM 26", "SIGPROF 27", "SIGSYS 31", "SIGSTKFLT 16",
];

function Preprocessor(diag, opts, included) {
  const macros = new Map();
  const readFile = opts.readFile || (() => null);
  const onceFiles = new Set();
  const out = [];
  let depth = 0;

  function mkTok(k, s, ref) { return { k, s, line: ref ? ref.line : 0, col: ref ? ref.col : 0, bol: false, sp: false, file: ref ? ref.file : "" }; }

  function defineText(def) {
    const toks = lexPP("#define " + def + "\n", "<builtin>");
    directiveDefine(toks.slice(2), toks[1]);
  }

  function directiveDefine(rest, dirTok) {
    const nameTok = rest[0];
    if (!nameTok || nameTok.k !== "id") { diag.error(dirTok.file, dirTok.line, dirTok.col, "macro names must be identifiers"); return; }
    const name = nameTok.s;
    let i = 1, params = null, variadic = false;
    if (rest[1] && rest[1].s === "(" && !rest[1].sp) {
      params = []; i = 2;
      while (i < rest.length && rest[i].s !== ")") {
        const t = rest[i];
        if (t.s === "...") { variadic = true; params.push("__VA_ARGS__"); }
        else if (t.k === "id") { params.push(t.s); if (rest[i + 1] && rest[i + 1].s === "...") { variadic = true; i++; } }
        else { diag.error(t.file, t.line, t.col, "expected parameter name, found '" + t.s + "'"); return; }
        i++;
        if (rest[i] && rest[i].s === ",") i++;
      }
      i++;
    }
    const body = rest.slice(i).map(t => ({ k: t.k, s: t.s, line: t.line, col: t.col, bol: false, sp: t.sp, file: t.file }));
    if (body.length) body[0].sp = false;
    const old = macros.get(name);
    const m = { name, fn: !!params, params, variadic, body };
    if (old && !old.builtin && opts.warnRedef !== false) {
      const same = old.fn === m.fn && old.body.length === body.length && old.body.every((t, k) => t.s === body[k].s);
      if (!same && nameTok.file !== "<builtin>") diag.warn(nameTok.file, nameTok.line, nameTok.col, '"' + name + '" redefined');
    }
    macros.set(name, m);
  }

  function nxt(s) {
    if (s.pend.length) return s.pend.pop();
    if (s.ti < s.toks.length) {
      const t = s.toks[s.ti];
      if (s.dir && t.bol && t.s === "#" && t.k === "p") return null;
      s.ti++; return t;
    }
    return null;
  }
  function peekt(s) {
    if (s.pend.length) return s.pend[s.pend.length - 1];
    if (s.ti < s.toks.length) {
      const t = s.toks[s.ti];
      if (s.dir && t.bol && t.s === "#" && t.k === "p") return null;
      return t;
    }
    return null;
  }

  function stringify(arg, ref) {
    let s = "";
    arg.forEach((t, i) => {
      if (i > 0 && t.sp) s += " ";
      if (t.k === "str" || t.k === "chr") s += t.s.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
      else s += t.s;
    });
    return { k: "str", s: '"' + s + '"', line: ref.line, col: ref.col, bol: false, sp: false, file: ref.file };
  }

  function pasteToks(a, b, ref) {
    const text = a.s + b.s;
    const t = lexPP(text, ref.file);
    if (t.length !== 1) { diag.error(ref.file, ref.line, ref.col, "pasting \"" + a.s + "\" and \"" + b.s + "\" does not give a valid preprocessing token"); return a; }
    const r = t[0];
    return { k: r.k, s: r.s, line: ref.line, col: ref.col, bol: false, sp: a.sp, file: ref.file };
  }

  function expandList(list) {
    const s = { pend: list.slice().reverse(), toks: [], ti: 0, dir: false };
    const res = [];
    let t;
    while ((t = nxt(s))) expandTok(t, s, res);
    return res;
  }

  function expandTok(t, s, res) {
    if (t.k !== "id") { res.push(t); return; }
    const name = t.s;
    if (name === "__LINE__") { res.push({ k: "num", s: String(t.line), line: t.line, col: t.col, bol: false, sp: t.sp, file: t.file }); return; }
    if (name === "__FILE__") { res.push({ k: "str", s: JSON.stringify(t.file), line: t.line, col: t.col, bol: false, sp: t.sp, file: t.file }); return; }
    const m = macros.get(name);
    if (!m || (t.hide && t.hide.has(name))) { res.push(t); return; }
    const hide = new Set(t.hide || []);
    hide.add(name);
    let body;
    if (!m.fn) {
      body = m.body.map((b, k) => ({ k: b.k, s: b.s, line: t.line, col: t.col, bol: false, sp: k === 0 ? t.sp : b.sp, file: t.file, hide: new Set(hide) }));
      body = applyPaste(m, body, t);
    } else {
      const p = peekt(s);
      if (!p || p.s !== "(" || p.k !== "p") { res.push(t); return; }
      nxt(s);
      const args = [[]];
      let d = 0, closed = false, rp = null;
      let a;
      while ((a = nxt(s))) {
        if (a.k === "p" && a.s === "(") d++;
        else if (a.k === "p" && a.s === ")") { if (d === 0) { closed = true; rp = a; break; } d--; }
        else if (a.k === "p" && a.s === "," && d === 0 && !(m.variadic && args.length >= m.params.length)) { args.push([]); continue; }
        args[args.length - 1].push(a);
      }
      if (!closed) { diag.error(t.file, t.line, t.col, "unterminated argument list invoking macro \"" + name + "\""); return; }
      const np = m.params.length;
      if (np === 0 && args.length === 1 && args[0].length === 0) args.pop();
      if (m.variadic && args.length === np - 1) args.push([]);
      if (args.length !== np) {
        diag.error(t.file, t.line, t.col, "macro \"" + name + "\" " + (args.length < np ? "requires " + np + " arguments, but only " + args.length + " given" : "passed " + args.length + " arguments, but takes just " + np));
        return;
      }
      const expanded = args.map(x => null);
      const getExp = i => expanded[i] || (expanded[i] = expandList(args[i]));
      body = [];
      const mb = m.body;
      const pidx = tk => (tk.k === "id" ? m.params.indexOf(tk.s) : -1);
      for (let k = 0; k < mb.length; k++) {
        const b = mb[k];
        if (b.s === "#" && b.k === "p" && k + 1 < mb.length && pidx(mb[k + 1]) >= 0) {
          body.push(stringify(args[pidx(mb[k + 1])], t)); k++; continue;
        }
        const pi = pidx(b);
        const nextPaste = mb[k + 1] && mb[k + 1].s === "##" && mb[k + 1].k === "p";
        const prevPaste = k > 0 && mb[k - 1].s === "##" && mb[k - 1].k === "p";
        if (b.s === "##" && b.k === "p") { body.push({ k: "p", s: "##", paste: true, line: t.line, col: t.col, bol: false, sp: false, file: t.file }); continue; }
        if (pi >= 0) {
          const src = (nextPaste || prevPaste) ? args[pi] : getExp(pi);
          if (src.length === 0 && (nextPaste || prevPaste)) body.push({ k: "pm", s: "", line: t.line, col: t.col, bol: false, sp: false, file: t.file, pm: true });
          src.forEach((x, j) => body.push({ k: x.k, s: x.s, line: x.line, col: x.col, bol: false, sp: j === 0 ? b.sp : x.sp, file: x.file, hide: x.hide ? new Set(x.hide) : undefined, va: m.variadic && pi === np - 1 }));
          continue;
        }
        body.push({ k: b.k, s: b.s, line: t.line, col: t.col, bol: false, sp: b.sp, file: t.file });
      }
      const vaEmpty = m.variadic && args[np - 1].length === 0;
      body = applyPaste(m, body, t, vaEmpty);
      body.forEach(b => { if (!b.hide) b.hide = new Set(); hide.forEach(h => b.hide.add(h)); });
      if (body.length) body[0].sp = t.sp;
    }
    for (let k = body.length - 1; k >= 0; k--) s.pend.push(body[k]);
  }

  function applyPaste(m, body, ref, vaEmpty) {
    if (!body.some(b => b.paste)) return body.filter(b => !b.pm);
    const out2 = [];
    for (let k = 0; k < body.length; k++) {
      const b = body[k];
      if (b.paste) {
        const lhs = out2.length ? out2.pop() : null;
        const rhs = body[++k];
        if (!rhs) { if (lhs) out2.push(lhs); continue; }
        if (lhs && lhs.s === "," && rhs.va !== undefined && vaEmpty) { continue; }
        if (!lhs || lhs.pm) { out2.push(rhs.pm ? rhs : rhs); continue; }
        if (rhs.pm) { out2.push(lhs); continue; }
        const r = pasteToks(lhs, rhs, ref);
        if (lhs.hide) r.hide = lhs.hide;
        out2.push(r);
      } else out2.push(b);
    }
    return out2.filter(b => !b.pm);
  }

  function evalCond(toks, dirTok) {
    const pre = [];
    for (let i = 0; i < toks.length; i++) {
      const t = toks[i];
      if (t.k === "id" && t.s === "defined") {
        let j = i + 1, paren = false;
        if (toks[j] && toks[j].s === "(") { paren = true; j++; }
        const idt = toks[j];
        if (!idt || idt.k !== "id") { diag.error(t.file, t.line, t.col, "operator \"defined\" requires an identifier"); return false; }
        j++;
        if (paren) { if (toks[j] && toks[j].s === ")") j++; else { diag.error(t.file, t.line, t.col, "missing ')' after \"defined\""); return false; } }
        pre.push({ k: "num", s: macros.has(idt.s) || idt.s === "__LINE__" || idt.s === "__FILE__" ? "1" : "0", line: t.line, col: t.col, file: t.file });
        i = j - 1;
      } else pre.push(t);
    }
    const ex = expandList(pre).map(t => t.k === "id" ? { k: "num", s: "0", line: t.line, col: t.col, file: t.file } : t);
    let p = 0;
    const fail = (msg, t) => { diag.error(dirTok.file, (t || dirTok).line, (t || dirTok).col, msg); throw new Error("ppfail"); };
    const peek = () => ex[p];
    const isP = s => ex[p] && ex[p].k === "p" && ex[p].s === s;
    function prim() {
      const t = ex[p];
      if (!t) fail("#if with no expression");
      p++;
      if (t.k === "num") {
        const m = /^(0[xX][0-9a-fA-F]+|0[bB][01]+|[0-9]+)([uUlL]*)$/.exec(t.s);
        if (!m) fail("invalid integer constant in #if", t);
        let v = m[1].length > 1 && m[1][0] === "0" && /^[0-7]+$/.test(m[1]) ? BigInt("0o" + m[1].slice(1)) : BigInt(m[1]);
        return v;
      }
      if (t.k === "chr") { const c = parseCharLit(t.s); return BigInt(c.value); }
      if (t.k === "p" && t.s === "(") { const v = comma(); if (!isP(")")) fail("missing ')' in expression", t); p++; return v; }
      if (t.k === "p" && t.s === "!") return prim() === 0n ? 1n : 0n;
      if (t.k === "p" && t.s === "-") return -prim();
      if (t.k === "p" && t.s === "+") return prim();
      if (t.k === "p" && t.s === "~") return ~prim();
      fail("token \"" + t.s + "\" is not valid in preprocessor expressions", t);
    }
    const levels = [["*", "/", "%"], ["+", "-"], ["<<", ">>"], ["<", ">", "<=", ">="], ["==", "!="], ["&"], ["^"], ["|"], ["&&"], ["||"]];
    function bin(lv) {
      if (lv < 0) return prim();
      let l = bin(lv - 1);
      while (ex[p] && ex[p].k === "p" && levels[lv].indexOf(ex[p].s) >= 0) {
        const op = ex[p].s; p++;
        const r = bin(lv - 1);
        switch (op) {
          case "*": l = l * r; break;
          case "/": if (r === 0n) fail("division by zero in #if"); l = l / r; break;
          case "%": if (r === 0n) fail("division by zero in #if"); l = l % r; break;
          case "+": l = l + r; break; case "-": l = l - r; break;
          case "<<": l = l << r; break; case ">>": l = l >> r; break;
          case "<": l = l < r ? 1n : 0n; break; case ">": l = l > r ? 1n : 0n; break;
          case "<=": l = l <= r ? 1n : 0n; break; case ">=": l = l >= r ? 1n : 0n; break;
          case "==": l = l === r ? 1n : 0n; break; case "!=": l = l !== r ? 1n : 0n; break;
          case "&": l = l & r; break; case "^": l = l ^ r; break; case "|": l = l | r; break;
          case "&&": l = (l !== 0n && r !== 0n) ? 1n : 0n; break;
          case "||": l = (l !== 0n || r !== 0n) ? 1n : 0n; break;
        }
      }
      return l;
    }
    function cond() {
      const c = bin(levels.length - 1);
      if (isP("?")) { p++; const a = comma(); if (!isP(":")) fail("'?' without following ':'"); p++; const b = cond(); return c !== 0n ? a : b; }
      return c;
    }
    function comma() { let v = cond(); while (isP(",")) { p++; v = cond(); } return v; }
    try {
      if (!ex.length) { diag.error(dirTok.file, dirTok.line, dirTok.col, "#if with no expression"); return false; }
      const v = comma();
      if (p < ex.length) fail("missing binary operator before token \"" + ex[p].s + "\"", ex[p]);
      return v !== 0n;
    } catch (e) { if (e.message === "ppfail") return false; throw e; }
  }

  function dirOf(f) { const i = f.lastIndexOf("/"); return i < 0 ? "" : f.slice(0, i + 1); }

  function processFile(file, text) {
    if (depth > 60) { diag.fatal(file, 1, 1, "#include nested depth 60 exceeds maximum of 200"); return; }
    depth++;
    diag.sources[file] = text;
    const toks = lexPP(text, file);
    const s = { pend: [], toks, ti: 0, dir: true };
    const cstack = [];
    let active = true;
    const nl = () => { };
    while (true) {
      if (diag.fatalHit) break;
      if (!s.pend.length && s.ti >= toks.length) break;
      if (!s.pend.length && toks[s.ti].bol && toks[s.ti].s === "#" && toks[s.ti].k === "p") {
        const hash = toks[s.ti];
        let j = s.ti + 1;
        while (j < toks.length && !toks[j].bol) j++;
        const line = toks.slice(s.ti + 1, j);
        s.ti = j;
        const dt = line[0];
        if (!dt) continue;
        const dn = dt.k === "id" ? dt.s : dt.s;
        const rest = line.slice(1);
        if (dn === "if" || dn === "ifdef" || dn === "ifndef") {
          if (!active) { cstack.push({ parent: false, taken: true, active: false, tok: hash }); continue; }
          let v;
          if (dn === "if") v = evalCond(rest, dt);
          else { if (!rest[0] || rest[0].k !== "id") { diag.error(dt.file, dt.line, dt.col, "no macro name given in #" + dn + " directive"); v = false; } else v = macros.has(rest[0].s) === (dn === "ifdef"); }
          cstack.push({ parent: true, taken: v, active: v, tok: hash, seenElse: false });
          active = v;
        } else if (dn === "elif") {
          const c = cstack[cstack.length - 1];
          if (!c) { diag.error(dt.file, dt.line, dt.col, "#elif without #if"); continue; }
          if (!c.parent) continue;
          if (c.taken) { c.active = false; active = false; }
          else { const v = evalCond(rest, dt); c.active = v; c.taken = v; active = v; }
        } else if (dn === "else") {
          const c = cstack[cstack.length - 1];
          if (!c) { diag.error(dt.file, dt.line, dt.col, "#else without #if"); continue; }
          if (!c.parent) continue;
          if (c.seenElse) diag.error(dt.file, dt.line, dt.col, "#else after #else");
          c.seenElse = true;
          c.active = !c.taken; c.taken = true; active = c.active;
        } else if (dn === "endif") {
          const c = cstack.pop();
          if (!c) { diag.error(dt.file, dt.line, dt.col, "#endif without #if"); continue; }
          active = cstack.every(x => x.active);
        } else if (!active) { continue; }
        else if (dn === "define") directiveDefine(rest, dt);
        else if (dn === "undef") { if (rest[0]) macros.delete(rest[0].s); }
        else if (dn === "include" || dn === "include_next") {
          let name = null, angle = false, pos = rest[0];
          if (rest[0] && rest[0].k === "str") name = rest[0].s.slice(1, -1);
          else if (rest[0] && rest[0].s === "<") { angle = true; let k = 1, nm = ""; while (rest[k] && rest[k].s !== ">") { nm += rest[k].s; k++; } name = nm; }
          else { const ex = expandList(rest); if (ex[0] && ex[0].k === "str") { name = ex[0].s.slice(1, -1); pos = ex[0]; } else { diag.error(dt.file, dt.line, dt.col, "#include expects \"FILENAME\" or <FILENAME>"); continue; } }
          if (!pos) { diag.error(dt.file, dt.line, dt.col, "#include expects \"FILENAME\" or <FILENAME>"); continue; }
          let content = null, path = null;
          if (!angle) {
            const cands = [dirOf(file) + name, name];
            for (const cnd of cands) { const r = readFile(cnd); if (r !== null && r !== undefined) { content = r; path = cnd; break; } }
          }
          if (content !== null) {
            if (onceFiles.has(path)) continue;
            processFile(path, content);
          } else if (STD_HEADERS.indexOf(name) >= 0) {
            if (UNSUPPORTED_HEADERS[name]) { diag.error(pos.file, pos.line, pos.col, "<" + name + ">: this simulator does not support " + UNSUPPORTED_HEADERS[name]); }
            included.add(name);
            if (name === "stdbool.h" || name === "stdint.h") included.add(name);
          } else {
            diag.fatal(pos.file, pos.line, pos.col, name + ": No such file or directory");
          }
        } else if (dn === "pragma") { if (rest[0] && rest[0].s === "once") onceFiles.add(file); }
        else if (dn === "error") diag.error(dt.file, dt.line, dt.col, "#error " + rest.map((t, i) => (i && t.sp ? " " : "") + t.s).join(""));
        else if (dn === "warning") diag.warn(dt.file, dt.line, dt.col, "#warning " + rest.map((t, i) => (i && t.sp ? " " : "") + t.s).join(""));
        else if (dn === "line" || dn === "ident") { }
        else if (dt.k === "num") { }
        else diag.error(dt.file, dt.line, dt.col, "invalid preprocessing directive #" + dn);
        continue;
      }
      const t = nxt(s);
      if (!t) break;
      if (!active) continue;
      if (t.bad) { diag.error(t.file, t.line, t.col, t.bad); continue; }
      expandTok(t, s, out);
    }
    if (cstack.length) { const c = cstack[cstack.length - 1]; diag.error(c.tok.file, c.tok.line, c.tok.col, "unterminated conditional directive"); }
    depth--;
  }

  PREDEF.forEach(d => defineText(d));
  (opts.flags || []).forEach(f => {
    let m;
    if ((m = /^-D([A-Za-z_]\w*)(\(.*?\))?(?:=(.*))?$/.exec(f))) defineText(m[1] + (m[2] || "") + " " + (m[3] !== undefined ? m[3] : "1"));
    else if ((m = /^-U(\w+)$/.exec(f))) macros.delete(m[1]);
  });
  macros.forEach(m => { m.builtin = true; });

  return { macros, out, processFile };
}

function parseCharLit(s) {
  const body = s.slice(1, -1);
  const bytes = [];
  const e = unescape(body, bytes, "'");
  let v = 0;
  if (bytes.length === 1) v = (bytes[0] << 24) >> 24;
  else for (const b of bytes) v = ((v << 8) | b) | 0;
  return { value: v, multi: bytes.length > 1, empty: bytes.length === 0, err: e };
}

function unescape(body, outBytes, quote) {
  let err = null;
  for (let i = 0; i < body.length; i++) {
    const c = body[i];
    if (c !== "\\") {
      const cp = body.codePointAt(i);
      if (cp > 0xffff) i++;
      if (cp < 128) outBytes.push(cp); else utf8bytes(String.fromCodePoint(cp)).forEach(b => outBytes.push(b));
      continue;
    }
    i++;
    const d = body[i];
    switch (d) {
      case "n": outBytes.push(10); break; case "t": outBytes.push(9); break; case "r": outBytes.push(13); break;
      case "a": outBytes.push(7); break; case "b": outBytes.push(8); break; case "f": outBytes.push(12); break; case "v": outBytes.push(11); break;
      case "e": outBytes.push(27); break;
      case "\\": outBytes.push(92); break; case "'": outBytes.push(39); break; case '"': outBytes.push(34); break; case "?": outBytes.push(63); break;
      case "x": { let h = ""; while (/[0-9a-fA-F]/.test(body[i + 1] || "")) h += body[++i]; if (!h) err = "\\x used with no following hex digits"; outBytes.push(parseInt(h || "0", 16) & 255); break; }
      case "u": case "U": { const n = d === "u" ? 4 : 8; const h = body.substr(i + 1, n); i += n; utf8bytes(String.fromCodePoint(parseInt(h, 16) || 0)).forEach(b => outBytes.push(b)); break; }
      default:
        if (d >= "0" && d <= "7") { let o = d; while (o.length < 3 && /[0-7]/.test(body[i + 1] || "")) o += body[++i]; outBytes.push(parseInt(o, 8) & 255); }
        else { err = "unknown escape sequence: '\\" + d + "'"; outBytes.push(d ? d.charCodeAt(0) : 92); }
    }
  }
  return err;
}

const KEYWORDS = new Set(["auto", "break", "case", "char", "const", "continue", "default", "do", "double", "else", "enum", "extern", "float", "for", "goto", "if", "inline", "int", "long", "register", "restrict", "return", "short", "signed", "sizeof", "static", "struct", "switch", "typedef", "union", "unsigned", "void", "volatile", "while", "_Bool", "_Alignof", "_Alignas", "_Atomic", "_Noreturn", "_Static_assert", "_Thread_local", "_Complex", "__attribute__", "__extension__", "__inline", "__inline__", "__restrict", "__restrict__", "__const", "__volatile__", "asm", "__asm__", "__asm", "_Generic", "__typeof__", "typeof", "__signed__", "__thread"]);

function lexC(pp, diag) {
  const out = [];
  for (let i = 0; i < pp.length; i++) {
    const t = pp[i];
    const base = { line: t.line, col: t.col, file: t.file, len: t.s.length };
    if (t.k === "id") { out.push(Object.assign({ k: KEYWORDS.has(t.s) ? "kw" : "id", v: t.s }, base)); continue; }
    if (t.k === "p") { out.push(Object.assign({ k: "p", v: t.s }, base)); continue; }
    if (t.k === "str") {
      const bytes = [];
      let last = t;
      let j = i;
      while (j < pp.length && pp[j].k === "str") {
        if (pp[j].bad) diag.error(pp[j].file, pp[j].line, pp[j].col, pp[j].bad);
        const err = unescape(pp[j].s.slice(1, -1), bytes, '"');
        if (err) diag.warn(pp[j].file, pp[j].line, pp[j].col, err);
        last = pp[j]; j++;
      }
      out.push(Object.assign({ k: "str", v: bytes }, base));
      i = j - 1;
      continue;
    }
    if (t.k === "chr") {
      if (t.bad) { diag.error(t.file, t.line, t.col, t.bad); continue; }
      const c = parseCharLit(t.s);
      if (c.empty) diag.error(t.file, t.line, t.col, "empty character constant");
      else if (c.multi) diag.warn(t.file, t.line, t.col, "multi-character character constant");
      out.push(Object.assign({ k: "num", v: BigInt(c.value), ty: "int", isChar: true }, base));
      continue;
    }
    if (t.k === "num") {
      const r = parseNumber(t.s);
      if (r.err) { diag.error(t.file, t.line, t.col, r.err); out.push(Object.assign({ k: "num", v: 0n, ty: "int" }, base)); continue; }
      out.push(Object.assign({ k: "num", v: r.v, ty: r.ty }, base));
    }
  }
  return out;
}

function parseNumber(s) {
  let m;
  if ((m = /^(0[xX][0-9a-fA-F]+|0[bB][01]+|0[0-7]*|[1-9][0-9]*)([uUlL]*)$/.exec(s))) {
    const digits = m[1], suf = m[2].toLowerCase();
    if (!/^(u?l{0,2}|l{1,2}u)$/.test(suf)) return { err: "invalid suffix \"" + m[2] + "\" on integer constant" };
    const dec = /^[1-9]/.test(digits) || digits === "0";
    let v;
    if (/^0[bB]/.test(digits)) v = BigInt(digits);
    else if (/^0[xX]/.test(digits)) v = BigInt(digits);
    else if (digits.length > 1 && digits[0] === "0") v = BigInt("0o" + digits.slice(1));
    else v = BigInt(digits);
    const u = suf.indexOf("u") >= 0, l = (suf.match(/l/g) || []).length;
    let ty;
    if (!u && !l) ty = v <= 2147483647n ? "int" : (dec ? (v <= 9223372036854775807n ? "long" : "ulong") : (v <= 4294967295n ? "uint" : v <= 9223372036854775807n ? "long" : "ulong"));
    else if (u && !l) ty = v <= 4294967295n ? "uint" : "ulong";
    else if (!u) ty = v <= 9223372036854775807n ? "long" : "ulong";
    else ty = "ulong";
    if (l === 2) ty = ty === "ulong" ? "ullong" : "llong";
    if (v >= TWO64) return { err: "integer constant is too large for its type" };
    return { v, ty };
  }
  if ((m = /^((?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?|0[xX](?:[0-9a-fA-F]+\.?[0-9a-fA-F]*|\.[0-9a-fA-F]+)[pP][+-]?\d+)([fFlL]?)$/.exec(s))) {
    let v;
    if (/^0[xX]/.test(m[1])) {
      const mm = /^0[xX]([0-9a-fA-F]*)\.?([0-9a-fA-F]*)[pP]([+-]?\d+)$/.exec(m[1]);
      v = (parseInt((mm[1] || "0") + mm[2], 16)) * Math.pow(2, parseInt(mm[3], 10) - 4 * mm[2].length);
    } else v = parseFloat(m[1]);
    const suf = m[2].toLowerCase();
    return { v, ty: suf === "f" ? "float" : suf === "l" ? "ldouble" : "double" };
  }
  if (/^\d+[eE][+-]?\d+$/.test(s)) return { v: parseFloat(s), ty: "double" };
  return { err: "invalid suffix \"" + s.replace(/^[0-9.]+/, "") + "\" on integer constant" };
}


const mkInt = (size, signed, name) => ({ k: "int", size, signed, name });
const TY = {
  void: { k: "void", name: "void" },
  char: mkInt(1, true, "char"), schar: mkInt(1, true, "signed char"), uchar: mkInt(1, false, "unsigned char"),
  short: mkInt(2, true, "short int"), ushort: mkInt(2, false, "short unsigned int"),
  int: mkInt(4, true, "int"), uint: mkInt(4, false, "unsigned int"),
  long: mkInt(8, true, "long int"), ulong: mkInt(8, false, "long unsigned int"),
  llong: mkInt(8, true, "long long int"), ullong: mkInt(8, false, "long long unsigned int"),
  bool: { k: "int", size: 1, signed: false, bool: true, name: "_Bool" },
  float: { k: "float", size: 4, name: "float" }, double: { k: "float", size: 8, name: "double" }, ldouble: { k: "float", size: 16, name: "long double" },
};
const ptrTo = t => ({ k: "ptr", to: t });
const arrOf = (t, n) => ({ k: "arr", of: t, n });
const withQ = (t, q) => Object.assign({}, t, q);
const unq = t => (t.c || t.v || t.at) ? (() => { const r = Object.assign({}, t); delete r.c; delete r.v; delete r.at; return r; })() : t;
const isInt = t => t.k === "int";
const isFlt = t => t.k === "float";
const isArith = t => t.k === "int" || t.k === "float";
const isPtr = t => t.k === "ptr";
const isScalar = t => t.k === "int" || t.k === "float" || t.k === "ptr";
const isAgg = t => t.k === "struct" || t.k === "arr";
const isStructT = t => t.k === "struct";

function szof(t) {
  switch (t.k) {
    case "int": case "float": return t.size;
    case "ptr": return 8;
    case "arr": return (t.n || 0) * szof(t.of);
    case "struct": return t.def.size;
    default: return 1;
  }
}
function algn(t) {
  switch (t.k) {
    case "int": case "float": return t.size;
    case "ptr": return 8;
    case "arr": return algn(t.of);
    case "struct": return t.def.align;
    default: return 1;
  }
}
function typeName(t, inner) {
  inner = inner || "";
  const q = (t.c ? "const " : "") + (t.v ? "volatile " : "");
  switch (t.k) {
    case "ptr": {
      const qq = t.c ? " const" : "";
      const to = t.to;
      if (to.k === "func" || to.k === "arr") return typeName(to, "(*" + qq.trim() + inner + ")");
      return typeName(to, "*" + (qq ? qq.trim() + " " : "") + inner);
    }
    case "arr": return typeName(t.of, inner + "[" + (t.n === null || t.n === undefined ? "" : t.n) + "]");
    case "func": return typeName(t.ret, inner + "(" + (t.noproto ? "" : t.params.length || t.variadic ? t.params.map(p => typeName(p)).concat(t.variadic ? ["..."] : []).join(", ") : "void") + ")");
    default: {
      let base;
      if (t.k === "struct") base = (t.def.union ? "union " : "struct ") + (t.def.tag || "<anonymous>");
      else base = t.name || t.k;
      const s = q + base;
      return inner ? (inner[0] === "*" || inner[0] === "(" ? s + " " + inner : s + " " + inner) : s;
    }
  }
}
function compat(a, b) {
  if (a === b) return true;
  if (a.k !== b.k) return false;
  switch (a.k) {
    case "int": return a.size === b.size && a.signed === b.signed;
    case "float": return a.size === b.size;
    case "void": return true;
    case "ptr": return compat(a.to, b.to);
    case "arr": return compat(a.of, b.of) && (a.n === null || b.n === null || a.n === b.n);
    case "struct": return a.def === b.def;
    case "func": return compat(a.ret, b.ret) && (a.noproto || b.noproto || (a.params.length === b.params.length && a.params.every((p, i) => compat(unq(p), unq(b.params[i])))));
  }
  return false;
}
function sameIntRep(a, b) { return a.k === b.k && (a.k === "int" ? (a.size === b.size && a.signed === b.signed && !!a.bool === !!b.bool) : a.k === "float" ? a.size === b.size : a.k === "ptr"); }
function intType(size, signed) { return size === 8 ? (signed ? TY.long : TY.ulong) : size === 4 ? (signed ? TY.int : TY.uint) : size === 2 ? (signed ? TY.short : TY.ushort) : (signed ? TY.schar : TY.uchar); }
function promote(t) {
  if (t.k === "int" && (t.size < 4 || t.bool)) return TY.int;
  return unq(t);
}
function arithConv(a, b) {
  if (a.k === "float" || b.k === "float") {
    if ((a.k === "float" && a.size === 16) || (b.k === "float" && b.size === 16)) return TY.ldouble;
    if ((a.k === "float" && a.size === 8) || (b.k === "float" && b.size === 8)) return TY.double;
    return TY.float;
  }
  a = promote(a); b = promote(b);
  if (a.size === b.size && a.signed === b.signed) return a;
  if (a.size === b.size) return intType(a.size, false);
  const big = a.size > b.size ? a : b;
  return intType(big.size, big.signed);
}
function wrapInt(v, t) {
  if (t.bool) return v == 0 ? 0 : 1;
  const bits = t.size * 8;
  if (typeof v === "number" && bits <= 32 && v >= -2147483648 && v <= 4294967295) {
    if (bits === 32) return t.signed ? v | 0 : v >>> 0;
  }
  const b = big(v);
  return norm(t.signed ? BigInt.asIntN(bits, b) : BigInt.asUintN(bits, b));
}
function cls(t) {
  if (t.k === "float") return t.size === 4 ? "F" : "D";
  if (t.k === "ptr" || t.k === "arr" || t.k === "func") return "Q";
  if (t.size === 8) return t.signed ? "L" : "Q";
  return t.signed && !t.bool ? "I" : (t.size === 4 ? "U" : "I");
}
function tcode(t) {
  if (t.k === "float") return t.size === 4 ? 8 : 9;
  if (t.k === "ptr") return 7;
  if (t.k !== "int") return 7;
  switch (t.size) {
    case 1: return t.signed ? 0 : 1;
    case 2: return t.signed ? 2 : 3;
    case 4: return t.signed ? 4 : 5;
    default: return t.signed ? 6 : 7;
  }
}
function findField(def, name) {
  for (const f of def.fields) {
    if (f.name === name) return f;
    if (f.anon && f.type.k === "struct") { const r = findField(f.type.def, name); if (r) return { name, type: r.type, off: f.off + r.off }; }
  }
  return null;
}
function layoutStruct(def, members) {
  let off = 0, align = 1, size = 0;
  const fields = [];
  for (const m of members) {
    const a = algn(m.type), s = szof(m.type);
    align = Math.max(align, a);
    if (def.union) { fields.push({ name: m.name, type: m.type, off: 0, anon: m.anon }); size = Math.max(size, s); }
    else { off = Math.ceil(off / a) * a; fields.push({ name: m.name, type: m.type, off, anon: m.anon }); off += s; }
  }
  if (!def.union) size = off;
  def.size = Math.ceil(size / align) * align;
  def.align = align;
  def.fields = fields;
  def.complete = true;
}
function flattenAnon(fields) {
  const out = [];
  for (const f of fields) {
    if (f.anon && f.type.k === "struct") for (const g of f.type.def.fields) out.push({ name: g.name, type: g.type, off: f.off + g.off, anon: g.anon });
    else out.push(f);
  }
  return out;
}


class PErr extends Error {}

const ATOMIC_NAMES = (() => {
  const m = {};
  const ops = ["add", "sub", "or", "and", "xor"];
  for (const o of ops) {
    m["__sync_fetch_and_" + o] = { name: "fetch_" + o, n: 2 };
    m["__sync_" + o + "_and_fetch"] = { name: o + "_fetch", n: 2 };
    m["__atomic_fetch_" + o] = { name: "fetch_" + o, n: 2 };
    m["__atomic_" + o + "_fetch"] = { name: o + "_fetch", n: 2 };
    m["atomic_fetch_" + o] = { name: "fetch_" + o, n: 2 };
    m["atomic_fetch_" + o + "_explicit"] = { name: "fetch_" + o, n: 2 };
  }
  m.__sync_val_compare_and_swap = { name: "cas_val", n: 3 };
  m.__sync_bool_compare_and_swap = { name: "cas_bool", n: 3 };
  m.__sync_lock_test_and_set = { name: "exchange", n: 2 };
  m.__sync_lock_release = { name: "release", n: 1 };
  m.__sync_synchronize = { name: "nop", n: 0 };
  m.__atomic_load_n = { name: "load", n: 1 }; m.atomic_load = { name: "load", n: 1 }; m.atomic_load_explicit = { name: "load", n: 1 };
  m.__atomic_store_n = { name: "store", n: 2 }; m.atomic_store = { name: "store", n: 2 }; m.atomic_store_explicit = { name: "store", n: 2 }; m.atomic_init = { name: "init", n: 2 };
  m.__atomic_exchange_n = { name: "exchange", n: 2 }; m.atomic_exchange = { name: "exchange", n: 2 }; m.atomic_exchange_explicit = { name: "exchange", n: 2 };
  m.__atomic_compare_exchange_n = { name: "cas_expected", n: 3 };
  m.atomic_compare_exchange_strong = { name: "cas_expected", n: 3 }; m.atomic_compare_exchange_weak = { name: "cas_expected", n: 3 };
  m.atomic_compare_exchange_strong_explicit = { name: "cas_expected", n: 3 }; m.atomic_compare_exchange_weak_explicit = { name: "cas_expected", n: 3 };
  m.atomic_thread_fence = { name: "nop", n: 0 }; m.__atomic_thread_fence = { name: "nop", n: 0 };
  return m;
})();
const TYPE_KW = new Set(["void", "char", "short", "int", "long", "float", "double", "signed", "unsigned", "_Bool", "struct", "union", "enum", "const", "volatile", "static", "extern", "typedef", "register", "auto", "inline", "_Atomic", "__attribute__", "__extension__", "restrict", "__restrict", "__restrict__", "_Noreturn", "__inline", "__inline__", "__const", "__volatile__", "__signed__", "_Thread_local", "__thread", "typeof", "__typeof__"]);
const STORAGE_KW = new Set(["static", "extern", "typedef", "register", "auto"]);
const BINPREC = { "||": 1, "&&": 2, "|": 3, "^": 4, "&": 5, "==": 6, "!=": 6, "<": 7, ">": 7, "<=": 7, ">=": 7, "<<": 8, ">>": 8, "+": 9, "-": 9, "*": 10, "/": 10, "%": 10 };
const ASSIGN_OPS = { "=": "", "+=": "+", "-=": "-", "*=": "*", "/=": "/", "%=": "%", "<<=": "<<", ">>=": ">>", "&=": "&", "|=": "|", "^=": "^" };
const OPNAME = { "+": "add", "-": "sub", "*": "mul", "/": "div", "%": "mod", "<<": "shl", ">>": "shr", "&": "and", "|": "or", "^": "xor", "<": "lt", "<=": "le", ">": "gt", ">=": "ge", "==": "eq", "!=": "ne" };

function foldBin(op, a, b, ty, opType) {
  if (opType.k === "float") {
    let r;
    switch (op) {
      case "add": r = a + b; break; case "sub": r = a - b; break; case "mul": r = a * b; break; case "div": r = a / b; break;
      case "lt": return a < b ? 1 : 0; case "le": return a <= b ? 1 : 0; case "gt": return a > b ? 1 : 0; case "ge": return a >= b ? 1 : 0; case "eq": return a === b ? 1 : 0; case "ne": return a !== b ? 1 : 0;
      default: return null;
    }
    return opType.size === 4 ? Math.fround(r) : r;
  }
  const x = big(a), y = big(b);
  let r;
  switch (op) {
    case "add": r = x + y; break; case "sub": r = x - y; break; case "mul": r = x * y; break;
    case "div": if (y === 0n) return null; r = x / y; break;
    case "mod": if (y === 0n) return null; r = x % y; break;
    case "shl": r = x << (y & BigInt(opType.size * 8 - 1)); break;
    case "shr": r = x >> (y & BigInt(opType.size * 8 - 1)); break;
    case "and": r = x & y; break; case "or": r = x | y; break; case "xor": r = x ^ y; break;
    case "lt": return x < y ? 1 : 0; case "le": return x <= y ? 1 : 0; case "gt": return x > y ? 1 : 0; case "ge": return x >= y ? 1 : 0; case "eq": return x === y ? 1 : 0; case "ne": return x !== y ? 1 : 0;
    default: return null;
  }
  return wrapInt(norm(r), opType);
}

function parseUnit(toks, ctx, scopeInit) {
  const diag = ctx.diag;
  let p = 0;
  const eofTok = toks.length ? { k: "eof", v: "", line: toks[toks.length - 1].line, col: toks[toks.length - 1].col + toks[toks.length - 1].len, file: toks[toks.length - 1].file, len: 0 } : { k: "eof", v: "", line: 1, col: 1, file: ctx.curFile, len: 0 };
  toks.push(eofTok);
  const tk = () => toks[p];
  const isP = v => toks[p].k === "p" && toks[p].v === v;
  const isK = v => toks[p].k === "kw" && toks[p].v === v;
  const peekP = (n, v) => toks[p + n] && toks[p + n].k === "p" && toks[p + n].v === v;
  const W = f => diag.has(f) || (f === "-Wall" && diag.has("-Wextra"));
  const err = (t, msg) => diag.error(t.file, t.line, t.col, msg);
  const warn = (t, msg) => diag.warn(t.file, t.line, t.col, msg);
  const tokDesc = t => t.k === "eof" ? null : t.k === "p" ? "'" + t.v + "' token" : t.k === "num" ? "numeric constant" : t.k === "str" ? "string constant" : "'" + t.v + "'";
  const scopes = [{ syms: new Map(), tags: new Map() }];
  if (scopeInit) scopes[0] = scopeInit;
  let fn = null;
  let switchStack = [];
  let loopDepth = 0;
  let nextTmp = 0;

  function syntaxErr(msg, t) { err(t || tk(), msg); throw new PErr(msg); }
  function expectedErr(what, atPrev) {
    const t = tk();
    const d = tokDesc(t);
    let loc = t;
    if (atPrev && p > 0) { const q = toks[p - 1]; loc = { file: q.file, line: q.line, col: q.col + (q.len || 1) }; }
    if (!d) { err(t, "expected " + what + " at end of input"); } else err(loc, "expected " + what + " before " + d);
    throw new PErr("expected");
  }
  function expectP(v) {
    if (isP(v)) return toks[p++];
    expectedErr("'" + v + "'", v === ";" || v === ")" && false);
  }
  const accept = v => { if (isP(v)) { p++; return true; } return false; };

  function sync() {
    let depth = 0;
    while (tk().k !== "eof") {
      const t = tk();
      if (t.k === "p") {
        if (t.v === "{" || t.v === "(" || t.v === "[") depth++;
        else if (t.v === "}" || t.v === ")" || t.v === "]") { if (depth === 0 && t.v === "}") return; depth = Math.max(0, depth - 1); }
        else if (t.v === ";" && depth === 0) { p++; return; }
      }
      p++;
    }
  }

  function lookupIn(name) {
    for (let i = scopes.length - 1; i >= 0; i--) { const s = scopes[i].syms.get(name); if (s) return s; }
    return null;
  }
  function libcVisible(s) { if (ctx.internal || !s.hdrs) return true; for (const h of s.hdrs) if (ctx.included.has(h)) return true; return false; }
  function lookup(name) {
    const s = lookupIn(name);
    if (s) return s;
    if (ctx.libc && ctx.libc.syms.has(name)) { const l = ctx.libc.syms.get(name); return l; }
    return null;
  }
  function lookupTag(name) {
    for (let i = scopes.length - 1; i >= 0; i--) { const s = scopes[i].tags.get(name); if (s) return s; }
    if (ctx.libc && ctx.libc.tags.has(name)) return ctx.libc.tags.get(name);
    return null;
  }
  function isTypedefName(t) {
    if (t.k !== "id") return false;
    const s = lookup(t.v);
    if (!s || s.kind !== "typedef") return false;
    if (s.hdrs && !libcVisible(s)) return false;
    return true;
  }
  function known(name) { const s = lookup(name); return !!s && (!s.hdrs || libcVisible(s)); }
  function isTypeStart(t) { return (t.k === "kw" && TYPE_KW.has(t.v)) || isTypedefName(t); }

  function pushScope() { scopes.push({ syms: new Map(), tags: new Map(), vars: [] }); }
  function popScope() {
    const s = scopes.pop();
    if (s.vars && W("-Wall")) for (const v of s.vars) {
      if (v.sc === "auto" && v.kind === "var" && !v.refs && !v.noWarn && !v.internal) warn(v.tok, "unused variable '" + v.name + "' [-Wunused-variable]");
      else if (v.sc === "auto" && v.kind === "var" && v.writes && v.refs === v.writes && !v.noWarn && !v.internal) warn(v.tok, "variable '" + v.name + "' set but not used [-Wunused-but-set-variable]");
    }
    return s;
  }

  function parseAttr() {
    while (isK("__attribute__")) {
      p++;
      if (!isP("(")) break;
      let d = 0;
      do { if (isP("(")) d++; else if (isP(")")) d--; p++; } while (d > 0 && tk().k !== "eof");
    }
  }

  function parseDeclSpecs() {
    const spec = { type: null, sc: null, inline: false, c: false, v: false, at: false, had: false, tok: tk() };
    let cnt = { void: 0, char: 0, short: 0, int: 0, long: 0, float: 0, double: 0, signed: 0, unsigned: 0, bool: 0 };
    let nspec = 0, named = null;
    for (;;) {
      const t = tk();
      if (t.k === "kw") {
        const v = t.v;
        if (STORAGE_KW.has(v)) { if (spec.sc && spec.sc !== v) err(t, "multiple storage classes in declaration specifiers"); spec.sc = v; p++; spec.had = true; continue; }
        if (v === "const" || v === "__const") { spec.c = true; p++; continue; }
        if (v === "volatile" || v === "__volatile__") { spec.v = true; p++; continue; }
        if (v === "restrict" || v === "__restrict" || v === "__restrict__" || v === "__extension__" || v === "_Noreturn") { p++; continue; }
        if (v === "inline" || v === "__inline" || v === "__inline__") { spec.inline = true; p++; spec.had = true; continue; }
        if (v === "_Atomic") { p++; if (isP("(")) { p++; const ty = parseTypeName(); expectP(")"); named = ty; nspec++; } else spec.at = true; continue; }
        if (v === "__attribute__") { parseAttr(); continue; }
        if (v === "_Thread_local" || v === "__thread") { err(t, "thread-local storage is not supported by this simulator"); p++; continue; }
        if (v === "typeof" || v === "__typeof__") {
          p++; expectP("(");
          if (isTypeStart(tk())) named = parseTypeName(); else { const e = parseExpr(); named = e.type; }
          expectP(")"); nspec++; continue;
        }
        if (v === "void" || v === "char" || v === "short" || v === "int" || v === "long" || v === "float" || v === "double" || v === "signed" || v === "unsigned" || v === "__signed__") {
          cnt[v === "__signed__" ? "signed" : v]++; nspec++; p++; spec.had = true; continue;
        }
        if (v === "_Bool") { cnt.bool++; nspec++; p++; spec.had = true; continue; }
        if (v === "struct" || v === "union") { named = parseStructSpec(); nspec++; spec.had = true; continue; }
        if (v === "enum") { named = parseEnumSpec(); nspec++; spec.had = true; continue; }
        if (v === "_Complex") { err(t, "complex numbers are not supported by this simulator"); p++; continue; }
        break;
      }
      if (t.k === "id" && !named && nspec === 0 && isTypedefName(t)) { named = lookup(t.v).type; nspec++; p++; spec.had = true; spec.tdName = t.v; continue; }
      break;
    }
    let ty;
    if (named) ty = named;
    else if (nspec === 0) ty = null;
    else if (cnt.void) ty = TY.void;
    else if (cnt.bool) ty = TY.bool;
    else if (cnt.float) ty = TY.float;
    else if (cnt.double) ty = cnt.long ? TY.ldouble : TY.double;
    else if (cnt.char) ty = cnt.unsigned ? TY.uchar : cnt.signed ? TY.schar : TY.char;
    else if (cnt.short) ty = cnt.unsigned ? TY.ushort : TY.short;
    else if (cnt.long >= 2) ty = cnt.unsigned ? TY.ullong : TY.llong;
    else if (cnt.long === 1) ty = cnt.unsigned ? TY.ulong : TY.long;
    else ty = cnt.unsigned ? TY.uint : TY.int;
    if (ty && (spec.c || spec.v || spec.at)) ty = withQ(ty, Object.assign({}, spec.c ? { c: true } : {}, spec.v ? { v: true } : {}, spec.at ? { at: true } : {}));
    spec.type = ty;
    return spec;
  }

  function parseStructSpec() {
    const kw = toks[p++];
    const isUnion = kw.v === "union";
    parseAttr();
    let tag = null, tagTok = null;
    if (tk().k === "id") { tagTok = tk(); tag = tagTok.v; p++; }
    parseAttr();
    if (isP("{")) {
      p++;
      const cur = scopes[scopes.length - 1];
      let def = tag ? cur.tags.get(tag) : null;
      if (def && def.complete) { err(tagTok, "redefinition of '" + (isUnion ? "union " : "struct ") + tag + "'"); def = null; }
      if (!def || def.union !== isUnion) def = { tag, union: isUnion, fields: [], size: 0, align: 1, complete: false };
      if (tag) cur.tags.set(tag, def);
      const members = [];
      while (!isP("}") && tk().k !== "eof") {
        try {
          const spec = parseDeclSpecs();
          if (!spec.type) expectedErr("specifier-qualifier-list");
          if (isP(";")) {
            p++;
            if (spec.type.k === "struct" && !spec.type.def.tag) members.push({ name: null, type: spec.type, anon: true });
            continue;
          }
          for (;;) {
            const d = declarator(spec.type, false);
            if (isP(":")) { err(tk(), "bit-fields are not supported by this simulator"); p++; parseAssign(); }
            let ty = d.type;
            if (ty.k === "struct" && !ty.def.complete) err(d.tok || tk(), "field '" + d.name + "' has incomplete type");
            if (ty.k === "func") err(d.tok, "field '" + d.name + "' declared as a function");
            if (d.name && members.some(m => m.name === d.name)) err(d.tok, "duplicate member '" + d.name + "'");
            members.push({ name: d.name, type: ty });
            if (!accept(",")) break;
          }
          expectP(";");
        } catch (e) { if (!(e instanceof PErr)) throw e; sync(); if (isP(";")) p++; }
      }
      if (!isP("}")) expectedErr("'}'"); else p++;
      parseAttr();
      layoutStruct(def, members);
      return { k: "struct", def };
    }
    if (!tag) syntaxErr("expected identifier or '{' before " + (tokDesc(tk()) || "end of input"));
    let def = lookupTag(tag);
    if (def && (def.enum)) { err(tagTok, "'" + tag + "' defined as wrong kind of tag"); def = null; }
    if (!def) { def = { tag, union: isUnion, fields: [], size: 0, align: 1, complete: false }; scopes[scopes.length - 1].tags.set(tag, def); }
    return { k: "struct", def };
  }

  function parseEnumSpec() {
    p++;
    parseAttr();
    let tag = null, tagTok = null;
    if (tk().k === "id") { tagTok = tk(); tag = tagTok.v; p++; }
    const prevTag = tag ? lookupTag(tag) : null;
    const evals = prevTag && prevTag.enum && prevTag.vals ? prevTag.vals : [];
    const ty = Object.assign({}, TY.int, { name: "enum " + (tag || "<anonymous>"), enumTag: tag, enumVals: evals });
    if (isP("{")) {
      p++;
      let val = 0n;
      while (!isP("}") && tk().k !== "eof") {
        const nt = tk();
        if (nt.k !== "id") expectedErr("identifier");
        p++;
        if (accept("=")) { const e = parseCond(); const c = constVal(e, nt); val = big(c === null ? 0 : c); }
        const sym = { name: nt.v, kind: "enumc", type: TY.int, val: wrapInt(norm(val), TY.int), tok: nt };
        const cur = scopes[scopes.length - 1];
        if (cur.syms.has(nt.v) && !ctx.internal) err(nt, "redeclaration of enumerator '" + nt.v + "'");
        cur.syms.set(nt.v, sym);
        evals.push({ name: nt.v, val: Number(sym.val) });
        val += 1n;
        if (!accept(",")) break;
      }
      if (!isP("}")) expectedErr("'}'"); else p++;
      if (tag) scopes[scopes.length - 1].tags.set(tag, { enum: true, tag, vals: evals });
    }
    return ty;
  }

  function isGrouping() {
    const n = toks[p + 1];
    if (!n) return false;
    if (n.k === "p" && (n.v === "*" || n.v === "(" || n.v === "^")) return true;
    if (n.k === "kw" && n.v === "__attribute__") return true;
    if (n.k === "id" && !isTypedefName(n)) return true;
    return false;
  }

  function skipBalanced() {
    let d = 0;
    do { if (isP("(")) d++; else if (isP(")")) d--; p++; } while (d > 0 && tk().k !== "eof");
  }

  function parseParams() {
    const params = [], names = [], ptoks = [];
    let variadic = false, noproto = false;
    if (isP(")")) { p++; return { params, names, ptoks, variadic, noproto: true }; }
    if (isK("void") && peekP(1, ")")) { p += 2; return { params, names, ptoks, variadic, noproto }; }
    for (;;) {
      if (isP("...")) { p++; variadic = true; break; }
      const spec = parseDeclSpecs();
      if (!spec.type) expectedErr("declaration specifiers or '...'");
      const d = declarator(spec.type, true);
      let ty = d.type;
      if (ty.k === "arr") ty = ptrTo(ty.of);
      else if (ty.k === "func") ty = ptrTo(ty);
      params.push(ty); names.push(d.name); ptoks.push(d.tok);
      if (!accept(",")) break;
    }
    expectP(")");
    return { params, names, ptoks, variadic, noproto };
  }

  function declSuffixes(base) {
    if (isP("[")) {
      p++;
      let n = null;
      if (!isP("]")) {
        while (isK("static") || isK("const") || isK("restrict")) p++;
        const st = tk();
        const e = parseAssign();
        const c = constVal(e, st, true);
        if (c === undefined) { err(st, "variable length arrays are not supported by this simulator"); n = 1; }
        else { n = Number(c); if (n < 0) { err(st, "size of array is negative"); n = 0; } }
      }
      expectP("]");
      const rest = declSuffixes(base);
      if (rest.k === "func") err(tk(), "declaration of array of functions");
      return arrOf(rest, n);
    }
    if (isP("(")) {
      p++;
      const pr = parseParams();
      return { k: "func", ret: base, params: pr.params, variadic: pr.variadic, noproto: pr.noproto, pnames: pr.names, ptoks: pr.ptoks };
    }
    return base;
  }

  function declarator(base, abstractOk) {
    parseAttr();
    while (isP("*")) {
      p++;
      base = ptrTo(base);
      for (;;) {
        if (isK("const") || isK("__const")) { base = withQ(base, { c: true }); p++; }
        else if (isK("volatile")) { base = withQ(base, { v: true }); p++; }
        else if (isK("restrict") || isK("__restrict") || isK("__restrict__")) p++;
        else if (isK("_Atomic")) { base = withQ(base, { at: true }); p++; }
        else break;
      }
    }
    parseAttr();
    let name = null, tok = null, inner = null;
    if (isP("(") && isGrouping()) {
      const start = p + 1;
      skipBalanced();
      inner = { start, end: p - 1 };
    } else if (tk().k === "id") { tok = tk(); name = tok.v; p++; }
    else if (!abstractOk) expectedErr("identifier or '('");
    parseAttr();
    let ty = declSuffixes(base);
    if (isK("__attribute__")) parseAttr();
    if (inner) {
      const save = p;
      p = inner.start;
      const r = declarator(ty, abstractOk);
      if (p !== inner.end) { expectedErr("')'"); }
      p = save;
      return r;
    }
    return { name, tok, type: ty };
  }

  function parseTypeName() {
    const spec = parseDeclSpecs();
    if (!spec.type) expectedErr("type name");
    const d = declarator(spec.type, true);
    return d.type;
  }

  const mkLoc = t => ({ line: t.line, col: t.col, file: t.file });
  function num(v, type, t) { return { t: "num", v, type, line: t ? t.line : 0, col: t ? t.col : 0 }; }
  function constVal(n, t, quiet) {
    if (n.t === "num" && n.type.k !== "ptr") { return n.type.k === "float" ? Math.trunc(n.v) : n.v; }
    if (quiet) return undefined;
    err(t || n, "expression is not an integer constant expression");
    return null;
  }

  function rv(n) {
    const ty = n.type;
    if (n.t === "var" && n.sym.noInit && !n.sym.inited && isScalar(ty)) markInit(n);
    if (ty.k === "arr") return { t: "decay", e: n, type: ptrTo(ty.of), line: n.line, col: n.col };
    if (ty.k === "func") return { t: "decay", e: n, type: ptrTo(ty), line: n.line, col: n.col };
    return n;
  }
  function isNullConst(n) { return n.t === "num" && n.type.k === "int" && n.v == 0; }
  function cast(n, ty) {
    n = rv(n);
    const from = n.type;
    if (from.k === "struct" || ty.k === "struct" || ty.k === "void") return { t: "cast", e: n, type: ty, line: n.line, col: n.col };
    if (sameIntRep(from, ty) && from.k !== "ptr") return n.type === ty ? n : Object.assign({}, n, { type: ty });
    if (from.k === "ptr" && ty.k === "ptr") return Object.assign({}, n, { type: ty });
    if (n.t === "num" && n.type.k !== "ptr") {
      let v = n.v;
      if (ty.k === "float") { v = Number(v); if (ty.size === 4) v = Math.fround(v); return num(v, ty, n); }
      if (ty.k === "int" && !(n.type.k === "float" && !isFinite(n.v))) {
        if (n.type.k === "float") {
          if (isFinite(v)) {
            v = Math.trunc(v);
            if (ty.bool) return num(n.v !== 0 ? 1 : 0, ty, n);
            return num(wrapInt(v, ty), ty, n);
          }
        }
        return num(wrapInt(v, ty), ty, n);
      }
      if (ty.k === "ptr") return num(wrapInt(v, TY.ulong), ty, n);
    }
    return { t: "cast", e: n, type: ty, line: n.line, col: n.col };
  }
  function toBoolNode(n) { return n; }
  function tn(t) { return typeName(t); }

  function mkId(t) {
    const name = t.v;
    let s = lookup(name);
    if (s && s.hdrs && !libcVisible(s)) {
      if (s.kind === "typedef" || s.kind === "var") s = null;
      else if (s.kind === "func") {
        if (!ctx.implicitWarned.has(name)) { ctx.implicitWarned.add(name); warn(t, "implicit declaration of function '" + name + "' [-Wimplicit-function-declaration]"); }
      }
    }
    if (!s) {
      if (isP("(")) {
        warn(t, "implicit declaration of function '" + name + "' [-Wimplicit-function-declaration]");
        const ft = { k: "func", ret: TY.int, params: [], variadic: false, noproto: true, implicit: true };
        s = declareFunc(name, ft, false, t, true);
        s.implicit = true;
        scopes[0].syms.set(name, s);
        return { t: "var", sym: s, type: ft, line: t.line, col: t.col };
      }
      if (/^(va_list|va_start|va_end|va_arg|va_copy|setjmp|longjmp|jmp_buf|__builtin_va_list)$/.test(name)) { err(t, "'" + name + "' is not supported by this simulator (variadic user functions and setjmp/longjmp are unsupported)"); throw new PErr("unsupported"); }
      if (!fn || !fn.undecl.has(name)) {
        err(t, "'" + name + "' undeclared" + (fn ? " (first use in this function)" : " here (not in a function)"));
        if (fn) fn.undecl.add(name);
      }
      return { t: "num", v: 0, type: TY.int, line: t.line, col: t.col, bad: true };
    }
    if (s.kind === "enumc") return num(s.val, TY.int, t);
    if (s.kind === "typedef") { err(t, "expected expression before '" + name + "'"); throw new PErr("expr"); }
    s.refs = (s.refs || 0) + 1;
    return { t: "var", sym: s, type: s.type, line: t.line, col: t.col, tok: t };
  }

  function lvalueCheck(n, what, t) {
    if (n.t === "var" && n.sym.kind === "var" || n.t === "deref" || n.t === "str" || n.t === "clit" || n.t === "member") return true;
    err(t || n, "lvalue required as " + what);
    return false;
  }
  function constErr(n, what, t) {
    if (n.type.c) {
      const nm = n.t === "var" ? "variable '" + n.sym.name + "'" : n.t === "member" ? "member '" + (n.fname || "?") + "'" : "location";
      err(t || n, what + " of read-only " + nm);
      return true;
    }
    if (n.type.k === "struct" && n.type.def.fields.some(f => f.type.c)) { err(t || n, what + " of read-only location"); return true; }
    return false;
  }

  function parsePrimary() {
    const t = tk();
    if (t.k === "num") { p++; return litNode(t); }
    if (t.k === "str") {
      p++;
      const bytes = t.v;
      return { t: "str", bytes, addr: ctx.strAddr(bytes), type: arrOf(TY.char, bytes.length + 1), line: t.line, col: t.col };
    }
    if (t.k === "id") {
      p++;
      if (t.v === "__func__" || t.v === "__FUNCTION__" || t.v === "__PRETTY_FUNCTION__") {
        const bytes = utf8bytes(fn ? fn.name : "");
        return { t: "str", bytes, addr: ctx.strAddr(bytes), type: arrOf(TY.char, bytes.length + 1), line: t.line, col: t.col };
      }
      if (t.v === "__builtin_offsetof") {
        expectP("(");
        const ty = parseTypeName();
        expectP(",");
        let off = 0, cur = ty;
        for (let first = true; ; first = false) {
          if (!first && accept(".")) { }
          else if (!first && isP("[")) { p++; const e = parseAssign(); expectP("]"); off += Number(constVal(e, t)) * szof(cur.of); cur = cur.of; continue; }
          else if (!first) break;
          const mt = tk();
          if (mt.k !== "id") expectedErr("identifier");
          p++;
          if (cur.k !== "struct") { err(mt, "request for member '" + mt.v + "' in something not a structure or union"); break; }
          const f = findField(cur.def, mt.v);
          if (!f) { err(mt, "'" + tn(cur) + "' has no member named '" + mt.v + "'"); break; }
          off += f.off; cur = f.type;
        }
        expectP(")");
        return num(off, TY.ulong, t);
      }
      if (isP("(") && ATOMIC_NAMES[t.v]) return parseAtomicCall(t);
      if (/^__builtin_(types_compatible_p|choose_expr)$/.test(t.v)) { err(t, "'" + t.v + "' is not supported by this simulator"); throw new PErr("unsupported"); }
      return mkId(t);
    }
    if (t.k === "p" && t.v === "(") {
      p++;
      if (isP("{")) { err(tk(), "statement expressions are not supported by this simulator"); throw new PErr("unsupported"); }
      const e = parseExpr();
      expectP(")");
      e.paren = true;
      return e;
    }
    if (t.k === "kw" && t.v === "_Generic") { err(t, "_Generic is not supported by this simulator"); throw new PErr("unsupported"); }
    if (t.k === "kw" && (t.v === "asm" || t.v === "__asm__" || t.v === "__asm")) { err(t, "inline assembly is not supported by this simulator"); throw new PErr("unsupported"); }
    expectedErr("expression", false);
  }
  function parseAtomicCall(t) {
    const spec = ATOMIC_NAMES[t.v];
    expectP("(");
    const args = [];
    if (!isP(")")) { do { args.push(parseAssign()); } while (accept(",")); }
    expectP(")");
    if (spec.name === "nop") return num(0, TY.int, t);
    if (!args.length) { err(t, "too few arguments to function '" + t.v + "'"); return num(0, TY.int, t); }
    const pa = rv(args[0]);
    if (pa.type.k !== "ptr") { err(t, "operand type '" + tn(pa.type) + "' is incompatible with argument 1 of '" + t.v + "'"); return num(0, TY.int, t); }
    const to = unq(pa.type.to);
    const tc = to.k === "ptr" ? 7 : tcode(to);
    const used = [pa];
    const want = spec.n;
    for (let i = 1; i < want && i < args.length; i++) {
      const a = rv(args[i]);
      if ((spec.name === "cas_expected" && i === 1)) used.push(a);
      else used.push(cast(a, to.k === "ptr" ? TY.ulong : to));
    }
    let name = spec.name, type = to;
    if (name === "store" || name === "init") { name = "store"; type = TY.void; }
    if (name === "cas_bool" || name === "cas_expected") type = TY.int;
    if (name === "release") { name = "store"; used.push(num(0, to.k === "ptr" ? TY.ulong : to, t)); type = TY.void; }
    return { t: "atomic", name, tc, args: used, type, line: t.line, col: t.col };
  }
  function litNode(t) {
    if (t.ty === "float" || t.ty === "double" || t.ty === "ldouble") { const ty = TY[t.ty]; return num(ty.size === 4 ? Math.fround(t.v) : t.v, ty, t); }
    const ty = TY[t.ty];
    return num(norm(t.v), ty, t);
  }

  function callNode(f, args, t, argToks) {
    f = rv(f);
    let ft = f.type;
    if (ft.k === "ptr" && ft.to.k === "func") ft = ft.to;
    if (ft.k !== "func") { err(t, "called object is not a function or function pointer"); return num(0, TY.int, t); }
    const name = f.e && f.e.t === "var" ? f.e.sym.name : (f.t === "var" ? f.sym.name : null);
    const fname = name ? "'" + name + "'" : null;
    const np = ft.params.length;
    if (!ft.noproto) {
      if (args.length < np) err(t, "too few arguments to function" + (fname ? " " + fname : ""));
      else if (args.length > np && !ft.variadic) err(t, "too many arguments to function" + (fname ? " " + fname : ""));
    }
    const out = [];
    let sig = "";
    const origTypes = args.map(a => a.type);
    for (let i = 0; i < args.length; i++) {
      let a = args[i];
      if (i < np && !ft.noproto) { out.push(assignConv(a, unq(ft.params[i]), "passing argument " + (i + 1) + " of " + (fname || "function pointer"), argToks[i], true)); }
      else {
        a = rv(a);
        if (a.type.k === "void") err(argToks[i], "invalid use of void expression");
        if (a.type.k === "int" && a.type.size < 4) a = cast(a, TY.int);
        else if (a.type.k === "float" && a.type.size === 4) a = cast(a, TY.double);
        out.push(a);
        if (i >= np) sig += a.type.k === "float" ? "d" : (a.type.k === "ptr" || a.type.size === 8) ? "l" : a.type.k === "struct" ? "s" : "i";
      }
    }
    let ret = ft.ret;
    return { t: "call", f, args: out, ftype: ft, sig, type: ret.k === "void" ? TY.void : unq(ret), name, line: t.line, col: t.col, origTypes };
  }

  function checkFormat(node, argToks, t) {
    if (!W("-Wall") || !node.name) return;
    const nm = node.name;
    const fmtIdx = { printf: 0, fprintf: 1, sprintf: 1, snprintf: 2, dprintf: 1, scanf: 0, fscanf: 1, sscanf: 1 }[nm];
    if (fmtIdx === undefined) return;
    const fa = node.args[fmtIdx];
    if (!fa) return;
    let fmt = fa;
    while (fmt && (fmt.t === "decay" || fmt.t === "cast")) fmt = fmt.e;
    if (!fmt || fmt.t !== "str") return;
    const f = String.fromCharCode.apply(null, fmt.bytes);
    const isScan = /scanf$/.test(nm);
    let argi = fmtIdx + 1;
    const re = /%([-+ #0]*)(\*?|\d+)?(?:\.(\*|\d+))?(hh|h|ll|l|L|z|j|t)?([diouxXeEfFgGaAcspn%])/g;
    let m;
    while ((m = re.exec(f))) {
      const conv = m[5];
      if (conv === "%") continue;
      if (m[2] === "*" || m[3] === "*") argi++;
      const a = node.args[argi];
      const origT = node.origTypes[argi];
      const specText = "%" + (m[4] || "") + conv;
      if (!a) { warn(t, "format '" + specText + "' expects a matching '" + expectName(conv, m[4], isScan) + "' argument [-Wformat=]"); argi++; continue; }
      const at = origT ? (origT.k === "arr" ? ptrTo(origT.of) : origT.k === "func" ? ptrTo(origT) : origT) : a.type;
      const tokA = argToks[argi] || t;
      const exp = expectName(conv, m[4], isScan);
      let ok = true;
      if (isScan) {
        ok = at.k === "ptr";
        if (ok && conv !== "s" && conv !== "c" && conv !== "p" && conv !== "n") {
          const pt = at.to;
          const isF = /[eEfFgGaA]/.test(conv);
          if (isF) ok = pt.k === "float" && ((m[4] === "l") === (pt.size === 8) || m[4] === "L");
          else if (pt.k !== "int") ok = false;
          else {
            const want = m[4] === "hh" ? 1 : m[4] === "h" ? 2 : (m[4] === "l" || m[4] === "ll" || m[4] === "z" || m[4] === "j" || m[4] === "t") ? 8 : 4;
            ok = pt.size === want;
          }
        }
        if (!ok) warn(tokA, "format '" + specText + "' expects argument of type '" + exp + "', but argument " + (argi + 1) + " has type '" + tn(at) + "' [-Wformat=]");
        argi++; continue;
      }
      if (/[di]/.test(conv)) { const want = m[4] === "l" || m[4] === "ll" || m[4] === "z" || m[4] === "j" || m[4] === "t" ? 8 : 4; ok = at.k === "int" && (at.size < 4 || at.size === want || (want === 4 && at.size < 4)) && !(at.size === 8 && want === 4) && !(at.size === 4 && want === 8 && true); if (at.k === "int" && at.size < 4) ok = true; if (m[4] === "hh" || m[4] === "h") ok = at.k === "int" && at.size <= 4; }
      else if (/[ouxX]/.test(conv)) { const want = m[4] === "l" || m[4] === "ll" || m[4] === "z" || m[4] === "j" || m[4] === "t" ? 8 : 4; ok = at.k === "int" && (at.size < 4 || at.size === want); if (m[4] === "hh" || m[4] === "h") ok = at.k === "int" && at.size <= 4; }
      else if (/[eEfFgGaA]/.test(conv)) ok = at.k === "float" && (m[4] !== "L" || at.size === 16);
      else if (conv === "c") ok = at.k === "int" && at.size <= 4;
      else if (conv === "s") ok = at.k === "ptr" && at.to.k === "int" && at.to.size === 1;
      else if (conv === "p") ok = at.k === "ptr";
      else if (conv === "n") ok = at.k === "ptr";
      if (!ok) {
        const arrNote = "";
        warn(tokA, "format '" + specText + "' expects argument of type '" + exp + "', but argument " + (argi + 1) + " has type '" + tn(at) + "' [-Wformat=]");
      }
      argi++;
    }
    if (!isScan && node.args.length > argi && !/%n/.test(f)) warn(argToks[argi] || t, "too many arguments for format [-Wformat-extra-args]");
    else if (!isScan && node.args.length > argi) warn(argToks[argi] || t, "too many arguments for format [-Wformat-extra-args]");
  }
  function expectName(conv, len, isScan) {
    let base;
    if (/[di]/.test(conv)) base = len === "l" ? "long int" : len === "ll" ? "long long int" : len === "z" ? "ssize_t" : len === "hh" ? "int" : len === "h" ? "int" : "int";
    else if (/[ouxX]/.test(conv)) base = len === "l" ? "long unsigned int" : len === "ll" ? "long long unsigned int" : len === "z" ? "size_t" : "unsigned int";
    else if (/[eEfFgGaA]/.test(conv)) base = len === "L" ? "long double" : "double";
    else if (conv === "c") base = "int";
    else if (conv === "s") base = "char *";
    else if (conv === "p") base = "void *";
    else base = "int *";
    if (isScan) { if (conv === "s") return "char *"; return base.replace(/ ?\*$/, "") + " *"; }
    return base;
  }

  function parsePostfix() {
    let n = parsePrimary();
    for (;;) {
      const t = tk();
      if (t.k !== "p") break;
      if (t.v === "[") {
        p++;
        const i = parseExpr();
        expectP("]");
        n = indexNode(n, i, t);
      } else if (t.v === "(") {
        p++;
        const args = [], argToks = [];
        if (!isP(")")) {
          for (;;) { argToks.push(tk()); args.push(parseAssign()); if (!accept(",")) break; }
        }
        if (!isP(")")) expectedErr("')'"); p++;
        const startTok = { line: n.line, col: n.col, file: t.file };
        const node = callNode(n, args, startTok, argToks);
        checkFormat(node, argToks, startTok);
        n = node;
      } else if (t.v === "." || t.v === "->") {
        p++;
        const mt = tk();
        if (mt.k !== "id" && mt.k !== "kw") expectedErr("identifier");
        p++;
        let base = t.v === "->" ? rv(n) : n;
        if (t.v === "->") {
          if (base.type.k !== "ptr" || base.type.to.k !== "struct") {
            if (base.type.k === "ptr" && base.type.to.k !== "struct") { err(mt, "request for member '" + mt.v + "' in something not a structure or union"); throw new PErr("member"); }
            err(mt, "invalid type argument of '->' (have '" + tn(base.type) + "')"); throw new PErr("member");
          }
          base = { t: "deref", e: base, type: base.type.to, line: n.line, col: n.col };
        }
        if (base.type.k !== "struct") { err(mt, "request for member '" + mt.v + "' in something not a structure or union"); throw new PErr("member"); }
        if (!base.type.def.complete) { err(mt, "invalid use of undefined type '" + tn(unq(base.type)) + "'"); throw new PErr("member"); }
        const f = findField(base.type.def, mt.v);
        if (!f) { err(mt, "'" + tn(unq(base.type)) + "' has no member named '" + mt.v + "'"); throw new PErr("member"); }
        const ty = base.type.c && !f.type.c ? withQ(f.type, { c: true }) : f.type;
        n = { t: "member", e: base, off: f.off, type: ty, fname: mt.v, line: n.line, col: n.col };
      } else if (t.v === "++" || t.v === "--") {
        p++;
        n = incdecNode(n, t.v === "++" ? 1 : -1, false, t);
      } else break;
    }
    return n;
  }

  function indexNode(a, i, t) {
    a = rv(a); i = rv(i);
    let pn = a, ix = i;
    if (a.type.k !== "ptr" && i.type.k === "ptr") { pn = i; ix = a; }
    if (pn.type.k !== "ptr") { err(t, "subscripted value is neither array nor pointer nor vector"); throw new PErr("index"); }
    if (ix.type.k !== "int") { err(t, "array subscript is not an integer"); throw new PErr("index"); }
    const el = pn.type.to;
    if (el.k === "void") { err(t, "dereferencing 'void *' pointer"); throw new PErr("index"); }
    return { t: "deref", e: padd(pn, ix, 1, t), type: el, line: a.line, col: a.col };
  }

  function padd(pn, ix, sign, t) {
    const el = pn.type.to;
    const sz = el.k === "void" || el.k === "func" ? 1 : szof(el);
    if (!el || (el.k === "struct" && !el.def.complete)) { err(t, "invalid use of undefined type '" + tn(el) + "'"); }
    const idx = cast(ix, TY.long);
    if (pn.t === "num" && idx.t === "num") return num(wrapInt(norm(big(pn.v) + big(idx.v) * BigInt(sz) * BigInt(sign)), TY.ulong), pn.type, pn);
    return { t: "padd", p: pn, i: idx, size: sz, sign, type: pn.type, line: pn.line, col: pn.col };
  }

  function incdecNode(n, d, pre, t) {
    if (!lvalueCheck(n, (d > 0 ? "increment" : "decrement") + " operand", t)) return n;
    if (n.type.k === "arr" || n.type.k === "func" || n.type.k === "struct") { err(t, "wrong type argument to " + (d > 0 ? "increment" : "decrement")); return n; }
    if (constErr(n, (d > 0 ? "increment" : "decrement"), t)) return n;
    if (n.t === "var") { n.sym.refs = (n.sym.refs || 0); markInit(n); }
    return { t: "incdec", pre, d, l: n, type: unq(n.type), size: n.type.k === "ptr" ? szof(n.type.to.k === "void" ? TY.char : n.type.to) : 1, line: n.line, col: n.col };
  }

  function markInit(n) { if (n.t === "var" && n.sym.noInit && !n.sym.inited) { if (W("-Wall") && n.sym.type.k !== "arr" && n.sym.type.k !== "struct" && !n.sym.warnedUninit) { n.sym.warnedUninit = true; warn(n.tok || n, "'" + n.sym.name + "' is used uninitialized [-Wuninitialized]"); } } }

  function parseUnary() {
    const t = tk();
    if (t.k === "p") {
      switch (t.v) {
        case "++": case "--": { p++; const e = parseUnary(); return incdecNode(e, t.v === "++" ? 1 : -1, true, t); }
        case "&": {
          p++;
          const e = parseCast();
          if (e.t === "var" && e.sym.kind === "func") return { t: "decay", e, type: ptrTo(e.type), line: t.line, col: t.col };
          if (!lvalueCheck(e, "unary '&' operand", t)) return num(0, TY.int, t);
          if (e.t === "var") { e.sym.addrTaken = true; e.sym.inited = true; }
          return { t: "addr", e, type: ptrTo(e.type), line: t.line, col: t.col };
        }
        case "*": {
          p++;
          const e = rv(parseCast());
          if (e.type.k !== "ptr") { err(t, "invalid type argument of unary '*' (have '" + tn(e.type) + "')"); throw new PErr("deref"); }
          if (e.type.to.k === "void") { err(t, "dereferencing 'void *' pointer"); throw new PErr("deref"); }
          return { t: "deref", e, type: e.type.to, line: t.line, col: t.col };
        }
        case "+": case "-": case "~": case "!": {
          p++;
          let e = rv(parseCast());
          if (t.v === "!") {
            if (!isScalar(e.type)) { err(t, "wrong type argument to unary exclamation mark"); throw new PErr("unary"); }
            if (e.t === "num" && e.type.k !== "ptr") return num(e.v == 0 ? 1 : 0, TY.int, t);
            return { t: "lnot", e, type: TY.int, line: t.line, col: t.col };
          }
          if (t.v === "~") { if (e.type.k !== "int") { err(t, "wrong type argument to bit-complement"); throw new PErr("unary"); } }
          else if (!isArith(e.type)) { err(t, "wrong type argument to unary " + (t.v === "-" ? "minus" : "plus")); throw new PErr("unary"); }
          e = cast(e, promote(e.type));
          if (t.v === "+") return e;
          if (e.t === "num") {
            if (e.type.k === "float") return num(t.v === "-" ? -e.v : e.v, e.type, t);
            return num(wrapInt(norm(t.v === "-" ? -big(e.v) : ~big(e.v)), e.type), e.type, t);
          }
          return { t: "unary", op: t.v === "-" ? "neg" : "bnot", e, type: e.type, line: t.line, col: t.col };
        }
      }
    }
    if (t.k === "kw" && t.v === "sizeof") {
      p++;
      let ty;
      if (isP("(") && isTypeStart(toks[p + 1])) { p++; ty = parseTypeName(); expectP(")"); }
      else { const e = parseUnary(); ty = e.type; if (e.t === "member" && e.bitfield) { } }
      if (ty.k === "struct" && !ty.def.complete) { err(t, "invalid application of 'sizeof' to incomplete type '" + tn(unq(ty)) + "'"); return num(1, TY.ulong, t); }
      if (ty.k === "func" || ty.k === "void") return num(1, TY.ulong, t);
      return num(szof(ty), TY.ulong, t);
    }
    if (t.k === "kw" && t.v === "_Alignof") {
      p++; expectP("("); const ty = parseTypeName(); expectP(")");
      return num(algn(ty), TY.ulong, t);
    }
    return parsePostfix();
  }

  function parseCast() {
    const t = tk();
    if (t.k === "p" && t.v === "(" && isTypeStart(toks[p + 1])) {
      const save = p;
      p++;
      const ty = parseTypeName();
      expectP(")");
      if (isP("{")) return parsePostfixFrom(compoundLiteral(ty, t));
      let e = parseCast();
      return explicitCast(e, ty, t);
    }
    return parseUnary();
  }
  function parsePostfixFrom(n) {
    for (;;) {
      const t = tk();
      if (t.k === "p" && (t.v === "[" || t.v === "." || t.v === "->")) {
        if (t.v === "[") { p++; const i = parseExpr(); expectP("]"); n = indexNode(n, i, t); }
        else {
          p++;
          const mt = tk(); p++;
          let base = n;
          if (t.v === "->") base = { t: "deref", e: rv(n), type: rv(n).type.to, line: n.line, col: n.col };
          const f = base.type.k === "struct" ? findField(base.type.def, mt.v) : null;
          if (!f) { err(mt, "'" + tn(base.type) + "' has no member named '" + mt.v + "'"); throw new PErr("member"); }
          n = { t: "member", e: base, off: f.off, type: f.type, fname: mt.v, line: n.line, col: n.col };
        }
      } else break;
    }
    return n;
  }

  function compoundLiteral(ty, t) {
    const init = parseInitializer();
    let type = ty;
    const inits = [];
    const r = flattenInit(type, init, 0, inits, t);
    if (r.type) type = r.type;
    return { t: "clit", type, inits, id: nextTmp++, line: t.line, col: t.col };
  }

  function explicitCast(e, ty, t) {
    e = rv(e);
    if (ty.k === "void") return { t: "cast", e, type: TY.void, line: t.line, col: t.col };
    if (ty.k === "struct") {
      if (e.type.k === "struct" && e.type.def === ty.def) return e;
      err(t, "conversion to non-scalar type requested"); throw new PErr("cast");
    }
    if (ty.k === "arr" || ty.k === "func") { err(t, "cast specifies " + (ty.k === "arr" ? "array" : "function") + " type"); throw new PErr("cast"); }
    if (e.type.k === "struct") { err(t, "aggregate value used where " + (ty.k === "float" ? "a float" : "an integer") + " was expected"); throw new PErr("cast"); }
    if (e.type.k === "void") { err(t, "invalid use of void expression"); throw new PErr("cast"); }
    if (ty.k === "ptr" && e.type.k === "float") { err(t, "cannot convert to a pointer type"); throw new PErr("cast"); }
    if (ty.k === "float" && e.type.k === "ptr") { err(t, "pointer value used where a floating-point was expected"); throw new PErr("cast"); }
    if (ty.k === "int" && ty.bool && e.type.k !== "void") return boolOf(e, ty);
    return cast(e, unq(ty));
  }
  function boolOf(e, ty) {
    if (e.t === "num" && e.type.k !== "ptr") return num(e.v != 0 ? 1 : 0, ty, e);
    return { t: "cast", e, type: ty, line: e.line, col: e.col };
  }

  function binop(op, l, r, t) {
    l = rv(l); r = rv(r);
    const lt = l.type, rt = r.type;
    const bad = () => { err(t, "invalid operands to binary " + op + " (have '" + tn(unq(lt)) + "' and '" + tn(unq(rt)) + "')"); throw new PErr("binop"); };
    if (lt.k === "void" || rt.k === "void" || lt.k === "struct" || rt.k === "struct") bad();
    if (op === "&&" || op === "||") {
      if (l.t === "num" && r.t === "num" && l.type.k !== "ptr" && r.type.k !== "ptr") return num(op === "&&" ? (l.v != 0 && r.v != 0 ? 1 : 0) : (l.v != 0 || r.v != 0 ? 1 : 0), TY.int, l);
      return { t: op === "&&" ? "land" : "lor", l, r, type: TY.int, line: l.line, col: l.col };
    }
    const name = OPNAME[op];
    if (op === "+" || op === "-") {
      if (lt.k === "ptr" && rt.k === "int") return padd(l, r, op === "+" ? 1 : -1, t);
      if (op === "+" && lt.k === "int" && rt.k === "ptr") return padd(r, l, 1, t);
      if (op === "-" && lt.k === "ptr" && rt.k === "ptr") {
        if (!compat(unq(lt.to), unq(rt.to))) { err(t, "invalid operands to binary - (have '" + tn(lt) + "' and '" + tn(rt) + "')"); throw new PErr("binop"); }
        const el = lt.to; const sz = el.k === "void" || el.k === "func" ? 1 : szof(el);
        return { t: "pdiff", l, r, size: sz, type: TY.long, line: l.line, col: l.col };
      }
    }
    if (op === "==" || op === "!=" || op === "<" || op === ">" || op === "<=" || op === ">=") {
      if (lt.k === "ptr" || rt.k === "ptr") {
        if (lt.k === "float" || rt.k === "float") bad();
        let a = l, b = r;
        if (lt.k === "ptr" && rt.k === "ptr") {
          if (!compat(unq(lt.to), unq(rt.to)) && lt.to.k !== "void" && rt.to.k !== "void") warn(t, "comparison of distinct pointer types lacks a cast [-Wcompare-distinct-pointer-types]");
        } else if (lt.k === "ptr" && !isNullConst(r)) { warn(t, "comparison between pointer and integer"); }
        else if (rt.k === "ptr" && !isNullConst(l)) { warn(t, "comparison between pointer and integer"); }
        a = cast(l, TY.ulong); b = cast(r, TY.ulong);
        return mkBin(name, a, b, TY.int, TY.ulong, t);
      }
      if (!isArith(lt) || !isArith(rt)) bad();
      const ct = arithConv(lt, rt);
      return mkBin(name, cast(l, ct), cast(r, ct), TY.int, ct, t);
    }
    if (!isArith(lt) || !isArith(rt)) bad();
    if (op === "%" || op === "&" || op === "|" || op === "^" || op === "<<" || op === ">>") if (lt.k !== "int" || rt.k !== "int") bad();
    if (op === "<<" || op === ">>") {
      const pt = promote(lt);
      return mkBin(name, cast(l, pt), cast(r, TY.int), pt, pt, t, true);
    }
    const ct = arithConv(lt, rt);
    if ((op === "/" || op === "%") && r.t === "num" && r.v == 0 && ct.k === "int") warn(r, "division by zero [-Wdiv-by-zero]");
    return mkBin(name, cast(l, ct), cast(r, ct), ct, ct, t);
  }
  function mkBin(name, l, r, type, ct, t, shift) {
    if (l.t === "num" && r.t === "num") {
      const v = foldBin(name, l.v, r.v, type, ct);
      if (v !== null) return num(v, type, l);
    }
    return { t: "bin", op: name, l, r, type, ct, line: l.line, col: l.col };
  }

  function parseBin(minPrec) {
    let l = parseCast();
    for (;;) {
      const t = tk();
      if (t.k !== "p") break;
      const pr = BINPREC[t.v];
      if (!pr || pr < minPrec) break;
      p++;
      const r = parseBin(pr + 1);
      if (W("-Wall") && (t.v === "&" || t.v === "|") && false) { }
      l = binop(t.v, l, r, t);
    }
    return l;
  }

  function parseCond() {
    const c = parseBin(1);
    if (!isP("?")) return c;
    const t = tk();
    p++;
    let a = parseExpr();
    expectP(":");
    let b = parseCond();
    return condNode(c, a, b, t);
  }
  function condNode(c, a, b, t) {
    c = rv(c); a = rv(a); b = rv(b);
    if (!isScalar(c.type)) { err(t, "used " + (c.type.k === "struct" ? "struct" : "") + " type value where scalar is required"); throw new PErr("cond"); }
    let ty;
    if (isArith(a.type) && isArith(b.type)) { ty = arithConv(a.type, b.type); a = cast(a, ty); b = cast(b, ty); }
    else if (a.type.k === "ptr" && b.type.k === "ptr") { ty = a.type.to.k === "void" ? b.type : a.type; if (isNullConst(a)) ty = b.type; }
    else if (a.type.k === "ptr" && isNullConst(b)) ty = a.type;
    else if (b.type.k === "ptr" && isNullConst(a)) ty = b.type;
    else if (a.type.k === "struct" && b.type.k === "struct" && a.type.def === b.type.def) ty = unq(a.type);
    else if (a.type.k === "void" && b.type.k === "void") ty = TY.void;
    else if (a.type.k === "ptr" && b.type.k === "int") { warn(t, "pointer/integer type mismatch in conditional expression"); ty = a.type; b = cast(b, a.type); }
    else if (b.type.k === "ptr" && a.type.k === "int") { warn(t, "pointer/integer type mismatch in conditional expression"); ty = b.type; a = cast(a, b.type); }
    else { err(t, "type mismatch in conditional expression"); throw new PErr("cond"); }
    if (c.t === "num" && c.type.k !== "ptr" && a.t === "num" && b.t === "num") return c.v != 0 ? a : b;
    return { t: "cond", c, a, b, type: ty, line: c.line, col: c.col };
  }

  function assignConv(e, ty, ctxDesc, t, isArg) {
    e = rv(e);
    const from = e.type;
    const tyU = unq(ty);
    const where = isArg ? ctxDesc : ctxDesc;
    if (tyU.k === "void") return e;
    if (from.k === "void") { err(t, "void value not ignored as it ought to be"); throw new PErr("conv"); }
    if (tyU.k === "struct") {
      if (from.k === "struct" && from.def === tyU.def) return e;
      err(t, "incompatible types when " + (ctxDesc === "assignment" ? "assigning to" : ctxDesc === "initialization" ? "initializing" : ctxDesc.startsWith("passing") ? "passing argument to" : "returning") + " type '" + tn(tyU) + "' from type '" + tn(unq(from)) + "'");
      throw new PErr("conv");
    }
    if (from.k === "struct") {
      err(t, "incompatible types when " + (ctxDesc === "assignment" ? "assigning to" : ctxDesc === "initialization" ? "initializing" : "using") + " type '" + tn(tyU) + "' " + (ctxDesc === "initialization" ? "using" : "from") + " type '" + tn(unq(from)) + "'");
      throw new PErr("conv");
    }
    if (tyU.k === "arr") { err(t, "assignment to expression with array type"); throw new PErr("conv"); }
    if (tyU.k === "ptr") {
      if (from.k === "ptr") {
        const a = unq(tyU.to), b = unq(from.to);
        if (tyU.to.k !== "void" && from.to.k !== "void" && !compat(a, b)) warnPtr(t, ctxDesc, tyU, from, "from incompatible pointer type");
        else if (from.to.c && !tyU.to.c && tyU.to.k !== "func") warnPtr(t, ctxDesc, tyU, from, "discards 'const' qualifier from pointer target type");
        return Object.assign({}, e, { type: tyU });
      }
      if (from.k === "int") {
        if (isNullConst(e)) return num(0, tyU, e);
        warnInt(t, ctxDesc, tyU, from, "makes pointer from integer without a cast");
        return cast(e, tyU);
      }
      err(t, "incompatible types when assigning to type '" + tn(tyU) + "' from type '" + tn(from) + "'"); throw new PErr("conv");
    }
    if (from.k === "ptr") {
      if (tyU.k === "int" && tyU.bool) return boolOf(e, tyU);
      if (tyU.k === "int") { warnInt(t, ctxDesc, tyU, from, "makes integer from pointer without a cast"); return cast(e, tyU); }
      err(t, "incompatible types when assigning to type '" + tn(tyU) + "' from type '" + tn(from) + "'"); throw new PErr("conv");
    }
    if (tyU.k === "int" && tyU.bool) return boolOf(e, tyU);
    const r = cast(e, tyU);
    return r;
  }
  function warnPtr(t, d, to, from, what) {
    if (d === "assignment") warn(t, "assignment " + (what.startsWith("from") ? "to '" + tn(to) + "' " + what + " '" + tn(from) + "'" : "discards 'const' qualifier from pointer target type") + (what.startsWith("from") ? " [-Wincompatible-pointer-types]" : " [-Wdiscarded-qualifiers]"));
    else if (d === "initialization") warn(t, "initialization " + (what.startsWith("from") ? "of '" + tn(to) + "' " + what + " '" + tn(from) + "'" : "discards 'const' qualifier from pointer target type") + (what.startsWith("from") ? " [-Wincompatible-pointer-types]" : " [-Wdiscarded-qualifiers]"));
    else if (d.startsWith("passing")) warn(t, d + " " + (what.startsWith("from") ? what + " [-Wincompatible-pointer-types]" : "discards 'const' qualifier from pointer target type [-Wdiscarded-qualifiers]"));
    else warn(t, "return " + (what.startsWith("from") ? "from incompatible pointer type [-Wincompatible-pointer-types]" : "discards 'const' qualifier from pointer target type [-Wdiscarded-qualifiers]"));
  }
  function warnInt(t, d, to, from, what) {
    if (d === "assignment") warn(t, "assignment to '" + tn(to) + "' from '" + tn(from) + "' " + what + " [-Wint-conversion]");
    else if (d === "initialization") warn(t, "initialization of '" + tn(to) + "' from '" + tn(from) + "' " + what + " [-Wint-conversion]");
    else if (d.startsWith("passing")) warn(t, d + " " + what + " [-Wint-conversion]");
    else warn(t, "returning '" + tn(from) + "' from a function with return type '" + tn(to) + "' " + what + " [-Wint-conversion]");
  }

  function parseAssign() {
    const l = parseCond();
    const t = tk();
    if (t.k === "p" && ASSIGN_OPS.hasOwnProperty(t.v)) {
      p++;
      const r = parseAssign();
      return assignNode(l, t.v, r, t);
    }
    return l;
  }
  function assignNode(l, opTok, r, t) {
    const op = ASSIGN_OPS[opTok];
    if (!lvalueCheck(l, "left operand of assignment", t)) return l;
    if (l.type.k === "func") { err(t, "lvalue required as left operand of assignment"); return l; }
    if (l.type.k === "arr") { err(t, "assignment to expression with array type"); throw new PErr("assign"); }
    if (constErr(l, "assignment", t)) return l;
    if (l.t === "var") { if (op === "") { l.sym.writes = (l.sym.writes || 0) + 1; l.sym.inited = true; } else markInit(l); }
    const lt = unq(l.type);
    if (op === "") {
      const rr = assignConv(r, lt, "assignment", t);
      return { t: "assign", l, r: rr, type: lt, line: l.line, col: l.col };
    }
    r = rv(r);
    if (lt.k === "ptr") {
      if ((op !== "+" && op !== "-") || r.type.k !== "int") { err(t, "invalid operands to binary " + op + " (have '" + tn(lt) + "' and '" + tn(unq(r.type)) + "')"); throw new PErr("assign"); }
      const sz = lt.to.k === "void" ? 1 : szof(lt.to);
      return { t: "opassign", op: OPNAME[op], l, r: cast(r, TY.long), ptr: true, size: sz, ct: TY.long, type: lt, line: l.line, col: l.col };
    }
    if (!isArith(lt) || !isArith(r.type)) { err(t, "invalid operands to binary " + op + " (have '" + tn(lt) + "' and '" + tn(unq(r.type)) + "')"); throw new PErr("assign"); }
    if ((op === "%" || op === "&" || op === "|" || op === "^" || op === "<<" || op === ">>") && (lt.k !== "int" || r.type.k !== "int")) { err(t, "invalid operands to binary " + op + " (have '" + tn(lt) + "' and '" + tn(unq(r.type)) + "')"); throw new PErr("assign"); }
    let ct;
    if (op === "<<" || op === ">>") ct = promote(lt); else ct = arithConv(lt, r.type);
    return { t: "opassign", op: OPNAME[op], l, r: cast(r, op === "<<" || op === ">>" ? TY.int : ct), ct, type: lt, line: l.line, col: l.col };
  }

  function parseExpr() {
    let e = parseAssign();
    while (isP(",")) {
      const t = tk(); p++;
      const r = parseAssign();
      e = { t: "comma", a: e, b: r, type: rv(r).type, line: e.line, col: e.col };
    }
    return e;
  }

  function parseInitializer() {
    if (isP("{")) {
      const t = tk(); p++;
      const items = [];
      while (!isP("}") && tk().k !== "eof") {
        const desig = [];
        while (isP("[") || isP(".")) {
          if (accept("[")) { const e = parseCond(); desig.push({ idx: Number(constVal(e, tk())) }); expectP("]"); }
          else { p++; const nt = tk(); if (nt.k !== "id") expectedErr("identifier"); p++; desig.push({ name: nt.v, tok: nt }); }
        }
        if (desig.length) expectP("=");
        const init = parseInitializer();
        items.push({ desig, init, tok: tk() });
        if (!accept(",")) break;
      }
      if (!isP("}")) expectedErr("'}'"); p++;
      return { t: "initlist", items, tok: t };
    }
    return parseAssign();
  }

  function flattenInit(type, init, baseOff, out, t) {
    const res = {};
    if (init.t !== "initlist") {
      return flattenOne(type, init, baseOff, out, t);
    }
    if (type.k === "arr" || type.k === "struct") {
      const r = fillAgg(type, baseOff, init.items, 0, out, t, true);
      if (r.pos < init.items.length) warn(init.items[r.pos].tok || t, "excess elements in " + (type.k === "arr" ? "array" : type.def.union ? "union" : "struct") + " initializer");
      return { type: r.type, zero: true };
    }
    if (init.items.length === 0) { out.push({ off: baseOff, type, zero: true }); return {}; }
    if (init.items.length > 1) warn(t, "excess elements in scalar initializer");
    const it = init.items[0].init;
    return flattenInit(type, it, baseOff, out, t);
  }
  function flattenOne(type, expr, off, out, t) {
    if (type.k === "arr" && type.of.k === "int" && type.of.size === 1 && expr.t === "str") {
      const n = type.n === null ? expr.bytes.length + 1 : type.n;
      if (type.n !== null && expr.bytes.length > type.n) warn(expr, "initializer-string for array of 'char' is too long");
      out.push({ off, str: expr.bytes, n, type: arrOf(type.of, n) });
      return { type: type.n === null ? arrOf(type.of, n) : type, zero: expr.bytes.length + 1 < n };
    }
    if (type.k === "struct" || type.k === "arr") {
      if (type.k === "struct" && expr.type.k === "struct" && expr.type.def === type.def) { out.push({ off, type, expr, agg: true }); return { type }; }
      err(t || expr, "invalid initializer"); return { type };
    }
    out.push({ off, type: unq(type), expr: assignConv(expr, type, "initialization", expr) });
    return { type };
  }
  function fillAgg(type, off, list, pos, out, t, braced) {
    let newType = type;
    if (type.k === "arr") {
      const el = type.of, es = szof(el);
      let i = 0, maxi = 0;
      while (pos < list.length) {
        const item = list[pos];
        if (item.desig.length) {
          if (!braced) break;
          const d = item.desig[0];
          if (d.idx === undefined) { err(item.tok || t, "field name not in record or union initializer"); pos++; continue; }
          i = d.idx;
        }
        if (type.n !== null && i >= type.n) {
          if (braced) { warn(item.tok || t, "excess elements in array initializer"); pos = list.length; }
          break;
        }
        const sub = item.desig.length > 1 ? { desig: item.desig.slice(1), init: item.init, tok: item.tok } : item;
        pos = fillElem(el, off + i * es, item.desig.length > 1 ? [sub] : list, item.desig.length > 1 ? 0 : pos, out, t, item.desig.length > 1 ? pos + 1 : null);
        i++; maxi = Math.max(maxi, i);
      }
      if (type.n === null) newType = arrOf(el, maxi);
      return { pos, type: newType };
    }
    const def = type.def;
    const fields = def.fields;
    let fi = 0;
    while (pos < list.length) {
      const item = list[pos];
      if (item.desig.length) {
        if (!braced) break;
        const d = item.desig[0];
        const idx = d.name !== undefined ? fields.findIndex(f => f.name === d.name) : -1;
        if (idx < 0) { err(d.tok || item.tok || t, "unknown field '" + d.name + "' specified in initializer"); pos++; continue; }
        fi = idx;
      }
      if (fi >= fields.length || (def.union && fi >= 1 && !item.desig.length)) {
        if (braced) { warn(item.tok || t, "excess elements in " + (def.union ? "union" : "struct") + " initializer"); pos = list.length; }
        break;
      }
      const f = fields[fi];
      if (item.desig.length > 1) {
        const sub = [{ desig: item.desig.slice(1), init: item.init, tok: item.tok }];
        fillElem(f.type, off + f.off, sub, 0, out, t, null);
        pos++;
      } else pos = fillElem(f.type, off + f.off, list, pos, out, t, null);
      fi++;
    }
    return { pos, type };
  }
  function fillElem(type, off, list, pos, out, t, forcedNext) {
    const item = list[pos];
    const init = item.init;
    let consumed;
    if (init.t === "initlist") {
      if (type.k === "arr" || type.k === "struct") {
        const r = fillAgg(type, off, init.items, 0, out, t, true);
        if (r.pos < init.items.length) warn(init.items[r.pos].tok || t, "excess elements in initializer");
      } else {
        if (init.items.length === 0) out.push({ off, type: unq(type), zero: true });
        else flattenOne(type, init.items[0].init.t === "initlist" ? init.items[0].init.items[0].init : init.items[0].init, off, out, t);
      }
      return forcedNext !== null && forcedNext !== undefined ? forcedNext : pos + 1;
    }
    if (type.k === "arr" || type.k === "struct") {
      if (type.k === "arr" && type.of.k === "int" && type.of.size === 1 && init.t === "str") { flattenOne(type, init, off, out, t); return pos + 1; }
      if (type.k === "struct" && init.type && init.type.k === "struct" && init.type.def === type.def) { flattenOne(type, init, off, out, t); return pos + 1; }
      const r = fillAgg(type, off, list, pos, out, t, false);
      return r.pos;
    }
    flattenOne(type, init, off, out, t);
    return forcedNext !== null && forcedNext !== undefined ? forcedNext : pos + 1;
  }

  function declareFunc(name, ft, isStatic, tok, implicit) {
    let fsym;
    if (isStatic) fsym = { name, kind: "func", defined: false, entry: -1, addr: ctx.newFuncAddr(), builtin: null, file: ctx.curFile, isStatic: true };
    else {
      fsym = ctx.link.funcs.get(name);
      if (!fsym) {
        fsym = { name, kind: "func", defined: false, entry: -1, addr: 0, builtin: null, file: ctx.curFile };
        ctx.link.funcs.set(name, fsym);
        fsym.addr = ctx.newFuncAddr();
      }
    }
    const sym = { name, kind: "func", type: ft, f: fsym, sc: "global", tok };
    return sym;
  }

  function funcFsym(sym) { return sym.f; }

  function declareGlobalVar(d, spec, tok) {
    const name = d.name;
    let ty = d.type;
    const isStatic = spec.sc === "static";
    const isExtern = spec.sc === "extern";
    const cur = scopes[0].syms;
    let sym = cur.get(name);
    if (sym && sym.kind === "var") {
      if (!compat(unq(sym.type), unq(ty)) && !(sym.type.k === "arr" && ty.k === "arr" && (sym.type.n === null || ty.n === null) && compat(sym.type.of, ty.of))) err(d.tok, "conflicting types for '" + name + "'");
      if (ty.k === "arr" && ty.n !== null && sym.type.k === "arr" && sym.type.n === null) { sym.type = ty; sym.ls.type = ty; }
      if (!isExtern) { sym.hasDef = true; }
      return sym;
    }
    if (sym && sym.kind !== "var") { err(d.tok, "'" + name + "' redeclared as different kind of symbol"); }
    let ls;
    if (isStatic) ls = { name, type: ty, addr: undefined, defined: false, isStatic: true };
    else {
      ls = ctx.link.vars.get(name);
      if (!ls) { ls = { name, type: ty, addr: undefined, defined: false }; ctx.link.vars.set(name, ls); }
      else if (ty.k === "arr" && ty.n !== null && ls.type.k === "arr" && ls.type.n === null) ls.type = ty;
    }
    sym = { name, kind: "var", type: ty, sc: isExtern ? "extern" : "global", ls, tok: d.tok, hasDef: false, refs: 0 };
    scopes[0].syms.set(name, sym);
    return sym;
  }

  function defineGlobal(sym, tok) {
    const ls = sym.ls;
    if (sym.type.k === "struct" && !sym.type.def.complete) { err(tok, "storage size of '" + sym.name + "' isn't known"); return; }
    if (sym.type.k === "arr" && sym.type.n === null) { warn(tok, "array '" + sym.name + "' assumed to have one element"); sym.type = arrOf(sym.type.of, 1); }
    if (ls.defined) {
      if (ls.tu !== ctx.tuIndex) { ctx.linkErrors.push({ kind: "multiple", name: sym.name, file: ctx.curFile }); return; }
      sym.hasDef = true;
      return;
    }
    ls.defined = true; ls.tu = ctx.tuIndex;
    ls.type = sym.type;
    ls.addr = ctx.allocData(szof(sym.type) || 1, algn(sym.type), sym.name);
    ls.size = szof(sym.type);
    sym.hasDef = true;
    if (!ls.isStatic) ctx.defsList.push(ls);
  }

  function parseDeclaration(mode) {
    const startTok = tk();
    const spec = parseDeclSpecs();
    const nodes = [];
    if (!spec.type) {
      if (spec.had || spec.sc) { warn(startTok, "type defaults to 'int' in declaration"); spec.type = TY.int; }
      else if (tk().k === "id") {
        const t = tk();
        if (!known(t.v) && (toks[p + 1].k === "id" || (toks[p + 1].k === "p" && toks[p + 1].v === "*" && toks[p + 2] && toks[p + 2].k === "id"))) { err(t, "unknown type name '" + t.v + "'"); throw new PErr("type"); }
        spec.type = TY.int; warn(t, "data definition has no type or storage class");
      } else expectedErr("declaration specifiers", false);
    }
    if (isP(";")) { p++; return nodes; }
    for (;;) {
      const d = declarator(spec.type, false);
      const tok = d.tok || startTok;
      if (spec.sc === "typedef") {
        const cur = scopes[scopes.length - 1];
        cur.syms.set(d.name, { name: d.name, kind: "typedef", type: d.type, tok, hdrs: ctx.curHdrs });
      } else if (d.type.k === "func") {
        const isStatic = spec.sc === "static";
        let sym = scopes[0].syms.get(d.name);
        if (mode === "global" && isP("{")) {
          if (!sym || sym.kind !== "func") { sym = declareFunc(d.name, d.type, isStatic, tok); }
          else if (isStatic && !sym.f.isStatic) { }
          return parseFunctionDef(sym, d, spec, tok);
        }
        if (!sym || sym.kind !== "func") {
          if (ctx.internal) { sym = { name: d.name, kind: "func", type: d.type, f: ctx.libcF(d.name), sc: "global", tok, hdrs: ctx.curHdrs }; ctx.libc.syms.set(d.name, sym); }
          else { sym = declareFunc(d.name, d.type, isStatic, tok); scopes[0].syms.set(d.name, sym); }
        } else if (!compat(unq(sym.type), unq(d.type)) && !sym.type.noproto && !d.type.noproto && !(sym.implicit)) {
          err(tok, "conflicting types for '" + d.name + "'; have '" + tn(d.type) + "'");
        } else if (sym.implicit && !d.type.noproto) { sym.type = d.type; sym.implicit = false; }
        else if (!d.type.noproto) sym.type = d.type;
        if (mode !== "global" && mode !== "struct") scopes[scopes.length - 1].syms.set(d.name, sym);
      } else if (mode === "global") {
        const sym = declareGlobalVar(d, spec, tok);
        sym.hdrs = ctx.internal ? ctx.curHdrs : undefined;
        let init = null;
        if (isP("=")) {
          p++;
          init = parseInitializer();
          if (spec.sc === "extern") warn(tok, "'" + d.name + "' initialized and declared 'extern'");
        }
        if (ctx.internal) {
          const ls = sym.ls; ls.defined = true; ls.addr = ctx.allocLibc(szof(sym.type), algn(sym.type)); ls.libc = true;
          ctx.libc.syms.set(d.name, sym);
        } else if (spec.sc !== "extern" || init) {
          let inits = null;
          if (init) {
            inits = [];
            const r = flattenInit(sym.type, init, 0, inits, tok);
            if (r.type && r.type !== sym.type) { sym.type = r.type; sym.ls.type = r.type; }
          }
          defineGlobal(sym, tok);
          if (init) ctx.queueInit({ kind: "global", sym, inits, tok });
        }
      } else if (spec.sc === "static") {
        const sym = { name: d.name, kind: "var", type: d.type, sc: "static", ls: { name: d.name, type: d.type, defined: true, isStatic: true }, tok, refs: 0, inited: true };
        let init = null;
        if (isP("=")) { p++; init = parseInitializer(); }
        const inits = [];
        if (init) { const r = flattenInit(d.type, init, 0, inits, tok); if (r.type) { sym.type = r.type; sym.ls.type = r.type; } }
        if (sym.type.k === "arr" && sym.type.n === null) { err(tok, "array size missing in '" + d.name + "'"); sym.type = arrOf(sym.type.of, 1); }
        if (sym.type.k === "struct" && !sym.type.def.complete) err(tok, "storage size of '" + d.name + "' isn't known");
        sym.ls.addr = ctx.allocData(szof(sym.type) || 1, algn(sym.type), (fn ? fn.name + "." : "") + d.name);
        scopes[scopes.length - 1].syms.set(d.name, sym);
        if (init) ctx.queueInit({ kind: "global", sym, inits, tok });
      } else if (spec.sc === "extern") {
        const gs = scopes[0].syms.get(d.name);
        let sym;
        if (gs && gs.kind === "var") sym = gs;
        else { sym = declareGlobalVar(d, spec, tok); }
        scopes[scopes.length - 1].syms.set(d.name, sym);
      } else {
        let ty = d.type;
        if (ty.k === "void") { err(tok, "variable or field '" + d.name + "' declared void"); throw new PErr("void"); }
        const cur = scopes[scopes.length - 1];
        if (cur.syms.has(d.name) && cur.syms.get(d.name).kind !== "typedef") { err(tok, "redefinition of '" + d.name + "'"); }
        const sym = { name: d.name, kind: "var", type: ty, sc: "auto", tok, refs: 0, writes: 0, noInit: true };
        cur.syms.set(d.name, sym);
        cur.vars.push(sym);
        let init = null, inits = null, zero = false;
        if (isP("=")) {
          p++;
          sym.noInit = false;
          init = parseInitializer();
          inits = [];
          const hasList = init.t === "initlist";
          if (ty.k === "arr" || ty.k === "struct") {
            const r = flattenInit(ty, init, 0, inits, tok);
            if (r.type && r.type !== ty) { sym.type = r.type; ty = r.type; }
            zero = true;
          } else {
            if (hasList) { const r = flattenInit(ty, init, 0, inits, tok); }
            else { inits.push({ off: 0, type: unq(ty), expr: assignConv(init, ty, "initialization", init) }); }
          }
          sym.inited = true;
        }
        if (ty.k === "arr" && ty.n === null && !init) { err(tok, "array size missing in '" + d.name + "'"); sym.type = arrOf(ty.of, 1); }
        if (sym.type.k === "struct" && !sym.type.def.complete) err(tok, "storage size of '" + d.name + "' isn't known");
        if (sym.type.k === "arr" && sym.type.of.k === "struct" && !sym.type.of.def.complete) err(tok, "array type has incomplete element type");
        sym.declLine = tok.line;
        nodes.push({ t: "decl", sym, inits, zero, line: tok.line, col: tok.col, file: tok.file });
      }
      if (!accept(",")) break;
    }
    expectP(";");
    return nodes;
  }

  function parseFunctionDef(sym, d, spec, tok) {
    const ft = d.type;
    const fsym = sym.f;
    if (sym.implicit && !compat(unq(sym.type.ret), unq(ft.ret))) err(tok, "conflicting types for '" + d.name + "'; have '" + tn(ft) + "'");
    if (ft.variadic && !ctx.internal) { err(tok, "variadic functions are not supported by this simulator"); }
    if (fsym.defined) {
      if (fsym.tu === ctx.tuIndex) err(tok, "redefinition of '" + d.name + "'");
      else ctx.linkErrors.push({ kind: "multiple", name: d.name, file: ctx.curFile });
    }
    fsym.defined = true; fsym.tu = ctx.tuIndex;
    sym.type = ft;
    sym.implicit = false;
    scopes[0].syms.set(d.name, sym);
    pushScope();
    const params = [];
    const paramNames = new Set();
    ft.params.forEach((pt, i) => {
      const nm = ft.pnames[i];
      const ptok = ft.ptoks[i] || tok;
      if (!nm) { if (!ctx.internal) { err(ptok, "parameter name omitted"); } }
      const ps = { name: nm || "", kind: "var", type: pt, sc: "param", tok: ptok, refs: 1, inited: true, noWarn: true };
      if (pt.k === "struct" && !pt.def.complete) err(ptok, "parameter '" + nm + "' has incomplete type");
      if (nm) { if (paramNames.has(nm)) err(ptok, "redefinition of parameter '" + nm + "'"); scopes[scopes.length - 1].syms.set(nm, ps); paramNames.add(nm); }
      params.push(ps);
    });
    const saveFn = fn;
    fn = { name: d.name, sym, type: ft, ret: ft.ret, undecl: new Set(), paramNames, retLocal: false };
    let body = null;
    try { body = parseCompound(true); } finally { }
    const endTok = toks[p - 1];
    popScope();
    const node = { t: "fn", sym, fsym, type: ft, params, body, name: d.name, tok, endTok, file: ctx.curFile, line: tok.line, isMain: d.name === "main" };
    fn = saveFn;
    if (W("-Wall") && ft.ret.k !== "void" && canFallOff(body) && d.name !== "main") warn(endTok, "control reaches end of non-void function [-Wreturn-type]");
    if (!diag.errors.length) ctx.genFunction(node);
    else ctx.funcsParsedWithErrors = true;
    return [{ t: "fndef" }];
  }

  function canFallOff(s) {
    if (!s) return true;
    switch (s.t) {
      case "block": return s.items.length === 0 ? true : canFallOff(s.items[s.items.length - 1]) || s.items.some(x => x.t === "label");
      case "return": return false;
      case "if": return !s.b ? true : (canFallOff(s.a) || canFallOff(s.b));
      case "while": return !(s.c.t === "num" && s.c.v != 0) || hasBreak(s.body);
      case "do": return !(s.c.t === "num" && s.c.v != 0) || hasBreak(s.body);
      case "for": return !(s.c === null || (s.c.t === "num" && s.c.v != 0)) || hasBreak(s.body);
      case "switch": return true;
      default: return true;
    }
  }
  function hasBreak(s) {
    if (!s) return false;
    if (s.t === "break") return true;
    if (s.t === "block") return s.items.some(hasBreak);
    if (s.t === "if") return hasBreak(s.a) || hasBreak(s.b);
    return false;
  }

  function isDeclStart() {
    const t = tk();
    if (t.k === "kw" && TYPE_KW.has(t.v)) { return true; }
    if (isTypedefName(t)) { const n = toks[p + 1]; if (n.k === "p" && n.v === ":") return false; return true; }
    if (t.k === "id" && !known(t.v) && toks[p + 1].k === "id" && toks[p + 2] && toks[p + 2].k === "p" && /^[;=,\[]$/.test(toks[p + 2].v)) return true;
    return false;
  }

  function stmtPos(n, t) { n.line = t.line; n.col = t.col; n.file = t.file; return n; }

  function parseCompound(isFnBody) {
    const open = expectP("{");
    if (!isFnBody) pushScope();
    const items = [];
    while (!isP("}") && tk().k !== "eof") {
      try {
        if (isDeclStart()) {
          const ds = parseDeclaration("local");
          for (const d of ds) items.push(d);
        } else items.push(parseStatement());
      } catch (e) {
        if (!(e instanceof PErr)) throw e;
        sync();
      }
    }
    if (tk().k === "eof") { err(tk(), "expected declaration or statement at end of input"); }
    else p++;
    if (!isFnBody) popScope();
    return stmtPos({ t: "block", items, endLine: toks[p - 1].line }, open);
  }

  function cond(t, what) {
    const e = rv(parseExpr());
    if (!isScalar(e.type)) { err(t, "used " + (e.type.k === "struct" ? "struct " : "") + "type value where scalar is required"); throw new PErr("cond"); }
    if (W("-Wall") && e.t === "assign" && !e.paren && !e.l.paren) warn(e, "suggest parentheses around assignment used as truth value [-Wparentheses]");
    return e;
  }

  function parseStatement() {
    const t = tk();
    if (t.k === "p") {
      if (t.v === "{") return parseCompound(false);
      if (t.v === ";") { p++; return stmtPos({ t: "empty" }, t); }
    }
    if (t.k === "kw") {
      switch (t.v) {
        case "if": {
          p++; expectP("(");
          const c = cond(t); expectP(")");
          const a = parseSubStatement();
          let b = null;
          if (isK("else")) { p++; b = parseSubStatement(); }
          return stmtPos({ t: "if", c, a, b }, t);
        }
        case "while": {
          p++; expectP("(");
          const c = cond(t); expectP(")");
          loopDepth++;
          const body = parseSubStatement();
          loopDepth--;
          return stmtPos({ t: "while", c, body }, t);
        }
        case "do": {
          p++;
          loopDepth++;
          const body = parseSubStatement();
          loopDepth--;
          if (!isK("while")) expectedErr("'while'");
          p++; expectP("(");
          const c = cond(t); expectP(")"); expectP(";");
          return stmtPos({ t: "do", c, body }, t);
        }
        case "for": {
          p++; expectP("(");
          pushScope();
          let init = null, c = null, step = null;
          try {
            if (isP(";")) p++;
            else if (isDeclStart()) { const ds = parseDeclaration("local"); init = { t: "block", items: ds, noScope: true, line: t.line, col: t.col, file: t.file }; }
            else { const e = parseExpr(); expectP(";"); init = { t: "expr", e, line: e.line, col: e.col, file: t.file }; }
            if (!isP(";")) c = cond(t); expectP(";");
            if (!isP(")")) step = parseExpr(); expectP(")");
            loopDepth++;
            const body = parseSubStatement();
            loopDepth--;
            return stmtPos({ t: "for", init, c, step, body }, t);
          } finally { popScope(); }
        }
        case "switch": {
          p++; expectP("(");
          let e = rv(parseExpr()); expectP(")");
          if (e.type.k !== "int") { err(t, "switch quantity not an integer"); throw new PErr("switch"); }
          e = cast(e, promote(e.type));
          const node = stmtPos({ t: "switch", e, cases: [], hasDefault: false, body: null }, t);
          switchStack.push(node);
          loopDepth++;
          try { node.body = parseSubStatement(); } finally { switchStack.pop(); loopDepth--; }
          return node;
        }
        case "case": {
          p++;
          const e = parseCond();
          let hi = null;
          if (isP("...")) { p++; hi = parseCond(); }
          expectP(":");
          const sw = switchStack[switchStack.length - 1];
          if (!sw) { err(t, "case label not within a switch statement"); }
          const v = constVal(e, t);
          const node = stmtPos({ t: "case", v: v === null ? 0 : big(v), hi: hi ? big(constVal(hi, t)) : null }, t);
          if (sw) {
            const val = wrapInt(norm(node.v), sw.e.type);
            if (sw.cases.some(c => big(wrapInt(norm(c.v), sw.e.type)) === big(val) && c.hi === null && node.hi === null)) err(t, "duplicate case value");
            sw.cases.push(node);
          }
          node.body = parseStatementOrNothing();
          return node;
        }
        case "default": {
          p++; expectP(":");
          const sw = switchStack[switchStack.length - 1];
          if (!sw) err(t, "'default' label not within a switch statement");
          else { if (sw.hasDefault) err(t, "multiple default labels in one switch"); sw.hasDefault = true; }
          const node = stmtPos({ t: "default" }, t);
          if (sw) sw.defNode = node;
          node.body = parseStatementOrNothing();
          return node;
        }
        case "break": {
          p++; expectP(";");
          if (!loopDepth) err(t, "break statement not within loop or switch");
          return stmtPos({ t: "break" }, t);
        }
        case "continue": {
          p++; expectP(";");
          if (!loopDepth || (switchStack.length && false)) err(t, "continue statement not within a loop");
          return stmtPos({ t: "continue" }, t);
        }
        case "return": {
          p++;
          let e = null;
          if (!isP(";")) e = parseExpr();
          const semi = tk();
          expectP(";");
          const rt = fn ? fn.ret : TY.int;
          if (e) {
            if (rt.k === "void") { if (rv(e).type.k !== "void") warn(t, "'return' with a value, in function returning void"); e = null; }
            else {
              const et = tk();
              if (e.t === "addr" && e.e.t === "var" && e.e.sym.sc === "auto" || e.t === "decay" && e.e.t === "var" && e.e.sym.sc === "auto" && e.e.type.k === "arr") warn(e.t === "addr" ? e : e.e, "function returns address of local variable [-Wreturn-local-addr]");
              e = assignConv(e, unq(rt), "return", e);
            }
          } else if (rt.k !== "void") warn(t, "'return' with no value, in function returning non-void");
          return stmtPos({ t: "return", e }, t);
        }
        case "goto": { err(t, "'goto' is not supported by this simulator"); p++; if (tk().k === "id") p++; expectP(";"); return stmtPos({ t: "empty" }, t); }
        case "_Static_assert": {
          p++; expectP("(");
          const e = parseCond();
          let msg = "";
          if (accept(",")) { if (tk().k === "str") { msg = String.fromCharCode.apply(null, tk().v); p++; } }
          expectP(")"); expectP(";");
          const v = constVal(e, t);
          if (v !== null && big(v) === 0n) err(t, "static assertion failed" + (msg ? ": \"" + msg + "\"" : ""));
          return stmtPos({ t: "empty" }, t);
        }
      }
    }
    if (t.k === "id" && peekP(1, ":") && !peekP(2, ":")) { err(t, "labels are not supported by this simulator (goto is unsupported)"); p += 2; return parseStatement(); }
    const e = parseExpr();
    if (!isP(";")) expectedErr("';'", true);
    p++;
    return stmtPos({ t: "expr", e }, t);
  }
  function parseSubStatement() { return parseStatement(); }
  function parseStatementOrNothing() {
    if (isP("}")) return stmtPos({ t: "empty" }, tk());
    if (isDeclStart()) { err(tk(), "a label can only be part of a statement and a declaration is not a statement"); }
    return parseStatement();
  }

  function parseTop() {
    while (tk().k !== "eof") {
      try {
        if (isP(";")) { p++; continue; }
        if (isK("_Static_assert")) { parseStatement(); continue; }
        if (isK("asm") || isK("__asm__")) { err(tk(), "inline assembly is not supported by this simulator"); sync(); continue; }
        parseDeclaration("global");
      } catch (e) {
        if (!(e instanceof PErr)) throw e;
        sync();
        if (isP("}")) p++;
      }
    }
  }

  const api = { parseTop, scopes, parseExpr, parseTypeName, setFn: f => { fn = f; }, rv, lookup, pos: () => p, setPos: v => { p = v; }, tk, cast, assignConv };
  return api;
}


const OPN = ["NOP", "PUSH", "PUSHK", "LADDR", "GADDR", "DUP", "POP", "SWAP",
  "LD8S", "LD8U", "LD16S", "LD16U", "LD32S", "LD32U", "LD64S", "LD64U", "LDF32", "LDF64",
  "LLD32S", "LLD32U", "LLD64S", "LLD64U", "LLDF64", "LLD8S", "LLD8U",
  "ST8", "ST16", "ST32", "ST64", "STF32", "STF64", "STN8", "STN16", "STN32", "STN64", "STNF32", "STNF64",
  "MEMCPY", "MEMZERO", "RMW", "RMWN", "ARMW", "LINC32", "LNOT", "LT", "LE", "GT", "GE", "EQ", "NE", "CONV", "TOBOOL",
  "JMP", "JZ", "JNZ", "JLT", "JLE", "JGT", "JGE", "JEQ", "JNE", "JNLT", "JNLE", "JNGT", "JNGE", "JNEQ", "JNNE",
  "CALL", "CALLI", "CALLB", "RET", "ENTER", "HALT", "ATOMIC", "STL32", "STL64", "SIGRET", "RMWFIN"];
const CLASSES = ["I", "U", "L", "Q", "F", "D"];
["ADD", "SUB", "MUL", "DIV"].forEach(n => CLASSES.forEach(c => OPN.push(n + "_" + c)));
["MOD", "AND", "OR", "XOR", "SHL", "SHR", "NOT"].forEach(n => CLASSES.slice(0, 4).forEach(c => OPN.push(n + "_" + c)));
CLASSES.forEach(c => OPN.push("NEG_" + c));
const OP = {};
OPN.forEach((n, i) => { OP[n] = i; });
const LDOPS = [OP.LD8S, OP.LD8U, OP.LD16S, OP.LD16U, OP.LD32S, OP.LD32U, OP.LD64S, OP.LD64U, OP.LDF32, OP.LDF64];
const STOPS = [OP.ST8, OP.ST8, OP.ST16, OP.ST16, OP.ST32, OP.ST32, OP.ST64, OP.ST64, OP.STF32, OP.STF64];
const STNOPS = [OP.STN8, OP.STN8, OP.STN16, OP.STN16, OP.STN32, OP.STN32, OP.STN64, OP.STN64, OP.STNF32, OP.STNF64];
const LLDMAP = {};
LLDMAP[OP.LD32S] = OP.LLD32S; LLDMAP[OP.LD32U] = OP.LLD32U; LLDMAP[OP.LD64S] = OP.LLD64S; LLDMAP[OP.LD64U] = OP.LLD64U; LLDMAP[OP.LDF64] = OP.LLDF64; LLDMAP[OP.LD8S] = OP.LLD8S; LLDMAP[OP.LD8U] = OP.LLD8U;
const CMPJ = {}; CMPJ[OP.LT] = [OP.JLT, OP.JNLT]; CMPJ[OP.LE] = [OP.JLE, OP.JNLE]; CMPJ[OP.GT] = [OP.JGT, OP.JNGT]; CMPJ[OP.GE] = [OP.JGE, OP.JNGE]; CMPJ[OP.EQ] = [OP.JEQ, OP.JNEQ]; CMPJ[OP.NE] = [OP.JNE, OP.JNNE];
const JUMPOPS = new Set([OP.JMP, OP.JZ, OP.JNZ, OP.JLT, OP.JLE, OP.JGT, OP.JGE, OP.JEQ, OP.JNE, OP.JNLT, OP.JNLE, OP.JNGT, OP.JNGE, OP.JNEQ, OP.JNNE]);

const TEXT_BASE = 0x555555555129;
const RO_BASE = 0x555555556004;
const DATA_BASE = 0x555555558010;
const LIBC_BASE = 0x7ffff7e19000;
const LIBC_FUNC_BASE = 0x7ffff7c50000;
const HEAP_BASE0 = 0x555555559000;

class Emitter {
  constructor() { this.ops = []; this.A = []; this.B = []; this.LN = []; this.FI = []; this.ST = []; this.line = 0; this.file = 0; this.lastLabel = -1; this.pendingStmt = false; }
  here() { return this.ops.length; }
  emit(op, a, b) {
    const ops = this.ops;
    const n = ops.length;
    const prev = n > 0 && n > this.lastLabel ? ops[n - 1] : -1;
    if (prev === OP.LADDR && LLDMAP[op] !== undefined) { ops[n - 1] = LLDMAP[op]; return n - 1; }
    if (op === OP.POP && prev >= OP.ST8 && prev <= OP.STF64) { ops[n - 1] = prev - OP.ST8 + OP.STN8; return n - 1; }
    if (op === OP.JZ && CMPJ[prev] && n - 1 >= this.lastLabel) { ops[n - 1] = CMPJ[prev][1]; this.A[n - 1] = a; return n - 1; }
    if (op === OP.JNZ && CMPJ[prev] && n - 1 >= this.lastLabel) { ops[n - 1] = CMPJ[prev][0]; this.A[n - 1] = a; return n - 1; }
    ops.push(op); this.A.push(a === undefined ? 0 : a); this.B.push(b === undefined ? null : b);
    this.LN.push(this.line); this.FI.push(this.file); this.ST.push(this.pendingStmt ? 1 : 0);
    this.pendingStmt = false;
    return n;
  }
}

function newLabel() { return { pc: -1, refs: [] }; }

function genProgramFunctions(ctx) {
  const E = ctx.E;
  let F = null;

  function bind(L) {
    L.pc = E.here();
    E.lastLabel = L.pc;
    for (const r of L.refs) E.A[r] = L.pc;
    L.refs = [];
  }
  function jmp(op, L) {
    const pc = E.emit(op, L.pc);
    if (L.pc < 0) L.refs.push(pc);
    return pc;
  }
  function align(n, a) { return Math.ceil(n / a) * a; }
  function alloc(size, al) {
    F.cur = align(F.cur + Math.max(size, 1), Math.max(al, 1));
    if (F.cur > F.max) F.max = F.cur;
    return F.cur;
  }
  function pushNum(v) { if (typeof v === "bigint") E.emit(OP.PUSHK, 0, v); else E.emit(OP.PUSH, v); }

  function genConv(from, to) {
    if (to.k === "void") return;
    if (to.k === "int" && to.bool) { if (!(from.k === "int" && from.bool)) E.emit(OP.TOBOOL); return; }
    if (from.k === "struct" || to.k === "struct") return;
    const fromF = from.k === "float", toF = to.k === "float";
    if (fromF && toF) { if (from.size !== to.size && to.size === 4) E.emit(OP.CONV, 8, 1); return; }
    if (toF) { E.emit(OP.CONV, to.size === 4 ? 8 : 9, 0); return; }
    if (fromF) { E.emit(OP.CONV, tcode(to), 1); return; }
    const sr = rangeOf(from), dr = rangeOf(to);
    if (sr[0] >= dr[0] && sr[1] <= dr[1]) return;
    E.emit(OP.CONV, tcode(to), 0);
  }
  function rangeOf(t) {
    if (t.k === "ptr" || t.k === "arr" || t.k === "func") return [0n, (1n << 64n) - 1n];
    const bits = BigInt(t.size * 8);
    return t.signed ? [-(1n << (bits - 1n)), (1n << (bits - 1n)) - 1n] : [0n, (1n << bits) - 1n];
  }

  function genAddr(n) {
    switch (n.t) {
      case "var": {
        const s = n.sym;
        if (s.kind === "func") { E.emit(OP.PUSH, s.f.addr); return; }
        if (s.sc === "auto" || s.sc === "param") { E.emit(OP.LADDR, s.off); return; }
        const ls = s.ls;
        if (ls.addr !== undefined) E.emit(OP.GADDR, ls.addr);
        else { const pc = E.emit(OP.GADDR, 0); ctx.fixups.push({ pc, kind: "var", ls, line: n.line, file: ctx.curFile, fn: F.name }); }
        return;
      }
      case "deref": gen(n.e); return;
      case "member": genAddr(n.e); if (n.off) { E.emit(OP.PUSH, n.off); E.emit(OP.ADD_Q); } return;
      case "str": E.emit(OP.PUSH, n.addr); return;
      case "decay": genAddr(n.e); return;
      case "clit": genClit(n); return;
      case "call": gen(n); return;
      case "cond": { const Lf = newLabel(), Le = newLabel(); genBranch(n.c, Lf, false); genAddr(n.a); jmp(OP.JMP, Le); bind(Lf); genAddr(n.b); bind(Le); return; }
      case "comma": genDiscard(n.a); genAddr(n.b); return;
      case "assign": gen(n); return;
      case "cast": gen(n.e); return;
      default: throw new Error("genAddr: unsupported node " + n.t);
    }
  }

  function genLoadFrom(type) {
    if (type.k === "arr" || type.k === "struct" || type.k === "func") return;
    E.emit(LDOPS[tcode(type)]);
  }

  function genClit(n) {
    const off = alloc(szof(n.type), algn(n.type));
    E.emit(OP.LADDR, off); E.emit(OP.MEMZERO, szof(n.type));
    genInitEntries(n.inits, () => 0, off);
    E.emit(OP.LADDR, off);
  }

  function genInitEntries(inits, _, baseOff, absBase) {
    for (const e of inits) {
      if (e.zero && !e.expr && !e.str) {
        if (isScalar(e.type)) { pushAddrFor(e.off, baseOff, absBase); pushNum(0); E.emit(STNOPS[tcode(e.type)]); }
        continue;
      }
      if (e.str) {
        const cnt = Math.min(e.str.length + 1, e.n);
        const bytes = e.str.slice(0, cnt);
        if (cnt > e.str.length) bytes.push(0);
        const addr = ctx.strAddr(e.str);
        pushAddrFor(e.off, baseOff, absBase); E.emit(OP.PUSH, addr); E.emit(OP.MEMCPY, cnt); E.emit(OP.POP);
        continue;
      }
      if (e.agg) { pushAddrFor(e.off, baseOff, absBase); gen(e.expr); E.emit(OP.MEMCPY, szof(e.type)); E.emit(OP.POP); continue; }
      pushAddrFor(e.off, baseOff, absBase);
      gen(e.expr);
      E.emit(STNOPS[tcode(e.type)]);
    }
  }
  function pushAddrFor(off, baseOff, absBase) {
    if (absBase !== undefined) E.emit(OP.GADDR, absBase + off);
    else E.emit(OP.LADDR, baseOff - off);
  }

  function splitRmw(l) { return !l.type.at && !(l.t === "var" && (l.sym.sc === "auto" || l.sym.sc === "param")); }

  function gen(n) {
    switch (n.t) {
      case "num": pushNum(n.v); return;
      case "str": E.emit(OP.PUSH, n.addr); return;
      case "var": {
        const s = n.sym;
        if (s.kind === "func") { E.emit(OP.PUSH, s.f.addr); return; }
        genAddr(n);
        genLoadFrom(n.type);
        return;
      }
      case "decay": genAddr(n.e); return;
      case "addr": genAddr(n.e); return;
      case "deref": gen(n.e); genLoadFrom(n.type); return;
      case "member": genAddr(n); genLoadFrom(n.type); return;
      case "clit": genClit(n); genLoadFrom(n.type); return;
      case "padd": {
        gen(n.p);
        if (n.i.t === "num") { pushNum(wrapInt(norm(big(n.i.v) * BigInt(n.size) * BigInt(n.sign)), TY.long)); E.emit(OP.ADD_Q); return; }
        gen(n.i);
        if (n.size !== 1) { E.emit(OP.PUSH, n.size); E.emit(OP.MUL_L); }
        E.emit(n.sign > 0 ? OP.ADD_Q : OP.SUB_Q);
        return;
      }
      case "pdiff": {
        gen(n.l); gen(n.r); E.emit(OP.SUB_L);
        if (n.size !== 1) { E.emit(OP.PUSH, n.size); E.emit(OP.DIV_L); }
        return;
      }
      case "bin": {
        gen(n.l); gen(n.r);
        const c = cls(n.ct);
        const nm = n.op;
        if (nm === "lt") E.emit(OP.LT); else if (nm === "le") E.emit(OP.LE); else if (nm === "gt") E.emit(OP.GT); else if (nm === "ge") E.emit(OP.GE); else if (nm === "eq") E.emit(OP.EQ); else if (nm === "ne") E.emit(OP.NE);
        else E.emit(OP[nm.toUpperCase() + "_" + c]);
        return;
      }
      case "unary": gen(n.e); E.emit(OP[(n.op === "neg" ? "NEG_" : "NOT_") + cls(n.type)]); return;
      case "lnot": gen(n.e); E.emit(OP.LNOT); return;
      case "land": case "lor": {
        const Lx = newLabel(), Le = newLabel();
        if (n.t === "land") { genBranch(n.l, Lx, false); gen(n.r); E.emit(OP.TOBOOL); jmp(OP.JMP, Le); bind(Lx); E.emit(OP.PUSH, 0); bind(Le); }
        else { genBranch(n.l, Lx, true); gen(n.r); E.emit(OP.TOBOOL); jmp(OP.JMP, Le); bind(Lx); E.emit(OP.PUSH, 1); bind(Le); }
        return;
      }
      case "cond": {
        const Lf = newLabel(), Le = newLabel();
        genBranch(n.c, Lf, false); gen(n.a); genConvIfNeeded(n.a.type, n.type); jmp(OP.JMP, Le); bind(Lf); gen(n.b); genConvIfNeeded(n.b.type, n.type); bind(Le);
        return;
      }
      case "comma": genDiscard(n.a); gen(n.b); return;
      case "cast": gen(n.e); genConv(n.e.type, n.type); return;
      case "assign": {
        if (n.type.k === "struct") { genAddr(n.l); gen(n.r); E.emit(OP.MEMCPY, szof(n.type)); return; }
        genAddr(n.l); gen(n.r); E.emit(STOPS[tcode(n.type)]);
        return;
      }
      case "opassign": genOpAssign(n); return;
      case "incdec": {
        genAddr(n.l);
        const t = n.l.type;
        if (splitRmw(n.l)) { E.emit(OP.DUP); E.emit(LDOPS[tcode(t)]); E.emit(OP.RMWFIN, tcode(t), { pre: n.pre, keep: true, d: t.k === "float" ? n.d : n.d * n.size }); return; }
        E.emit(OP.RMW, tcode(t), { pre: n.pre, d: t.k === "float" ? n.d : n.d * n.size });
        return;
      }
      case "call": genCall(n); return;
      case "atomic": for (const a of n.args) gen(a); E.emit(OP.ATOMIC, n.tc, n.name); return;
      default: throw new Error("gen: unsupported node " + n.t);
    }
  }
  function genConvIfNeeded(from, to) { if (!sameIntRep(from, to) && from.k !== "struct" && to.k !== "void") genConv(from, to); }

  function genOpAssign(n) {
    const lt = n.l.type;
    if (lt.at && lt.k === "int" && !n.ptr) {
      genAddr(n.l); gen(n.r);
      E.emit(OP.ARMW, tcode(lt), n.op);
      return;
    }
    genAddr(n.l);
    E.emit(OP.DUP);
    genLoadFrom(lt);
    if (n.ptr) {
      gen(n.r);
      if (n.size !== 1) { E.emit(OP.PUSH, n.size); E.emit(OP.MUL_L); }
      E.emit(n.op === "add" ? OP.ADD_Q : OP.SUB_Q);
      E.emit(STOPS[7]);
      return;
    }
    genConv(lt, n.ct);
    gen(n.r);
    const c = cls(n.ct);
    E.emit(OP[n.op.toUpperCase() + "_" + c]);
    genConv(n.ct, lt);
    E.emit(STOPS[tcode(lt)]);
  }

  function genBranch(n, L, sense) {
    if (n.t === "land") {
      if (!sense) { genBranch(n.l, L, false); genBranch(n.r, L, false); }
      else { const skip = newLabel(); genBranch(n.l, skip, false); genBranch(n.r, L, true); bind(skip); }
      return;
    }
    if (n.t === "lor") {
      if (sense) { genBranch(n.l, L, true); genBranch(n.r, L, true); }
      else { const skip = newLabel(); genBranch(n.l, skip, true); genBranch(n.r, L, false); bind(skip); }
      return;
    }
    if (n.t === "lnot") { genBranch(n.e, L, !sense); return; }
    if (n.t === "num" && n.type.k !== "ptr") { if ((n.v != 0) === sense) jmp(OP.JMP, L); return; }
    gen(n);
    if (n.type.k === "float") E.emit(OP.TOBOOL);
    jmp(sense ? OP.JNZ : OP.JZ, L);
  }

  function hasSideEffects(n) {
    if (!n || typeof n !== "object") return false;
    if (n.t === "call" || n.t === "assign" || n.t === "opassign" || n.t === "incdec" || n.t === "atomic") return true;
    if (hasSideEffects(n.e) || hasSideEffects(n.l) || hasSideEffects(n.r) || hasSideEffects(n.a) || hasSideEffects(n.b) || hasSideEffects(n.c) || hasSideEffects(n.p) || hasSideEffects(n.i)) return true;
    if (n.args) for (const x of n.args) if (hasSideEffects(x)) return true;
    return false;
  }
  function genCall(n) {
    const ft = n.ftype;
    const retStruct = ft.ret.k === "struct";
    let tmp = 0;
    if (retStruct) { tmp = alloc(szof(ft.ret), algn(ft.ret)); E.emit(OP.LADDR, tmp); }
    const direct = n.f.t === "decay" && n.f.e.t === "var" && n.f.e.sym.kind === "func" ? n.f.e.sym : null;
    if (n.args.length >= 2 && n.args.some(hasSideEffects)) {
      const temps = new Array(n.args.length);
      for (let i = n.args.length - 1; i >= 0; i--) {
        const a = n.args[i];
        const ty = a.type.k === "struct" ? TY.ulong : a.type;
        temps[i] = alloc(8, 8);
        E.emit(OP.LADDR, temps[i]); gen(a); E.emit(STNOPS[tcode(ty)]);
      }
      for (let i = 0; i < n.args.length; i++) {
        const a = n.args[i];
        const ty = a.type.k === "struct" ? TY.ulong : a.type;
        E.emit(OP.LADDR, temps[i]); E.emit(LDOPS[tcode(ty)]);
      }
    } else for (const a of n.args) gen(a);
    const nargs = n.args.length + (retStruct ? 1 : 0);
    if (direct) {
      const fs = direct.f;
      if (fs.builtin && !fs.userOverride) E.emit(OP.CALLB, nargs, { fn: fs.builtin, sig: n.sig, retStruct });
      else {
        const pc = E.emit(OP.CALL, 0, fs);
        ctx.fixups.push({ pc, kind: "call", fsym: fs, nargs, sig: n.sig, line: n.line, file: ctx.curFile, fn: F.name, retStruct });
      }
    } else {
      gen(n.f);
      E.emit(OP.CALLI, nargs, { sig: n.sig });
    }
    if (retStruct && false) E.emit(OP.LADDR, tmp);
  }

  function genDiscard(n) {
    switch (n.t) {
      case "assign":
        if (n.type.k === "struct") { gen(n); E.emit(OP.POP); return; }
        genAddr(n.l); gen(n.r); E.emit(STNOPS[tcode(n.type)]);
        return;
      case "incdec": {
        const l = n.l;
        if (l.t === "var" && (l.sym.sc === "auto" || l.sym.sc === "param") && l.type.k === "int" && l.type.size === 4 && l.type.signed && !l.type.bool) { E.emit(OP.LINC32, l.sym.off, n.d); return; }
        genAddr(n.l);
        const t = n.l.type;
        if (splitRmw(n.l)) { E.emit(OP.DUP); E.emit(LDOPS[tcode(t)]); E.emit(OP.RMWFIN, tcode(t), { keep: false, d: t.k === "float" ? n.d : n.d * n.size }); return; }
        E.emit(OP.RMWN, tcode(t), { d: t.k === "float" ? n.d : n.d * n.size });
        return;
      }
      case "opassign": {
        const l = n.l;
        if (!n.ptr && l.t === "var" && (l.sym.sc === "auto" || l.sym.sc === "param") && l.type.k === "int" && l.type.size === 4 && l.type.signed && !l.type.bool && n.r.t === "num" && (n.op === "add" || n.op === "sub") && Math.abs(Number(n.r.v)) < 1e9 && n.ct.k === "int" && n.ct.size === 4 && n.ct.signed) { E.emit(OP.LINC32, l.sym.off, n.op === "add" ? Number(n.r.v) : -Number(n.r.v)); return; }
        gen(n); E.emit(OP.POP); return;
      }
      case "comma": genDiscard(n.a); genDiscard(n.b); return;
      case "cast": if (n.type.k === "void") { genDiscard(n.e); return; } break;
      case "num": return;
    }
    gen(n);
    E.emit(OP.POP);
  }

  function setLine(n) { if (n && n.line) E.line = n.line; }

  function genStmt(s) {
    if (s.line) E.line = s.line;
    switch (s.t) {
      case "block": {
        const mark = F.cur;
        const bstart = E.here();
        F.scopeVars.push([]);
        E.pendingStmt = false;
        for (const it of s.items) genStmt(it);
        const vars = F.scopeVars.pop();
        const end = E.here();
        for (const v of vars) { v.endPc = end; v.blockStart = bstart; }
        if (!s.noScope) F.cur = mark;
        return;
      }
      case "empty": return;
      case "expr": E.pendingStmt = true; genDiscard(s.e); return;
      case "decl": genDecl(s); return;
      case "if": {
        E.pendingStmt = true;
        const Lelse = newLabel(), Lend = newLabel();
        genBranch(s.c, Lelse, false);
        genStmt(s.a);
        if (s.b) { jmp(OP.JMP, Lend); bind(Lelse); genStmt(s.b); bind(Lend); }
        else bind(Lelse);
        return;
      }
      case "while": {
        const Lbody = newLabel(), Lcond = newLabel(), Lend = newLabel();
        E.pendingStmt = true;
        jmp(OP.JMP, Lcond);
        bind(Lbody);
        F.loops.push({ brk: Lend, cont: Lcond });
        genStmt(s.body);
        F.loops.pop();
        bind(Lcond);
        if (s.c.line) E.line = s.c.line;
        E.pendingStmt = true;
        genBranch(s.c, Lbody, true);
        bind(Lend);
        return;
      }
      case "do": {
        const Lbody = newLabel(), Lcond = newLabel(), Lend = newLabel();
        bind(Lbody);
        F.loops.push({ brk: Lend, cont: Lcond });
        E.pendingStmt = true;
        genStmt(s.body);
        F.loops.pop();
        bind(Lcond);
        if (s.c.line) E.line = s.c.line;
        genBranch(s.c, Lbody, true);
        bind(Lend);
        return;
      }
      case "for": {
        const mark = F.cur;
        const bstart = E.here();
        F.scopeVars.push([]);
        if (s.init) genStmt(s.init);
        const Lbody = newLabel(), Lcond = newLabel(), Lcont = newLabel(), Lend = newLabel();
        if (s.c) jmp(OP.JMP, Lcond);
        bind(Lbody);
        F.loops.push({ brk: Lend, cont: Lcont });
        genStmt(s.body);
        F.loops.pop();
        bind(Lcont);
        if (s.step) { E.line = s.step.line || s.line; E.pendingStmt = true; genDiscard(s.step); }
        bind(Lcond);
        if (s.c) { E.line = s.c.line || s.line; E.pendingStmt = true; genBranch(s.c, Lbody, true); }
        else jmp(OP.JMP, Lbody);
        bind(Lend);
        const vars = F.scopeVars.pop();
        const end = E.here();
        for (const v of vars) { v.endPc = end; v.blockStart = bstart; }
        F.cur = mark;
        return;
      }
      case "switch": {
        E.pendingStmt = true;
        const tmp = alloc(8, 8);
        E.emit(OP.LADDR, tmp);
        gen(s.e);
        E.emit(OP.STN64);
        const Lend = newLabel();
        for (const c of s.cases) c.label = newLabel();
        const def = s.defNode;
        if (def) def.label = newLabel();
        const et = s.e.type;
        for (const c of s.cases) {
          if (c.hi !== null) {
            const Lskip = newLabel();
            E.emit(OP.LLD64S, tmp); pushNum(wrapInt(norm(c.v), et)); E.emit(OP.LT); jmp(OP.JNZ, Lskip);
            E.emit(OP.LLD64S, tmp); pushNum(wrapInt(norm(c.hi), et)); E.emit(OP.LE); jmp(OP.JNZ, c.label);
            bind(Lskip);
          } else {
            E.emit(OP.LLD64S, tmp); pushNum(wrapInt(norm(c.v), et)); E.emit(OP.EQ); jmp(OP.JNZ, c.label);
          }
        }
        jmp(OP.JMP, def ? def.label : Lend);
        F.loops.push({ brk: Lend, cont: null, sw: true });
        genStmt(s.body);
        F.loops.pop();
        bind(Lend);
        return;
      }
      case "case": case "default": bind(s.label); genStmt(s.body); return;
      case "break": E.pendingStmt = true; jmp(OP.JMP, F.loops[F.loops.length - 1].brk); return;
      case "continue": {
        E.pendingStmt = true;
        for (let i = F.loops.length - 1; i >= 0; i--) if (F.loops[i].cont) { jmp(OP.JMP, F.loops[i].cont); return; }
        return;
      }
      case "return": {
        E.pendingStmt = true;
        if (s.e) {
          if (F.retStruct) { E.emit(OP.LLD64U, F.retSlot); gen(s.e); E.emit(OP.MEMCPY, szof(F.retType)); }
          else gen(s.e);
        } else E.emit(OP.PUSH, 0);
        E.emit(OP.RET);
        return;
      }
      default: throw new Error("genStmt: " + s.t);
    }
  }

  function genDecl(s) {
    const sym = s.sym;
    sym.off = alloc(szof(sym.type), algn(sym.type));
    const info = { name: sym.name, type: sym.type, off: sym.off, startPc: E.here(), endPc: -1, line: s.line };
    F.scopeVars[F.scopeVars.length - 1].push(info);
    F.fi.locals.push(info);
    E.pendingStmt = true;
    if (!s.inits) return;
    if (s.zero) { E.emit(OP.LADDR, sym.off); E.emit(OP.MEMZERO, szof(sym.type)); }
    for (const e of s.inits) {
      if (e.zero && !e.expr && !e.str) { if (isScalar(e.type)) { E.emit(OP.LADDR, sym.off - e.off); pushNum(0); E.emit(STNOPS[tcode(e.type)]); } continue; }
      if (e.str) {
        const cnt = Math.min(e.str.length + 1, e.n);
        E.emit(OP.LADDR, sym.off - e.off); E.emit(OP.PUSH, ctx.strAddr(e.str)); E.emit(OP.MEMCPY, cnt); E.emit(OP.POP);
        continue;
      }
      if (e.agg) { E.emit(OP.LADDR, sym.off - e.off); gen(e.expr); E.emit(OP.MEMCPY, szof(e.type)); E.emit(OP.POP); continue; }
      E.emit(OP.LADDR, sym.off - e.off);
      gen(e.expr);
      E.emit(STNOPS[tcode(e.type)]);
    }
  }

  function beginFunction(name, retType, file, line) {
    F = { name, cur: 0, max: 0, loops: [], scopeVars: [[]], retType, retStruct: retType.k === "struct", retSlot: 0, fi: null };
    const fi = { name, entry: E.here(), end: 0, frameSize: 0, params: [], locals: [], file: ctx.curFile, fileIdx: E.file, line, retType, bodyPc: 0 };
    F.fi = fi;
    return fi;
  }

  ctx.genFunction = function (node) {
    E.file = ctx.fileIdx(node.file);
    const fi = beginFunction(node.name, node.type.ret, node.file, node.line);
    fi.sym = node.sym;
    fi.type = node.type;
    E.line = node.line;
    const enterPc = E.emit(OP.ENTER, 0, fi);
    if (F.retStruct) { F.retSlot = alloc(8, 8); fi.params.push({ name: "", type: ptrTo(TY.void), off: F.retSlot, tc: 7, hidden: true }); }
    for (const ps of node.params) {
      ps.off = alloc(szof(ps.type), algn(ps.type));
      fi.params.push({ name: ps.name, type: ps.type, off: ps.off, tc: tcode(ps.type), struct: ps.type.k === "struct" ? szof(ps.type) : 0 });
    }
    fi.bodyPc = E.here();
    E.pendingStmt = true;
    for (const it of node.body.items) genStmt(it);
    E.line = node.endTok ? node.endTok.line : E.line;
    E.emit(OP.PUSH, 0);
    E.emit(OP.RET);
    fi.end = E.here();
    fi.frameSize = align(F.max, 16);
    E.A[enterPc] = fi.frameSize;
    fi.endLine = E.line;
    for (const v of fi.locals) if (v.endPc < 0) { v.endPc = fi.end; v.blockStart = fi.bodyPc; }
    node.fsym.entry = fi.entry;
    node.fsym.fi = fi;
    ctx.funcs.push(fi);
    F = null;
  };

  ctx.genInit = function (items) {
    const fi = beginFunction("__init", TY.void, ctx.curFile, 0);
    const enterPc = E.emit(OP.ENTER, 0, fi);
    for (const it of items) {
      E.line = it.tok ? it.tok.line : 0;
      E.file = ctx.fileIdx(it.tok ? it.tok.file : ctx.curFile);
      E.pendingStmt = true;
      genInitEntries(it.inits, null, 0, it.sym.ls.addr);
    }
    E.emit(OP.PUSH, 0);
    E.emit(OP.RET);
    fi.end = E.here();
    fi.frameSize = align(F.max, 16);
    E.A[enterPc] = fi.frameSize;
    fi.internal = true;
    ctx.funcs.push(fi);
    F = null;
    return fi;
  };

  ctx.genExprSnippet = function (node, wantAddr) {
    const fi = beginFunction("__expr", TY.void, "", 0);
    F.fi = fi;
    F.cur = ctx.exprFrameBase || 0;
    F.max = F.cur;
    const start = E.here();
    if (wantAddr) genAddr(node); else gen(node);
    E.emit(OP.HALT);
    return { start, frameExtra: F.max };
  };
}


const FILE_STDIN = LIBC_BASE + 0x100, FILE_STDOUT = LIBC_BASE + 0x200, FILE_STDERR = LIBC_BASE + 0x300, ERRNO_ADDR = LIBC_BASE + 0x3f0, LIBC_SIZE = 0x2000;

const PRELUDE = [
  ["stddef.h stdio.h stdlib.h string.h unistd.h time.h sys/types.h wchar.h signal.h sys/stat.h fcntl.h pthread.h semaphore.h sys/mman.h inttypes.h strings.h sys/time.h sys/wait.h", "typedef unsigned long size_t;"],
  ["unistd.h sys/types.h stdio.h stdlib.h sys/uio.h sys/stat.h fcntl.h inttypes.h sys/mman.h", "typedef long ssize_t;"],
  ["sys/types.h unistd.h sys/wait.h signal.h fcntl.h pthread.h sched.h sys/stat.h stdlib.h time.h", "typedef int pid_t;"],
  ["stddef.h", "typedef long ptrdiff_t; typedef long max_align_t;"],
  ["stddef.h stdlib.h wchar.h", "typedef int wchar_t;"],
  ["time.h sys/types.h sys/stat.h sys/time.h signal.h pthread.h", "typedef long time_t; typedef long suseconds_t; typedef int clockid_t;"],
  ["time.h sys/types.h sys/times.h", "typedef long clock_t;"],
  ["sys/types.h unistd.h stdio.h fcntl.h sys/stat.h sys/mman.h", "typedef long off_t; typedef unsigned int mode_t; typedef unsigned int uid_t; typedef unsigned int gid_t; typedef unsigned long ino_t; typedef unsigned long dev_t; typedef unsigned long nlink_t; typedef long blksize_t; typedef long blkcnt_t;"],
  ["stdint.h inttypes.h sys/types.h stddef.h", "typedef signed char int8_t; typedef short int16_t; typedef int int32_t; typedef long int64_t; typedef unsigned char uint8_t; typedef unsigned short uint16_t; typedef unsigned int uint32_t; typedef unsigned long uint64_t; typedef long intptr_t; typedef unsigned long uintptr_t; typedef long intmax_t; typedef unsigned long uintmax_t; typedef signed char int_least8_t; typedef short int_least16_t; typedef int int_least32_t; typedef long int_least64_t; typedef unsigned char uint_least8_t; typedef unsigned short uint_least16_t; typedef unsigned int uint_least32_t; typedef unsigned long uint_least64_t; typedef signed char int_fast8_t; typedef long int_fast16_t; typedef long int_fast32_t; typedef long int_fast64_t; typedef unsigned char uint_fast8_t; typedef unsigned long uint_fast16_t; typedef unsigned long uint_fast32_t; typedef unsigned long uint_fast64_t;"],
  ["stdio.h stdlib.h", "struct _IO_FILE { char __pad[216]; }; typedef struct _IO_FILE FILE;"],
  ["signal.h sys/types.h", "typedef struct { unsigned long __val[16]; } sigset_t; typedef int sig_atomic_t; typedef void (*sighandler_t)(int); typedef void (*sig_t)(int);"],
  ["signal.h", "struct sigaction { union { void (*sa_handler)(int); void (*sa_sigaction)(int, void *, void *); }; sigset_t sa_mask; int sa_flags; void (*sa_restorer)(void); };"],
  ["time.h sys/time.h pthread.h sched.h signal.h unistd.h sys/stat.h semaphore.h", "struct timespec { long tv_sec; long tv_nsec; };"],
  ["sys/time.h time.h", "struct timeval { long tv_sec; long tv_usec; }; struct timezone { int tz_minuteswest; int tz_dsttime; };"],
  ["time.h", "struct tm { int tm_sec; int tm_min; int tm_hour; int tm_mday; int tm_mon; int tm_year; int tm_wday; int tm_yday; int tm_isdst; long tm_gmtoff; const char *tm_zone; };"],
  ["sys/stat.h", "struct stat { unsigned long st_dev; unsigned long st_ino; unsigned long st_nlink; unsigned int st_mode; unsigned int st_uid; unsigned int st_gid; int __pad0; unsigned long st_rdev; long st_size; long st_blksize; long st_blocks; struct timespec st_atim; struct timespec st_mtim; struct timespec st_ctim; long __unused[3]; };"],
  ["stdlib.h", "typedef struct { int quot; int rem; } div_t; typedef struct { long quot; long rem; } ldiv_t; typedef struct { long long quot; long long rem; } lldiv_t;"],
  ["pthread.h", "typedef unsigned long pthread_t; typedef union { char __size[40]; long __align; } pthread_mutex_t; typedef union { char __size[4]; int __align; } pthread_mutexattr_t; typedef union { char __size[48]; long long __align; } pthread_cond_t; typedef union { char __size[4]; int __align; } pthread_condattr_t; typedef union { char __size[56]; long __align; } pthread_attr_t; typedef union { char __size[32]; long __align; } pthread_barrier_t; typedef union { char __size[4]; int __align; } pthread_barrierattr_t; typedef union { char __size[56]; long __align; } pthread_rwlock_t; typedef union { char __size[8]; long __align; } pthread_rwlockattr_t; typedef unsigned int pthread_key_t; typedef int pthread_once_t;"],
  ["semaphore.h", "typedef union { char __size[32]; long __align; } sem_t;"],
  ["stdatomic.h", "typedef _Atomic int atomic_int; typedef _Atomic unsigned int atomic_uint; typedef _Atomic long atomic_long; typedef _Atomic unsigned long atomic_ulong; typedef _Atomic long long atomic_llong; typedef _Atomic _Bool atomic_bool; typedef _Atomic char atomic_char; typedef _Atomic short atomic_short; typedef _Atomic unsigned long atomic_size_t; typedef int memory_order;"],
  ["stdio.h", "extern FILE *stdin; extern FILE *stdout; extern FILE *stderr; int printf(const char *, ...); int fprintf(FILE *, const char *, ...); int sprintf(char *, const char *, ...); int snprintf(char *, size_t, const char *, ...); int dprintf(int, const char *, ...); int puts(const char *); int putchar(int); int fputs(const char *, FILE *); int fputc(int, FILE *); int putc(int, FILE *); int getchar(void); int fgetc(FILE *); int getc(FILE *); char *fgets(char *, int, FILE *); int ungetc(int, FILE *); int scanf(const char *, ...); int sscanf(const char *, const char *, ...); int fscanf(FILE *, const char *, ...); void perror(const char *); FILE *fopen(const char *, const char *); int fclose(FILE *); size_t fread(void *, size_t, size_t, FILE *); size_t fwrite(const void *, size_t, size_t, FILE *); int fseek(FILE *, long, int); long ftell(FILE *); void rewind(FILE *); int feof(FILE *); int ferror(FILE *); void clearerr(FILE *); int fflush(FILE *); int remove(const char *); int rename(const char *, const char *); int setvbuf(FILE *, char *, int, size_t); void setbuf(FILE *, char *); int fileno(FILE *); FILE *fdopen(int, const char *); ssize_t getline(char **, size_t *, FILE *);"],
  ["stdlib.h", "void *malloc(size_t); void *calloc(size_t, size_t); void *realloc(void *, size_t); void free(void *); void exit(int); void _Exit(int); void abort(void); int atoi(const char *); long atol(const char *); long long atoll(const char *); double atof(const char *); long strtol(const char *, char **, int); unsigned long strtoul(const char *, char **, int); long long strtoll(const char *, char **, int); unsigned long long strtoull(const char *, char **, int); double strtod(const char *, char **); float strtof(const char *, char **); int abs(int); long labs(long); long long llabs(long long); int rand(void); void srand(unsigned int); long random(void); void srandom(unsigned int); void qsort(void *, size_t, size_t, int (*)(const void *, const void *)); void *bsearch(const void *, const void *, size_t, size_t, int (*)(const void *, const void *)); char *getenv(const char *); int setenv(const char *, const char *, int); int system(const char *); int atexit(void (*)(void)); div_t div(int, int); ldiv_t ldiv(long, long);"],
  ["string.h", "size_t strlen(const char *); size_t strnlen(const char *, size_t); char *strcpy(char *, const char *); char *strncpy(char *, const char *, size_t); char *strcat(char *, const char *); char *strncat(char *, const char *, size_t); int strcmp(const char *, const char *); int strncmp(const char *, const char *, size_t); char *strchr(const char *, int); char *strrchr(const char *, int); char *strstr(const char *, const char *); char *strdup(const char *); char *strndup(const char *, size_t); char *strtok(char *, const char *); char *strtok_r(char *, const char *, char **); void *memcpy(void *, const void *, size_t); void *memmove(void *, const void *, size_t); void *memset(void *, int, size_t); int memcmp(const void *, const void *, size_t); void *memchr(const void *, int, size_t); char *strerror(int); size_t strspn(const char *, const char *); size_t strcspn(const char *, const char *); char *strpbrk(const char *, const char *); int strcoll(const char *, const char *);"],
  ["string.h strings.h", "int strcasecmp(const char *, const char *); int strncasecmp(const char *, const char *, size_t);"],
  ["ctype.h", "int isalpha(int); int isdigit(int); int isalnum(int); int isspace(int); int isupper(int); int islower(int); int ispunct(int); int isprint(int); int isgraph(int); int iscntrl(int); int isxdigit(int); int isblank(int); int isascii(int); int toupper(int); int tolower(int);"],
  ["math.h", "double sqrt(double); double pow(double, double); double sin(double); double cos(double); double tan(double); double asin(double); double acos(double); double atan(double); double atan2(double, double); double sinh(double); double cosh(double); double tanh(double); double exp(double); double log(double); double log10(double); double log2(double); double fabs(double); double floor(double); double ceil(double); double fmod(double, double); double round(double); double trunc(double); double cbrt(double); double hypot(double, double); double fmin(double, double); double fmax(double, double); double exp2(double); double modf(double, double *); double ldexp(double, int); double copysign(double, double); long lround(double); float sqrtf(float); float powf(float, float); float sinf(float); float cosf(float); float fabsf(float); float floorf(float); float ceilf(float); float roundf(float); float logf(float); float expf(float);"],
  ["", "int __builtin_isnan(double); int __builtin_isinf(double); int __builtin_isfinite(double); int __builtin_signbit(double); double __builtin_nan(const char *); void __assert_fail(const char *, const char *, unsigned int, const char *); int *__errno_location(void);"],
  ["unistd.h", "extern char **environ; int getpid(void); int getppid(void); pid_t fork(void); int pipe(int *); ssize_t read(int, void *, size_t); ssize_t write(int, const void *, size_t); int close(int); int dup(int); int dup2(int, int); unsigned int sleep(unsigned int); int usleep(unsigned int); int pause(void); unsigned int alarm(unsigned int); int execvp(const char *, char *const *); int execv(const char *, char *const *); int execlp(const char *, const char *, ...); int execl(const char *, const char *, ...); void _exit(int); char *getcwd(char *, size_t); off_t lseek(int, off_t, int); int isatty(int); int chdir(const char *); int unlink(const char *); int access(const char *, int); unsigned int getuid(void); unsigned int geteuid(void); unsigned int getgid(void); long sysconf(int); int ftruncate(int, off_t);"],
  ["sys/wait.h", "pid_t wait(int *); pid_t waitpid(pid_t, int *, int);"],
  ["signal.h", "sighandler_t signal(int, sighandler_t); int sigaction(int, const struct sigaction *, struct sigaction *); int kill(pid_t, int); int raise(int); int sigemptyset(sigset_t *); int sigfillset(sigset_t *); int sigaddset(sigset_t *, int); int sigdelset(sigset_t *, int); int sigismember(const sigset_t *, int); int sigprocmask(int, const sigset_t *, sigset_t *); int sigsuspend(const sigset_t *);"],
  ["time.h", "time_t time(time_t *); clock_t clock(void); double difftime(time_t, time_t); int nanosleep(const struct timespec *, struct timespec *); int clock_gettime(int, struct timespec *);"],
  ["sys/time.h", "int gettimeofday(struct timeval *, struct timezone *);"],
  ["fcntl.h", "int open(const char *, int, ...); int creat(const char *, mode_t);"],
  ["sys/stat.h", "int stat(const char *, struct stat *); int fstat(int, struct stat *); int mkfifo(const char *, mode_t); int mkdir(const char *, mode_t); int chmod(const char *, mode_t);"],
  ["sys/mman.h", "void *mmap(void *, size_t, int, int, int, off_t); int munmap(void *, size_t);"],
  ["sched.h pthread.h", "int sched_yield(void);"],
  ["pthread.h", "int pthread_create(pthread_t *, const pthread_attr_t *, void *(*)(void *), void *); int pthread_join(pthread_t, void **); void pthread_exit(void *); pthread_t pthread_self(void); int pthread_detach(pthread_t); int pthread_equal(pthread_t, pthread_t); int pthread_mutex_init(pthread_mutex_t *, const pthread_mutexattr_t *); int pthread_mutex_lock(pthread_mutex_t *); int pthread_mutex_unlock(pthread_mutex_t *); int pthread_mutex_trylock(pthread_mutex_t *); int pthread_mutex_destroy(pthread_mutex_t *); int pthread_mutexattr_init(pthread_mutexattr_t *); int pthread_mutexattr_settype(pthread_mutexattr_t *, int); int pthread_mutexattr_destroy(pthread_mutexattr_t *); int pthread_cond_init(pthread_cond_t *, const pthread_condattr_t *); int pthread_cond_wait(pthread_cond_t *, pthread_mutex_t *); int pthread_cond_signal(pthread_cond_t *); int pthread_cond_broadcast(pthread_cond_t *); int pthread_cond_destroy(pthread_cond_t *); int pthread_barrier_init(pthread_barrier_t *, const pthread_barrierattr_t *, unsigned int); int pthread_barrier_wait(pthread_barrier_t *); int pthread_barrier_destroy(pthread_barrier_t *); int pthread_rwlock_init(pthread_rwlock_t *, const pthread_rwlockattr_t *); int pthread_rwlock_rdlock(pthread_rwlock_t *); int pthread_rwlock_wrlock(pthread_rwlock_t *); int pthread_rwlock_unlock(pthread_rwlock_t *); int pthread_rwlock_destroy(pthread_rwlock_t *); int pthread_attr_init(pthread_attr_t *); int pthread_attr_setdetachstate(pthread_attr_t *, int); int pthread_attr_destroy(pthread_attr_t *);"],
  ["semaphore.h", "int sem_init(sem_t *, int, unsigned int); int sem_wait(sem_t *); int sem_post(sem_t *); int sem_trywait(sem_t *); int sem_destroy(sem_t *); int sem_getvalue(sem_t *, int *);"],
];

const LIBC_ONLY_HDR = "";
let LIBC = null;

function getLibc() {
  if (LIBC) return LIBC;
  const libc = { syms: new Map(), tags: new Map(), F: new Map(), cursor: LIBC_BASE + 0x400, nf: 0 };
  libc.libcF = name => {
    let f = libc.F.get(name);
    if (!f) { f = { name, kind: "func", defined: true, builtin: name, addr: LIBC_FUNC_BASE + 0x400 + libc.nf * 0x70 + ((libc.nf * 37) % 16), entry: -1, libc: true }; libc.nf++; libc.F.set(name, f); }
    return f;
  };
  const ctx = {
    internal: true, libc, diag: new Diag([]), included: new Set(), curHdrs: undefined, curFile: "<libc>", tuIndex: -1,
    link: { funcs: new Map(), vars: new Map() }, implicitWarned: new Set(), linkErrors: [], defsList: [],
    strAddr: () => 0, allocData: (s, a) => 0, allocLibc: (s, a) => { libc.cursor = Math.ceil(libc.cursor / a) * a; const r = libc.cursor; libc.cursor += s; return r; },
    newFuncAddr: () => 0, queueInit: () => { }, genFunction: () => { }, libcF: libc.libcF,
  };
  for (const [hdrs, src] of PRELUDE) {
    ctx.curHdrs = hdrs ? hdrs.split(" ") : undefined;
    const pp = Preprocessor(ctx.diag, { flags: [] }, new Set());
    pp.processFile("<libc>", src);
    const toks = lexC(pp.out, ctx.diag);
    const parser = parseUnit(toks, ctx, libc);
    parser.parseTop();
  }
  if (ctx.diag.errors.length) throw new Error("libc prelude: " + ctx.diag.errors.join("; "));
  libc.syms.get("stdin").ls.addr = LIBC_BASE + 0x400;
  libc.syms.get("stdout").ls.addr = LIBC_BASE + 0x408;
  libc.syms.get("stderr").ls.addr = LIBC_BASE + 0x410;
  libc.syms.get("environ").ls.addr = LIBC_BASE + 0x418;
  LIBC = libc;
  return libc;
}

function compileSources(sources, opts) {
  opts = opts || {};
  const flags = opts.flags || [];
  const diag = new Diag(flags);
  const libc = getLibc();
  let srcs = typeof sources === "string" ? [{ name: opts.filename || "prog.c", src: sources }] : sources.map(s => ({ name: s.name, src: s.src }));
  const objectOnly = flags.indexOf("-c") >= 0;
  const E = new Emitter();
  const ro = [0, 0, 0, 0, 0, 0, 0, 0];
  ro.length = 4;
  ro[0] = 1; ro[1] = 0; ro[2] = 2; ro[3] = 0;
  const strMap = new Map();
  const files = [];
  let dataCursor = DATA_BASE;
  const dataSyms = [];
  let nfunc = 0;
  const ctx = {
    internal: false, libc, diag, E, flags, link: { funcs: new Map(), vars: new Map() }, fixups: [], funcs: [], linkErrors: [], defsList: [],
    included: new Set(), implicitWarned: new Set(), initItems: [], tuIndex: 0, curFile: "", curHdrs: undefined, libcF: libc.libcF,
    strAddr(bytes) {
      const key = String.fromCharCode.apply(null, bytes.length > 4000 ? bytes.slice(0, 4000) : bytes) + (bytes.length > 4000 ? bytes.length + bytes.slice(4000).join(",") : "");
      let a = strMap.get(key);
      if (a === undefined) { a = RO_BASE + ro.length - 4; for (const b of bytes) ro.push(b); ro.push(0); strMap.set(key, a); }
      return a;
    },
    allocData(size, al, name) {
      dataCursor = Math.ceil(dataCursor / al) * al;
      const a = dataCursor; dataCursor += size;
      if (name) dataSyms.push({ name, addr: a, size });
      return a;
    },
    newFuncAddr() { return TEXT_BASE + (nfunc++) * 0x3a + 0x20 * (nfunc & 1); },
    queueInit(it) { ctx.initItems.push(it); },
    fileIdx(name) { let i = files.indexOf(name); if (i < 0) { i = files.length; files.push(name); } return i; },
  };
  genProgramFunctions(ctx);
  const initFns = [];
  const tuScopes = {};
  const included = new Set();
  const tuTexts = {};
  for (let i = 0; i < srcs.length; i++) {
    const s = srcs[i];
    ctx.tuIndex = i;
    ctx.curFile = s.name;
    ctx.fileIdx(s.name);
    ctx.included = new Set();
    ctx.implicitWarned = new Set();
    ctx.initItems = [];
    const pp = Preprocessor(diag, { flags, readFile: opts.readFile }, ctx.included);
    pp.processFile(s.name, s.src);
    tuTexts[s.name] = s.src;
    if (diag.fatalHit) break;
    const toks = lexC(pp.out, diag);
    if (!diag.fatalHit) {
      const parser = parseUnit(toks, ctx);
      parser.parseTop();
      tuScopes[s.name] = parser.scopes[0];
    }
    if (ctx.initItems.length && !diag.errors.length) initFns.push(ctx.genInit(ctx.initItems));
  }
  const linkErrors = [];
  if (diag.errors.length) {
    if (diag.suppressed) diag.errors.push("(" + diag.suppressed + " more errors not shown)");
    return { ok: false, errors: diag.errors, warnings: diag.warnings, diagnostics: diag.details };
  }
  for (const le of ctx.linkErrors) {
    linkErrors.push({ file: le.file, text: "multiple definition of '" + le.name + "'" });
  }
  const undefinedSet = new Map();
  const addUndef = (name, fixup) => { if (!undefinedSet.has(name)) undefinedSet.set(name, []); undefinedSet.get(name).push(fixup); };
  const A = E.A, ops = E.ops, B = E.B;
  for (const fx of ctx.fixups) {
    if (fx.kind === "var") {
      if (fx.ls.addr !== undefined) A[fx.pc] = fx.ls.addr;
      else if (libc.syms.has(fx.ls.name) && libc.syms.get(fx.ls.name).ls) A[fx.pc] = libc.syms.get(fx.ls.name).ls.addr;
      else addUndef(fx.ls.name, fx);
    } else {
      const fs = fx.fsym;
      if (fs.defined && fs.entry >= 0) A[fx.pc] = fs.entry;
      else if (fs.builtin) { ops[fx.pc] = OP.CALLB; A[fx.pc] = fx.nargs; B[fx.pc] = { fn: fs.builtin, sig: fx.sig, retStruct: fx.retStruct }; }
      else if (libc.F.has(fs.name) && !fs.defined) { fs.builtin = fs.name; ops[fx.pc] = OP.CALLB; A[fx.pc] = fx.nargs; B[fx.pc] = { fn: fs.name, sig: fx.sig, retStruct: fx.retStruct }; }
      else addUndef(fs.name, fx);
    }
  }
  const mainF = ctx.link.funcs.get("main");
  if (!objectOnly && (!mainF || !mainF.defined)) addUndef("main", { file: srcs[0].name, fn: "_start", line: 0 });
  if (!objectOnly) {
    for (const [name, fxs] of undefinedSet) {
      const fx = fxs[0];
      linkErrors.push({ file: fx.file, text: "undefined reference to '" + name + "'", fn: fx.fn });
    }
  }
  if (linkErrors.length) {
    const errs = [];
    let lastFn = null;
    for (const le of linkErrors) {
      if (le.fn && le.fn !== lastFn) { errs.push("/usr/bin/ld: /tmp/cc" + "XXXXXX.o: in function `" + le.fn + "':"); lastFn = le.fn; }
      errs.push((le.file || srcs[0].name) + ":(.text+0x" + (0x14 + errs.length * 7).toString(16) + "): " + le.text);
    }
    errs.push("collect2: error: ld returned 1 exit status");
    return { ok: false, errors: errs, warnings: diag.warnings, diagnostics: diag.details, linkError: true };
  }
  const crtPc = E.here();
  E.line = 0;
  for (const fi of initFns) { const pc = E.emit(OP.CALL, fi.entry, { name: "__init" }); E.emit(OP.POP); }
  let mainFi = null;
  if (!objectOnly) {
    mainFi = mainF.fi;
    E.emit(OP.CALL, mainF.entry, mainF);
    E.emit(OP.CALLB, 1, { fn: "exit", sig: undefined });
  } else E.emit(OP.HALT);
  const trampPc = E.emit(OP.POP); E.emit(OP.SIGRET);
  const haltPc = E.emit(OP.HALT);
  const thrPc = E.emit(OP.CALLB, 1, { fn: "__thread_exit", sig: undefined });
  const funcByAddr = new Map();
  const allF = [];
  for (const f of ctx.link.funcs.values()) allF.push(f);
  for (const f of allF) { if (f.defined) funcByAddr.set(f.addr, { entry: f.entry, fi: f.fi, name: f.name }); else if (f.builtin || libc.F.has(f.name)) funcByAddr.set(f.addr, { builtin: f.builtin || f.name, name: f.name }); }
  for (const f of libc.F.values()) funcByAddr.set(f.addr, { builtin: f.builtin, name: f.name });
  const staticFns = ctx.funcs.filter(fi => fi.sym && fi.sym.f && fi.sym.f.isStatic);
  for (const fi of staticFns) funcByAddr.set(fi.sym.f.addr, { entry: fi.entry, fi, name: fi.name });
  const lineTable = new Int32Array(E.LN);
  const mainParams = mainFi && mainFi.type ? mainFi.type.params.length : 0;
  const globals = [];
  for (const ls of ctx.defsList) globals.push({ name: ls.name, addr: ls.addr, size: ls.size, type: ls.type });
  for (const f of dataSyms) { if (!globals.some(g => g.name === f.name && g.addr === f.addr)) globals.push({ name: f.name, addr: f.addr, size: f.size, type: null }); }
  const sourceTexts = {};
  files.forEach(f => { sourceTexts[f] = diag.sources[f] || ""; });
  const RA = new Float64Array(ops.length + 8);
  for (let i = 0; i < RA.length; i++) RA[i] = 0x7ffff7c29d90 + (i - crtPc > 0 ? (i - crtPc) * 3 : 0);
  for (const fi of ctx.funcs) {
    const base = fi.internal || !fi.sym || !fi.sym.f ? TEXT_BASE - 0x200 : fi.sym.f.addr;
    for (let pc = fi.entry; pc <= fi.end && pc < RA.length; pc++) RA[pc] = base + 4 + ((pc - fi.entry) * 3) % 20;
  }
  const program = {
    ops: Int32Array.from(ops), A: E.A.slice(), B: E.B.slice(), LN: lineTable, FI: Int32Array.from(E.FI), ST: Uint8Array.from(E.ST),
    files, sources: sourceTexts, funcs: ctx.funcs, funcByAddr, rodata: Uint8Array.from(ro.slice(4)), dataEnd: dataCursor, crtPc, mainParams,
    objectOnly, globals, libcData: LIBC_SIZE, trampPc, haltPc, thrPc, mainName: "main", filename: srcs[0].name, flags,
    typesInfo: { libc }, RA, dbgctx: ctx, tuScopes,
  };
  return { ok: true, program, warnings: diag.warnings, diagnostics: diag.details };
}

function preprocessSources(sources, opts) {
  opts = opts || {};
  const diag = new Diag(opts.flags || []);
  const srcs = typeof sources === "string" ? [{ name: opts.filename || "prog.c", src: sources }] : sources;
  let text = "";
  for (const s of srcs) {
    const pp = Preprocessor(diag, { flags: opts.flags || [], readFile: opts.readFile }, new Set());
    pp.processFile(s.name, s.src);
    let line = 0, cur = "", file = s.name;
    text += "# 1 \"" + s.name + "\"\n";
    for (const t of pp.out) {
      if (t.file !== file) { if (cur) { text += cur + "\n"; cur = ""; } text += "# " + t.line + " \"" + t.file + "\"\n"; file = t.file; line = t.line; }
      if (t.line > line && cur) { text += cur + "\n"; cur = ""; line = t.line; }
      else if (t.line > line + 1) { line = t.line; }
      line = Math.max(line, t.line);
      cur += (cur && (t.sp || /^[A-Za-z0-9_]/.test(t.s) && /[A-Za-z0-9_]$/.test(cur)) ? " " : "") + t.s;
    }
    if (cur) text += cur + "\n";
  }
  return { ok: diag.errors.length === 0, text, errors: diag.errors, warnings: diag.warnings };
}


const R_DONE = 1, R_BLOCK = 2, R_YIELD = 3, R_FAULT = 4, R_STEP = 5, R_HALT = 6, R_DBG = 7, R_PREEMPT = 8;
const BLOCK = { block: true }, EXITED = { exited: true };
const SIGHUP = 1, SIGINT = 2, SIGQUIT = 3, SIGILL = 4, SIGABRT = 6, SIGBUS = 7, SIGFPE = 8, SIGKILL = 9, SIGUSR1 = 10, SIGSEGV = 11, SIGUSR2 = 12, SIGPIPE = 13, SIGALRM = 14, SIGTERM = 15, SIGCHLD = 17, SIGCONT = 18, SIGSTOP = 19, SIGTSTP = 20;
const SIGNAMES = { 1: "SIGHUP", 2: "SIGINT", 3: "SIGQUIT", 4: "SIGILL", 5: "SIGTRAP", 6: "SIGABRT", 7: "SIGBUS", 8: "SIGFPE", 9: "SIGKILL", 10: "SIGUSR1", 11: "SIGSEGV", 12: "SIGUSR2", 13: "SIGPIPE", 14: "SIGALRM", 15: "SIGTERM", 17: "SIGCHLD", 18: "SIGCONT", 19: "SIGSTOP", 20: "SIGTSTP" };
const SIGDESC = { 1: "Hangup", 2: "Interrupt", 3: "Quit", 4: "Illegal instruction", 6: "Aborted", 7: "Bus error", 8: "Floating point exception", 9: "Killed", 10: "User defined signal 1", 11: "Segmentation fault", 12: "User defined signal 2", 13: "Broken pipe", 14: "Alarm clock", 15: "Terminated" };
const CORE_SIGS = new Set([3, 4, 6, 7, 8, 11]);
const IGN_DEFAULT = new Set([SIGCHLD, SIGCONT, 23, 28]);
const E_ = { EPERM: 1, ENOENT: 2, ESRCH: 3, EINTR: 4, EIO: 5, EBADF: 9, ECHILD: 10, EAGAIN: 11, ENOMEM: 12, EACCES: 13, EFAULT: 14, EEXIST: 17, ENOTDIR: 20, EISDIR: 21, EINVAL: 22, EMFILE: 24, ESPIPE: 29, EPIPE: 32, EDOM: 33, ERANGE: 34, EDEADLK: 35, ENOSYS: 38, ENOEXEC: 8, EBUSY: 16 };
const STRERROR = { 0: "Success", 1: "Operation not permitted", 2: "No such file or directory", 3: "No such process", 4: "Interrupted system call", 5: "Input/output error", 8: "Exec format error", 9: "Bad file descriptor", 10: "No child processes", 11: "Resource temporarily unavailable", 12: "Cannot allocate memory", 13: "Permission denied", 14: "Bad address", 16: "Device or resource busy", 17: "File exists", 20: "Not a directory", 21: "Is a directory", 22: "Invalid argument", 24: "Too many open files", 29: "Illegal seek", 32: "Broken pipe", 33: "Numerical argument out of domain", 34: "Numerical result out of range", 35: "Resource deadlock avoided", 38: "Function not implemented" };

const STACK_TOP = 0x7ffe5d3c2000;
const STACK_LIMIT = 8 * 1024 * 1024;
const THREAD_STACK_TOP = 0x7ffff7a00000;
const MMAP_TOP = 0x7ffff7f00000;
const TCACHE_KEY = 0x5b3a61e2c8a1f704n;
const PIPE_CAP = 65536;

class Fault { constructor(sig, addr) { this.sig = sig; this.addr = addr; } }

function mix32(x) {
  x = Math.imul(x ^ (x >>> 16), 0x45d9f3b); x = Math.imul(x ^ (x >>> 16), 0x45d9f3b); return (x ^ (x >>> 16)) >>> 0;
}
function fillGarbage(u8, baseAddr) {
  const n = u8.length;
  const dv = new DataView(u8.buffer, u8.byteOffset, n);
  for (let i = 0; i + 8 <= n; i += 8) {
    const a = baseAddr + i;
    const r = mix32((a / 8) >>> 0 ^ 0x9e3779b9);
    const kind = r & 7;
    let lo, hi;
    if (kind < 2) { lo = mix32(r + 1) | 1; hi = mix32(r + 2) | 1; }
    else if (kind < 4) { lo = (0x5d3c0000 | (mix32(r + 3) & 0xfff0)) >>> 0; hi = 0x7ffe; }
    else if (kind < 6) { lo = (0x55555000 | (mix32(r + 4) & 0xfff)) >>> 0; hi = 0x5555; }
    else { lo = 1 + (mix32(r + 5) % 4000); hi = 1 + (mix32(r + 6) % 7); }
    dv.setUint32(i, lo, true); dv.setUint32(i + 4, hi, true);
  }
}

class Seg {
  constructor(name, base, end, u8, writable) {
    this.name = name; this.base = base; this.end = end; this.u8 = u8; this.dv = new DataView(u8.buffer, u8.byteOffset, u8.length); this.w = writable; this.shared = false; this.id = 0;
  }
  setU8(u8) { this.u8 = u8; this.dv = new DataView(u8.buffer, u8.byteOffset, u8.length); }
}

class Mem {
  constructor() { this.segs = []; this.last = null; this.nextId = 1; }
  add(seg) { seg.id = this.nextId++; this.segs.push(seg); return seg; }
  byId(id) { return this.segs.find(s => s.id === id); }
  find(a, n, w) {
    if (typeof a !== "number") throw new Fault(SIGSEGV, typeof a === "bigint" ? Number(BigInt.asUintN(64, a)) : 0);
    let s = this.last;
    if (s !== null && a >= s.base && a + n <= s.end) { if (w && !s.w) throw new Fault(SIGSEGV, a); return s; }
    const segs = this.segs;
    for (let i = 0; i < segs.length; i++) {
      s = segs[i];
      if (a >= s.base && a + n <= s.end) { if (w && !s.w) throw new Fault(SIGSEGV, a); this.last = s; return s; }
    }
    throw new Fault(SIGSEGV, a);
  }
  r8s(a) { const s = this.find(a, 1, false); return s.dv.getInt8(a - s.base); }
  r8u(a) { const s = this.find(a, 1, false); return s.u8[a - s.base]; }
  r16s(a) { const s = this.find(a, 2, false); return s.dv.getInt16(a - s.base, true); }
  r16u(a) { const s = this.find(a, 2, false); return s.dv.getUint16(a - s.base, true); }
  r32s(a) { const s = this.find(a, 4, false); return s.dv.getInt32(a - s.base, true); }
  r32u(a) { const s = this.find(a, 4, false); return s.dv.getUint32(a - s.base, true); }
  r64s(a) {
    const s = this.find(a, 8, false); const o = a - s.base;
    const hi = s.dv.getInt32(o + 4, true);
    if (hi > -2097152 && hi < 2097152) return hi * 4294967296 + s.dv.getUint32(o, true);
    return norm(s.dv.getBigInt64(o, true));
  }
  r64u(a) {
    const s = this.find(a, 8, false); const o = a - s.base;
    const hi = s.dv.getUint32(o + 4, true);
    if (hi < 2097152) return hi * 4294967296 + s.dv.getUint32(o, true);
    return norm(s.dv.getBigUint64(o, true));
  }
  rf32(a) { const s = this.find(a, 4, false); return s.dv.getFloat32(a - s.base, true); }
  rf64(a) { const s = this.find(a, 8, false); return s.dv.getFloat64(a - s.base, true); }
  w8(a, v) { const s = this.find(a, 1, true); s.u8[a - s.base] = v; }
  w16(a, v) { const s = this.find(a, 2, true); s.dv.setInt16(a - s.base, v, true); }
  w32(a, v) { const s = this.find(a, 4, true); s.dv.setInt32(a - s.base, v, true); }
  w64(a, v) {
    const s = this.find(a, 8, true); const o = a - s.base;
    if (typeof v === "number") {
      let lo = v % 4294967296; if (lo < 0) lo += 4294967296;
      s.dv.setUint32(o, lo, true); s.dv.setInt32(o + 4, (v - lo) / 4294967296, true);
    } else s.dv.setBigUint64(o, BigInt.asUintN(64, v), true);
  }
  wf32(a, v) { const s = this.find(a, 4, true); s.dv.setFloat32(a - s.base, v, true); }
  wf64(a, v) { const s = this.find(a, 8, true); s.dv.setFloat64(a - s.base, v, true); }
  load(a, tc) {
    switch (tc) {
      case 0: return this.r8s(a); case 1: return this.r8u(a); case 2: return this.r16s(a); case 3: return this.r16u(a);
      case 4: return this.r32s(a); case 5: return this.r32u(a); case 6: return this.r64s(a); case 7: return this.r64u(a);
      case 8: return this.rf32(a); default: return this.rf64(a);
    }
  }
  store(a, tc, v) {
    switch (tc) {
      case 0: case 1: this.w8(a, v); break; case 2: case 3: this.w16(a, v); break; case 4: case 5: this.w32(a, v); break;
      case 6: case 7: this.w64(a, v); break; case 8: this.wf32(a, v); break; default: this.wf64(a, v);
    }
  }
  copy(dst, src, n) {
    if (n <= 0) return;
    const sd = this.find(dst, n, true), ss = this.find(src, n, false);
    const so = src - ss.base, dof = dst - sd.base;
    if (ss === sd) sd.u8.copyWithin(dof, so, so + n);
    else sd.u8.set(ss.u8.subarray(so, so + n), dof);
  }
  fill(a, b, n) { if (n <= 0) return; const s = this.find(a, n, true); s.u8.fill(b, a - s.base, a - s.base + n); }
  bytes(a, n) { if (n <= 0) return new Uint8Array(0); const s = this.find(a, n, false); return s.u8.slice(a - s.base, a - s.base + n); }
  putBytes(a, u8) { if (!u8.length) return; const s = this.find(a, u8.length, true); s.u8.set(u8, a - s.base); }
  putBin(a, bin) { const n = bin.length; if (!n) return; const s = this.find(a, n, true); const o = a - s.base; for (let i = 0; i < n; i++) s.u8[o + i] = bin.charCodeAt(i); }
  cstr(a, max) {
    const s = this.find(a, 1, false);
    const u8 = s.u8;
    const start = a - s.base;
    const end = s.end - s.base;
    const lim = max === undefined ? end : Math.min(end, start + max);
    let o = start;
    while (o < lim && u8[o] !== 0) o++;
    if (o >= lim && lim === end && (max === undefined || start + max > end)) throw new Fault(SIGSEGV, s.end);
    const len = o - start;
    if (len < 8192) { let out = ""; for (let i = start; i < o; i++) out += String.fromCharCode(u8[i]); return out; }
    const parts = [];
    for (let i = start; i < o; i += 8192) parts.push(String.fromCharCode.apply(null, u8.subarray(i, Math.min(o, i + 8192))));
    return parts.join("");
  }
  clone(keepStackId) {
    const m = new Mem();
    m.nextId = this.nextId;
    for (const s of this.segs) {
      if (s.thread && s.id !== keepStackId) continue;
      if (s.shared || !s.w) { m.segs.push(s); continue; }
      const c = new Seg(s.name, s.base, s.end, s.u8.slice(), s.w);
      c.id = s.id; c.limit = s.limit; c.thread = s.thread; c.top = s.top; c.kind = s.kind;
      m.segs.push(c);
    }
    return m;
  }
}

function growStack(mem, seg, addr) {
  if (addr < seg.limit) throw new Fault(SIGSEGV, addr);
  const need = seg.top - addr;
  let cap = seg.u8.length;
  while (cap < need) cap *= 2;
  cap = Math.min(cap, seg.top - seg.limit);
  const nu = new Uint8Array(cap);
  const oldLen = seg.u8.length;
  nu.set(seg.u8, cap - oldLen);
  fillGarbage(nu.subarray(0, cap - oldLen), seg.top - cap);
  seg.base = seg.top - cap;
  seg.setU8(nu);
}

function newStackSeg(mem, top, name, thread) {
  const size = 0x10000;
  const u8 = new Uint8Array(size);
  fillGarbage(u8, top - size);
  const seg = new Seg(name, top - size, top, u8, true);
  seg.top = top; seg.limit = top - STACK_LIMIT; seg.thread = thread; seg.kind = "stack";
  mem.add(seg);
  return seg;
}

// ---------- heap ----------
class Heap {
  constructor(base) { this.base = base; this.seg = null; this.top = 0; this.bins = new Map(); this.alloc = new Map(); this.freed = new Map(); this.nAlloc = 0; this.nFree = 0; this.internal = new Set(); }
  init(mem) {
    const sz = 0x21000;
    this.seg = new Seg("heap", this.base, this.base + sz, new Uint8Array(sz), true);
    this.seg.kind = "heap";
    mem.add(this.seg);
    this.top = this.base + 0x290;
    this.seg.dv.setBigUint64(8, 0x291n, true);
  }
  ensure(endAddr) {
    const seg = this.seg;
    if (endAddr <= seg.end) return true;
    let nend = seg.end;
    while (nend < endAddr) nend += 0x21000;
    if (nend - this.base > 0x20000000) return false;
    try {
      const nu = new Uint8Array(nend - this.base);
      nu.set(seg.u8);
      seg.setU8(nu);
    } catch (e) { return false; }
    seg.end = nend;
    return true;
  }
  csize(n) { return Math.max(32, Math.floor((n + 8 + 15) / 16) * 16); }
  malloc(mem, n, internal) {
    if (!this.seg) this.init(mem);
    if (!(n >= 0) || n > 0x40000000) return 0;
    const cs = this.csize(n);
    const bin = this.bins.get(cs);
    let user;
    if (bin && bin.length) {
      user = bin.pop();
      this.freed.delete(user);
      const s = this.seg; const o = user - s.base;
      s.dv.setBigUint64(o + 8, 0n, true);
    } else {
      const chunk = this.top;
      if (!this.ensure(chunk + cs + 16)) return 0;
      user = chunk + 16;
      this.top = chunk + cs;
      const s = this.seg;
      s.dv.setBigUint64(chunk - this.base + 8, BigInt(cs) | 1n, true);
    }
    this.alloc.set(user, { c: cs, r: n });
    if (internal) this.internal.add(user); else this.nAlloc++;
    return user;
  }
  usable(user) { const a = this.alloc.get(user); return a ? a.c - 8 : 0; }
  free(mem, user) {
    if (user === 0) return null;
    if (typeof user !== "number") return "free(): invalid pointer";
    const a = this.alloc.get(user);
    if (!a) {
      const fc = this.freed.get(user);
      if (fc !== undefined) return fc <= 1040 ? "free(): double free detected in tcache 2" : "double free or corruption (!prev)";
      return "free(): invalid pointer";
    }
    this.alloc.delete(user);
    if (!this.internal.delete(user)) this.nFree++;
    this.freed.set(user, a.c);
    let bin = this.bins.get(a.c);
    if (!bin) { bin = []; this.bins.set(a.c, bin); }
    const s = this.seg; const o = user - s.base;
    if (a.c <= 1040) {
      const next = bin.length ? bin[bin.length - 1] : 0;
      s.dv.setBigUint64(o, BigInt((Math.floor(user / 4096)) ^ 0) ^ BigInt(next), true);
      s.dv.setBigUint64(o + 8, TCACHE_KEY, true);
    } else {
      s.dv.setBigUint64(o, 0x7ffff7e1ace0n, true); s.dv.setBigUint64(o + 8, 0x7ffff7e1ace0n, true);
    }
    bin.push(user);
    return null;
  }
  realloc(mem, user, n) {
    if (user === 0) return this.malloc(mem, n);
    const a = this.alloc.get(user);
    if (!a) return null;
    if (n === 0) { this.free(mem, user); return 0; }
    const cs = this.csize(n);
    if (cs <= a.c) { a.r = n; return user; }
    if (user - 16 + a.c === this.top) {
      const nt = this.top + (cs - a.c);
      if (this.ensure(nt + 16)) {
        this.top = nt; a.c = cs; a.r = n;
        this.seg.dv.setBigUint64(user - 8 - this.base, BigInt(cs) | 1n, true);
        return user;
      }
    }
    const nu = this.malloc(mem, n);
    if (!nu) return 0;
    const cnt = Math.min(a.c - 8, n);
    mem.copy(nu, user, cnt);
    this.nAlloc--;
    this.free(mem, user); this.nFree--;
    return nu;
  }
  clone() {
    const h = new Heap(this.base);
    h.top = this.top; h.nAlloc = this.nAlloc; h.nFree = this.nFree;
    for (const [k, v] of this.alloc) h.alloc.set(k, { c: v.c, r: v.r });
    for (const [k, v] of this.freed) h.freed.set(k, v);
    for (const [k, v] of this.bins) h.bins.set(k, v.slice());
    h.internal = new Set(this.internal);
    return h;
  }
}

// ---------- arithmetic helpers ----------
function add64(a, b, u) {
  if (typeof a === "number" && typeof b === "number") { const r = a + b; if (r <= MAXS && r >= (u ? 0 : -MAXS)) return r; }
  const r = big(a) + big(b);
  return norm(u ? BigInt.asUintN(64, r) : BigInt.asIntN(64, r));
}
function sub64(a, b, u) {
  if (typeof a === "number" && typeof b === "number") { const r = a - b; if (r <= MAXS && r >= (u ? 0 : -MAXS)) return r; }
  const r = big(a) - big(b);
  return norm(u ? BigInt.asUintN(64, r) : BigInt.asIntN(64, r));
}
function mul64(a, b, u) {
  if (typeof a === "number" && typeof b === "number") { const r = a * b; if (r <= MAXS && r >= -MAXS) return r === 0 ? 0 : r; }
  const r = big(a) * big(b);
  return norm(u ? BigInt.asUintN(64, r) : BigInt.asIntN(64, r));
}
function div64(a, b, u) {
  if (b == 0) throw new Fault(SIGFPE, 0);
  if (typeof a === "number" && typeof b === "number") { const q = (a - a % b) / b; return q === 0 ? 0 : q; }
  const x = big(a), y = big(b);
  if (!u && y === -1n && x === -(1n << 63n)) throw new Fault(SIGFPE, 0);
  return norm(x / y);
}
function mod64(a, b, u) {
  if (b == 0) throw new Fault(SIGFPE, 0);
  if (typeof a === "number" && typeof b === "number") { const r = a % b; return r === 0 ? 0 : r; }
  const x = big(a), y = big(b);
  if (!u && y === -1n && x === -(1n << 63n)) throw new Fault(SIGFPE, 0);
  return norm(x % y);
}
function bit64(op, a, b, u) {
  if (typeof a === "number" && typeof b === "number" && a >= 0 && b >= 0 && a < 2147483648 && b < 2147483648) return op === 0 ? a & b : op === 1 ? a | b : a ^ b;
  const x = big(a), y = big(b);
  const r = op === 0 ? x & y : op === 1 ? x | y : x ^ y;
  return norm(u ? BigInt.asUintN(64, r) : BigInt.asIntN(64, r));
}
function shl64(a, b, u) {
  const s = Number(b) & 63;
  if (typeof a === "number") { const r = a * Math.pow(2, s); if (r <= MAXS && r >= -MAXS) return r; }
  const r = big(a) << BigInt(s);
  return norm(u ? BigInt.asUintN(64, r) : BigInt.asIntN(64, r));
}
function shr64(a, b) {
  const s = Number(b) & 63;
  if (typeof a === "number") return Math.floor(a / Math.pow(2, s));
  return norm(big(a) >> BigInt(s));
}
function neg64(a, u) {
  if (typeof a === "number") { if (!u) return a === 0 ? 0 : -a; if (a === 0) return 0; }
  const r = -big(a);
  return norm(u ? BigInt.asUintN(64, r) : BigInt.asIntN(64, r));
}
function not64(a, u) {
  if (!u && typeof a === "number") { const r = -a - 1; if (r >= -MAXS) return r; }
  const r = ~big(a);
  return norm(u ? BigInt.asUintN(64, r) : BigInt.asIntN(64, r));
}
const I64MIN = -(1n << 63n), TWO63F = 9223372036854775808, TWO64F = 18446744073709551616;
function conv(v, dst, fromF) {
  if (dst === 8) return Math.fround(Number(v));
  if (dst === 9) return Number(v);
  if (fromF) {
    if (v !== v) v = dst <= 5 && dst !== 5 ? -2147483648 : 0;
    let t = Math.trunc(v);
    switch (dst) {
      case 4: return t >= -2147483648 && t <= 2147483647 ? t | 0 : -2147483648;
      case 5: return Math.abs(t) < TWO63F ? t >>> 0 : 0;
      case 6: if (t >= -TWO63F && t < TWO63F) return norm(BigInt(t)); return norm(I64MIN);
      case 7: if (t >= 0 && t < TWO64F) return norm(BigInt(t)); if (t < 0 && t >= -TWO63F) return norm(BigInt.asUintN(64, BigInt(t))); return norm(1n << 63n);
      default: { const i = t >= -2147483648 && t <= 2147483647 ? t | 0 : -2147483648; return conv(i, dst, 0); }
    }
  }
  const isNum = typeof v === "number";
  switch (dst) {
    case 0: return isNum ? (v << 24) >> 24 : Number(BigInt.asIntN(8, v));
    case 1: return isNum ? v & 255 : Number(BigInt.asUintN(8, v));
    case 2: return isNum ? (v << 16) >> 16 : Number(BigInt.asIntN(16, v));
    case 3: return isNum ? v & 65535 : Number(BigInt.asUintN(16, v));
    case 4: return isNum ? v | 0 : Number(BigInt.asIntN(32, v));
    case 5: return isNum ? v >>> 0 : Number(BigInt.asUintN(32, v));
    case 6: return isNum ? v : norm(BigInt.asIntN(64, v));
    default: return isNum ? (v >= 0 ? v : norm(BigInt.asUintN(64, BigInt(v)))) : norm(BigInt.asUintN(64, v));
  }
}
let RMW_OLD = 0;
function incVal(old, tc, d) {
  if (tc === 8) return Math.fround(old + d);
  if (tc === 9) return old + d;
  if (tc === 6) return add64(old, d, false);
  if (tc === 7) return add64(old, d, true);
  return conv(old + d, tc, 0);
}
function rmw(mem, addr, tc, d) {
  const old = mem.load(addr, tc);
  RMW_OLD = old;
  const nv = incVal(old, tc, d);
  mem.store(addr, tc, nv);
  return nv;
}
function toNum(v) { return typeof v === "number" ? v : Number(v); }


const BUILTINS = {};
const EMPTY_ARGS = [];
const RET_BASE = 0x555555555000;

function callB(th, d, nargs) {
  let fn = d.f;
  if (fn === undefined) { fn = d.f = BUILTINS[d.fn]; if (!fn) throw new Error("unimplemented library function " + d.fn); }
  return fn(th, nargs === 0 ? EMPTY_ARGS : th.vs.slice(th.sp - nargs, th.sp), d.sig);
}

function atomicOp(th, name, tc, vs, sp, mem) {
  switch (name) {
    case "load": { const p = vs[--sp]; vs[sp++] = mem.load(p, tc); return sp; }
    case "store": { const v = vs[--sp]; const p = vs[--sp]; mem.store(p, tc, v); vs[sp++] = v; return sp; }
    case "cas_bool": case "cas_val": {
      const nv = vs[--sp], ev = vs[--sp], p = vs[--sp];
      const old = mem.load(p, tc);
      const eq = old == ev;
      if (eq) mem.store(p, tc, nv);
      vs[sp++] = name === "cas_bool" ? (eq ? 1 : 0) : old;
      return sp;
    }
    case "cas_expected": {
      const nv = vs[--sp], ep = vs[--sp], p = vs[--sp];
      const old = mem.load(p, tc), ev = mem.load(ep, tc);
      if (old == ev) { mem.store(p, tc, nv); vs[sp++] = 1; } else { mem.store(ep, tc, old); vs[sp++] = 0; }
      return sp;
    }
  }
  const v = vs[--sp], p = vs[--sp];
  const old = mem.load(p, tc);
  let r;
  const o = big(old), x = big(v);
  const base = name.replace(/^(fetch_|)/, "").replace(/(_fetch)$/, "");
  switch (name.replace(/^fetch_/, "").replace(/_fetch$/, "")) {
    case "add": r = o + x; break; case "sub": r = o - x; break; case "or": r = o | x; break;
    case "and": r = o & x; break; case "xor": r = o ^ x; break; case "exchange": r = x; break; default: r = o;
  }
  const nv = conv(norm(r), tc, 0);
  mem.store(p, tc, nv);
  vs[sp++] = /_fetch$/.test(name) ? nv : old;
  return sp;
}

function aluOp(op, a, b, tc) {
  const o = big(a), x = big(b);
  let r;
  switch (op) {
    case "add": r = o + x; break; case "sub": r = o - x; break; case "mul": r = o * x; break;
    case "div": if (x === 0n) throw new Fault(SIGFPE, 0); r = o / x; break; case "mod": if (x === 0n) throw new Fault(SIGFPE, 0); r = o % x; break;
    case "and": r = o & x; break; case "or": r = o | x; break; case "xor": r = o ^ x; break;
    case "shl": r = o << (x & 63n); break; case "shr": r = o >> (x & 63n); break; default: r = o;
  }
  return conv(norm(r), tc, 0);
}

function exec(th) {
  const proc = th.proc, sim = proc.sim, prog = sim.prog, ops = sim.ops, A = prog.A, B = prog.B, ST = prog.ST;
  const mem = proc.mem;
  const RA = prog.RA;
  const stk = th.seg;
  const vs = th.vs, cs = th.cs;
  let sp = th.sp, pc = th.pc, fp = th.fp, rsp = th.rsp, csp = th.csp;
  let steps = sim.steps;
  const maxSteps = th.nest === 0 ? Math.min(sim.maxSteps, steps + 4000) : sim.maxSteps;
  const dbgOn = sim.dbg !== null && th.dbg && th.nest === 0;
  let preemptOn = sim.preempt && proc.liveThreads > 1 && th.nest === 0;
  let special = dbgOn || preemptOn;
  let op = 0, a = 0, b = 0, t = 0;
  try {
    for (;;) {
      if (special) {
        if (dbgOn) {
          if (pc === th.skipPc) th.skipPc = -1;
          else if (ST[pc] === 1 || sim.dbg.every) {
            th.sp = sp; th.pc = pc; th.fp = fp; th.rsp = rsp; th.csp = csp; sim.steps = steps;
            if (sim.dbg.check(th, pc)) return R_DBG;
          }
        }
        if (preemptOn && th.noPre === 0 && --th.slice <= 0) {
          th.slice = sim.nextSlice();
          th.sp = sp; th.pc = pc; th.fp = fp; th.rsp = rsp; th.csp = csp; sim.steps = steps;
          return R_PREEMPT;
        }
      }
      op = ops[pc]; a = A[pc]; pc++;
      switch (op) {
        case 0: break;
        case 1: case 4: vs[sp++] = a; break;
        case 2: vs[sp++] = B[pc - 1]; break;
        case 3: vs[sp++] = fp - a; break;
        case 5: vs[sp] = vs[sp - 1]; sp++; break;
        case 6: sp--; break;
        case 7: t = vs[sp - 1]; vs[sp - 1] = vs[sp - 2]; vs[sp - 2] = t; break;
        case 8: vs[sp - 1] = mem.r8s(vs[sp - 1]); break;
        case 9: vs[sp - 1] = mem.r8u(vs[sp - 1]); break;
        case 10: vs[sp - 1] = mem.r16s(vs[sp - 1]); break;
        case 11: vs[sp - 1] = mem.r16u(vs[sp - 1]); break;
        case 12: vs[sp - 1] = mem.r32s(vs[sp - 1]); break;
        case 13: vs[sp - 1] = mem.r32u(vs[sp - 1]); break;
        case 14: vs[sp - 1] = mem.r64s(vs[sp - 1]); break;
        case 15: vs[sp - 1] = mem.r64u(vs[sp - 1]); break;
        case 16: vs[sp - 1] = mem.rf32(vs[sp - 1]); break;
        case 17: vs[sp - 1] = mem.rf64(vs[sp - 1]); break;
        case 18: vs[sp++] = mem.r32s(fp - a); break;
        case 19: vs[sp++] = mem.r32u(fp - a); break;
        case 20: vs[sp++] = mem.r64s(fp - a); break;
        case 21: vs[sp++] = mem.r64u(fp - a); break;
        case 22: vs[sp++] = mem.rf64(fp - a); break;
        case 23: vs[sp++] = mem.r8s(fp - a); break;
        case 24: vs[sp++] = mem.r8u(fp - a); break;
        case 25: t = vs[--sp]; mem.w8(vs[sp - 1], t); vs[sp - 1] = t; break;
        case 26: t = vs[--sp]; mem.w16(vs[sp - 1], t); vs[sp - 1] = t; break;
        case 27: t = vs[--sp]; mem.w32(vs[sp - 1], t); vs[sp - 1] = t; break;
        case 28: t = vs[--sp]; mem.w64(vs[sp - 1], t); vs[sp - 1] = t; break;
        case 29: t = vs[--sp]; mem.wf32(vs[sp - 1], t); vs[sp - 1] = Math.fround(t); break;
        case 30: t = vs[--sp]; mem.wf64(vs[sp - 1], t); vs[sp - 1] = t; break;
        case 31: t = vs[--sp]; mem.w8(vs[--sp], t); break;
        case 32: t = vs[--sp]; mem.w16(vs[--sp], t); break;
        case 33: t = vs[--sp]; mem.w32(vs[--sp], t); break;
        case 34: t = vs[--sp]; mem.w64(vs[--sp], t); break;
        case 35: t = vs[--sp]; mem.wf32(vs[--sp], t); break;
        case 36: t = vs[--sp]; mem.wf64(vs[--sp], t); break;
        case 37: t = vs[--sp]; mem.copy(vs[sp - 1], t, a); break;
        case 38: mem.fill(vs[--sp], 0, a); break;
        case 39: { b = B[pc - 1]; t = rmw(mem, vs[sp - 1], a, b.d); vs[sp - 1] = b.pre ? t : RMW_OLD; break; }
        case 40: rmw(mem, vs[--sp], a, B[pc - 1].d); break;
        case 77: { b = B[pc - 1]; const old = vs[--sp]; t = incVal(old, a, b.d); if (b.keep) { mem.store(vs[sp - 1], a, t); vs[sp - 1] = b.pre ? t : old; } else mem.store(vs[--sp], a, t); break; }
        case 41: { b = vs[--sp]; t = vs[sp - 1]; const old = mem.load(t, a); const nv = aluOp(B[pc - 1], old, b, a); mem.store(t, a, nv); vs[sp - 1] = nv; break; }
        case 73: sp = atomicOp(th, B[pc - 1], a, vs, sp, mem); break;
        case 42: { t = fp - a; const s = mem.find(t, 4, true); const o = t - s.base; s.dv.setInt32(o, (s.dv.getInt32(o, true) + B[pc - 1]) | 0, true); break; }
        case 78: b = vs[--sp]; vs[sp - 1] = (vs[sp - 1] + b) | 0; break;
        case 84: b = vs[--sp]; vs[sp - 1] = (vs[sp - 1] - b) | 0; break;
        case 90: b = vs[--sp]; vs[sp - 1] = Math.imul(vs[sp - 1], b); break;
        case 96: b = vs[--sp]; t = vs[sp - 1]; if (b === 0 || (b === -1 && t === -2147483648)) throw new Fault(SIGFPE, 0); vs[sp - 1] = (t / b) | 0; break;
        case 102: b = vs[--sp]; t = vs[sp - 1]; if (b === 0 || (b === -1 && t === -2147483648)) throw new Fault(SIGFPE, 0); vs[sp - 1] = (t % b) | 0; break;
        case 79: b = vs[--sp]; vs[sp - 1] = (vs[sp - 1] + b) >>> 0; break;
        case 85: b = vs[--sp]; vs[sp - 1] = (vs[sp - 1] - b) >>> 0; break;
        case 91: b = vs[--sp]; vs[sp - 1] = Math.imul(vs[sp - 1], b) >>> 0; break;
        case 97: b = vs[--sp]; if (b === 0) throw new Fault(SIGFPE, 0); vs[sp - 1] = Math.floor(vs[sp - 1] / b); break;
        case 103: b = vs[--sp]; if (b === 0) throw new Fault(SIGFPE, 0); vs[sp - 1] = vs[sp - 1] % b; break;
        case 80: b = vs[--sp]; vs[sp - 1] = add64(vs[sp - 1], b, false); break;
        case 86: b = vs[--sp]; vs[sp - 1] = sub64(vs[sp - 1], b, false); break;
        case 92: b = vs[--sp]; vs[sp - 1] = mul64(vs[sp - 1], b, false); break;
        case 98: b = vs[--sp]; vs[sp - 1] = div64(vs[sp - 1], b, false); break;
        case 104: b = vs[--sp]; vs[sp - 1] = mod64(vs[sp - 1], b, false); break;
        case 81: b = vs[--sp]; vs[sp - 1] = add64(vs[sp - 1], b, true); break;
        case 87: b = vs[--sp]; vs[sp - 1] = sub64(vs[sp - 1], b, true); break;
        case 93: b = vs[--sp]; vs[sp - 1] = mul64(vs[sp - 1], b, true); break;
        case 99: b = vs[--sp]; vs[sp - 1] = div64(vs[sp - 1], b, true); break;
        case 105: b = vs[--sp]; vs[sp - 1] = mod64(vs[sp - 1], b, true); break;
        case 82: b = vs[--sp]; vs[sp - 1] = Math.fround(vs[sp - 1] + b); break;
        case 88: b = vs[--sp]; vs[sp - 1] = Math.fround(vs[sp - 1] - b); break;
        case 94: b = vs[--sp]; vs[sp - 1] = Math.fround(vs[sp - 1] * b); break;
        case 100: b = vs[--sp]; vs[sp - 1] = Math.fround(vs[sp - 1] / b); break;
        case 83: b = vs[--sp]; vs[sp - 1] = vs[sp - 1] + b; break;
        case 89: b = vs[--sp]; vs[sp - 1] = vs[sp - 1] - b; break;
        case 95: b = vs[--sp]; vs[sp - 1] = vs[sp - 1] * b; break;
        case 101: b = vs[--sp]; vs[sp - 1] = vs[sp - 1] / b; break;
        case 106: b = vs[--sp]; vs[sp - 1] = vs[sp - 1] & b; break;
        case 110: b = vs[--sp]; vs[sp - 1] = vs[sp - 1] | b; break;
        case 114: b = vs[--sp]; vs[sp - 1] = vs[sp - 1] ^ b; break;
        case 118: b = vs[--sp]; vs[sp - 1] = vs[sp - 1] << (b & 31); break;
        case 122: b = vs[--sp]; vs[sp - 1] = vs[sp - 1] >> (b & 31); break;
        case 107: b = vs[--sp]; vs[sp - 1] = (vs[sp - 1] & b) >>> 0; break;
        case 111: b = vs[--sp]; vs[sp - 1] = (vs[sp - 1] | b) >>> 0; break;
        case 115: b = vs[--sp]; vs[sp - 1] = (vs[sp - 1] ^ b) >>> 0; break;
        case 119: b = vs[--sp]; vs[sp - 1] = (vs[sp - 1] << (b & 31)) >>> 0; break;
        case 123: b = vs[--sp]; vs[sp - 1] = vs[sp - 1] >>> (b & 31); break;
        case 108: b = vs[--sp]; vs[sp - 1] = bit64(0, vs[sp - 1], b, false); break;
        case 112: b = vs[--sp]; vs[sp - 1] = bit64(1, vs[sp - 1], b, false); break;
        case 116: b = vs[--sp]; vs[sp - 1] = bit64(2, vs[sp - 1], b, false); break;
        case 120: b = vs[--sp]; vs[sp - 1] = shl64(vs[sp - 1], b, false); break;
        case 124: b = vs[--sp]; vs[sp - 1] = shr64(vs[sp - 1], b); break;
        case 109: b = vs[--sp]; vs[sp - 1] = bit64(0, vs[sp - 1], b, true); break;
        case 113: b = vs[--sp]; vs[sp - 1] = bit64(1, vs[sp - 1], b, true); break;
        case 117: b = vs[--sp]; vs[sp - 1] = bit64(2, vs[sp - 1], b, true); break;
        case 121: b = vs[--sp]; vs[sp - 1] = shl64(vs[sp - 1], b, true); break;
        case 125: b = vs[--sp]; vs[sp - 1] = shr64(vs[sp - 1], b); break;
        case 130: vs[sp - 1] = (-vs[sp - 1]) | 0; break;
        case 131: vs[sp - 1] = (-vs[sp - 1]) >>> 0; break;
        case 132: vs[sp - 1] = neg64(vs[sp - 1], false); break;
        case 133: vs[sp - 1] = neg64(vs[sp - 1], true); break;
        case 134: case 135: vs[sp - 1] = -vs[sp - 1]; break;
        case 126: vs[sp - 1] = ~vs[sp - 1]; break;
        case 127: vs[sp - 1] = (~vs[sp - 1]) >>> 0; break;
        case 128: vs[sp - 1] = not64(vs[sp - 1], false); break;
        case 129: vs[sp - 1] = not64(vs[sp - 1], true); break;
        case 43: vs[sp - 1] = vs[sp - 1] == 0 ? 1 : 0; break;
        case 44: b = vs[--sp]; vs[sp - 1] = vs[sp - 1] < b ? 1 : 0; break;
        case 45: b = vs[--sp]; vs[sp - 1] = vs[sp - 1] <= b ? 1 : 0; break;
        case 46: b = vs[--sp]; vs[sp - 1] = vs[sp - 1] > b ? 1 : 0; break;
        case 47: b = vs[--sp]; vs[sp - 1] = vs[sp - 1] >= b ? 1 : 0; break;
        case 48: b = vs[--sp]; vs[sp - 1] = vs[sp - 1] == b ? 1 : 0; break;
        case 49: b = vs[--sp]; vs[sp - 1] = vs[sp - 1] != b ? 1 : 0; break;
        case 50: vs[sp - 1] = conv(vs[sp - 1], a, B[pc - 1]); break;
        case 51: vs[sp - 1] = vs[sp - 1] != 0 ? 1 : 0; break;
        case 52: if (a < pc && ++steps >= maxSteps) { th.sp = sp; th.pc = a; th.fp = fp; th.rsp = rsp; th.csp = csp; sim.steps = steps; return R_STEP; } pc = a; break;
        case 53: if (!vs[--sp]) { if (a < pc && ++steps >= maxSteps) { th.sp = sp; th.pc = a; th.fp = fp; th.rsp = rsp; th.csp = csp; sim.steps = steps; return R_STEP; } pc = a; } break;
        case 54: if (vs[--sp]) { if (a < pc && ++steps >= maxSteps) { th.sp = sp; th.pc = a; th.fp = fp; th.rsp = rsp; th.csp = csp; sim.steps = steps; return R_STEP; } pc = a; } break;
        case 55: b = vs[--sp]; if (vs[--sp] < b) { if (a < pc && ++steps >= maxSteps) { th.sp = sp; th.pc = a; th.fp = fp; th.rsp = rsp; th.csp = csp; sim.steps = steps; return R_STEP; } pc = a; } break;
        case 56: b = vs[--sp]; if (vs[--sp] <= b) { if (a < pc && ++steps >= maxSteps) { th.sp = sp; th.pc = a; th.fp = fp; th.rsp = rsp; th.csp = csp; sim.steps = steps; return R_STEP; } pc = a; } break;
        case 57: b = vs[--sp]; if (vs[--sp] > b) { if (a < pc && ++steps >= maxSteps) { th.sp = sp; th.pc = a; th.fp = fp; th.rsp = rsp; th.csp = csp; sim.steps = steps; return R_STEP; } pc = a; } break;
        case 58: b = vs[--sp]; if (vs[--sp] >= b) { if (a < pc && ++steps >= maxSteps) { th.sp = sp; th.pc = a; th.fp = fp; th.rsp = rsp; th.csp = csp; sim.steps = steps; return R_STEP; } pc = a; } break;
        case 59: b = vs[--sp]; if (vs[--sp] == b) { if (a < pc && ++steps >= maxSteps) { th.sp = sp; th.pc = a; th.fp = fp; th.rsp = rsp; th.csp = csp; sim.steps = steps; return R_STEP; } pc = a; } break;
        case 60: b = vs[--sp]; if (vs[--sp] != b) { if (a < pc && ++steps >= maxSteps) { th.sp = sp; th.pc = a; th.fp = fp; th.rsp = rsp; th.csp = csp; sim.steps = steps; return R_STEP; } pc = a; } break;
        case 61: b = vs[--sp]; if (!(vs[--sp] < b)) { if (a < pc && ++steps >= maxSteps) { th.sp = sp; th.pc = a; th.fp = fp; th.rsp = rsp; th.csp = csp; sim.steps = steps; return R_STEP; } pc = a; } break;
        case 62: b = vs[--sp]; if (!(vs[--sp] <= b)) { if (a < pc && ++steps >= maxSteps) { th.sp = sp; th.pc = a; th.fp = fp; th.rsp = rsp; th.csp = csp; sim.steps = steps; return R_STEP; } pc = a; } break;
        case 63: b = vs[--sp]; if (!(vs[--sp] > b)) { if (a < pc && ++steps >= maxSteps) { th.sp = sp; th.pc = a; th.fp = fp; th.rsp = rsp; th.csp = csp; sim.steps = steps; return R_STEP; } pc = a; } break;
        case 64: b = vs[--sp]; if (!(vs[--sp] >= b)) { if (a < pc && ++steps >= maxSteps) { th.sp = sp; th.pc = a; th.fp = fp; th.rsp = rsp; th.csp = csp; sim.steps = steps; return R_STEP; } pc = a; } break;
        case 65: b = vs[--sp]; if (!(vs[--sp] == b)) { if (a < pc && ++steps >= maxSteps) { th.sp = sp; th.pc = a; th.fp = fp; th.rsp = rsp; th.csp = csp; sim.steps = steps; return R_STEP; } pc = a; } break;
        case 66: b = vs[--sp]; if (!(vs[--sp] != b)) { if (a < pc && ++steps >= maxSteps) { th.sp = sp; th.pc = a; th.fp = fp; th.rsp = rsp; th.csp = csp; sim.steps = steps; return R_STEP; } pc = a; } break;
        case 67: {
          if (++steps >= maxSteps) { th.sp = sp; th.pc = pc - 1; th.fp = fp; th.rsp = rsp; th.csp = csp; sim.steps = steps; return R_STEP; }
          cs[csp++] = pc; cs[csp++] = fp; cs[csp++] = rsp;
          t = rsp - 16;
          if (t < stk.base) growStack(mem, stk, t);
          mem.w64(t, fp); mem.w64(t + 8, RA[pc]);
          fp = t; pc = a;
          break;
        }
        case 68: {
          t = vs[--sp];
          const tgt = prog.funcByAddr.get(t);
          if (!tgt) throw new Fault(SIGSEGV, typeof t === "number" ? t : 0);
          if (tgt.builtin) {
            th.sp = sp; th.pc = pc; th.fp = fp; th.rsp = rsp; th.csp = csp; sim.steps = steps;
            const r = callB(th, { fn: tgt.builtin, sig: B[pc - 1].sig }, a);
            if (r === BLOCK) { th.sp = sp + 1; vs[sp] = t; th.pc = pc - 1; th.fp = fp; th.rsp = rsp; th.csp = csp; return R_BLOCK; }
            if (r === EXITED) return R_DONE;
            sp -= a; vs[sp++] = r === undefined ? 0 : r;
            break;
          }
          if (++steps >= maxSteps) { th.sp = sp; th.pc = pc - 1; th.fp = fp; th.rsp = rsp; th.csp = csp; sim.steps = steps; return R_STEP; }
          cs[csp++] = pc; cs[csp++] = fp; cs[csp++] = rsp;
          t = rsp - 16;
          if (t < stk.base) growStack(mem, stk, t);
          mem.w64(t, fp); mem.w64(t + 8, RA[pc]);
          fp = t; pc = tgt.entry;
          break;
        }
        case 69: {
          th.sp = sp; th.pc = pc; th.fp = fp; th.rsp = rsp; th.csp = csp; sim.steps = steps;
          const r = callB(th, B[pc - 1], a);
          if (r === BLOCK) { th.pc = pc - 1; return R_BLOCK; }
          if (r === EXITED) return R_DONE;
          sp -= a; vs[sp++] = r === undefined ? 0 : r;
          if (th.yieldAfter || proc.pend !== 0 || th.sigNow) {
            th.sp = sp;
            if (proc.pend !== 0) { sim.deliver(th); if (th.state === "dead") return R_DONE; sp = th.sp; pc = th.pc; fp = th.fp; rsp = th.rsp; csp = th.csp; }
            if (th.yieldAfter) { th.yieldAfter = false; th.sp = sp; th.pc = pc; th.fp = fp; th.rsp = rsp; th.csp = csp; return R_YIELD; }
          }
          preemptOn = sim.preempt && proc.liveThreads > 1 && th.nest === 0;
          special = dbgOn || preemptOn;
          break;
        }
        case 71: {
          rsp = fp - a;
          if (rsp < stk.base) growStack(mem, stk, rsp);
          const ps = B[pc - 1].params;
          for (let i = ps.length - 1; i >= 0; i--) {
            const p = ps[i];
            t = vs[--sp];
            if (p.struct) mem.copy(fp - p.off, t, p.struct); else mem.store(fp - p.off, p.tc, t);
          }
          break;
        }
        case 70:
          if (csp === 0) { th.sp = sp; th.pc = pc; th.csp = 0; th.fp = fp; th.rsp = rsp; return R_DONE; }
          csp -= 3; pc = cs[csp]; fp = cs[csp + 1]; rsp = cs[csp + 2];
          break;
        case 76: { const sv = th.sigSaved.pop(); pc = sv.pc; proc.mask = sv.mask; if (proc.pend !== 0) { th.sp = sp; th.pc = pc; th.fp = fp; th.rsp = rsp; th.csp = csp; sim.deliver(th); sp = th.sp; pc = th.pc; fp = th.fp; rsp = th.rsp; csp = th.csp; } break; }
        case 72: th.sp = sp; th.pc = pc; th.fp = fp; th.rsp = rsp; th.csp = csp; sim.steps = steps; return R_HALT;
        default: throw new Error("bad opcode " + op + " at " + (pc - 1));
      }
    }
  } catch (e) {
    th.pc = pc - 1; th.sp = sp; th.fp = fp; th.rsp = rsp; th.csp = csp; sim.steps = steps;
    if (e instanceof Fault) { th.fault = e; return R_FAULT; }
    throw e;
  }
}

class Thread {
  constructor(proc, tid) {
    this.proc = proc; this.tid = tid; this.pc = 0; this.fp = 0; this.rsp = 0; this.vs = []; this.sp = 0; this.cs = []; this.csp = 0; this.seg = null;
    this.state = "ready"; this.blk = null; this.sigSaved = []; this.noPre = 0; this.slice = 0; this.skipPc = -1; this.interrupted = false; this.retval = 0; this.joiners = [];
    this.detached = false; this.wakeAt = 0; this.yieldAfter = false; this.sigNow = false; this.cw = null; this.wprog = null; this.dbg = false; this.nest = 0; this.fault = null; this.pself = 0; this.seq = 0; this.ret = 0;
  }
}

class Proc {
  constructor(sim, pid, ppid) {
    this.sim = sim; this.pid = pid; this.ppid = ppid; this.mem = null; this.heap = null; this.threads = []; this.fds = []; this.handlers = []; this.mask = 0; this.pend = 0;
    this.state = "running"; this.status = 0; this.termSig = 0; this.core = false; this.children = []; this.atexit = []; this.rand = null; this.vars = {}; this.cwd = "/home/user"; this.argv = [];
    this.alarmAt = 0; this.wq = new Map(); this.sync = new Map(); this.nextTid = 1; this.liveThreads = 0; this.stdio = null; this.files = new Map(); this.initial = false; this.exiting = null; this.strtokSave = 0;
    this.nextStackTop = THREAD_STACK_TOP; this.mmapTop = MMAP_TOP; this.fifoOpen = null;
  }
}

class Sim {
  constructor(prog, env, extra) {
    this.prog = prog; this.env = env || {}; this.ops = prog.ops;
    this.maxSteps = this.env.maxSteps || 3000000;
    this.steps = 0; this.now = 0; this.seq = 0;
    this.procs = new Map(); this.ready = []; this.nextPid = 4000; this.outBytes = 0; this.halted = false; this.result = null;
    this.childFirst = this.env.schedule === "child-first";
    this.preempt = this.env.threadSchedule === "preemptive";
    this.prng = (this.env.seed === undefined ? 1 : this.env.seed) >>> 0 || 1;
    this.stdoutIsTty = this.env.stdoutIsTty !== false;
    this.dbg = null; this.decoders = {}; this.initialProc = null; this.fcache = new Map(); this.fifos = this.env.fifos || {};
    this.stdinState = { bytes: this.env.stdin ? Uint8Array.from(utf8bytes(this.env.stdin)) : new Uint8Array(0), pos: 0, has: this.env.stdin !== null && this.env.stdin !== undefined };
    this.stopped = null; this.sleepers = []; this.wq = new Map(); this.modes = new Map(); this.deleted = new Set();
    this.stats = null;
    this.deadlockMsg = false;
  }
  rnd() { let x = this.prng; x ^= x << 13; x >>>= 0; x ^= x >>> 17; x ^= x << 5; x >>>= 0; this.prng = x || 1; return this.prng; }
  nextSlice() { return 3 + (this.rnd() % 29); }

  out(fd, bin) {
    if (this.halted || !bin.length) return;
    this.outBytes += bin.length;
    const text = this.decode(fd, bin);
    if (text) this.env.write(fd, text);
    if (this.outBytes > 200000 && !this.capHit) {
      this.capHit = true;
      this.env.write(2, "\n[stopped: the program produced too much output]\n");
      this.halt(124, null);
    }
  }
  decode(fd, bin) {
    let ascii = true;
    for (let i = 0; i < bin.length; i++) if (bin.charCodeAt(i) > 127) { ascii = false; break; }
    const pend = this.decoders[fd] || "";
    if (ascii && !pend) return bin;
    let s = pend + bin;
    let cut = s.length;
    for (let k = 1; k <= 3 && k <= s.length; k++) {
      const c = s.charCodeAt(s.length - k);
      if (c >= 0xc0) { const need = c >= 0xf0 ? 4 : c >= 0xe0 ? 3 : 2; if (need > k) cut = s.length - k; break; }
      if (c < 0x80) break;
    }
    this.decoders[fd] = s.slice(cut);
    return binToStr(s.slice(0, cut));
  }
  flushDecoders() { for (const fd in this.decoders) { if (this.decoders[fd]) { this.env.write(Number(fd), binToStr(this.decoders[fd])); this.decoders[fd] = ""; } } }

  halt(status, signal) {
    if (this.halted) return;
    this.halted = true;
    const ip = this.initialProc;
    if (ip && !this.result) this.result = { status, signal, steps: this.steps };
  }

  makeReady(th) { th.state = "ready"; th.blk = null; this.ready.push(th); }
  block(th, kind, extra) { th.state = "blocked"; th.blk = Object.assign({ kind }, extra || {}); return BLOCK; }
  wakeThread(th, interrupted) {
    if (th.state !== "blocked" && th.state !== "sleeping") return;
    const i = this.sleepers.indexOf(th);
    if (i >= 0) this.sleepers.splice(i, 1);
    if (interrupted) th.interrupted = true;
    this.makeReady(th);
  }
  wkey(proc, key) {
    if (typeof key !== "number") return key;
    try { const s = proc.mem.find(key, 1, false); if (s.shared) return "s" + key; } catch (e) { }
    return proc.pid + ":" + key;
  }
  wakeKey(proc, key, all) {
    const k = this.wkey(proc, key);
    const q = this.wq.get(k);
    if (!q || !q.length) return 0;
    let n = 0;
    while (q.length) { const th = q.shift(); this.wakeThread(th, false); n++; if (!all) break; }
    if (!q.length) this.wq.delete(k);
    return n;
  }
  waitKey(proc, th, key, kind) {
    const k = this.wkey(proc, key);
    let q = this.wq.get(k);
    if (!q) { q = []; this.wq.set(k, q); }
    q.push(th);
    return this.block(th, kind || "wait", { key: k });
  }
  sleepFor(th, us) {
    th.state = "sleeping"; th.wakeAt = this.now + us; th.seq = this.seq++; th.blk = { kind: "sleep" };
    this.sleepers.push(th);
    return BLOCK;
  }

  advanceClock() {
    let best = null, bt = Infinity, bs = Infinity;
    for (const th of this.sleepers) if (th.wakeAt < bt || (th.wakeAt === bt && th.seq < bs)) { best = { th }; bt = th.wakeAt; bs = th.seq; }
    let alarmProc = null;
    for (const p of this.procs.values()) if (p.alarmAt && p.state === "running" && (p.alarmAt < bt)) { alarmProc = p; bt = p.alarmAt; best = null; }
    if (bt === Infinity) return false;
    if (bt > this.now) this.now = bt;
    if (alarmProc) { alarmProc.alarmAt = 0; this.sendSignal(alarmProc, SIGALRM, null); return true; }
    const th = best.th;
    th.sleepDone = true;
    this.wakeThread(th, false);
    return true;
  }

  // ---------- processes ----------
  allocPid() { return this.nextPid++; }

  sendSignal(proc, sig, from) {
    if (proc.state !== "running") return 0;
    if (sig === 0) return 0;
    if (sig === SIGKILL) { this.procDie(proc, sig); return 1; }
    const hd = proc.handlers[sig];
    const h = hd ? hd.h : 0;
    if (h === 1) return 1;
    if (h === 0) {
      if (IGN_DEFAULT.has(sig) || sig === SIGSTOP || sig === SIGTSTP) return 1;
      if (this.dbg && this.dbg.catchSignal(proc, sig, from)) return 1;
      this.procDie(proc, sig);
      return 1;
    }
    if (proc.mask & (1 << (sig - 1))) { proc.pend |= 1 << (sig - 1); return 1; }
    proc.pend |= 1 << (sig - 1);
    let target = from && from.proc === proc ? from : null;
    if (!target) target = proc.threads.find(t => t.state === "blocked" || t.state === "sleeping" && true) || proc.threads.find(t => t.state !== "dead" && t.state !== "done");
    if (target && (target.state === "blocked" || target.state === "sleeping") && target.blk && (target.blk.kind === "sleep" || target.blk.kind === "pause" || target.blk.kind === "wait" || target.blk.kind === "read" || target.blk.kind === "sigsuspend" || target.blk.kind === "write" || target.blk.kind === "open")) {
      this.unqueue(target);
      this.wakeThread(target, true);
    } else if (from && from.proc === proc) from.sigNow = true;
    return 1;
  }
  unqueue(th) {
    if (th.blk && th.blk.key !== undefined) { const q = this.wq.get(th.blk.key); if (q) { const i = q.indexOf(th); if (i >= 0) q.splice(i, 1); } }
  }

  deliver(th) {
    const proc = th.proc;
    for (let guard = 0; guard < 64 && proc.pend !== 0; guard++) {
      let sig = 0;
      for (let s = 1; s <= 31; s++) { const bit = 1 << (s - 1); if ((proc.pend & bit) && !(proc.mask & bit)) { sig = s; break; } }
      if (!sig) return false;
      proc.pend &= ~(1 << (sig - 1));
      const hd = proc.handlers[sig];
      const h = hd ? hd.h : 0;
      if (h === 1) continue;
      if (h === 0) {
        if (IGN_DEFAULT.has(sig)) continue;
        this.procDie(proc, sig);
        return false;
      }
      const tgt = this.prog.funcByAddr.get(h);
      if (!tgt || tgt.builtin) { this.procDie(proc, SIGSEGV); return false; }
      if (hd.reset) proc.handlers[sig] = { h: 0 };
      th.sigSaved.push({ pc: th.pc, mask: proc.mask });
      proc.mask |= (hd.nodefer ? 0 : (1 << (sig - 1))) | (hd.mask || 0);
      if (hd.restart && th.interrupted) th.restartable = true;
      this.pushFrame(th, tgt.entry, hd.info ? [sig, 0, 0] : [sig], this.prog.trampPc, 256);
      return true;
    }
    return false;
  }
  pushFrame(th, entry, args, retpc, skip) {
    const mem = th.proc.mem;
    for (const x of args) th.vs[th.sp++] = x;
    th.cs[th.csp++] = retpc; th.cs[th.csp++] = th.fp; th.cs[th.csp++] = th.rsp;
    const nfp = th.rsp - (skip || 0) - 16;
    if (nfp < th.seg.base) growStack(mem, th.seg, nfp);
    mem.w64(nfp, th.fp); mem.w64(nfp + 8, this.prog.RA[th.pc]);
    th.fp = nfp;
    th.pc = entry;
    th.rsp = nfp;
  }

  callFn(th, entry, args) {
    const savedSp = th.sp, savedPc = th.pc, savedFp = th.fp, savedRsp = th.rsp, savedCsp = th.csp;
    th.nest++;
    try {
      for (const x of args) th.vs[th.sp++] = x;
      th.cs[th.csp++] = this.prog.haltPc; th.cs[th.csp++] = th.fp; th.cs[th.csp++] = th.rsp;
      const nfp = th.rsp - 16;
      if (nfp < th.seg.base) growStack(th.proc.mem, th.seg, nfp);
      th.fp = nfp; th.pc = entry;
      const r = exec(th);
      if (r === R_FAULT) throw th.fault;
      if (r === R_STEP) throw new StepLimit();
      if (r !== R_HALT) throw new Error("nested call ended with code " + r);
      const v = th.vs[th.sp - 1];
      return v;
    } finally {
      th.nest--;
      th.sp = savedSp; th.pc = savedPc; th.fp = savedFp; th.rsp = savedRsp; th.csp = savedCsp;
    }
  }

  // ---------- exit / death ----------
  procDie(proc, sig, from) {
    if (proc.state !== "running") return;
    if (this.dbg && !this.dbg.suppress) this.dbg.catchSignal(proc, sig, from || null);
    this.finishProc(proc, 0, sig);
  }
  finishProc(proc, code, sig) {
    if (proc.state !== "running") return;
    const core = CORE_SIGS.has(sig);
    if (proc.initial && sig && !this.result && !this.dbg) {
      const msg = sig === SIGSEGV ? "Segmentation fault (core dumped)\n" : sig === SIGABRT ? "Aborted (core dumped)\n" : sig === SIGFPE ? "Floating point exception (core dumped)\n" : null;
      if (msg) this.out(2, msg);
    }
    proc.state = "zombie";
    proc.termSig = sig || 0; proc.core = core && !!sig;
    proc.status = sig ? (sig | (core ? 0x80 : 0)) : ((code & 0xff) << 8);
    for (const th of proc.threads) {
      if (th.state === "dead") continue;
      const i = this.sleepers.indexOf(th); if (i >= 0) this.sleepers.splice(i, 1);
      th.state = "dead";
    }
    proc.liveThreads = 0;
    proc.alarmAt = 0;
    if (proc.initial) {
      const h = proc.heap;
      let blocks = 0, bytes = 0;
      if (h) for (const [k, v] of h.alloc) { if (!h.internal.has(k)) { blocks++; bytes += v.r; } }
      this.stats = { heapAllocs: h ? h.nAlloc : 0, heapFrees: h ? h.nFree : 0, leakedBlocks: blocks, leakedBytes: bytes };
      this.result = { status: sig ? 128 + sig : code & 0xff, signal: sig ? SIGNAMES[sig] || ("SIG" + sig) : null, steps: this.steps };
    }
    for (let fd = 0; fd < proc.fds.length; fd++) if (proc.fds[fd]) this.closeFd(proc, fd);
    for (const c of proc.children) { const cp = this.procs.get(c); if (cp) { cp.ppid = 1; if (cp.state === "zombie") this.procs.delete(c); } }
    proc.children = [];
    const parent = this.procs.get(proc.ppid);
    if (!parent || parent.state !== "running") { this.procs.delete(proc.pid); }
    else {
      for (const th of parent.threads) if (th.state === "blocked" && th.blk && th.blk.kind === "wait") this.wakeThread(th, false);
      this.sendSignal(parent, SIGCHLD, null);
    }
  }

  closeFd(proc, fd) {
    const d = proc.fds[fd];
    if (!d) return -1;
    proc.fds[fd] = undefined;
    this.releaseDesc(proc, d);
    return 0;
  }
  releaseDesc(proc, d) {
    d.refs--;
    if (d.refs > 0) return;
    if (d.t === "pipe") {
      const pp = d.pipe;
      if (d.end === "r") pp.readers--; else if (d.end === "w") pp.writers--; else { pp.readers--; pp.writers--; }
      this.wakePipe(pp);
    }
  }
  wakePipe(pp) {
    for (const p of this.procs.values()) {
      for (const th of p.threads) if (th.state === "blocked" && th.blk && th.blk.pipe === pp) this.wakeThread(th, false);
    }
  }

  // ---------- the scheduler ----------
  pickNext() {
    while (this.ready.length) {
      const th = this.ready.shift();
      if (th.state === "ready") return th;
    }
    return null;
  }

  loop() {
    for (;;) {
      if (this.halted) return { kind: "done" };
      let th = this.stopped;
      this.stopped = null;
      if (!th) th = this.pickNext();
      if (!th) {
        if (this.advanceClock()) continue;
        let anyBlocked = false;
        for (const p of this.procs.values()) if (p.state === "running" && p.liveThreads > 0) anyBlocked = true;
        if (anyBlocked) {
          const ip = this.initialProc;
          this.out(2, "[deadlock: every process is blocked forever]\n");
          this.halted = true;
          if (!this.result || (ip && ip.state === "running")) this.result = { status: 124, signal: null, steps: this.steps };
          if (ip && ip.state === "running") { this.collectStats(ip); }
        }
        return { kind: "done" };
      }
      th.state = "running";
      const proc = th.proc;
      if (proc.pend !== 0 && !th.dbgResume) { this.deliver(th); if (th.state === "dead") continue; }
      this.cur = th;
      let r;
      try { r = exec(th); }
      catch (e) {
        if (e instanceof StepLimit) r = R_STEP;
        else throw e;
      }
      switch (r) {
        case R_DONE: if (th.state === "running") { th.ret = th.sp > 0 ? th.vs[th.sp - 1] : 0; this.threadDone(th); } break;
        case R_BLOCK: if (th.state === "running") th.state = "blocked"; break;
        case R_YIELD: case R_PREEMPT: if (th.state === "running") { th.state = "ready"; if (th.yieldFront) { th.yieldFront = false; this.ready.splice(Math.min(1, this.ready.length), 0, th); } else this.ready.push(th); } break;
        case R_STEP:
          if (this.steps < this.maxSteps) { this.stopped = th; break; }
          this.out(2, "\n[stopped: the program ran for too long (infinite loop?)]\n");
          this.collectStats(this.initialProc);
          this.halted = true;
          this.result = { status: 124, signal: null, steps: this.steps };
          break;
        case R_FAULT: this.handleFault(th); break;
        case R_HALT: break;
        case R_DBG: th.state = "running"; this.stopped = th; return { kind: "dbg" };
      }
      if (this.stepEvent) { const ev = this.stepEvent; this.stepEvent = null; return ev; }
    }
  }
  collectStats(proc) {
    if (!proc || this.stats) return;
    const h = proc.heap;
    let blocks = 0, bytes = 0;
    if (h) for (const [k, v] of h.alloc) { if (!h.internal.has(k)) { blocks++; bytes += v.r; } }
    this.stats = { heapAllocs: h ? h.nAlloc : 0, heapFrees: h ? h.nFree : 0, leakedBlocks: blocks, leakedBytes: bytes };
  }

  handleFault(th) {
    const f = th.fault;
    th.fault = null;
    const proc = th.proc;
    const sig = f.sig;
    if (this.dbg && th.dbg && this.dbg.onFault(th, f)) { th.state = "running"; this.stopped = th; th.faultPending = f; this.stepEvent = { kind: "dbg" }; return; }
    this.raiseFault(th, f);
  }
  raiseFault(th, f) {
    const proc = th.proc;
    const sig = f.sig;
    const hd = proc.handlers[sig];
    if (hd && hd.h > 1 && !(proc.mask & (1 << (sig - 1)))) {
      th.state = "ready";
      proc.pend |= 1 << (sig - 1);
      this.deliver(th);
      if (th.state !== "dead") this.ready.push(th);
      return;
    }
    this.procDie(proc, sig);
  }

  threadDone(th) {
    const proc = th.proc;
    th.state = "done";
    th.retval = th.ret;
    proc.liveThreads--;
    for (const j of th.joiners) this.wakeThread(j, false);
    th.joiners = [];
    if (proc.liveThreads <= 0 && proc.state === "running") {
      this.runExit(th, proc.exiting !== null ? proc.exiting : 0);
    }
  }
  runExit(th, code) {
    this.finishProc(th.proc, code, 0);
  }
}

class StepLimit { }


const pageAlign = n => Math.ceil(n / 4096) * 4096;
const P2 = Sim.prototype;

function normPath(p) {
  const parts = [];
  for (const s of p.split("/")) { if (s === "" || s === ".") continue; if (s === "..") parts.pop(); else parts.push(s); }
  return "/" + parts.join("/");
}
function u8ToBin(u8, start, end) {
  start = start || 0; end = end === undefined ? u8.length : end;
  if (end - start < 8192) { let s = ""; for (let i = start; i < end; i++) s += String.fromCharCode(u8[i]); return s; }
  const parts = [];
  for (let i = start; i < end; i += 8192) parts.push(String.fromCharCode.apply(null, u8.subarray(i, Math.min(end, i + 8192))));
  return parts.join("");
}
function binToU8(bin) { const u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u; }

P2.hostPath = function (proc, p) { return p[0] === "/" ? normPath(p) : normPath(proc.cwd + "/" + p); };
P2.hostRead = function (path) {
  const env = this.env;
  if (!env.readFile || this.deleted.has(path)) return null;
  const s = env.readFile(path);
  if (s === null || s === undefined) return null;
  const c = this.fcache.get(path);
  if (c && c.text === s) return c.bytes;
  const bytes = Uint8Array.from(utf8bytes(s));
  this.fcache.set(path, { text: s, bytes });
  return bytes;
};
P2.hostExists = function (path) {
  if (this.fifos[path]) return true;
  if (this.deleted.has(path)) return false;
  if (this.modes.has(path) && !this.env.exists) return true;
  if (this.env.exists) return !!this.env.exists(path);
  return this.hostRead(path) !== null;
};
P2.hostWrite = function (path, bytes, append) {
  const env = this.env;
  if (!env.writeFile) return false;
  this.deleted.delete(path);
  let before = null;
  if (append) before = this.hostRead(path);
  const text = binToStr(u8ToBin(bytes));
  const ok = env.writeFile(path, text, !!append);
  if (!ok) return false;
  const after = env.readFile ? env.readFile(path) : null;
  if (after !== null && after !== undefined) {
    let full = bytes;
    if (append && before) { full = new Uint8Array(before.length + bytes.length); full.set(before); full.set(bytes, before.length); }
    this.fcache.set(path, { text: after, bytes: full });
  }
  return true;
};

P2.setErrno = function (proc, e) { try { proc.mem.w32(ERRNO_ADDR, e); } catch (x) { } return -1; };
P2.getErrno = function (proc) { return proc.mem.r32s(ERRNO_ADDR); };

P2.start = function () {
  const prog = this.prog, env = this.env;
  const proc = new Proc(this, this.allocPid(), 3999);
  proc.initial = true;
  this.initialProc = proc;
  const mem = new Mem();
  proc.mem = mem;
  const roBase = RO_BASE - RO_BASE % 4096;
  const roLen = pageAlign(RO_BASE + prog.rodata.length - roBase + 1);
  const ro = new Uint8Array(roLen);
  ro.set([1, 0, 2, 0], RO_BASE - 4 - roBase);
  ro.set(prog.rodata, RO_BASE - roBase);
  const roSeg = new Seg("rodata", roBase, roBase + roLen, ro, false);
  roSeg.kind = "rodata";
  mem.add(roSeg);
  const dataBase = DATA_BASE - DATA_BASE % 4096;
  const dataLen = Math.max(4096, pageAlign(prog.dataEnd - dataBase));
  const dseg = new Seg("data", dataBase, dataBase + dataLen, new Uint8Array(dataLen), true);
  dseg.kind = "data";
  mem.add(dseg);
  const lseg = new Seg("libc", LIBC_BASE, LIBC_BASE + LIBC_SIZE, new Uint8Array(LIBC_SIZE), true);
  lseg.kind = "libc";
  mem.add(lseg);
  proc.heap = new Heap(Math.max(HEAP_BASE0, dataBase + dataLen));
  for (const [fa, fd] of [[FILE_STDIN, 0], [FILE_STDOUT, 1], [FILE_STDERR, 2]]) { lseg.dv.setInt32(fa - LIBC_BASE + 0x70, fd, true); }
  mem.w64(LIBC_BASE + 0x400, FILE_STDIN); mem.w64(LIBC_BASE + 0x408, FILE_STDOUT); mem.w64(LIBC_BASE + 0x410, FILE_STDERR);
  proc.files.set(FILE_STDIN, { addr: FILE_STDIN, kind: "std", fd: 0 });
  proc.files.set(FILE_STDOUT, { addr: FILE_STDOUT, kind: "std", fd: 1 });
  proc.files.set(FILE_STDERR, { addr: FILE_STDERR, kind: "std", fd: 2 });
  const stk = newStackSeg(mem, STACK_TOP, "stack", 0);
  const th = new Thread(proc, 1);
  th.seg = stk;
  proc.threads.push(th); proc.liveThreads = 1;
  proc.vars = Object.assign({}, env.vars || {});
  proc.cwd = env.cwd || "/home/user";
  proc.argv = (env.argv && env.argv.length ? env.argv : ["./prog"]).slice();
  proc.fds[0] = { t: "stdin", refs: 1, st: this.stdinState };
  proc.fds[1] = { t: "term", fd: 1, refs: 1 };
  proc.fds[2] = { t: "term", fd: 2, refs: 1 };
  proc.stdio = { ob: "", mode: null, buf: false };
  proc.rand = null;
  this.layoutStack(proc, th);
  th.dbg = !!this.dbg;
  th.slice = this.nextSlice();
  this.procs.set(proc.pid, proc);
  this.makeReady(th);
  return proc;
};

P2.layoutStack = function (proc, th) {
  const mem = proc.mem;
  let top = STACK_TOP - 0x10;
  const putStr = s => { const b = utf8bytes(s); top -= b.length + 1; mem.putBytes(top, Uint8Array.from(b)); mem.w8(top + b.length, 0); return top; };
  const argvP = proc.argv.map(putStr).reverse().reverse();
  const envs = Object.keys(proc.vars).map(k => k + "=" + proc.vars[k]);
  const envP = envs.map(putStr);
  top -= top % 16;
  top -= 16;
  const nptrs = argvP.length + 1 + envP.length + 1;
  top -= nptrs * 8;
  top -= top % 16;
  const argvArr = top;
  argvP.forEach((p, i) => mem.w64(argvArr + i * 8, p));
  mem.w64(argvArr + argvP.length * 8, 0);
  const envArr = argvArr + (argvP.length + 1) * 8;
  envP.forEach((p, i) => mem.w64(envArr + i * 8, p));
  mem.w64(envArr + envP.length * 8, 0);
  mem.w64(LIBC_BASE + 0x418, envArr);
  const sp0 = top - 0x140 - (top - 0x140) % 16;
  th.rsp = sp0; th.fp = sp0;
  const mp = this.prog.mainParams;
  th.vs = []; th.sp = 0;
  if (mp >= 1) th.vs[th.sp++] = proc.argv.length;
  if (mp >= 2) th.vs[th.sp++] = argvArr;
  if (mp >= 3) th.vs[th.sp++] = envArr;
  th.pc = this.prog.crtPc;
  th.cs = []; th.csp = 0;
  proc.argvArr = argvArr;
};

P2.cloneProc = function (th) {
  const parent = th.proc;
  const child = new Proc(this, this.allocPid(), parent.pid);
  child.mem = parent.mem.clone(th.seg.id);
  child.heap = parent.heap.clone();
  child.heap.seg = child.mem.segs.find(s => s.kind === "heap") || null;
  for (let i = 0; i < parent.fds.length; i++) { const d = parent.fds[i]; if (d) { d.refs++; child.fds[i] = d; } }
  child.handlers = parent.handlers.map(h => h ? Object.assign({}, h) : h);
  child.mask = parent.mask; child.pend = 0;
  child.atexit = parent.atexit.slice();
  child.rand = parent.rand ? { r: parent.rand.r.slice(), i: parent.rand.i } : null;
  child.vars = Object.assign({}, parent.vars); child.cwd = parent.cwd; child.argv = parent.argv.slice(); child.argvArr = parent.argvArr;
  child.stdio = Object.assign({}, parent.stdio);
  for (const [k, s] of parent.files) {
    const c = Object.assign({}, s);
    if (s.data) c.data = s.data.slice();
    child.files.set(k, c);
  }
  child.sync = new Map();
  for (const [k, v] of parent.sync) child.sync.set(k, JSON.parse(JSON.stringify(v)));
  child.mmapTop = parent.mmapTop; child.nextStackTop = parent.nextStackTop;
  const ct = new Thread(child, 1);
  ct.seg = child.mem.byId(th.seg.id);
  ct.vs = th.vs.slice(0, th.sp); ct.sp = th.sp; ct.cs = th.cs.slice(0, th.csp); ct.csp = th.csp;
  ct.pc = th.pc; ct.fp = th.fp; ct.rsp = th.rsp; ct.sigSaved = th.sigSaved.map(s => Object.assign({}, s));
  ct.slice = this.nextSlice(); ct.dbg = false;
  child.threads.push(ct); child.liveThreads = 1;
  child.strtokSave = parent.strtokSave;
  this.procs.set(child.pid, child);
  parent.children.push(child.pid);
  return { child, ct };
};

// ---------- descriptors ----------
P2.allocFd = function (proc, desc, min) {
  let i = min || 0;
  while (proc.fds[i]) i++;
  if (i >= 1024) return -1;
  proc.fds[i] = desc;
  return i;
};
P2.newPipe = function () { return { buf: "", readers: 0, writers: 0, cap: PIPE_CAP, everR: false, everW: false }; };

P2.fdWrite = function (th, fd, bin, force) {
  const proc = th.proc;
  const d = proc.fds[fd];
  if (!d) return this.setErrno(proc, E_.EBADF);
  switch (d.t) {
    case "term": this.out(d.fd, bin); return bin.length;
    case "null": return bin.length;
    case "stdin": return this.setErrno(proc, E_.EBADF);
    case "pipe": {
      if (d.end === "r") return this.setErrno(proc, E_.EBADF);
      const pp = d.pipe;
      if (pp.readers === 0) { this.setErrno(proc, E_.EPIPE); this.sendSignal(proc, SIGPIPE, th); if (proc.state !== "running") return EXITED; return -1; }
      if (force) { pp.buf += bin; this.wakePipe(pp); return bin.length; }
      let done = th.wprog && th.wprog.pipe === pp ? th.wprog.done : 0;
      const remaining = bin.length - done;
      const free = pp.cap - pp.buf.length;
      if (remaining <= 4096 && done === 0 ? free < remaining : free <= 0) { th.wprog = { pipe: pp, done }; return this.block(th, "write", { pipe: pp }); }
      const w = Math.min(free, remaining);
      pp.buf += bin.slice(done, done + w);
      done += w;
      this.wakePipe(pp);
      if (done < bin.length) { th.wprog = { pipe: pp, done }; return this.block(th, "write", { pipe: pp }); }
      th.wprog = null;
      return bin.length;
    }
    case "file": {
      if (!d.wr) return this.setErrno(proc, E_.EBADF);
      const cur = this.hostRead(d.path) || new Uint8Array(0);
      const bytes = binToU8(bin);
      if (d.append || d.pos >= cur.length) {
        if (d.append || d.pos === cur.length) { this.hostWrite(d.path, bytes, true); d.pos = cur.length + bytes.length; return bin.length; }
      }
      const end = Math.max(cur.length, d.pos + bytes.length);
      const full = new Uint8Array(end);
      full.set(cur);
      full.set(bytes, d.pos);
      this.hostWrite(d.path, full, false);
      d.pos += bytes.length;
      return bin.length;
    }
  }
  return this.setErrno(proc, E_.EBADF);
};

P2.fdRead = function (th, fd, n) {
  const proc = th.proc;
  const d = proc.fds[fd];
  if (!d) { this.setErrno(proc, E_.EBADF); return -1; }
  switch (d.t) {
    case "stdin": {
      this.flushLineBuffered(th.proc, th);
      const st = d.st;
      if (st.pos >= st.bytes.length) return "";
      const e = Math.min(st.bytes.length, st.pos + n);
      const s = u8ToBin(st.bytes, st.pos, e);
      st.pos = e;
      return s;
    }
    case "pipe": {
      if (d.end === "w") { this.setErrno(proc, E_.EBADF); return -1; }
      const pp = d.pipe;
      if (pp.buf.length > 0) {
        const s = pp.buf.slice(0, n);
        pp.buf = pp.buf.slice(s.length);
        this.wakePipe(pp);
        return s;
      }
      if (pp.writers === 0) return "";
      if (d.nb) { this.setErrno(proc, E_.EAGAIN); return -1; }
      return this.block(th, "read", { pipe: pp });
    }
    case "file": {
      if (!d.rd) { this.setErrno(proc, E_.EBADF); return -1; }
      const cur = this.hostRead(d.path) || new Uint8Array(0);
      if (d.pos >= cur.length) return "";
      const e = Math.min(cur.length, d.pos + n);
      const s = u8ToBin(cur, d.pos, e);
      d.pos = e;
      return s;
    }
    case "null": return "";
    default: this.setErrno(proc, E_.EBADF); return -1;
  }
};

P2.flushLineBuffered = function (proc, th) {
  const st = proc.stdio;
  if (st.mode === "line" && st.ob.length) this.flushStdout(proc, th);
};
P2.flushStdout = function (proc, th) {
  const st = proc.stdio;
  if (!st.ob.length) return;
  const s = st.ob; st.ob = "";
  this.fdWrite(th || proc.threads[0], 1, s, true);
};
P2.stdoutMode = function (proc) {
  const st = proc.stdio;
  if (st.mode === null) {
    const d = proc.fds[1];
    st.mode = d && d.t === "term" ? (this.stdoutIsTty ? "line" : "full") : "full";
    if (!st.buf) {
      st.buf = true;
      try { proc.heap.malloc(proc.mem, st.mode === "line" ? 1024 : 4096, true); } catch (e) { }
    }
  }
  return st.mode;
};
P2.stdoutWrite = function (proc, th, bin) {
  const st = proc.stdio;
  const mode = this.stdoutMode(proc);
  if (mode === "line") {
    st.ob += bin;
    const i = st.ob.lastIndexOf("\n");
    if (i >= 0) {
      const s = st.ob.slice(0, i + 1);
      st.ob = st.ob.slice(i + 1);
      this.fdWrite(th, 1, s, true);
    }
    if (st.ob.length >= 1024) this.flushStdout(proc, th);
  } else {
    st.ob += bin;
    while (st.ob.length >= 4096) { const s = st.ob.slice(0, 4096); st.ob = st.ob.slice(4096); this.fdWrite(th, 1, s, true); }
  }
};

P2.flushAllStreams = function (proc, th) {
  this.flushStdout(proc, th);
  for (const s of proc.files.values()) if (s.kind === "file") this.flushStream(proc, s);
};
P2.flushStream = function (proc, s) {
  if (s.kind !== "file" || !s.dirty) return 0;
  s.dirty = false;
  if (s.append && s.mode === "a") { if (s.pending && s.pending.length) { this.hostWrite(s.path, Uint8Array.from(s.pending), true); s.pending = []; } return 0; }
  this.hostWrite(s.path, Uint8Array.from(s.data), false);
  return 0;
};

P2.finalize = function () {
  this.flushDecoders();
  if (!this.result) this.result = { status: 0, signal: null, steps: this.steps };
  this.result.steps = this.steps;
  return this.result;
};

function runProgram(program, env) {
  env = env || {};
  if (!env.write) env = Object.assign({}, env, { write() { } });
  const sim = new Sim(program, env);
  sim.start();
  try {
    sim.loop();
  } catch (e) {
    if (e && e.message && typeof e.message === "string") sim.out(2, "\n[internal error: " + e.message + "]\n");
    sim.result = { status: 70, signal: null, steps: sim.steps };
    if (typeof process !== "undefined" && process.env && process.env.CC_DEBUG) throw e;
  }
  const r = sim.finalize();
  CC.lastRunStats = sim.stats || { heapAllocs: 0, heapFrees: 0, leakedBlocks: 0, leakedBytes: 0 };
  return r;
}


// ---------- number formatting ----------
const F64 = new DataView(new ArrayBuffer(8));
function exactDec(x) {
  if (x === 0) return { int: "0", frac: "" };
  F64.setFloat64(0, x);
  const bits = F64.getBigUint64(0);
  let e = Number((bits >> 52n) & 0x7ffn);
  let m = bits & ((1n << 52n) - 1n);
  if (e === 0) e = 1; else m |= 1n << 52n;
  e -= 1075;
  if (e >= 0) return { int: (m << BigInt(e)).toString(), frac: "" };
  const k = -e;
  let s = (m * (5n ** BigInt(k))).toString();
  if (s.length <= k) s = "0".repeat(k - s.length + 1) + s;
  return { int: s.slice(0, s.length - k), frac: s.slice(s.length - k).replace(/0+$/, "") };
}
function incDigits(d) {
  const a = d.split("");
  let i = a.length - 1;
  while (i >= 0) { if (a[i] === "9") { a[i] = "0"; i--; } else { a[i] = String.fromCharCode(a[i].charCodeAt(0) + 1); break; } }
  return i < 0 ? "1" + a.join("") : a.join("");
}
function roundUp(restDigits, lastKept) {
  if (!restDigits.length) return false;
  const f = restDigits.charCodeAt(0) - 48;
  if (f > 5) return true;
  if (f < 5) return false;
  if (/[1-9]/.test(restDigits.slice(1))) return true;
  return ((lastKept.charCodeAt(0) - 48) & 1) === 1;
}
function fmtFixed(ax, prec) {
  const { int, frac } = exactDec(ax);
  if (frac.length <= prec) return int + (prec ? "." + frac.padEnd(prec, "0") : "");
  let kept = frac.slice(0, prec);
  const rest = frac.slice(prec);
  let digs = int + kept;
  const last = digs.length ? digs[digs.length - 1] : "0";
  if (roundUp(rest, last)) digs = incDigits(digs);
  const ip = digs.slice(0, digs.length - prec), fp = digs.slice(digs.length - prec);
  return ip + (prec ? "." + fp : "");
}
function expParts(ax, n) {
  if (ax === 0) return { d: "0".repeat(n), e: 0 };
  const { int, frac } = exactDec(ax);
  const all = int + frac;
  let i = 0;
  while (all[i] === "0") i++;
  let e10 = int.length - 1 - i;
  let sig = all.slice(i);
  let d = sig.slice(0, n);
  const rest = sig.slice(n);
  if (d.length < n) d = d.padEnd(n, "0");
  else if (roundUp(rest, d[d.length - 1])) { d = incDigits(d); if (d.length > n) { d = d.slice(0, n); e10++; } }
  return { d, e: e10 };
}
function expStr(e, upper) { const a = Math.abs(e); return (upper ? "E" : "e") + (e < 0 ? "-" : "+") + (a < 10 ? "0" + a : a); }
function fmtExp(ax, prec, upper, alt) {
  const { d, e } = expParts(ax, prec + 1);
  return d[0] + (prec > 0 || alt ? "." + d.slice(1) : "") + expStr(e, upper);
}
function fmtG(ax, prec, upper, alt) {
  let P = prec < 0 ? 6 : prec === 0 ? 1 : prec;
  const { e } = expParts(ax, P);
  let s;
  if (e < -4 || e >= P) {
    s = fmtExp(ax, P - 1, upper, alt);
    if (!alt) { const m = /^([0-9.]+)([eE].*)$/.exec(s); let mant = m[1]; if (mant.indexOf(".") >= 0) mant = mant.replace(/0+$/, "").replace(/\.$/, ""); s = mant + m[2]; }
  } else {
    s = fmtFixed(ax, P - 1 - e);
    if (!alt && s.indexOf(".") >= 0) s = s.replace(/0+$/, "").replace(/\.$/, "");
  }
  return s;
}
function fmtHexFloat(ax, prec, upper) {
  if (ax === 0) return "0x0p+0";
  F64.setFloat64(0, ax);
  const bits = F64.getBigUint64(0);
  let e = Number((bits >> 52n) & 0x7ffn);
  let m = bits & ((1n << 52n) - 1n);
  let lead = 1;
  if (e === 0) { lead = 0; e = -1022; } else e -= 1023;
  let h = m.toString(16).padStart(13, "0").replace(/0+$/, "");
  let s = "0x" + lead + (h ? "." + h : "") + "p" + (e < 0 ? "-" : "+") + Math.abs(e);
  return upper ? s.toUpperCase() : s;
}

function pad(s, width, left, zero, signLen) {
  if (s.length >= width) return s;
  if (left) return s + " ".repeat(width - s.length);
  if (zero) return s.slice(0, signLen) + "0".repeat(width - s.length) + s.slice(signLen);
  return " ".repeat(width - s.length) + s;
}

function formatC(th, fmt, args, sig, start) {
  const M = th.proc.mem;
  let out = "";
  let ai = start;
  const nextArg = () => { const k = ai - (start - 0); return args[ai++]; };
  const clsAt = i => (sig === undefined ? "i" : sig[i - fixedCount] || "i");
  const fixedCount = args.length - (sig ? sig.length : 0);
  const n = fmt.length;
  for (let i = 0; i < n; i++) {
    const c = fmt[i];
    if (c !== "%") { out += c; continue; }
    i++;
    let left = false, plus = false, space = false, alt = false, zero = false;
    for (; i < n; i++) { const f = fmt[i]; if (f === "-") left = true; else if (f === "+") plus = true; else if (f === " ") space = true; else if (f === "#") alt = true; else if (f === "0") zero = true; else break; }
    let width = 0, prec = -1;
    if (fmt[i] === "*") { let w = Number(nextArg()) | 0; if (w < 0) { left = true; w = -w; } width = w; i++; }
    else { let w = ""; while (fmt[i] >= "0" && fmt[i] <= "9") w += fmt[i++]; if (w) width = parseInt(w, 10); }
    if (fmt[i] === ".") {
      i++;
      if (fmt[i] === "*") { const pr = Number(nextArg()) | 0; prec = pr < 0 ? -1 : pr; i++; }
      else { let p = ""; while (fmt[i] >= "0" && fmt[i] <= "9") p += fmt[i++]; prec = p ? parseInt(p, 10) : 0; }
    }
    let len = "";
    while ("hlLzjtq".indexOf(fmt[i]) >= 0 && i < n) len += fmt[i++];
    const conv = fmt[i];
    if (conv === undefined) { out += "%"; break; }
    if (conv === "%") { out += "%"; continue; }
    const argIdx = ai;
    if (conv === "d" || conv === "i" || conv === "u" || conv === "x" || conv === "X" || conv === "o") {
      const raw = nextArg();
      const cl = clsAt(argIdx);
      const wide = len === "l" || len === "ll" || len === "z" || len === "j" || len === "t" || len === "q";
      const bits = wide ? 64 : len === "hh" ? 8 : len === "h" ? 16 : 32;
      let v;
      if (cl === "d") { F64.setFloat64(0, Number(raw)); v = BigInt(F64.getUint32(4)); }
      else if (raw === undefined) v = 0n;
      else if (cl === "i" && wide) v = BigInt(raw) & 0xffffffffn;
      else v = big(raw);
      const signed = conv === "d" || conv === "i";
      v = signed ? BigInt.asIntN(bits, v) : BigInt.asUintN(bits, v);
      const neg = v < 0n;
      let digits = (neg ? -v : v).toString(conv === "x" || conv === "X" ? 16 : conv === "o" ? 8 : 10);
      if (conv === "X") digits = digits.toUpperCase();
      if (prec >= 0) { if (prec === 0 && v === 0n) digits = ""; digits = digits.padStart(prec, "0"); }
      let prefix = "";
      if (signed) prefix = neg ? "-" : plus ? "+" : space ? " " : "";
      else if (alt && v !== 0n) { if (conv === "x") prefix = "0x"; else if (conv === "X") prefix = "0X"; }
      if (alt && conv === "o" && digits[0] !== "0") digits = "0" + digits;
      out += pad(prefix + digits, width, left, zero && prec < 0, prefix.length);
    } else if (conv === "f" || conv === "F" || conv === "e" || conv === "E" || conv === "g" || conv === "G" || conv === "a" || conv === "A") {
      const raw = nextArg();
      const cl = clsAt(argIdx);
      let x = cl === "d" ? Number(raw) : 0;
      const neg = x < 0 || (x === 0 && 1 / x < 0) || x !== x;
      const ax = Math.abs(x);
      let body;
      const upper = conv === "F" || conv === "E" || conv === "G" || conv === "A";
      let isNum = true;
      if (x !== x) { body = upper ? "NAN" : "nan"; isNum = false; }
      else if (!isFinite(x)) { body = upper ? "INF" : "inf"; isNum = false; }
      else if (conv === "f" || conv === "F") body = fmtFixed(ax, prec < 0 ? 6 : prec) + (alt && prec === 0 ? "." : "");
      else if (conv === "e" || conv === "E") body = fmtExp(ax, prec < 0 ? 6 : prec, upper, alt);
      else if (conv === "g" || conv === "G") body = fmtG(ax, prec, upper, alt);
      else body = fmtHexFloat(ax, prec, upper);
      const prefix = neg ? "-" : plus ? "+" : space ? " " : "";
      out += pad(prefix + body, width, left, zero && isNum, prefix.length);
    } else if (conv === "c") {
      const v = nextArg();
      out += pad(String.fromCharCode(Number(big(v) & 255n)), width, left, false, 0);
    } else if (conv === "s") {
      const p = nextArg();
      let s;
      if (p === 0 || p === undefined) s = "(null)";
      else s = M.cstr(p, prec >= 0 ? prec : undefined);
      if (prec >= 0 && s.length > prec) s = s.slice(0, prec);
      out += pad(s, width, left, false, 0);
    } else if (conv === "p") {
      const p = nextArg();
      const s = (p === 0 || p === undefined) ? "(nil)" : "0x" + big(p).toString(16);
      out += pad(s, width, left, false, 0);
    } else if (conv === "n") {
      const p = nextArg();
      M.w32(p, out.length);
    } else { out += "%" + len + (conv || ""); }
  }
  return out;
}

// ---------- scanning ----------
const isSpaceC = c => c === 32 || (c >= 9 && c <= 13);

function makeSrcFromString(s) {
  let pos = 0;
  return { peek: () => pos < s.length ? s.charCodeAt(pos) : -1, get: () => pos < s.length ? s.charCodeAt(pos++) : -1, used: () => pos, commit() { }, eofHit: false, blocked: false };
}

function doScan(th, src, fmt, args, startArg) {
  const M = th.proc.mem;
  let ai = startArg, assigned = 0, consumed = 0, convs = 0;
  const get = () => { const c = src.get(); if (c >= 0) consumed++; return c; };
  const skipWs = () => { let c; while ((c = src.peek()) >= 0 && isSpaceC(c)) get(); };
  for (let i = 0; i < fmt.length; i++) {
    const f = fmt.charCodeAt(i);
    if (isSpaceC(f)) { skipWs(); continue; }
    if (f !== 37) {
      const c = src.peek();
      if (c < 0) return assigned === 0 && convs === 0 ? -1 : assigned;
      if (c !== f) return assigned;
      get(); continue;
    }
    i++;
    let suppress = false;
    if (fmt[i] === "*") { suppress = true; i++; }
    let width = 0;
    while (fmt[i] >= "0" && fmt[i] <= "9") width = width * 10 + (fmt.charCodeAt(i++) - 48);
    let len = "";
    while ("hlLzjt".indexOf(fmt[i]) >= 0 && i < fmt.length) len += fmt[i++];
    const conv = fmt[i];
    if (conv === "%") { skipWs(); const c = src.peek(); if (c !== 37) return assigned; get(); continue; }
    if (conv === "n") { if (!suppress) { const p = args[ai++]; M.w32(p, consumed); } continue; }
    const wmax = width || Infinity;
    if (conv === "c") {
      const cnt = width || 1;
      const out = [];
      for (let k = 0; k < cnt; k++) { const c = src.peek(); if (c < 0) break; out.push(get()); }
      if (!out.length) return assigned === 0 ? -1 : assigned;
      convs++;
      if (!suppress) { const p = args[ai++]; M.putBytes(p, Uint8Array.from(out)); assigned++; }
      continue;
    }
    if (conv === "[") {
      i++;
      let neg = false;
      if (fmt[i] === "^") { neg = true; i++; }
      const set = new Set();
      let first = true;
      while (i < fmt.length && (fmt[i] !== "]" || first)) {
        first = false;
        if (fmt[i + 1] === "-" && fmt[i + 2] !== undefined && fmt[i + 2] !== "]") { for (let c = fmt.charCodeAt(i); c <= fmt.charCodeAt(i + 2); c++) set.add(c); i += 3; }
        else { set.add(fmt.charCodeAt(i)); i++; }
      }
      const out = [];
      while (out.length < wmax) { const c = src.peek(); if (c < 0 || (set.has(c) === neg)) break; out.push(get()); }
      if (!out.length) return src.peek() < 0 && assigned === 0 ? -1 : assigned;
      convs++;
      if (!suppress) { const p = args[ai++]; M.putBytes(p, Uint8Array.from(out)); M.w8(p + out.length, 0); assigned++; }
      continue;
    }
    skipWs();
    if (src.peek() < 0) return assigned === 0 ? -1 : assigned;
    if (conv === "s") {
      const out = [];
      while (out.length < wmax) { const c = src.peek(); if (c < 0 || isSpaceC(c)) break; out.push(get()); }
      convs++;
      if (!suppress) { const p = args[ai++]; M.putBytes(p, Uint8Array.from(out)); M.w8(p + out.length, 0); assigned++; }
      continue;
    }
    if ("diuxXo".indexOf(conv) >= 0 || conv === "p") {
      let txt = "";
      let c = src.peek();
      if (c === 43 || c === 45) { txt += String.fromCharCode(get()); }
      let base = conv === "x" || conv === "X" || conv === "p" ? 16 : conv === "o" ? 8 : conv === "i" ? 0 : 10;
      const lim = () => txt.length < wmax;
      if ((base === 16 || base === 0) && src.peek() === 48 && lim()) {
        const z = get(); const n2 = src.peek();
        if ((n2 === 120 || n2 === 88) && txt.length + 1 < wmax) { get(); base = 16; txt += "0x"; }
        else { if (base === 0) base = 8; txt += "0"; }
        if (txt.endsWith("0") && base === 8 && false) { }
      }
      if (base === 0) base = 10;
      const valid = ch => { const d = ch >= 48 && ch <= 57 ? ch - 48 : ch >= 97 && ch <= 102 ? ch - 87 : ch >= 65 && ch <= 70 ? ch - 55 : 99; return d < base; };
      let digits = 0;
      while ((c = src.peek()) >= 0 && valid(c) && txt.length < wmax) { txt += String.fromCharCode(get()); digits++; }
      if (digits === 0 && !/0/.test(txt)) return assigned;
      convs++;
      if (suppress) continue;
      let sign = 1n, body = txt;
      if (body[0] === "-") { sign = -1n; body = body.slice(1); } else if (body[0] === "+") body = body.slice(1);
      let v;
      if (/^0x$/i.test(body)) v = 0n;
      else if (base === 16) v = BigInt("0x" + body.replace(/^0x/i, "") || "0");
      else if (base === 8) v = BigInt("0o" + (body || "0"));
      else v = BigInt(body || "0");
      v *= sign;
      const p = args[ai++];
      const signedConv = conv === "d" || conv === "i";
      if (len === "hh") M.w8(p, Number(BigInt.asUintN(8, v)));
      else if (len === "h") M.w16(p, Number(BigInt.asIntN(16, v)));
      else if (len === "l" || len === "ll" || len === "z" || len === "j" || len === "t" || conv === "p") M.w64(p, norm(BigInt.asUintN(64, v)) );
      else M.w32(p, Number(BigInt.asIntN(32, v)));
      assigned++;
      continue;
    }
    if ("feEgGaA".indexOf(conv) >= 0) {
      let txt = "";
      let c = src.peek();
      const lim = () => txt.length < wmax;
      if ((c === 43 || c === 45) && lim()) txt += String.fromCharCode(get());
      const rest = () => { let s = ""; return s; };
      const low = ch => String.fromCharCode(ch).toLowerCase();
      c = src.peek();
      if (c >= 0 && /[iInN]/.test(String.fromCharCode(c))) {
        let w = "";
        while ((c = src.peek()) >= 0 && /[a-zA-Z]/.test(String.fromCharCode(c)) && w.length < 8) w += String.fromCharCode(get());
        const lw = w.toLowerCase();
        if (lw === "inf" || lw === "infinity" || lw === "nan") { convs++; if (!suppress) { const p = args[ai++]; const v = lw === "nan" ? NaN : (txt === "-" ? -Infinity : Infinity); if (len === "l" || len === "L") M.wf64(p, v); else M.wf32(p, v); assigned++; } continue; }
        return assigned;
      }
      let nd = 0;
      while ((c = src.peek()) >= 48 && c <= 57 && lim()) { txt += String.fromCharCode(get()); nd++; }
      if (src.peek() === 46 && lim()) { txt += String.fromCharCode(get()); while ((c = src.peek()) >= 48 && c <= 57 && lim()) { txt += String.fromCharCode(get()); nd++; } }
      if (nd === 0) return assigned;
      if ((src.peek() === 101 || src.peek() === 69) && lim()) {
        const save = txt;
        txt += String.fromCharCode(get());
        if ((src.peek() === 43 || src.peek() === 45) && lim()) txt += String.fromCharCode(get());
        let ed = 0;
        while ((c = src.peek()) >= 48 && c <= 57 && lim()) { txt += String.fromCharCode(get()); ed++; }
        if (!ed) txt = save;
      }
      convs++;
      if (suppress) continue;
      const v = parseFloat(txt);
      const p = args[ai++];
      if (len === "l" || len === "L") M.wf64(p, v); else M.wf32(p, v);
      assigned++;
      continue;
    }
    return assigned;
  }
  return assigned;
}

// ---------- libc helper plumbing ----------
function mem(th) { return th.proc.mem; }
function sim(th) { return th.proc.sim; }
function setErrno(th, e) { return th.proc.sim.setErrno(th.proc, e); }
function staticStr(th, bin) {
  const p = th.proc;
  if (!p.staticStrs) { p.staticStrs = new Map(); p.libcCur = LIBC_BASE + 0x800; }
  let a = p.staticStrs.get(bin);
  if (a === undefined) {
    if (p.libcCur + bin.length + 1 < LIBC_BASE + LIBC_SIZE) { a = p.libcCur; p.libcCur += bin.length + 1; }
    else a = p.heap.malloc(p.mem, bin.length + 1, true);
    p.mem.putBin(a, bin); p.mem.w8(a + bin.length, 0);
    p.staticStrs.set(bin, a);
  }
  return a;
}
function fatal(th, msg, sig) {
  const s = sim(th);
  s.fdWrite(th, 2, msg + "\n", true);
  s.procDie(th.proc, sig || SIGABRT, th);
  return EXITED;
}
function argvList(th, ptr) {
  const M = mem(th), out = [];
  if (!ptr) return out;
  for (let i = 0; i < 1024; i++) { const p = M.r64u(ptr + i * 8); if (p === 0) break; out.push(M.cstr(p)); }
  return out;
}
function strerrorText(e) { return STRERROR[e] || ("Unknown error " + e); }

// ---------- streams ----------
function getStream(th, addr) {
  const s = th.proc.files.get(addr);
  if (!s) throw new Fault(SIGSEGV, typeof addr === "number" ? addr : 0);
  return s;
}
function streamWrite(th, s, bin) {
  const sm = sim(th), p = th.proc;
  if (s.kind === "std") {
    if (s.fd === 1) { sm.stdoutWrite(p, th, bin); return bin.length; }
    const r = sm.fdWrite(th, s.fd, bin, true);
    return r === EXITED ? EXITED : bin.length;
  }
  if (s.kind === "fd") { const r = sm.fdWrite(th, s.fd, bin, true); return r; }
  if (!s.wr) { s.err = true; return -1; }
  if (s.append) s.pos = s.data.length;
  const n = bin.length;
  if (s.pos === s.data.length) for (let i = 0; i < n; i++) s.data.push(bin.charCodeAt(i));
  else { for (let i = 0; i < n; i++) s.data[s.pos + i] = bin.charCodeAt(i); }
  s.pos += n;
  if (s.append && s.mode[0] === "a") { s.pending = s.pending || []; for (let i = 0; i < n; i++) s.pending.push(bin.charCodeAt(i)); }
  s.dirty = true;
  if (s.data.length > 0 && ((s.pending && s.pending.length >= 4096) || (!s.append && s.dirtyBytes === undefined && false))) sm.flushStream(p, s);
  return n;
}
function stdinSource(th, fd) {
  const sm = sim(th), p = th.proc;
  const d = p.fds[fd];
  sm.flushLineBuffered(p, th);
  if (!d) return null;
  if (d.t === "stdin") {
    const st = d.st; let pos = st.pos;
    return { peek: () => pos < st.bytes.length ? st.bytes[pos] : -1, get: () => pos < st.bytes.length ? st.bytes[pos++] : -1, commit() { st.pos = pos; }, kind: "stdin" };
  }
  if (d.t === "pipe") {
    const pp = d.pipe; let pos = 0;
    if (pp.buf.length === 0 && pp.writers > 0) return { block: pp };
    return { peek: () => pos < pp.buf.length ? pp.buf.charCodeAt(pos) : -1, get: () => pos < pp.buf.length ? pp.buf.charCodeAt(pos++) : -1, commit() { pp.buf = pp.buf.slice(pos); sm.wakePipe(pp); }, kind: "pipe" };
  }
  if (d.t === "file") {
    const cur = sm.hostRead(d.path) || new Uint8Array(0); let pos = d.pos;
    return { peek: () => pos < cur.length ? cur[pos] : -1, get: () => pos < cur.length ? cur[pos++] : -1, commit() { d.pos = pos; }, kind: "file" };
  }
  return { peek: () => -1, get: () => -1, commit() { }, kind: "null" };
}
function streamSource(th, s) {
  if (s.kind === "std" || s.kind === "fd") { if (s.unget && s.unget.length) { } return stdinSource(th, s.fd); }
  if (!s.rd) { s.err = true; return null; }
  let ug = s.unget || [];
  return {
    peek: () => ug.length ? ug[ug.length - 1] : (s.pos < s.data.length ? s.data[s.pos] : -1),
    get: () => { if (ug.length) return ug.pop(); if (s.pos < s.data.length) return s.data[s.pos++]; return -1; },
    commit() { s.unget = ug; }, kind: "file",
  };
}
function srcWithUnget(th, s) {
  const src = streamSource(th, s);
  if (!src || src.block) return src;
  if (s.unget && s.unget.length && (s.kind === "std" || s.kind === "fd")) {
    const ug = s.unget; const base = src;
    return { peek: () => ug.length ? ug[ug.length - 1] : base.peek(), get: () => ug.length ? ug.pop() : base.get(), commit() { base.commit(); }, kind: base.kind };
  }
  return src;
}

function installStdio(B) {
  const fmtArgs = (th, a, sig, fmtIdx) => formatC(th, mem(th).cstr(a[fmtIdx]), a, sig, fmtIdx + 1);
  B.printf = (th, a, sig) => { const s = fmtArgs(th, a, sig, 0); sim(th).stdoutWrite(th.proc, th, s); return s.length; };
  B.fprintf = (th, a, sig) => { const st = getStream(th, a[0]); const s = fmtArgs(th, a, sig, 1); const r = streamWrite(th, st, s); return r === EXITED ? EXITED : s.length; };
  B.dprintf = (th, a, sig) => { const s = fmtArgs(th, a, sig, 1); return sim(th).fdWrite(th, Number(a[0]), s, true); };
  B.sprintf = (th, a, sig) => { const s = fmtArgs(th, a, sig, 1); const M = mem(th); M.putBin(a[0], s); M.w8(a[0] + s.length, 0); return s.length; };
  B.snprintf = (th, a, sig) => {
    const s = fmtArgs(th, a, sig, 2); const M = mem(th); const n = Number(a[1]);
    if (n > 0) { const w = s.slice(0, n - 1); M.putBin(a[0], w); M.w8(a[0] + w.length, 0); }
    return s.length;
  };
  B.puts = (th, a) => { const s = mem(th).cstr(a[0]) + "\n"; sim(th).stdoutWrite(th.proc, th, s); return s.length; };
  B.putchar = (th, a) => { const c = Number(a[0]) & 255; sim(th).stdoutWrite(th.proc, th, String.fromCharCode(c)); return c; };
  B.fputs = (th, a) => { const st = getStream(th, a[1]); const s = mem(th).cstr(a[0]); const r = streamWrite(th, st, s); return r === EXITED ? EXITED : (r < 0 ? -1 : 1); };
  B.fputc = (th, a) => { const st = getStream(th, a[1]); const c = Number(a[0]) & 255; const r = streamWrite(th, st, String.fromCharCode(c)); return r === EXITED ? EXITED : (r < 0 ? -1 : c); };
  B.putc = B.fputc;
  B.fwrite = (th, a) => {
    const st = getStream(th, a[3]); const size = Number(a[1]), nm = Number(a[2]);
    if (!size || !nm) return 0;
    const bin = u8ToBin(mem(th).bytes(a[0], size * nm));
    const r = streamWrite(th, st, bin);
    if (r === EXITED) return EXITED;
    return r < 0 ? 0 : nm;
  };
  B.fflush = (th, a) => {
    const sm = sim(th), p = th.proc;
    if (a[0] === 0) { sm.flushAllStreams(p, th); return 0; }
    const st = getStream(th, a[0]);
    if (st.kind === "std" && st.fd === 1) sm.flushStdout(p, th); else sm.flushStream(p, st);
    return 0;
  };
  const readLine = (th, st, maxn, stopNl) => {
    const src = srcWithUnget(th, st);
    if (!src) return { err: true };
    if (src.block) return { block: src.block };
    const out = [];
    while (out.length < maxn) { const c = src.get(); if (c < 0) { st.eof = true; break; } out.push(c); if (stopNl && c === 10) break; }
    src.commit();
    return { out };
  };
  B.fgets = (th, a) => {
    const st = getStream(th, a[2]); const n = Number(a[1]);
    if (n <= 0) return 0;
    const r = readLine(th, st, n - 1, true);
    if (r.block) return sim(th).block(th, "read", { pipe: r.block });
    if (r.err || !r.out.length) return 0;
    const M = mem(th); M.putBytes(a[0], Uint8Array.from(r.out)); M.w8(a[0] + r.out.length, 0);
    return a[0];
  };
  const getc = (th, st) => {
    const src = srcWithUnget(th, st);
    if (!src) return -1;
    if (src.block) return BLOCK_READ(th, src.block);
    const c = src.get();
    src.commit();
    if (c < 0) { st.eof = true; return -1; }
    return c;
  };
  const BLOCK_READ = (th, pp) => sim(th).block(th, "read", { pipe: pp });
  B.fgetc = (th, a) => getc(th, getStream(th, a[0]));
  B.getc = B.fgetc;
  B.getchar = th => getc(th, th.proc.files.get(FILE_STDIN));
  B.ungetc = (th, a) => { const st = getStream(th, a[1]); const c = Number(a[0]); if (c < 0) return -1; st.unget = st.unget || []; st.unget.push(c & 255); st.eof = false; return c & 255; };
  B.fread = (th, a) => {
    const st = getStream(th, a[3]); const size = Number(a[1]), nm = Number(a[2]);
    if (!size || !nm) return 0;
    const src = srcWithUnget(th, st);
    if (!src) return 0;
    if (src.block) return BLOCK_READ(th, src.block);
    const out = [];
    const want = size * nm;
    while (out.length < want) { const c = src.get(); if (c < 0) { st.eof = true; break; } out.push(c); }
    src.commit();
    const whole = Math.floor(out.length / size);
    mem(th).putBytes(a[0], Uint8Array.from(out));
    return whole;
  };
  const doScanFrom = (th, st, fmtAddr, args, argStart) => {
    const src = srcWithUnget(th, st);
    if (!src) return -1;
    if (src.block) return BLOCK_READ(th, src.block);
    const fmt = mem(th).cstr(fmtAddr);
    const r = doScan(th, src, fmt, args, argStart);
    src.commit();
    if (r < 0) st.eof = true;
    return r;
  };
  B.scanf = (th, a) => doScanFrom(th, th.proc.files.get(FILE_STDIN), a[0], a, 1);
  B.fscanf = (th, a) => doScanFrom(th, getStream(th, a[0]), a[1], a, 2);
  B.sscanf = (th, a) => {
    const M = mem(th);
    const src = makeSrcFromString(M.cstr(a[0]));
    return doScan(th, src, M.cstr(a[1]), a, 2);
  };
  B.getline = (th, a) => {
    const M = mem(th), p = th.proc;
    const st = getStream(th, a[2]);
    const r = readLine(th, st, 1 << 30, true);
    if (r.block) return sim(th).block(th, "read", { pipe: r.block });
    if (r.err || !r.out.length) return -1;
    let buf = M.r64u(a[0]), cap = Number(M.r64u(a[1]));
    const need = r.out.length + 1;
    if (!buf || cap < need) {
      const ncap = Math.max(need, 120);
      buf = buf ? p.heap.realloc(M, buf, ncap) : p.heap.malloc(M, ncap);
      if (buf === null) return fatal(th, "realloc(): invalid pointer");
      M.w64(a[0], buf); M.w64(a[1], ncap);
    }
    M.putBytes(buf, Uint8Array.from(r.out)); M.w8(buf + r.out.length, 0);
    return r.out.length;
  };
  B.perror = (th, a) => {
    const e = sim(th).getErrno(th.proc);
    const pre = a[0] ? mem(th).cstr(a[0]) : "";
    sim(th).fdWrite(th, 2, (pre ? pre + ": " : "") + strerrorText(e) + "\n", true);
    return 0;
  };
  B.fopen = (th, a) => {
    const sm = sim(th), p = th.proc, M = mem(th);
    const pathRaw = M.cstr(a[0]), mode = M.cstr(a[1]);
    const path = sm.hostPath(p, pathRaw);
    const m0 = mode[0], plus = mode.indexOf("+") >= 0;
    if (!pathRaw) return setErrno(th, E_.ENOENT) && 0;
    if (!"rwa".includes(m0)) return setErrno(th, E_.EINVAL) && 0;
    const exists = sm.hostExists(path);
    let data = [];
    if (m0 === "r") {
      if (!exists) { setErrno(th, E_.ENOENT); return 0; }
      const b = sm.hostRead(path);
      if (b === null) { setErrno(th, E_.EISDIR); if (plus) return 0; }
      else data = Array.from(b);
    } else if (m0 === "w") {
      if (!sm.hostWrite(path, new Uint8Array(0), false)) { setErrno(th, E_.EACCES); return 0; }
    } else {
      if (!exists) { if (!sm.hostWrite(path, new Uint8Array(0), false)) { setErrno(th, E_.EACCES); return 0; } }
      else { const b = sm.hostRead(path); if (b) data = Array.from(b); }
    }
    const addr = p.heap.malloc(M, 472, true);
    M.fill(addr, 0, 472);
    const fdn = sm.allocFd(p, { t: "null", refs: 1 }, 3);
    M.w32(addr + 0x70, fdn);
    p.fds[fdn] = undefined;
    p.files.set(addr, { addr, kind: "file", path, mode, data, pos: m0 === "a" ? data.length : 0, rd: m0 === "r" || plus, wr: m0 !== "r" || plus, append: m0 === "a", dirty: false, eof: false, err: false, pending: [], unget: [] });
    return addr;
  };
  B.fdopen = (th, a) => {
    const p = th.proc, M = mem(th);
    const fd = Number(a[0]);
    if (!p.fds[fd]) { setErrno(th, E_.EBADF); return 0; }
    const addr = p.heap.malloc(M, 472, true);
    M.fill(addr, 0, 472);
    p.files.set(addr, { addr, kind: "fd", fd, mode: M.cstr(a[1]), eof: false, err: false, unget: [] });
    return addr;
  };
  B.fclose = (th, a) => {
    const sm = sim(th), p = th.proc;
    const st = p.files.get(a[0]);
    if (!st) return setErrno(th, E_.EBADF);
    if (st.kind === "std") { if (st.fd === 1) sm.flushStdout(p, th); return 0; }
    if (st.kind === "file") sm.flushStream(p, st);
    p.files.delete(a[0]);
    p.heap.free(p.mem, a[0]);
    return 0;
  };
  B.feof = (th, a) => getStream(th, a[0]).eof ? 1 : 0;
  B.ferror = (th, a) => getStream(th, a[0]).err ? 1 : 0;
  B.clearerr = (th, a) => { const s = getStream(th, a[0]); s.eof = false; s.err = false; return 0; };
  B.fileno = (th, a) => { const s = getStream(th, a[0]); return s.fd !== undefined ? s.fd : mem(th).r32s(a[0] + 0x70); };
  B.fseek = (th, a) => {
    const s = getStream(th, a[0]);
    if (s.kind !== "file") return setErrno(th, E_.ESPIPE);
    sim(th).flushStream(th.proc, s);
    const off = Number(a[1]), wh = Number(a[2]);
    const np = wh === 0 ? off : wh === 1 ? s.pos + off : s.data.length + off;
    if (np < 0) return setErrno(th, E_.EINVAL);
    s.pos = np; s.eof = false; s.unget = [];
    return 0;
  };
  B.ftell = (th, a) => { const s = getStream(th, a[0]); return s.kind === "file" ? s.pos : setErrno(th, E_.ESPIPE); };
  B.rewind = (th, a) => { const s = getStream(th, a[0]); if (s.kind === "file") { sim(th).flushStream(th.proc, s); s.pos = 0; s.eof = false; s.err = false; s.unget = []; } return 0; };
  B.setvbuf = (th, a) => { const s = getStream(th, a[0]); if (s.kind === "std" && s.fd === 1) { th.proc.stdio.mode = Number(a[2]) === 2 ? "none" : Number(a[2]) === 1 ? "line" : "full"; th.proc.stdio.buf = true; } return 0; };
  B.setbuf = (th, a) => { const s = getStream(th, a[0]); if (s.kind === "std" && s.fd === 1) { th.proc.stdio.mode = a[1] === 0 ? "none" : "full"; th.proc.stdio.buf = true; } return 0; };
  B.remove = (th, a) => B.unlink(th, a);
  B.rename = (th, a) => {
    const sm = sim(th), p = th.proc, M = mem(th);
    const from = sm.hostPath(p, M.cstr(a[0])), to = sm.hostPath(p, M.cstr(a[1]));
    const b = sm.hostRead(from);
    if (b === null) return setErrno(th, E_.ENOENT);
    sm.hostWrite(to, b, false);
    sm.removeHost(from);
    return 0;
  };
}

// ---------- stdlib / string / ctype / math ----------
function randInit(p, seed) {
  seed = seed >>> 0; if (seed === 0) seed = 1;
  const r = new Int32Array(31);
  let word = seed | 0;
  r[0] = word;
  for (let i = 1; i < 31; i++) {
    const hi = Math.trunc(word / 127773), lo = word % 127773;
    word = 16807 * lo - 2836 * hi;
    if (word < 0) word += 2147483647;
    r[i] = word;
  }
  p.rand = { r, f: 3, b: 0 };
  for (let i = 0; i < 310; i++) randNext(p);
}
function randNext(p) {
  const s = p.rand;
  s.r[s.f] = (s.r[s.f] + s.r[s.b]) | 0;
  const result = (s.r[s.f] >>> 1);
  s.f = (s.f + 1) % 31; s.b = (s.b + 1) % 31;
  return result;
}
function parseIntC(str, base) {
  let i = 0;
  while (i < str.length && isSpaceC(str.charCodeAt(i))) i++;
  let neg = false;
  if (str[i] === "+" || str[i] === "-") { neg = str[i] === "-"; i++; }
  if ((base === 0 || base === 16) && str[i] === "0" && (str[i + 1] === "x" || str[i + 1] === "X") && /[0-9a-fA-F]/.test(str[i + 2] || "")) { i += 2; base = 16; }
  else if (base === 0 && str[i] === "0") base = 8;
  else if (base === 0) base = 10;
  const start = i;
  let v = 0n;
  const B = BigInt(base);
  for (; i < str.length; i++) {
    const c = str.charCodeAt(i);
    const d = c >= 48 && c <= 57 ? c - 48 : c >= 97 && c <= 122 ? c - 87 : c >= 65 && c <= 90 ? c - 55 : 99;
    if (d >= base) break;
    v = v * B + BigInt(d);
  }
  if (i === start) return { v: 0n, end: 0, neg: false };
  return { v: neg ? -v : v, end: i, neg };
}
function installLibc(B) {
  B.malloc = (th, a) => {
    const p = th.proc; const n = Number(a[0]);
    const r = p.heap.malloc(p.mem, n);
    if (!r) setErrno(th, E_.ENOMEM);
    return r;
  };
  B.calloc = (th, a) => {
    const p = th.proc; const n = Number(a[0]) * Number(a[1]);
    if (n > 0x40000000) { setErrno(th, E_.ENOMEM); return 0; }
    const r = p.heap.malloc(p.mem, n);
    if (!r) { setErrno(th, E_.ENOMEM); return 0; }
    p.mem.fill(r, 0, n);
    return r;
  };
  B.realloc = (th, a) => {
    const p = th.proc;
    const r = p.heap.realloc(p.mem, a[0], Number(a[1]));
    if (r === null) return fatal(th, "realloc(): invalid pointer");
    if (r === 0 && Number(a[1]) !== 0) setErrno(th, E_.ENOMEM);
    return r;
  };
  B.free = (th, a) => {
    const p = th.proc;
    const err = p.heap.free(p.mem, a[0]);
    if (err) return fatal(th, err);
    return 0;
  };
  B.exit = (th, a) => doExit(th, Number(a[0]) & 255, true);
  B._exit = (th, a) => doExit(th, Number(a[0]) & 255, false);
  B._Exit = B._exit;
  B.abort = th => { sim(th).procDie(th.proc, SIGABRT, th); return EXITED; };
  B.__assert_fail = (th, a) => {
    const M = mem(th);
    const argv0 = th.proc.argv[0] || "prog";
    const base = argv0.replace(/^.*\//, "");
    return fatal(th, base + ": " + M.cstr(a[1]) + ":" + a[2] + ": " + (a[3] ? M.cstr(a[3]) + ": " : "") + "Assertion `" + M.cstr(a[0]) + "' failed.");
  };
  B.atexit = (th, a) => { th.proc.atexit.push(a[0]); return 0; };
  B.atoi = (th, a) => Number(BigInt.asIntN(32, parseIntC(mem(th).cstr(a[0]), 10).v));
  B.atol = (th, a) => norm(BigInt.asIntN(64, parseIntC(mem(th).cstr(a[0]), 10).v));
  B.atoll = B.atol;
  const strtoX = (th, a, signed, bits) => {
    const M = mem(th);
    const s = M.cstr(a[0]);
    const base = Number(a[2]);
    if (base !== 0 && (base < 2 || base > 36)) return setErrno(th, E_.EINVAL) && 0;
    const r = parseIntC(s, base);
    if (a[1]) M.w64(a[1], a[0] + r.end);
    let v = r.v;
    const bmax = signed ? (1n << BigInt(bits - 1)) - 1n : (1n << BigInt(bits)) - 1n, bmin = signed ? -(1n << BigInt(bits - 1)) : 0n;
    if (signed) { if (v > bmax) { v = bmax; setErrno(th, E_.ERANGE); } else if (v < bmin) { v = bmin; setErrno(th, E_.ERANGE); } return norm(v); }
    if (r.neg) { v = BigInt.asUintN(bits, v); return norm(v); }
    if (v > bmax) { v = bmax; setErrno(th, E_.ERANGE); }
    return norm(v);
  };
  B.strtol = (th, a) => strtoX(th, a, true, 64);
  B.strtoll = B.strtol;
  B.strtoul = (th, a) => strtoX(th, a, false, 64);
  B.strtoull = B.strtoul;
  const strtod = (th, a, isF) => {
    const M = mem(th);
    const s = M.cstr(a[0]);
    const m = /^\s*([+-]?(?:inf(?:inity)?|nan(?:\([^)]*\))?|0[xX][0-9a-fA-F]+(?:\.[0-9a-fA-F]*)?(?:[pP][+-]?\d+)?|(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?))/i.exec(s);
    if (!m) { if (a[1]) M.w64(a[1], a[0]); return 0; }
    const t = m[1];
    let v;
    if (/inf/i.test(t)) v = t[0] === "-" ? -Infinity : Infinity;
    else if (/nan/i.test(t)) v = NaN;
    else if (/0[xX]/.test(t)) v = parseNumber(t.replace(/^[+-]/, "") + (/[pP]/.test(t) ? "" : "p0")).v * (t[0] === "-" ? -1 : 1);
    else v = parseFloat(t);
    if (a[1]) M.w64(a[1], a[0] + m[0].length);
    if (!isF && (v === Infinity || v === -Infinity) && !/inf/i.test(t)) setErrno(th, E_.ERANGE);
    return isF ? Math.fround(v) : v;
  };
  B.strtod = (th, a) => strtod(th, a, false);
  B.strtof = (th, a) => strtod(th, a, true);
  B.atof = (th, a) => strtod(th, [a[0], 0], false);
  B.abs = (th, a) => { const v = Number(a[0]); return v === -2147483648 ? v : Math.abs(v); };
  B.labs = (th, a) => norm(BigInt.asIntN(64, big(a[0]) < 0n ? -big(a[0]) : big(a[0])));
  B.llabs = B.labs;
  B.rand = th => { const p = th.proc; if (!p.rand) randInit(p, 1); return randNext(p); };
  B.random = B.rand;
  B.srand = (th, a) => { randInit(th.proc, Number(a[0])); return 0; };
  B.srandom = B.srand;
  B.getenv = (th, a) => {
    const p = th.proc, M = mem(th);
    const name = M.cstr(a[0]);
    if (!Object.prototype.hasOwnProperty.call(p.vars, name)) return 0;
    return staticStr(th, strToBin(String(p.vars[name])));
  };
  B.setenv = (th, a) => {
    const p = th.proc, M = mem(th);
    const name = M.cstr(a[0]), val = M.cstr(a[1]);
    if (!name || name.indexOf("=") >= 0) return setErrno(th, E_.EINVAL);
    if (Object.prototype.hasOwnProperty.call(p.vars, name) && !Number(a[2])) return 0;
    p.vars[name] = binToStr(val);
    return 0;
  };
  B.div = (th, a) => { const M = mem(th); const x = Number(a[1]), y = Number(a[2]); if (y === 0) throw new Fault(SIGFPE, 0); M.w32(a[0], Math.trunc(x / y)); M.w32(a[0] + 4, x % y | 0); return a[0]; };
  B.ldiv = (th, a) => { const M = mem(th); const x = big(a[1]), y = big(a[2]); if (y === 0n) throw new Fault(SIGFPE, 0); M.w64(a[0], norm(x / y)); M.w64(a[0] + 8, norm(x % y)); return a[0]; };
  B.system = (th, a) => {
    const M = mem(th);
    if (a[0] === 0) return 1;
    const cmd = binToStr(M.cstr(a[0]));
    const r = runExternal(th, ["sh", "-c", cmd], true) ;
    if (r === BLOCK) return BLOCK;
    if (r === null) return 127 << 8;
    return (r & 255) << 8;
  };
  B.qsort = (th, a) => {
    const p = th.proc, M = p.mem, sm = p.sim;
    const base = a[0], n = Number(a[1]), size = Number(a[2]);
    const tgt = sm.prog.funcByAddr.get(a[3]);
    if (!tgt || tgt.builtin) throw new Fault(SIGSEGV, Number(a[3]) || 0);
    if (n < 2 || size === 0) return 0;
    const items = [];
    for (let i = 0; i < n; i++) items.push(M.bytes(base + i * size, size));
    const scratch = p.heap.malloc(M, 2 * size, true);
    const cmp = (x, y) => { M.putBytes(scratch, x); M.putBytes(scratch + size, y); return Number(sm.callFn(th, tgt.entry, [scratch, scratch + size])) | 0; };
    const sorted = mergeSort(items, cmp);
    p.heap.free(M, scratch);
    for (let i = 0; i < n; i++) M.putBytes(base + i * size, sorted[i]);
    return 0;
  };
  B.bsearch = (th, a) => {
    const p = th.proc, sm = p.sim;
    const key = a[0], base = a[1], n = Number(a[2]), size = Number(a[3]);
    const tgt = sm.prog.funcByAddr.get(a[4]);
    if (!tgt || tgt.builtin) throw new Fault(SIGSEGV, Number(a[4]) || 0);
    let lo = 0, hi = n;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      const addr = base + mid * size;
      const c = Number(sm.callFn(th, tgt.entry, [key, addr])) | 0;
      if (c === 0) return addr;
      if (c < 0) hi = mid; else lo = mid + 1;
    }
    return 0;
  };
  // string.h
  B.strlen = (th, a) => mem(th).cstr(a[0]).length;
  B.strnlen = (th, a) => mem(th).cstr(a[0], Number(a[1])).length;
  B.strcpy = (th, a) => { const M = mem(th); const s = M.cstr(a[1]); M.putBin(a[0], s); M.w8(a[0] + s.length, 0); return a[0]; };
  B.strncpy = (th, a) => {
    const M = mem(th); const n = Number(a[2]); const s = M.cstr(a[1], n);
    M.putBin(a[0], s.slice(0, n));
    if (s.length < n) M.fill(a[0] + s.length, 0, n - s.length);
    return a[0];
  };
  B.strcat = (th, a) => { const M = mem(th); const d = M.cstr(a[0]); const s = M.cstr(a[1]); M.putBin(a[0] + d.length, s); M.w8(a[0] + d.length + s.length, 0); return a[0]; };
  B.strncat = (th, a) => { const M = mem(th); const d = M.cstr(a[0]); const s = M.cstr(a[1], Number(a[2])).slice(0, Number(a[2])); M.putBin(a[0] + d.length, s); M.w8(a[0] + d.length + s.length, 0); return a[0]; };
  const cmpBin = (x, y) => { const n = Math.min(x.length, y.length); for (let i = 0; i < n; i++) { const d = x.charCodeAt(i) - y.charCodeAt(i); if (d) return d; } return x.length === y.length ? 0 : (x.length > y.length ? x.charCodeAt(n) : -y.charCodeAt(n)); };
  B.strcmp = (th, a) => { const M = mem(th); return cmpBin(M.cstr(a[0]), M.cstr(a[1])); };
  B.strcoll = B.strcmp;
  B.strncmp = (th, a) => { const M = mem(th); const n = Number(a[2]); if (!n) return 0; return cmpBin(M.cstr(a[0], n).slice(0, n), M.cstr(a[1], n).slice(0, n)); };
  B.strcasecmp = (th, a) => { const M = mem(th); return cmpBin(M.cstr(a[0]).toLowerCase(), M.cstr(a[1]).toLowerCase()); };
  B.strncasecmp = (th, a) => { const M = mem(th); const n = Number(a[2]); if (!n) return 0; return cmpBin(M.cstr(a[0], n).slice(0, n).toLowerCase(), M.cstr(a[1], n).slice(0, n).toLowerCase()); };
  B.strchr = (th, a) => { const s = mem(th).cstr(a[0]); const c = Number(a[1]) & 255; if (c === 0) return a[0] + s.length; const i = s.indexOf(String.fromCharCode(c)); return i < 0 ? 0 : a[0] + i; };
  B.strrchr = (th, a) => { const s = mem(th).cstr(a[0]); const c = Number(a[1]) & 255; if (c === 0) return a[0] + s.length; const i = s.lastIndexOf(String.fromCharCode(c)); return i < 0 ? 0 : a[0] + i; };
  B.strstr = (th, a) => { const M = mem(th); const i = M.cstr(a[0]).indexOf(M.cstr(a[1])); return i < 0 ? 0 : a[0] + i; };
  B.strspn = (th, a) => { const M = mem(th); const s = M.cstr(a[0]), set = M.cstr(a[1]); let i = 0; while (i < s.length && set.indexOf(s[i]) >= 0) i++; return i; };
  B.strcspn = (th, a) => { const M = mem(th); const s = M.cstr(a[0]), set = M.cstr(a[1]); let i = 0; while (i < s.length && set.indexOf(s[i]) < 0) i++; return i; };
  B.strpbrk = (th, a) => { const M = mem(th); const s = M.cstr(a[0]), set = M.cstr(a[1]); for (let i = 0; i < s.length; i++) if (set.indexOf(s[i]) >= 0) return a[0] + i; return 0; };
  B.strdup = (th, a) => {
    const p = th.proc; const s = p.mem.cstr(a[0]);
    const r = p.heap.malloc(p.mem, s.length + 1);
    if (!r) return setErrno(th, E_.ENOMEM) && 0;
    p.mem.putBin(r, s); p.mem.w8(r + s.length, 0);
    return r;
  };
  B.strndup = (th, a) => {
    const p = th.proc; const n = Number(a[1]); const s = p.mem.cstr(a[0], n).slice(0, n);
    const r = p.heap.malloc(p.mem, s.length + 1);
    p.mem.putBin(r, s); p.mem.w8(r + s.length, 0);
    return r;
  };
  const tokImpl = (th, s, delim, savePtrAddr) => {
    const M = mem(th);
    let cur = s !== 0 ? s : (savePtrAddr ? M.r64u(savePtrAddr) : th.proc.strtokSave);
    const set = M.cstr(delim);
    const store = v => { if (savePtrAddr) M.w64(savePtrAddr, v); else th.proc.strtokSave = v; };
    if (!cur) return 0;
    while (true) { const c = M.r8u(cur); if (c === 0) { store(0); return 0; } if (set.indexOf(String.fromCharCode(c)) < 0) break; cur++; }
    const start = cur;
    while (true) {
      const c = M.r8u(cur);
      if (c === 0) { store(0); return start; }
      if (set.indexOf(String.fromCharCode(c)) >= 0) { M.w8(cur, 0); store(cur + 1); return start; }
      cur++;
    }
  };
  B.strtok = (th, a) => tokImpl(th, a[0], a[1], 0);
  B.strtok_r = (th, a) => tokImpl(th, a[0], a[1], a[2]);
  B.memcpy = (th, a) => { mem(th).copy(a[0], a[1], Number(a[2])); return a[0]; };
  B.memmove = B.memcpy;
  B.memset = (th, a) => { mem(th).fill(a[0], Number(a[1]) & 255, Number(a[2])); return a[0]; };
  B.memcmp = (th, a) => { const M = mem(th); const n = Number(a[2]); const x = M.bytes(a[0], n), y = M.bytes(a[1], n); for (let i = 0; i < n; i++) if (x[i] !== y[i]) return x[i] - y[i]; return 0; };
  B.memchr = (th, a) => { const M = mem(th); const n = Number(a[2]); const x = M.bytes(a[0], n); const i = x.indexOf(Number(a[1]) & 255); return i < 0 ? 0 : a[0] + i; };
  B.strerror = (th, a) => staticStr(th, strerrorText(Number(a[0])));
  // ctype
  const ct = f => (th, a) => { const c = Number(a[0]); return c >= 0 && c < 256 && f(c) ? 1 : 0; };
  B.isalpha = ct(c => (c >= 65 && c <= 90) || (c >= 97 && c <= 122));
  B.isdigit = ct(c => c >= 48 && c <= 57);
  B.isalnum = ct(c => (c >= 65 && c <= 90) || (c >= 97 && c <= 122) || (c >= 48 && c <= 57));
  B.isspace = ct(c => c === 32 || (c >= 9 && c <= 13));
  B.isupper = ct(c => c >= 65 && c <= 90);
  B.islower = ct(c => c >= 97 && c <= 122);
  B.ispunct = ct(c => c > 32 && c < 127 && !((c >= 65 && c <= 90) || (c >= 97 && c <= 122) || (c >= 48 && c <= 57)));
  B.isprint = ct(c => c >= 32 && c < 127);
  B.isgraph = ct(c => c > 32 && c < 127);
  B.iscntrl = ct(c => c < 32 || c === 127);
  B.isxdigit = ct(c => (c >= 48 && c <= 57) || (c >= 65 && c <= 70) || (c >= 97 && c <= 102));
  B.isblank = ct(c => c === 32 || c === 9);
  B.isascii = ct(c => c < 128);
  B.toupper = (th, a) => { const c = Number(a[0]); return c >= 97 && c <= 122 ? c - 32 : c; };
  B.tolower = (th, a) => { const c = Number(a[0]); return c >= 65 && c <= 90 ? c + 32 : c; };
  // math
  const m1 = f => (th, a) => f(a[0]);
  B.sqrt = m1(Math.sqrt); B.sin = m1(Math.sin); B.cos = m1(Math.cos); B.tan = m1(Math.tan); B.asin = m1(Math.asin); B.acos = m1(Math.acos); B.atan = m1(Math.atan);
  B.sinh = m1(Math.sinh); B.cosh = m1(Math.cosh); B.tanh = m1(Math.tanh); B.exp = m1(Math.exp); B.log = m1(Math.log); B.log10 = m1(Math.log10); B.log2 = m1(Math.log2);
  B.fabs = m1(Math.abs); B.floor = m1(Math.floor); B.ceil = m1(Math.ceil); B.trunc = m1(Math.trunc); B.cbrt = m1(Math.cbrt); B.exp2 = m1(x => Math.pow(2, x));
  B.round = m1(x => x < 0 ? -Math.round(-x) : Math.round(x));
  B.lround = (th, a) => { const x = a[0]; return norm(BigInt(x < 0 ? -Math.round(-x) : Math.round(x))); };
  B.pow = (th, a) => { const x = a[0], y = a[1]; if (x === 1 || y === 0) return 1; return Math.pow(x, y); };
  B.atan2 = (th, a) => Math.atan2(a[0], a[1]);
  B.fmod = (th, a) => a[0] % a[1];
  B.hypot = (th, a) => Math.hypot(a[0], a[1]);
  B.fmin = (th, a) => (a[0] !== a[0] ? a[1] : a[1] !== a[1] ? a[0] : Math.min(a[0], a[1]));
  B.fmax = (th, a) => (a[0] !== a[0] ? a[1] : a[1] !== a[1] ? a[0] : Math.max(a[0], a[1]));
  B.copysign = (th, a) => { const neg = a[1] < 0 || (a[1] === 0 && 1 / a[1] < 0); return neg ? -Math.abs(a[0]) : Math.abs(a[0]); };
  B.ldexp = (th, a) => a[0] * Math.pow(2, Number(a[1]));
  B.modf = (th, a) => { const ip = Math.trunc(a[0]); mem(th).wf64(a[1], ip); return a[0] - ip; };
  B.sqrtf = (th, a) => Math.fround(Math.sqrt(a[0])); B.powf = (th, a) => Math.fround(Math.pow(a[0], a[1])); B.sinf = (th, a) => Math.fround(Math.sin(a[0])); B.cosf = (th, a) => Math.fround(Math.cos(a[0]));
  B.fabsf = (th, a) => Math.abs(a[0]); B.floorf = (th, a) => Math.floor(a[0]); B.ceilf = (th, a) => Math.ceil(a[0]); B.roundf = (th, a) => (a[0] < 0 ? -Math.round(-a[0]) : Math.round(a[0]));
  B.logf = (th, a) => Math.fround(Math.log(a[0])); B.expf = (th, a) => Math.fround(Math.exp(a[0]));
  B.__builtin_isnan = (th, a) => (a[0] !== a[0] ? 1 : 0);
  B.__builtin_isinf = (th, a) => (a[0] === Infinity ? 1 : a[0] === -Infinity ? -1 : 0);
  B.__builtin_isfinite = (th, a) => (isFinite(a[0]) ? 1 : 0);
  B.__builtin_signbit = (th, a) => (a[0] < 0 || (a[0] === 0 && 1 / a[0] < 0) ? 1 : 0);
  B.__builtin_nan = () => NaN;
  B.__errno_location = () => ERRNO_ADDR;
  // time
  B.time = (th, a) => { const t = 1767225600 + Math.floor(sim(th).now / 1e6); if (a[0]) mem(th).w64(a[0], t); return t; };
  B.clock = th => Math.floor(sim(th).steps * 4 + sim(th).now);
  B.difftime = (th, a) => Number(a[0]) - Number(a[1]);
  B.clock_gettime = (th, a) => { const s = sim(th); const us = s.now + s.steps; mem(th).w64(a[1], 1767225600 + Math.floor(us / 1e6)); mem(th).w64(a[1] + 8, (us % 1e6) * 1000); return 0; };
  B.gettimeofday = (th, a) => { const s = sim(th); const us = s.now + s.steps; if (a[0]) { mem(th).w64(a[0], 1767225600 + Math.floor(us / 1e6)); mem(th).w64(a[0] + 8, us % 1e6); } return 0; };
  B.sysconf = (th, a) => (Number(a[0]) === 30 ? 4096 : Number(a[0]) === 84 ? 4 : -1);
}

function mergeSort(items, cmp) {
  if (items.length < 2) return items;
  const mid = items.length >> 1;
  const l = mergeSort(items.slice(0, mid), cmp), r = mergeSort(items.slice(mid), cmp);
  const out = [];
  let i = 0, j = 0;
  while (i < l.length && j < r.length) { if (cmp(l[i], r[j]) <= 0) out.push(l[i++]); else out.push(r[j++]); }
  while (i < l.length) out.push(l[i++]);
  while (j < r.length) out.push(r[j++]);
  return out;
}


const SA_RESTART = 0x10000000, SA_NODEFER = 0x40000000, SA_RESETHAND = 0x80000000, SA_SIGINFO = 4;
const O_ACCMODE = 3, O_CREAT = 64, O_EXCL = 128, O_TRUNC = 512, O_APPEND = 1024, O_NONBLOCK = 2048;

function doExit(th, code, runAtexit) {
  const sm = sim(th), p = th.proc;
  if (p.state !== "running") return EXITED;
  if (runAtexit) {
    while (p.atexit.length) {
      const h = p.atexit.pop();
      const tgt = sm.prog.funcByAddr.get(h);
      if (tgt && !tgt.builtin) sm.callFn(th, tgt.entry, []);
      if (p.state !== "running") return EXITED;
    }
    sm.flushAllStreams(p, th);
  }
  sm.finishProc(p, code, 0);
  return EXITED;
}

function checkIntr(th, canRestart) {
  if (!th.interrupted) return false;
  th.interrupted = false;
  if (canRestart !== false && th.restartable) { th.restartable = false; return false; }
  th.restartable = false;
  return true;
}

const STDIN_READERS = { cat: 0, wc: 0, sort: 0, head: 0, tail: 0, uniq: 0, rev: 0, nl: 0, tee: 0, cut: 0, less: 0, more: 0, tr: 99, grep: 1, egrep: 1, fgrep: 1, sed: 1, awk: 1, xargs: 99, bc: 0, cat1: 0 };
function readsStdin(argv) {
  let name = argv[0].replace(/^.*\//, "");
  if (name === "sh" || name === "bash") {
    const i = argv.indexOf("-c");
    if (i < 0 || argv[i + 1] === undefined) return true;
    return argv[i + 1].split(/[|;&]+/).some(seg => { const w = seg.trim().split(/\s+/); return w[0] && readsStdin(w); });
  }
  if (!(name in STDIN_READERS)) return false;
  const lim = STDIN_READERS[name];
  if (lim === 99) return true;
  const pos = argv.slice(1).filter(x => x[0] !== "-" && !/[<>]/.test(x)).length;
  if (argv.slice(1).some(x => x === "<" || x[0] === "<")) return false;
  if (name === "head" || name === "tail") return pos === 0;
  return pos <= lim;
}

function runExternal(th, argv, isSystem) {
  const sm = sim(th), p = th.proc;
  const env = sm.env;
  if (!env.exec) return null;
  const d0 = p.fds[0];
  let inText = null;
  if (d0 && readsStdin(argv)) {
    if (d0.t === "stdin") { const st = d0.st; if (st.has) { inText = binToStr(u8ToBin(st.bytes, st.pos)); st.pos = st.bytes.length; } }
    else if (d0.t === "pipe") { inText = binToStr(d0.pipe.buf); d0.pipe.buf = ""; sm.wakePipe(d0.pipe); }
    else if (d0.t === "file") { const b = sm.hostRead(d0.path); if (b) { inText = binToStr(u8ToBin(b, d0.pos)); d0.pos = b.length; } }
  }
  const io = {
    stdin: inText,
    write(fd, text) { const bin = strToBin(text); sm.fdWrite(th, fd, bin, true); },
    vars: Object.assign({}, p.vars), cwd: p.cwd,
  };
  const r = env.exec(argv, io);
  if (r === null || r === undefined) return null;
  return Number(r) | 0;
}

function execArgv(th, path, list) {
  const base = path.replace(/^.*\//, "");
  const argv = list.slice();
  if (/^\/(usr\/)?(s?bin)\//.test(path)) argv[0] = base;
  else if (!argv.length) argv.push(path);
  else argv[0] = path.indexOf("/") >= 0 ? path : argv[0];
  if (path.indexOf("/") < 0) argv[0] = path;
  return argv;
}

function doExec(th, path, list) {
  const sm = sim(th), p = th.proc;
  const argv = execArgv(th, path, list);
  if (!sm.hostExists(sm.hostPath(p, path)) && path.indexOf("/") >= 0 && false) return setErrno(th, E_.ENOENT);
  const r = runExternal(th, argv, false);
  if (r === null) return setErrno(th, E_.ENOENT);
  p.stdio.ob = "";
  sm.finishProc(p, r & 255, 0);
  return EXITED;
}

function varArgPtrs(th, a, from) {
  const out = [];
  const M = mem(th);
  for (let i = from; i < a.length; i++) { if (a[i] === 0) break; out.push(M.cstr(a[i])); }
  return out;
}

function waitImpl(th, pid, sptr, options) {
  const sm = sim(th), p = th.proc;
  if (checkIntr(th)) return setErrno(th, E_.EINTR);
  let found = null, any = false;
  for (const cpid of p.children) {
    const c = sm.procs.get(cpid);
    if (!c) continue;
    if (pid > 0 && cpid !== pid) continue;
    any = true;
    if (c.state === "zombie") { found = c; break; }
  }
  if (found) {
    if (sptr) mem(th).w32(sptr, found.status);
    p.children = p.children.filter(x => x !== found.pid);
    sm.procs.delete(found.pid);
    return found.pid;
  }
  if (!any) return setErrno(th, E_.ECHILD);
  if (options & 1) return 0;
  return sm.block(th, "wait");
}

function sigsetBit(sig) { return sig >= 1 && sig <= 31 ? (1 << (sig - 1)) : 0; }

function installProc(B) {
  B.getpid = th => th.proc.pid;
  B.getppid = th => th.proc.ppid;
  B.getuid = B.geteuid = B.getgid = () => 1000;
  B.fork = th => {
    const sm = sim(th), p = th.proc;
    let live = 0;
    for (const q of sm.procs.values()) if (q.state === "running") live++;
    if (live >= 128) return setErrno(th, E_.EAGAIN);
    const { child, ct } = sm.cloneProc(th);
    ct.vs[ct.sp++] = 0;
    if (sm.childFirst) { sm.ready.unshift(ct); ct.state = "ready"; th.yieldAfter = true; th.yieldFront = true; }
    else sm.makeReady(ct);
    return child.pid;
  };
  B.wait = (th, a) => waitImpl(th, -1, a[0], 0);
  B.waitpid = (th, a) => waitImpl(th, Number(a[0]), a[1], Number(a[2]));
  B.sched_yield = th => { th.yieldAfter = true; return 0; };

  B.sleep = (th, a) => {
    const sm = sim(th);
    if (th.sleepDone) { th.sleepDone = false; return 0; }
    if (th.interrupted) { th.interrupted = false; th.restartable = false; return Math.ceil(Math.max(0, th.wakeAt - sm.now) / 1e6); }
    const n = Number(a[0]);
    if (n <= 0) return 0;
    return sm.sleepFor(th, n * 1e6);
  };
  B.usleep = (th, a) => {
    const sm = sim(th);
    if (th.sleepDone) { th.sleepDone = false; return 0; }
    if (th.interrupted) { th.interrupted = false; th.restartable = false; return setErrno(th, E_.EINTR); }
    const n = Number(a[0]);
    if (n <= 0) return 0;
    return sm.sleepFor(th, n);
  };
  B.nanosleep = (th, a) => {
    const sm = sim(th), M = mem(th);
    if (th.sleepDone) { th.sleepDone = false; return 0; }
    if (th.interrupted) {
      th.interrupted = false; th.restartable = false;
      if (a[1]) { const rem = Math.max(0, th.wakeAt - sm.now); M.w64(a[1], Math.floor(rem / 1e6)); M.w64(a[1] + 8, (rem % 1e6) * 1000); }
      return setErrno(th, E_.EINTR);
    }
    const us = Number(M.r64s(a[0])) * 1e6 + Math.ceil(Number(M.r64s(a[0] + 8)) / 1000);
    if (us <= 0) return 0;
    return sm.sleepFor(th, us);
  };
  B.pause = th => {
    const sm = sim(th);
    if (th.interrupted) { th.interrupted = false; th.restartable = false; return setErrno(th, E_.EINTR); }
    return sm.block(th, "pause");
  };
  B.alarm = (th, a) => {
    const sm = sim(th), p = th.proc;
    const old = p.alarmAt ? Math.ceil((p.alarmAt - sm.now) / 1e6) : 0;
    const n = Number(a[0]);
    p.alarmAt = n > 0 ? sm.now + n * 1e6 : 0;
    return old;
  };

  const setHandler = (th, sig, h) => {
    const p = th.proc;
    p.handlers[sig] = h;
  };
  B.signal = (th, a) => {
    const p = th.proc;
    const sig = Number(a[0]);
    if (sig < 1 || sig > 31 || sig === SIGKILL || sig === SIGSTOP) return setErrno(th, E_.EINVAL) && norm(0xffffffffffffffffn);
    const old = p.handlers[sig] ? p.handlers[sig].h : 0;
    const h = a[1];
    p.handlers[sig] = { h: h === 0 || h === 1 ? h : h, restart: true, reset: false, mask: 0 };
    if (h === 1 && (p.pend & sigsetBit(sig))) p.pend &= ~sigsetBit(sig);
    return old;
  };
  B.sigaction = (th, a) => {
    const p = th.proc, M = mem(th);
    const sig = Number(a[0]);
    if (sig < 1 || sig > 31 || sig === SIGKILL || sig === SIGSTOP) return setErrno(th, E_.EINVAL);
    if (a[2]) {
      const o = p.handlers[sig];
      M.fill(a[2], 0, 152);
      M.w64(a[2], o ? o.h : 0);
      if (o) { M.w32(a[2] + 8, o.mask || 0); M.w32(a[2] + 136, (o.restart ? SA_RESTART : 0) | (o.info ? SA_SIGINFO : 0)); }
    }
    if (a[1]) {
      const h = M.r64u(a[1]);
      const m = M.r32u(a[1] + 8);
      const fl = M.r32u(a[1] + 136);
      p.handlers[sig] = { h, mask: m, restart: !!(fl & SA_RESTART), reset: !!(fl & SA_RESETHAND), info: !!(fl & SA_SIGINFO), nodefer: !!(fl & SA_NODEFER) };
    }
    return 0;
  };
  B.sigemptyset = (th, a) => { mem(th).fill(a[0], 0, 128); return 0; };
  B.sigfillset = (th, a) => { const M = mem(th); M.fill(a[0], 0, 128); M.w32(a[0], -1); M.w32(a[0] + 4, 0x7fffffff); return 0; };
  B.sigaddset = (th, a) => { const M = mem(th); const s = Number(a[1]); if (s < 1 || s > 64) return setErrno(th, E_.EINVAL); if (s <= 32) M.w32(a[0], M.r32s(a[0]) | sigsetBit(s)); return 0; };
  B.sigdelset = (th, a) => { const M = mem(th); const s = Number(a[1]); if (s < 1 || s > 64) return setErrno(th, E_.EINVAL); if (s <= 32) M.w32(a[0], M.r32s(a[0]) & ~sigsetBit(s)); return 0; };
  B.sigismember = (th, a) => { const M = mem(th); const s = Number(a[1]); if (s < 1 || s > 64) return setErrno(th, E_.EINVAL); return s <= 32 && (M.r32s(a[0]) & sigsetBit(s)) ? 1 : 0; };
  B.sigprocmask = (th, a) => {
    const p = th.proc, M = mem(th);
    if (a[2]) { M.fill(a[2], 0, 128); M.w32(a[2], p.mask); }
    if (a[1]) {
      const set = M.r32s(a[1]) & ~(sigsetBit(SIGKILL) | sigsetBit(SIGSTOP));
      const how = Number(a[0]);
      if (how === 0) p.mask |= set; else if (how === 1) p.mask &= ~set; else if (how === 2) p.mask = set; else return setErrno(th, E_.EINVAL);
    }
    return 0;
  };
  B.pthread_sigmask = (th, a) => (B.sigprocmask(th, a) === 0 ? 0 : E_.EINVAL);
  B.sigsuspend = (th, a) => {
    const p = th.proc, sm = sim(th);
    if (th.ss !== undefined) {
      if (th.interrupted) { th.interrupted = false; p.mask = th.ss; th.ss = undefined; return setErrno(th, E_.EINTR); }
      return sm.block(th, "sigsuspend");
    }
    th.ss = p.mask;
    p.mask = mem(th).r32s(a[0]) & ~(sigsetBit(SIGKILL) | sigsetBit(SIGSTOP));
    const r = sm.block(th, "sigsuspend");
    if (p.pend & ~p.mask) sm.wakeThread(th, true);
    return r;
  };
  B.kill = (th, a) => {
    const sm = sim(th), p = th.proc;
    const pid = Number(a[0]), sig = Number(a[1]);
    if (sig < 0 || sig > 64) return setErrno(th, E_.EINVAL);
    let targets = [];
    if (pid > 0) { const t = sm.procs.get(pid); if (!t || t.state === "dead") return setErrno(th, E_.ESRCH); targets = [t]; }
    else { for (const q of sm.procs.values()) if (q.state === "running" && (pid === -1 ? q !== p : true)) targets.push(q); }
    for (const t of targets) {
      if (t.state === "zombie") continue;
      sm.sendSignal(t, sig, t === p ? th : null);
    }
    if (p.state !== "running") return EXITED;
    return 0;
  };
  B.raise = (th, a) => {
    const sm = sim(th), p = th.proc;
    const sig = Number(a[0]);
    if (sig < 1 || sig > 64) return setErrno(th, E_.EINVAL);
    sm.sendSignal(p, sig, th);
    if (p.state !== "running") return EXITED;
    return 0;
  };

  B.execvp = (th, a) => { const M = mem(th); return doExec(th, M.cstr(a[0]), argvList(th, a[1])); };
  B.execv = B.execvp;
  B.execlp = (th, a) => { const M = mem(th); return doExec(th, M.cstr(a[0]), varArgPtrs(th, a, 1)); };
  B.execl = B.execlp;

  B.getcwd = (th, a) => {
    const p = th.proc;
    const s = p.cwd;
    if (!a[0]) return staticStr(th, strToBin(s));
    if (Number(a[1]) < s.length + 1) return setErrno(th, E_.ERANGE) && 0;
    mem(th).putBin(a[0], strToBin(s)); mem(th).w8(a[0] + s.length, 0);
    return a[0];
  };
  B.chdir = (th, a) => {
    const sm = sim(th), p = th.proc;
    const path = sm.hostPath(p, mem(th).cstr(a[0]));
    p.cwd = path;
    return 0;
  };
  B.isatty = (th, a) => {
    const sm = sim(th), d = th.proc.fds[Number(a[0])];
    if (!d) return setErrno(th, E_.EBADF) && 0;
    if (d.t === "term") return sm.stdoutIsTty ? 1 : 0;
    if (d.t === "stdin") return d.st.has ? 0 : 1;
    setErrno(th, E_.ENOTTY || 25);
    return 0;
  };

  B.pipe = (th, a) => {
    const sm = sim(th), p = th.proc;
    const pp = sm.newPipe();
    pp.readers = 1; pp.writers = 1;
    const r = sm.allocFd(p, { t: "pipe", pipe: pp, end: "r", refs: 1 }, 0);
    const w = sm.allocFd(p, { t: "pipe", pipe: pp, end: "w", refs: 1 }, 0);
    if (r < 0 || w < 0) return setErrno(th, E_.EMFILE);
    mem(th).w32(a[0], r); mem(th).w32(a[0] + 4, w);
    return 0;
  };
  B.close = (th, a) => {
    const sm = sim(th);
    const fd = Number(a[0]);
    if (!th.proc.fds[fd]) return setErrno(th, E_.EBADF);
    sm.closeFd(th.proc, fd);
    return 0;
  };
  B.dup = (th, a) => {
    const sm = sim(th), p = th.proc;
    const d = p.fds[Number(a[0])];
    if (!d) return setErrno(th, E_.EBADF);
    d.refs++;
    const n = sm.allocFd(p, d, 0);
    if (n < 0) { d.refs--; return setErrno(th, E_.EMFILE); }
    return n;
  };
  B.dup2 = (th, a) => {
    const sm = sim(th), p = th.proc;
    const o = Number(a[0]), n = Number(a[1]);
    const d = p.fds[o];
    if (!d || n < 0 || n >= 1024) return setErrno(th, E_.EBADF);
    if (o === n) return n;
    if (p.fds[n]) sm.closeFd(p, n);
    d.refs++;
    p.fds[n] = d;
    return n;
  };
  B.read = (th, a) => {
    const sm = sim(th), p = th.proc, M = p.mem;
    if (checkIntr(th)) return setErrno(th, E_.EINTR);
    const fd = Number(a[0]), n = Number(a[2]);
    const r = sm.fdRead(th, fd, n);
    if (r === BLOCK) return BLOCK;
    if (typeof r === "number") return r;
    if (r.length) M.putBin(a[1], r);
    return r.length;
  };
  B.write = (th, a) => {
    const sm = sim(th), p = th.proc, M = p.mem;
    const fd = Number(a[0]), n = Number(a[2]);
    if (checkIntr(th)) { th.wprog = null; return setErrno(th, E_.EINTR); }
    if (!p.fds[fd]) return setErrno(th, E_.EBADF);
    const bin = u8ToBin(M.bytes(a[1], n));
    return sm.fdWrite(th, fd, bin, false);
  };
  B.lseek = (th, a) => {
    const sm = sim(th), p = th.proc;
    const d = p.fds[Number(a[0])];
    if (!d) return setErrno(th, E_.EBADF);
    if (d.t !== "file") return setErrno(th, E_.ESPIPE);
    const off = Number(a[1]), wh = Number(a[2]);
    const size = (sm.hostRead(d.path) || new Uint8Array(0)).length;
    const np = wh === 0 ? off : wh === 1 ? d.pos + off : wh === 2 ? size + off : -1;
    if (np < 0) return setErrno(th, E_.EINVAL);
    d.pos = np;
    return np;
  };
  B.ftruncate = (th, a) => {
    const sm = sim(th), d = th.proc.fds[Number(a[0])];
    if (!d || d.t !== "file") return setErrno(th, E_.EBADF);
    const cur = sm.hostRead(d.path) || new Uint8Array(0);
    const n = Number(a[1]);
    const nu = new Uint8Array(n);
    nu.set(cur.subarray(0, Math.min(n, cur.length)));
    sm.hostWrite(d.path, nu, false);
    return 0;
  };
  B.open = (th, a) => {
    const sm = sim(th), p = th.proc, M = p.mem;
    if (th.opening) {
      const o = th.opening;
      if (checkIntr(th, false)) { sm.releaseDesc(p, o.desc); th.opening = null; return setErrno(th, E_.EINTR); }
      const pp = o.desc.pipe;
      const ready = o.ready || (o.desc.end === "r" ? pp.writers > 0 : o.desc.end === "w" ? pp.readers > 0 : true);
      if (!ready) return sm.block(th, "open", { pipe: pp });
      th.opening = null;
      const fd = sm.allocFd(p, o.desc, 0);
      return fd;
    }
    const raw = M.cstr(a[0]);
    const flags = Number(a[1]);
    const mode = a.length > 2 ? Number(a[2]) & 0o777 : 0o666;
    if (!raw) return setErrno(th, E_.ENOENT);
    const path = sm.hostPath(p, raw);
    const acc = flags & O_ACCMODE;
    const rd = acc === 0 || acc === 2, wr = acc === 1 || acc === 2;
    if (path === "/dev/null") return sm.allocFd(p, { t: "null", refs: 1 }, 0);
    const fifo = sm.fifos[path];
    if (fifo) {
      if ((flags & O_CREAT) && (flags & O_EXCL)) return setErrno(th, E_.EEXIST);
      const need = (rd ? 0o444 : 0) | (wr ? 0o222 : 0);
      const fm = sm.modeOf(path);
      if (((rd && !(fm & 0o444)) || (wr && !(fm & 0o222)))) return setErrno(th, E_.EACCES);
      const nb = !!(flags & O_NONBLOCK);
      const end = acc === 0 ? "r" : acc === 1 ? "w" : "rw";
      if (end === "w" && nb && fifo.readers === 0) return setErrno(th, 6);
      const desc = { t: "pipe", pipe: fifo, end, refs: 1, nb, fifo: true };
      if (end === "r") fifo.readers++; else if (end === "w") fifo.writers++; else { fifo.readers++; fifo.writers++; }
      for (const q of sm.procs.values()) for (const w of q.threads) {
        if (w.opening && w.state === "blocked" && w.blk && w.blk.pipe === fifo && (end === "rw" || w.opening.desc.end !== end)) { w.opening.ready = true; sm.wakeThread(w, false); }
      }
      sm.wakePipe(fifo);
      if (end === "rw") { desc.end = "rw"; return sm.allocFd(p, desc, 0); }
      const ready = end === "r" ? (fifo.writers > 0 || nb) : fifo.readers > 0;
      if (ready) return sm.allocFd(p, desc, 0);
      th.opening = { desc };
      return sm.block(th, "open", { pipe: fifo });
    }
    const exists = sm.hostExists(path);
    if (!exists) {
      if (!(flags & O_CREAT)) return setErrno(th, E_.ENOENT);
      if (!sm.hostWrite(path, new Uint8Array(0), false)) return setErrno(th, E_.EACCES);
      sm.modes.set(path, mode & ~0o022);
    } else {
      if ((flags & O_CREAT) && (flags & O_EXCL)) return setErrno(th, E_.EEXIST);
      const fm = sm.modeOf(path);
      if ((rd && !(fm & 0o444)) || (wr && !(fm & 0o222))) return setErrno(th, E_.EACCES);
      if (wr && sm.hostRead(path) === null) return setErrno(th, E_.EISDIR);
      if (wr && (flags & O_TRUNC)) sm.hostWrite(path, new Uint8Array(0), false);
    }
    const fd = sm.allocFd(p, { t: "file", path, pos: 0, rd, wr, append: !!(flags & O_APPEND), refs: 1 }, 0);
    if (fd < 0) return setErrno(th, E_.EMFILE);
    return fd;
  };
  B.creat = (th, a) => B.open(th, [a[0], O_CREAT | O_TRUNC | 1, a[1]]);
  B.unlink = (th, a) => {
    const sm = sim(th), p = th.proc;
    const path = sm.hostPath(p, mem(th).cstr(a[0]));
    if (!sm.hostExists(path)) return setErrno(th, E_.ENOENT);
    sm.removeHost(path);
    return 0;
  };
  B.access = (th, a) => {
    const sm = sim(th), p = th.proc;
    const path = sm.hostPath(p, mem(th).cstr(a[0]));
    if (!sm.hostExists(path)) return setErrno(th, E_.ENOENT);
    const m = Number(a[1]);
    const fm = sm.modeOf(path);
    if (((m & 4) && !(fm & 0o444)) || ((m & 2) && !(fm & 0o222))) return setErrno(th, E_.EACCES);
    return 0;
  };
  const fillStat = (th, buf, kind, size, mode) => {
    const M = mem(th);
    M.fill(buf, 0, 144);
    M.w64(buf, 2049); M.w64(buf + 8, 1048577 + size % 1000); M.w64(buf + 16, 1);
    M.w32(buf + 24, kind | mode); M.w32(buf + 28, 1000); M.w32(buf + 32, 1000);
    M.w64(buf + 48, size); M.w64(buf + 56, 4096); M.w64(buf + 64, Math.ceil(size / 512));
    const t = 1767225600;
    M.w64(buf + 72, t); M.w64(buf + 88, t); M.w64(buf + 104, t);
  };
  B.stat = (th, a) => {
    const sm = sim(th), p = th.proc;
    const path = sm.hostPath(p, mem(th).cstr(a[0]));
    if (sm.fifos[path]) { fillStat(th, a[1], 0o010000, 0, sm.modeOf(path)); return 0; }
    if (!sm.hostExists(path)) return setErrno(th, E_.ENOENT);
    const b = sm.hostRead(path);
    if (b === null) { fillStat(th, a[1], 0o040000, 4096, sm.modes.has(path) ? sm.modes.get(path) : 0o755); return 0; }
    fillStat(th, a[1], 0o100000, b.length, sm.modeOf(path));
    return 0;
  };
  B.fstat = (th, a) => {
    const sm = sim(th), d = th.proc.fds[Number(a[0])];
    if (!d) return setErrno(th, E_.EBADF);
    if (d.t === "file") { const b = sm.hostRead(d.path) || new Uint8Array(0); fillStat(th, a[1], 0o100000, b.length, sm.modeOf(d.path)); }
    else if (d.t === "pipe") fillStat(th, a[1], 0o010000, 0, 0o600);
    else fillStat(th, a[1], 0o020000, 0, 0o620);
    return 0;
  };
  B.chmod = (th, a) => {
    const sm = sim(th), p = th.proc;
    const path = sm.hostPath(p, mem(th).cstr(a[0]));
    if (!sm.hostExists(path)) return setErrno(th, E_.ENOENT);
    sm.modes.set(path, Number(a[1]) & 0o777);
    return 0;
  };
  B.mkfifo = (th, a) => {
    const sm = sim(th), p = th.proc;
    const path = sm.hostPath(p, mem(th).cstr(a[0]));
    if (sm.hostExists(path)) return setErrno(th, E_.EEXIST);
    const f = sm.newPipe();
    sm.fifos[path] = f;
    sm.modes.set(path, Number(a[1]) & 0o777 & ~0o022);
    return 0;
  };
  B.mkdir = (th, a) => {
    const sm = sim(th), p = th.proc;
    const path = sm.hostPath(p, mem(th).cstr(a[0]));
    if (sm.hostExists(path)) return setErrno(th, E_.EEXIST);
    if (sm.env.mkdir) { sm.env.mkdir(path); return 0; }
    sm.modes.set(path, 0o755);
    return 0;
  };
  B.mmap = (th, a) => {
    const sm = sim(th), p = th.proc;
    const len = Number(a[1]), flags = Number(a[3]), fd = Number(a[4]);
    if (len <= 0) return setErrno(th, E_.EINVAL) && norm(0xffffffffffffffffn);
    const sz = pageAlign(len);
    p.mmapTop -= sz + 0x1000;
    const base = p.mmapTop;
    const seg = new Seg("mmap", base, base + sz, new Uint8Array(sz), true);
    seg.kind = "mmap";
    if (flags & 1) seg.shared = true;
    if (!(flags & 0x20) && fd >= 0) {
      const d = p.fds[fd];
      if (!d || d.t !== "file") { return setErrno(th, E_.EBADF) && norm(0xffffffffffffffffn); }
      const b = sm.hostRead(d.path) || new Uint8Array(0);
      const off = Number(a[5]);
      seg.u8.set(b.subarray(off, Math.min(b.length, off + sz)));
    }
    p.mem.add(seg);
    return base;
  };
  B.munmap = (th, a) => {
    const p = th.proc;
    const i = p.mem.segs.findIndex(s => s.kind === "mmap" && s.base === a[0]);
    if (i < 0) return setErrno(th, E_.EINVAL);
    p.mem.segs.splice(i, 1);
    p.mem.last = null;
    return 0;
  };
  B.__thread_exit = th => EXITED;

  installThreads(B);
}

function lockMutex(th, m, tryOnly) {
  const M = mem(th);
  const lock = M.r32s(m);
  const kind = M.r32s(m + 16);
  if (lock === 0) { M.w32(m, 1); M.w32(m + 4, 1); M.w64(m + 8, th.tid); return 0; }
  const owner = Number(M.r64s(m + 8));
  if (owner === th.tid) {
    if (kind === 1) { M.w32(m + 4, M.r32s(m + 4) + 1); return 0; }
    if (kind === 2) return tryOnly ? E_.EBUSY : E_.EDEADLK;
  }
  return tryOnly ? E_.EBUSY : -1;
}
function unlockMutex(th, m) {
  const M = mem(th), sm = sim(th);
  const lock = M.r32s(m);
  const kind = M.r32s(m + 16);
  if (lock === 0) return kind === 2 ? E_.EPERM : 0;
  const owner = Number(M.r64s(m + 8));
  if (kind === 2 && owner !== th.tid) return E_.EPERM;
  if (kind === 1) { const c = M.r32s(m + 4); if (c > 1) { M.w32(m + 4, c - 1); return 0; } }
  M.w32(m, 0); M.w32(m + 4, 0); M.w64(m + 8, 0);
  sm.wakeKey(th.proc, m, false);
  return 0;
}

function installThreads(B) {
  const mainSelf = 0x7ffff7d8a740;
  const threadBySelf = (p, id) => { for (const t of p.threads) if (t.pself === id) return t; return null; };
  B.pthread_create = (th, a) => {
    const sm = sim(th), p = th.proc, M = p.mem;
    const tgt = sm.prog.funcByAddr.get(a[2]);
    if (!tgt || tgt.builtin) return E_.EINVAL;
    if (p.threads.length >= 256) return E_.EAGAIN;
    const nt = new Thread(p, ++p.nextTid);
    const top = p.nextStackTop;
    p.nextStackTop -= 0x802000;
    const seg = newStackSeg(M, top, "stack", nt.tid);
    nt.seg = seg;
    nt.rsp = top - 0x100;
    nt.fp = nt.rsp - 16;
    M.w64(nt.fp, 0); M.w64(nt.fp + 8, 0);
    nt.vs = [a[3]]; nt.sp = 1;
    nt.pc = tgt.entry; nt.cs = []; nt.csp = 0;
    nt.pself = top - 0x980;
    nt.slice = sm.nextSlice();
    nt.dbg = th.dbg;
    if (a[1] && M.r32s(a[1]) === 1) nt.detached = true;
    p.threads.push(nt);
    p.liveThreads++;
    if (a[0]) M.w64(a[0], nt.pself);
    sm.makeReady(nt);
    return 0;
  };
  B.pthread_self = th => (th.tid === 1 ? mainSelf : th.pself);
  B.pthread_equal = (th, a) => (a[0] == a[1] ? 1 : 0);
  B.pthread_exit = (th, a) => {
    const sm = sim(th);
    th.ret = a[0];
    sm.threadDone(th);
    return EXITED;
  };
  B.pthread_join = (th, a) => {
    const sm = sim(th), p = th.proc, M = p.mem;
    const target = a[0] === mainSelf ? p.threads[0] : threadBySelf(p, a[0]);
    if (!target || target.joined) return E_.ESRCH;
    if (target === th) return E_.EDEADLK;
    if (target.detached) return E_.EINVAL;
    if (target.state === "done") {
      if (a[1]) M.w64(a[1], target.retval === undefined ? 0 : target.retval);
      target.joined = true;
      p.threads = p.threads.filter(t => t !== target);
      return 0;
    }
    if (!target.joiners.includes(th)) target.joiners.push(th);
    return sm.block(th, "join");
  };
  B.pthread_detach = (th, a) => {
    const p = th.proc;
    const t = threadBySelf(p, a[0]);
    if (!t) return E_.ESRCH;
    t.detached = true;
    if (t.state === "done") p.threads = p.threads.filter(x => x !== t);
    return 0;
  };
  B.pthread_attr_init = (th, a) => { mem(th).fill(a[0], 0, 56); return 0; };
  B.pthread_attr_destroy = () => 0;
  B.pthread_attr_setdetachstate = (th, a) => { mem(th).w32(a[0], Number(a[1])); return 0; };
  B.pthread_mutexattr_init = (th, a) => { mem(th).w32(a[0], 0); return 0; };
  B.pthread_mutexattr_destroy = () => 0;
  B.pthread_mutexattr_settype = (th, a) => { mem(th).w32(a[0], Number(a[1])); return 0; };
  B.pthread_mutex_init = (th, a) => { const M = mem(th); M.fill(a[0], 0, 40); if (a[1]) M.w32(a[0] + 16, M.r32s(a[1])); return 0; };
  B.pthread_mutex_destroy = () => 0;
  B.pthread_mutex_lock = (th, a) => {
    const sm = sim(th);
    const r = lockMutex(th, a[0], false);
    if (r === -1) return sm.waitKey(th.proc, th, a[0], "mutex");
    return r;
  };
  B.pthread_mutex_trylock = (th, a) => lockMutex(th, a[0], true);
  B.pthread_mutex_unlock = (th, a) => unlockMutex(th, a[0]);
  B.pthread_cond_init = (th, a) => { mem(th).fill(a[0], 0, 48); return 0; };
  B.pthread_cond_destroy = () => 0;
  B.pthread_cond_wait = (th, a) => {
    const sm = sim(th), p = th.proc;
    const c = a[0], m = a[1];
    if (!th.cw) {
      unlockMutex(th, m);
      th.cw = { ph: 1 };
      return sm.waitKey(p, th, c, "cond");
    }
    const r = lockMutex(th, m, false);
    if (r === -1) { th.cw = { ph: 2 }; return sm.waitKey(p, th, m, "mutex"); }
    th.cw = null;
    return r;
  };
  B.pthread_cond_signal = (th, a) => { sim(th).wakeKey(th.proc, a[0], false); return 0; };
  B.pthread_cond_broadcast = (th, a) => { sim(th).wakeKey(th.proc, a[0], true); return 0; };
  B.sem_init = (th, a) => { const M = mem(th); M.fill(a[0], 0, 32); M.w32(a[0], Number(a[2])); return 0; };
  B.sem_destroy = () => 0;
  B.sem_wait = (th, a) => {
    const M = mem(th);
    const v = M.r32s(a[0]);
    if (v > 0) { M.w32(a[0], v - 1); return 0; }
    return sim(th).waitKey(th.proc, th, a[0], "sem");
  };
  B.sem_trywait = (th, a) => {
    const M = mem(th);
    const v = M.r32s(a[0]);
    if (v > 0) { M.w32(a[0], v - 1); return 0; }
    return setErrno(th, E_.EAGAIN);
  };
  B.sem_post = (th, a) => {
    const M = mem(th);
    M.w32(a[0], M.r32s(a[0]) + 1);
    sim(th).wakeKey(th.proc, a[0], false);
    return 0;
  };
  B.sem_getvalue = (th, a) => { const M = mem(th); M.w32(a[1], M.r32s(a[0])); return 0; };
  B.pthread_barrier_init = (th, a) => { const M = mem(th); M.fill(a[0], 0, 32); M.w32(a[0], Number(a[2])); return 0; };
  B.pthread_barrier_destroy = () => 0;
  B.pthread_barrier_wait = (th, a) => {
    const M = mem(th), sm = sim(th);
    const b = a[0];
    if (th.bgen === undefined) {
      const count = M.r32s(b), arrived = M.r32s(b + 4) + 1;
      if (arrived >= count) {
        M.w32(b + 4, 0); M.w32(b + 8, M.r32s(b + 8) + 1);
        sm.wakeKey(th.proc, b, true);
        return -1;
      }
      M.w32(b + 4, arrived);
      th.bgen = M.r32s(b + 8);
      return sm.waitKey(th.proc, th, b, "barrier");
    }
    if (M.r32s(b + 8) !== th.bgen) { th.bgen = undefined; return 0; }
    return sm.waitKey(th.proc, th, b, "barrier");
  };
  B.pthread_rwlock_init = (th, a) => { mem(th).fill(a[0], 0, 56); return 0; };
  B.pthread_rwlock_destroy = () => 0;
  B.pthread_rwlock_rdlock = (th, a) => {
    const M = mem(th);
    if (M.r32s(a[0] + 4) === 0) { M.w32(a[0], M.r32s(a[0]) + 1); return 0; }
    return sim(th).waitKey(th.proc, th, a[0], "rwlock");
  };
  B.pthread_rwlock_wrlock = (th, a) => {
    const M = mem(th);
    if (M.r32s(a[0] + 4) === 0 && M.r32s(a[0]) === 0) { M.w32(a[0] + 4, th.tid); return 0; }
    return sim(th).waitKey(th.proc, th, a[0], "rwlock");
  };
  B.pthread_rwlock_unlock = (th, a) => {
    const M = mem(th);
    if (M.r32s(a[0] + 4) === th.tid) M.w32(a[0] + 4, 0);
    else if (M.r32s(a[0]) > 0) M.w32(a[0], M.r32s(a[0]) - 1);
    sim(th).wakeKey(th.proc, a[0], true);
    return 0;
  };
}

P2.modeOf = function (path) { return this.modes.has(path) ? this.modes.get(path) : 0o644; };
P2.removeHost = function (path) {
  if (this.fifos[path]) { delete this.fifos[path]; this.modes.delete(path); return; }
  const env = this.env;
  this.fcache.delete(path);
  if (env.unlink) env.unlink(path);
  else if (env.remove) env.remove(path);
  else if (env.deleteFile) env.deleteFile(path);
  else { this.deleted.add(path); if (env.writeFile) env.writeFile(path, "", false); }
  this.modes.delete(path);
};

function installAll() {
  installStdio(BUILTINS);
  installLibc(BUILTINS);
  installProc(BUILTINS);
}
installAll();


function dbgCharText(c) {
  c &= 255;
  switch (c) {
    case 0: return "\\000"; case 7: return "\\a"; case 8: return "\\b"; case 9: return "\\t"; case 10: return "\\n"; case 11: return "\\v"; case 12: return "\\f"; case 13: return "\\r"; case 27: return "\\033"; case 92: return "\\\\";
  }
  if (c >= 32 && c < 127) return String.fromCharCode(c);
  return "\\" + c.toString(8).padStart(3, "0");
}
function dbgCharLit(c) { const s = dbgCharText(c); return "'" + (s === '"' ? '"' : s === "'" ? "\\'" : s) + "'"; }
function dbgStrBody(bytes) {
  let out = "";
  const n = bytes.length;
  let i = 0, inStr = false, first = true;
  const sep = () => { if (!first) out += ", "; first = false; };
  while (i < n) {
    let j = i; while (j < n && bytes[j] === bytes[i]) j++;
    const reps = j - i;
    if (reps >= 10) {
      if (inStr) { out += '"'; inStr = false; }
      sep(); out += dbgCharLit(bytes[i]) + " <repeats " + reps + " times>"; i = j;
    } else {
      if (!inStr) { sep(); out += '"'; inStr = true; }
      for (let k = 0; k < reps; k++) { const c = bytes[i]; out += c === 34 ? '\\"' : dbgCharText(c); }
      i = j;
    }
  }
  if (inStr) out += '"';
  return out || '""';
}
function dbgShortest(x, isF) {
  if (x !== x) return x < 0 ? "-nan(0x8000000000000)" : "nan(0x8000000000000)";
  if (x === Infinity) return "inf"; if (x === -Infinity) return "-inf";
  if (x === 0) return 1 / x < 0 ? "-0" : "0";
  let s;
  if (isF) { for (let p = 1; p <= 9; p++) { s = x.toPrecision(p); if (Math.fround(parseFloat(s)) === x) break; } }
  else { for (let p = 1; p <= 17; p++) { s = x.toPrecision(p); if (parseFloat(s) === x) break; } }
  const m = /^(-?)(\d)(?:\.(\d+))?e([+-])(\d+)$/.exec(s);
  const ax = Math.abs(x);
  if (ax >= 1e16 || ax < 1e-4) {
    let mant, ex;
    if (m) { mant = m[2] + (m[3] ? "." + m[3] : ""); ex = (m[4] === "-" ? -1 : 1) * Number(m[5]); }
    else { const e = x.toExponential(); const mm = /^(-?\d(?:\.\d+)?)e([+-]\d+)$/.exec(e); mant = mm[1].replace("-", ""); ex = Number(mm[2]); }
    return (x < 0 ? "-" : "") + mant + "e" + (ex < 0 ? "-" : "+") + String(Math.abs(ex)).padStart(2, "0");
  }
  if (m) return String(Number(s));
  return s;
}

class DbgFmt {
  constructor(sess) { this.s = sess; }
  mem() { return this.s.proc.mem; }
  symFor(addr) {
    const s = this.s;
    if (typeof addr !== "number") return "";
    const f = s.prog.funcByAddr.get(addr);
    if (f && f.name) return " <" + f.name + ">";
    for (const g of s.prog.globals) if (g.name && g.type && addr >= g.addr && addr < g.addr + Math.max(1, g.size)) return " <" + g.name + (addr > g.addr ? "+" + (addr - g.addr) : "") + ">";
    for (const [a, fi] of s.fnRanges) if (addr >= a && addr < a + 0x3a) return " <" + fi.name + "+" + (addr - a) + ">";
    return "";
  }
  readStr(addr, limit) {
    const M = this.mem();
    const out = [];
    let trunc = false;
    for (let i = 0; ; i++) {
      if (i >= limit) { trunc = true; break; }
      const c = M.r8u(addr + i);
      if (c === 0) break;
      out.push(c);
    }
    return { bytes: out, trunc };
  }
  isCharT(t) { return t.k === "int" && t.size === 1 && !t.bool; }
  intText(t, v, fmt) {
    if (fmt) return this.fmtInt(t, v, fmt);
    if (t.bool) return v ? "true" : "false";
    if (t.enumVals) { const e = t.enumVals.find(x => x.val === Number(v)); if (e) return e.name; if (t.enumVals.length) { let rem = Number(v), parts = []; for (const x of t.enumVals) if (x.val && (rem & x.val) === x.val) { parts.push(x.name); rem &= ~x.val; } if (parts.length && rem === 0) return "(" + parts.join(" | ") + ")"; } return String(v); }
    if (this.isCharT(t)) return String(v) + " " + dbgCharLit(Number(v));
    return String(v);
  }
  fmtInt(t, v, fmt) {
    const bits = BigInt(t.k === "ptr" ? 64 : t.size * 8);
    const u = BigInt.asUintN(Number(bits), big(v));
    switch (fmt) {
      case "x": return "0x" + u.toString(16);
      case "z": return "0x" + u.toString(16).padStart(Number(bits) / 4, "0");
      case "o": return u === 0n ? "0" : "0" + u.toString(8);
      case "t": return u.toString(2);
      case "d": return BigInt.asIntN(Number(bits), u).toString();
      case "u": return u.toString();
      case "c": { const sv = Number(BigInt.asIntN(8, u)); return sv + " " + dbgCharLit(Number(u & 255n)); }
      case "a": return "0x" + u.toString(16) + this.symFor(norm(u));
      case "f": return t.size === 8 ? dbgShortest(F64v(u), false) : dbgShortest(F32v(u), true);
    }
    return String(v);
  }
  scalarText(t, v, top, fmt) {
    if (t.k === "int") return this.intText(t, v, fmt);
    if (t.k === "float") { if (fmt && fmt !== "f") return this.fmtInt({ k: "int", size: t.size, signed: true }, Math.trunc(v), fmt); return dbgShortest(v, t.size === 4); }
    if (t.k === "ptr") return this.ptrText(t, v, top, fmt);
    return String(v);
  }
  ptrText(t, v, top, fmt) {
    if (fmt && fmt !== "a") return this.fmtInt(t, v, fmt);
    const hex = "0x" + big(v).toString(16);
    const to = t.to;
    if (to.k === "func") return (top ? "(" + typeName(t) + ") " : "") + hex + this.symFor(v);
    if (this.isCharT(to)) {
      if (v === 0) return "0x0";
      try { const r = this.readStr(v, 200); return hex + " " + dbgStrBody(r.bytes) + (r.trunc ? "..." : ""); }
      catch (e) { return hex + ' <error: Cannot access memory at address ' + hex + ">"; }
    }
    return (top ? "(" + typeName(t) + ") " : "") + hex + (v === 0 ? "" : this.symFor(v));
  }
  at(t, addr, top, fmt, depth) {
    const M = this.mem();
    depth = depth || 0;
    switch (t.k) {
      case "int": case "float": case "ptr": return this.scalarText(t, M.load(addr, t.k === "ptr" ? 7 : tcode(t)), top, fmt);
      case "struct": {
        if (depth > 8) return "{...}";
        const parts = [];
        for (const f of t.def.fields) {
          if (f.anon) { parts.push(this.at(f.type, addr + f.off, false, fmt, depth + 1)); continue; }
          parts.push(f.name + " = " + this.at(f.type, addr + f.off, false, fmt, depth + 1));
        }
        return "{" + parts.join(", ") + "}";
      }
      case "arr": {
        const n = t.n || 0, es = szof(t.of);
        if (this.isCharT(t.of) && !fmt) {
          const bytes = Array.from(M.bytes(addr, Math.min(n, 200)));
          let len = bytes.length;
          const trunc = n > 200;
          let b = bytes;
          if (!trunc) {
            let end = len;
            while (end > 0 && bytes[end - 1] === 0) end--;
            const nulls = len - end;
            if (nulls === len && len > 0) { return len >= 10 ? dbgCharLit(0) + " <repeats " + (len - 1) + " times>" : '"' + "\\000".repeat(len - 1) + '"'; }
            b = bytes.slice(0, len - (nulls > 0 ? 1 : 0));
            const sIdx = b.indexOf(0);
            if (sIdx >= 0 && b.slice(sIdx).every(x => x === 0) && b.length - sIdx >= 10) { return dbgStrBody(b); }
            if (sIdx >= 0 && b.slice(sIdx).every(x => x === 0)) return dbgStrBody(b);
          }
          return dbgStrBody(b) + (trunc ? "..." : "");
        }
        const elems = [];
        const shown = Math.min(n, 200);
        for (let i = 0; i < shown; i++) elems.push(this.at(t.of, addr + i * es, false, fmt, depth + 1));
        const out = [];
        for (let i = 0; i < elems.length;) {
          let j = i; while (j < elems.length && elems[j] === elems[i]) j++;
          if (j - i >= 10) out.push(elems[i] + " <repeats " + (j - i) + " times>"); else for (let k = i; k < j; k++) out.push(elems[k]);
          i = j;
        }
        return "{" + out.join(", ") + (n > 200 ? "..." : "") + "}";
      }
      case "func": return "{" + typeName(t) + "} 0x" + addr.toString(16) + this.symFor(addr);
      default: return "void";
    }
  }
}
const F64B = new DataView(new ArrayBuffer(8));
function F64v(u) { F64B.setBigUint64(0, u); return F64B.getFloat64(0); }
function F32v(u) { F64B.setUint32(0, Number(u & 0xffffffffn)); return F64B.getFloat32(0); }

class Dbg {
  constructor(sess) {
    this.s = sess; this.every = false; this.mode = "run"; this.stepTh = null; this.startCsp = 0; this.startLine = 0; this.startPc = -1; this.finishCsp = -1; this.event = null; this.sigEv = null;
  }
  funcIdx(pc) { return this.s.fnOf[pc]; }
  check(th, pc) {
    const s = this.s, P = s.prog;
    const fiIdx = s.fnOf[pc];
    const fi = fiIdx >= 0 ? s.userFns[fiIdx] : null;
    if (!fi) return false;
    const stmt = P.ST[pc] === 1;
    if (stmt) {
      const bs = s.bpAt.get(pc);
      if (bs) {
        for (const bp of bs) {
          if (!bp.enabled) continue;
          if (bp.cond) { th.pc = pc; const r = s.evalCond(th, bp.cond); if (!r) continue; }
          bp.hits++;
          this.stop(th, pc, { kind: "breakpoint", id: bp.id, temp: !!bp.temp });
          if (bp.temp) s.removeBp(bp.id);
          return true;
        }
      }
      if (s.watches.length) {
        for (const w of s.watches) {
          let cur; try { cur = s.watchRead(w); } catch (e) { continue; }
          if (cur !== w.last) {
            const old = w.last; w.last = cur;
            this.stop(th, pc, { kind: "watchpoint", id: w.id, expr: w.expr, old, new: cur });
            return true;
          }
        }
      }
    }
    if (this.mode === "step" || this.mode === "next") {
      if (th !== this.stepTh) return false;
      if (th.csp < this.startCsp) { this.stop(th, pc, { kind: "step", returned: true }); return true; }
      if (stmt && (this.mode === "step" || th.csp <= this.startCsp)) {
        if (th.csp !== this.startCsp || P.LN[pc] !== this.startLine || P.FI[pc] !== this.startFile) { this.stop(th, pc, { kind: "step" }); return true; }
      }
    } else if (this.mode === "finish") {
      if (th === this.stepTh && th.csp <= this.finishCsp) {
        const retType = this.finishFn ? this.finishFn.retType : TY.void;
        const val = retType.k === "void" ? null : th.vs[th.sp - 1];
        this.stop(th, pc, { kind: "finish", func: this.finishFn ? this.finishFn.name : "", retType, retVal: val });
        return true;
      }
    } else if (this.mode === "until") {
      if (th === this.stepTh && th.csp <= this.startCsp && stmt && P.LN[pc] > this.startLine) { this.stop(th, pc, { kind: "step" }); return true; }
    }
    return false;
  }
  stop(th, pc, ev) { this.event = ev; this.s.stopTh = th; this.s.stopPc = pc; this.every = false; }
  onFault(th, f) {
    this.event = { kind: "signal", sig: f.sig, addr: f.addr, fault: true };
    this.s.stopTh = th; this.s.stopPc = th.pc; this.every = false;
    return true;
  }
  catchSignal(proc, sig, from) {
    if (proc !== this.s.sim.initialProc) return false;
    if (this.sigEv) return false;
    const th = from || proc.threads[0];
    this.sigEv = { kind: "signal", sig, fatal: true, th, pc: Math.max(0, th.pc - 1) };
    this.s.stopTh = th;
    return false;
  }
}

class DebugSession {
  constructor(program, env) {
    this.prog = program;
    this.env = env || {};
    if (!this.env.write) this.env = Object.assign({}, this.env, { write() { } });
    this.sim = new Sim(program, this.env);
    this.dbg = new Dbg(this);
    this.sim.dbg = this.dbg;
    this.fmt = new DbgFmt(this);
    this.bps = new Map(); this.bpAt = new Map(); this.nextBp = 1; this.watches = []; this.nextWatch = 1;
    this.state = "new"; this.sel = 0; this.stopTh = null; this.stopPc = 0; this.lastError = null; this.hist = 0; this.exitEvent = null;
    this.userFns = program.funcs.filter(f => !f.internal);
    this.fnOf = new Int32Array(program.ops.length + 8).fill(-1);
    this.userFns.forEach((f, i) => { for (let pc = f.entry; pc < f.end; pc++) this.fnOf[pc] = i; });
    this.fnRanges = new Map();
    for (const f of this.userFns) if (f.sym && f.sym.f) this.fnRanges.set(f.sym.f.addr, f);
    this.proc = null;
    this.lineIndex = null;
  }
  get th() { return this.stopTh; }

  buildLineIndex() {
    const P = this.prog, idx = new Map();
    for (let pc = 0; pc < P.ops.length; pc++) {
      if (P.ST[pc] !== 1 || this.fnOf[pc] < 0) continue;
      const key = P.FI[pc] + ":" + P.LN[pc];
      let a = idx.get(key); if (!a) { a = []; idx.set(key, a); }
      a.push(pc);
    }
    this.lineIndex = idx;
  }
  fileIndex(name) {
    const files = this.prog.files;
    let i = files.indexOf(name);
    if (i < 0) i = files.findIndex(f => f.replace(/^.*\//, "") === name.replace(/^.*\//, ""));
    return i;
  }
  resolveSpec(spec) {
    const P = this.prog;
    spec = String(spec).trim();
    if (!this.lineIndex) this.buildLineIndex();
    let file = 0, m;
    const byFn = name => {
      const fi = this.userFns.find(f => f.name === name);
      if (!fi) return null;
      let pc = fi.bodyPc;
      while (pc < fi.end && P.ST[pc] !== 1) pc++;
      return pc < fi.end ? { pcs: [pc], func: fi } : null;
    };
    const byLine = (fidx, line) => {
      const maxLine = Math.max(...Array.from(this.lineIndex.keys()).filter(k => k.startsWith(fidx + ":")).map(k => Number(k.split(":")[1])), 0);
      for (let l = line; l <= maxLine; l++) {
        const a = this.lineIndex.get(fidx + ":" + l);
        if (a) {
          const byF = new Map();
          for (const pc of a) { const f = this.fnOf[pc]; if (!byF.has(f)) byF.set(f, pc); }
          const pcs = Array.from(byF.values());
          return { pcs: pcs.slice(0, 1), func: this.userFns[this.fnOf[pcs[0]]], line: l };
        }
      }
      return null;
    };
    if (/^\d+$/.test(spec)) { const r = byLine(this.mainFile(), Number(spec)); return r || { error: "No line " + spec + " in the current file." }; }
    if ((m = /^(.+?):(\d+)$/.exec(spec))) {
      const fi = this.fileIndex(m[1]);
      if (fi < 0) return { error: 'No source file named ' + m[1] + "." };
      const r = byLine(fi, Number(m[2]));
      return r || { error: "No line " + m[2] + " in file \"" + m[1] + "\"." };
    }
    if ((m = /^(.+?):([A-Za-z_]\w*)$/.exec(spec))) { const r = byFn(m[2]); return r || { error: 'Function "' + m[2] + '" not defined in "' + m[1] + '".' }; }
    if (/^[A-Za-z_]\w*$/.test(spec)) { const r = byFn(spec); return r || { error: 'Function "' + spec + '" not defined.' }; }
    return { error: "Invalid breakpoint location: " + spec };
  }
  mainFile() { const mf = this.userFns.find(f => f.name === "main"); return mf ? mf.fileIdx : 0; }
  setBreak(spec, opts) {
    opts = opts || {};
    const r = this.resolveSpec(spec);
    if (r.error) { this.lastError = r.error; return null; }
    const pc = r.pcs[0];
    const P = this.prog;
    const bp = { id: this.nextBp++, spec: String(spec), pc, func: this.userFns[this.fnOf[pc]].name, file: P.files[P.FI[pc]], line: P.LN[pc], hits: 0, enabled: true, cond: opts.cond || null, temp: !!opts.temp };
    bp.text = (opts.temp ? "Temporary breakpoint " : "Breakpoint ") + bp.id + " at 0x" + P.RA[pc].toString(16) + ": file " + bp.file + ", line " + bp.line + ".";
    this.bps.set(bp.id, bp);
    let a = this.bpAt.get(pc); if (!a) { a = []; this.bpAt.set(pc, a); } a.push(bp);
    this.lastError = null;
    return bp.id;
  }
  tbreak(spec) { return this.setBreak(spec, { temp: true }); }
  removeBp(id) {
    const bp = this.bps.get(id);
    if (!bp) return false;
    this.bps.delete(id);
    const a = this.bpAt.get(bp.pc).filter(x => x !== bp);
    if (a.length) this.bpAt.set(bp.pc, a); else this.bpAt.delete(bp.pc);
    return true;
  }
  delBreak(id) {
    if (this.removeBp(id)) return true;
    const i = this.watches.findIndex(w => w.id === id);
    if (i >= 0) { this.watches.splice(i, 1); return true; }
    return false;
  }
  enableBreak(id, on) { const bp = this.bps.get(id); if (bp) bp.enabled = on !== false; return !!bp; }
  listBreaks() {
    const out = [];
    for (const bp of this.bps.values()) out.push({ id: bp.id, type: "breakpoint", spec: bp.spec, func: bp.func, file: bp.file, line: bp.line, hits: bp.hits, enabled: bp.enabled, cond: bp.cond, temp: bp.temp, address: "0x" + this.prog.RA[bp.pc].toString(16) });
    for (const w of this.watches) out.push({ id: w.id, type: "hw watchpoint", spec: w.expr, hits: w.hits || 0, enabled: true });
    return out.sort((a, b) => a.id - b.id);
  }
  watch(expr) {
    if (this.state !== "stopped") return { error: "Cannot set a watchpoint without a stopped process." };
    const r = this.evalExpr(expr, true);
    if (r.error) return r;
    if (r.addr === undefined) return { error: "Cannot watch constant value `" + expr + "'." };
    const w = { id: this.nextBp++ + 0, expr, addr: r.addr, type: r.type, last: null };
    this.nextWatch++;
    w.last = this.watchRead(w);
    this.watches.push(w);
    return { id: w.id, text: "Hardware watchpoint " + w.id + ": " + expr };
  }
  watchRead(w) { return this.fmt.at(w.type, w.addr, false, null, 0); }

  funcOfPc(pc) { const i = this.fnOf[pc]; return i >= 0 ? this.userFns[i] : null; }
  locOf(pc) { const P = this.prog; const fi = this.funcOfPc(pc); return { func: fi ? fi.name : "??", file: P.files[P.FI[pc]], line: P.LN[pc] }; }
  srcText(file, line) { const src = this.prog.sources[file]; if (!src) return ""; return src.split("\n")[line - 1] || ""; }
  frames() {
    const th = this.stopTh;
    if (!th) return [];
    const out = [];
    let pc = th.pc + (this.frame0Adj || 0), fp = th.fp, rsp = th.rsp, csp = th.csp, callPc = pc;
    for (let level = 0; level < 200; level++) {
      const fi = this.funcOfPc(level === 0 ? pc : pc - 1);
      if (!fi) break;
      out.push({ level, pc: level === 0 ? pc : pc - 1, rawPc: pc, fp, rsp, fi, csp });
      if (csp < 3) break;
      csp -= 3;
      const retpc = th.cs[csp], cfp = th.cs[csp + 1], crsp = th.cs[csp + 2];
      pc = retpc; fp = cfp; rsp = crsp;
    }
    return out;
  }
  frameArgs(fr) {
    const out = [];
    for (const p of fr.fi.params) {
      if (p.hidden) continue;
      let text;
      try { text = this.fmt.at(p.type, fr.fp - p.off, false, null, 0); } catch (e) { text = "<error: " + e.message + ">"; }
      out.push({ name: p.name, type: typeName(p.type), text, value: text });
    }
    return out;
  }
  frameText(fr) {
    const loc = this.locOf(fr.pc);
    const args = this.frameArgs(fr).map(a => a.name + "=" + a.text).join(", ");
    return "#" + fr.level + "  " + (fr.level === 0 ? "" : "0x" + this.prog.RA[fr.rawPc].toString(16).padStart(16, "0") + " in ") + fr.fi.name + " (" + args + ") at " + loc.file + ":" + loc.line;
  }
  where() {
    if (this.state !== "stopped" && this.state !== "dead") return [];
    return this.frames().map(fr => {
      const loc = this.locOf(fr.pc);
      return { level: fr.level, func: fr.fi.name, file: loc.file, line: loc.line, pc: "0x" + this.prog.RA[fr.rawPc].toString(16), args: this.frameArgs(fr), text: this.frameText(fr), srcText: this.srcText(loc.file, loc.line) };
    });
  }
  backtrace() { return this.where().map(f => f.text).join("\n"); }
  selectFrame(n) {
    const fr = this.frames();
    if (!fr[n]) return { error: "No frame at level " + n + "." };
    this.sel = n;
    const f = this.where()[n];
    return Object.assign({ selected: n }, f);
  }
  up() { return this.selectFrame(this.sel + 1); }
  down() { return this.sel > 0 ? this.selectFrame(this.sel - 1) : { error: "Bottom (innermost) frame selected; you cannot go down." }; }
  curFrame() { const fr = this.frames(); return fr[this.sel] || fr[0] || null; }
  visibleLocals(fr) {
    const pc = fr.pc;
    const vis = fr.fi.locals.filter(v => pc >= (v.blockStart === undefined ? v.startPc : v.blockStart) && pc < v.endPc);
    vis.sort((a, b) => (a.endPc - b.endPc) || (a.startPc - b.startPc));
    const seen = new Set();
    return vis.filter(v => { if (seen.has(v.name)) return false; seen.add(v.name); return true; });
  }
  locals() {
    const fr = this.curFrame();
    if (!fr) return [];
    return this.visibleLocals(fr).map(v => {
      let value, text;
      try { value = this.fmt.at(v.type, fr.fp - v.off, false, null, 0); text = this.fmt.at(v.type, fr.fp - v.off, true, null, 0); } catch (e) { value = text = "<error: " + e.message + ">"; }
      return { name: v.name, type: typeName(v.type), text, value, addr: fr.fp - v.off };
    });
  }
  args() { const fr = this.curFrame(); return fr ? this.frameArgs(fr) : []; }
  frameInfo(n) {
    const frs = this.frames();
    const fr = frs[n === undefined ? this.sel : n];
    if (!fr) return { error: "No frame at level " + n + "." };
    const M = this.proc.mem, P = this.prog;
    const cfa = fr.fp + 16;
    let savedRbp = 0, savedRip = 0;
    try { savedRbp = M.r64u(fr.fp); savedRip = M.r64u(fr.fp + 8); } catch (e) { }
    const loc = this.locOf(fr.pc);
    const caller = frs[fr.level + 1];
    const info = {
      level: fr.level, func: fr.fi.name, file: loc.file, line: loc.line, pc: P.RA[fr.rawPc], rip: "0x" + P.RA[fr.rawPc].toString(16), cfa, cfaHex: "0x" + cfa.toString(16),
      savedRbp, savedRip, callerLevel: caller ? caller.level : null, callerFp: caller ? caller.fp + 16 : null,
      localsLow: fr.rsp, localsHigh: fr.fp, frameSize: fr.fi.frameSize, args: this.frameArgs(fr), rbpAddr: fr.fp, ripAddr: fr.fp + 8,
    };
    info.text = "Stack level " + fr.level + ", frame at 0x" + cfa.toString(16) + ":\n rip = 0x" + P.RA[fr.rawPc].toString(16) + " in " + fr.fi.name + " (" + loc.file + ":" + loc.line + "); saved rip = 0x" + big(savedRip).toString(16) +
      (caller ? "\n called by frame at 0x" + (caller.fp + 16).toString(16) : "") + (fr.level > 0 ? "\n caller of frame at 0x" + (frs[fr.level - 1].fp + 16).toString(16) : "") + "\n source language c.\n Arglist at 0x" + fr.fp.toString(16) + ", args: " + info.args.map(a => a.name + "=" + a.text).join(", ") +
      "\n Locals at 0x" + fr.fp.toString(16) + ", Previous frame's sp is 0x" + cfa.toString(16) + "\n Saved registers:\n  rbp at 0x" + fr.fp.toString(16) + ", rip at 0x" + (fr.fp + 8).toString(16);
    return info;
  }
  registers() {
    const th = this.stopTh;
    if (!th) return [];
    const fr = this.curFrame();
    const P = this.prog;
    const regs = [];
    const add = (name, v, extra) => regs.push({ name, value: v, hex: "0x" + big(v).toString(16), text: name.padEnd(15) + ("0x" + big(v).toString(16)).padEnd(19) + (extra !== undefined ? extra : String(v)) });
    const h = n => mix32(n * 2654435761) * 4096 + 0x5555;
    const ret = th.sp > 0 && typeof th.vs[th.sp - 1] === "number" ? th.vs[th.sp - 1] : 0;
    add("rax", ret); add("rbx", 0); add("rcx", h(1)); add("rdx", h(2)); add("rsi", h(3)); add("rdi", h(4));
    add("rbp", fr.fp, "0x" + fr.fp.toString(16)); add("rsp", fr.rsp, "0x" + fr.rsp.toString(16));
    for (let i = 8; i <= 15; i++) add("r" + i, i === 14 || i === 15 ? 0 : h(i));
    add("rip", P.RA[fr.rawPc], "0x" + P.RA[fr.rawPc].toString(16) + this.fmt.symFor(P.RA[fr.rawPc]).replace(/^ <(.*)>$/, " <$1>"));
    add("eflags", 0x246, "[ PF ZF IF ]");
    const find = n => regs.find(r => r.name === n);
    const sym = this.fnRanges;
    for (const [a, f] of sym) { if (P.RA[fr.rawPc] >= a && P.RA[fr.rawPc] < a + 0x40 && f === fr.fi) { const r = find("rip"); r.text = "rip".padEnd(15) + r.hex.padEnd(19) + r.hex + " <" + f.name + "+" + (P.RA[fr.rawPc] - a) + ">"; } }
    return regs;
  }
  sourceLines(from, to, file) {
    const P = this.prog;
    let f = file;
    if (f === undefined) { const fr = this.stopTh ? this.curFrame() : null; f = fr ? this.locOf(fr.pc).file : P.files[this.mainFile()]; }
    const lines = (P.sources[f] || "").split("\n");
    if (lines.length && lines[lines.length - 1] === "") lines.pop();
    from = Math.max(1, from || 1); to = Math.min(lines.length, to === undefined ? from + 9 : to);
    const out = [];
    for (let i = from; i <= to; i++) out.push({ line: i, text: lines[i - 1] });
    return out;
  }
  listAround(line, file) { const a = Math.max(1, line - 5); return this.sourceLines(a, a + 9, file); }
  currentLocation() {
    if (!this.stopTh) return null;
    const fr = this.curFrame();
    if (!fr) return null;
    const loc = this.locOf(fr.pc);
    return Object.assign({ level: fr.level, srcText: this.srcText(loc.file, loc.line) }, loc);
  }

  makeScope(fr) {
    const syms = new Map();
    for (const p of fr.fi.params) if (p.name) syms.set(p.name, { name: p.name, kind: "var", type: p.type, sc: "param", off: p.off, refs: 1, inited: true });
    for (const v of this.visibleLocals(fr).reverse()) syms.set(v.name, { name: v.name, kind: "var", type: v.type, sc: "auto", off: v.off, refs: 1, inited: true });
    return { syms, tags: new Map(), vars: [] };
  }
  substRegs(text, fr) {
    const P = this.prog;
    return text.replace(/\$(rsp|sp|rbp|fp|rip|pc)\b/g, (m, r) => {
      if (r === "rsp" || r === "sp") return "((void *)" + fr.rsp + "UL)";
      if (r === "rbp" || r === "fp") return "((void *)" + fr.fp + "UL)";
      return "((void *)" + P.RA[fr.rawPc] + "UL)";
    });
  }
  evalExpr(text, wantAddr) {
    const P = this.prog, ctx = P.dbgctx;
    const fr = this.curFrame();
    if (!fr) return { error: "No frame selected." };
    text = this.substRegs(String(text), fr);
    const diag = new Diag([]);
    const saveDiag = ctx.diag, saveFile = ctx.curFile, saveInc = ctx.included, saveFn = ctx.funcs;
    const E = ctx.E;
    const base = { ops: E.ops.length, A: E.A.length, B: E.B.length, LN: E.LN.length, FI: E.FI.length, ST: E.ST.length };
    const saveLabel = E.lastLabel, savePend = E.pendingStmt, saveLine = E.line, saveFile2 = E.file;
    try {
      ctx.diag = diag; ctx.curFile = "<expr>"; ctx.included = new Set(); ctx.funcs = [];
      const pp = Preprocessor(diag, { flags: [] }, ctx.included);
      pp.processFile("<expr>", text);
      const toks = lexC(pp.out, diag);
      if (diag.errors.length) return { error: "A syntax error in expression, near `'." };
      const tu = P.tuScopes[fr.fi.file] || P.tuScopes[Object.keys(P.tuScopes)[0]];
      const parser = parseUnit(toks, ctx, tu);
      parser.scopes.push(this.makeScope(fr));
      let node;
      try { node = parser.parseExpr(); } catch (e) { if (!(e instanceof PErr)) throw e; node = null; }
      if (!node || diag.errors.length) {
        const m = (diag.errors[0] || "").match(/'([^']+)' undeclared/);
        if (m) return { error: 'No symbol "' + m[1] + '" in current context.' };
        return { error: "A syntax error in expression, near `" + (parser.tk().v || "") + "'." };
      }
      if (parser.tk().k !== "eof") return { error: "A syntax error in expression, near `" + parser.tk().v + "'." };
      if (hasCallNode(node)) return { error: "Function calls are not supported in debugger expressions by this simulator." };
      if (node.t === "str") return { error: "String literals are not supported in debugger expressions by this simulator." };
      const type = node.type;
      const lv = node.t === "var" && node.sym.kind === "var" || node.t === "deref" || node.t === "member" || node.t === "clit";
      if (node.t === "var" && node.sym.kind === "func") return { type: node.sym.type, funcAddr: node.sym.f.addr, name: node.sym.name, node };
      const isAddr = lv || (type.k === "arr");
      ctx.exprFrameBase = (fr.fp - this.stopTh.rsp) + 512;
      const snip = ctx.genExprSnippet(node, isAddr && !(node.t === "decay"));
      const ops = Int32Array.from(E.ops), A = E.A.slice(), B = E.B.slice(), ST = Uint8Array.from(E.ST);
      const sp = Object.assign({}, P, { ops, A, B, ST });
      const sim = this.sim, th0 = this.stopTh;
      const st = new Thread(this.proc, 0);
      st.seg = th0.seg; st.fp = fr.fp; st.rsp = th0.rsp - 0x400; st.pc = snip.start; st.nest = 1; st.dbg = false; st.vs = []; st.sp = 0; st.cs = []; st.csp = 0;
      const sProg = sim.prog, sOps = sim.ops, sSteps = sim.steps;
      sim.prog = sp; sim.ops = ops;
      let r;
      try { r = exec(st); } finally { sim.prog = sProg; sim.ops = sOps; sim.steps = sSteps; }
      if (r === R_FAULT) return { error: "Cannot access memory at address 0x" + (st.fault && st.fault.addr ? st.fault.addr.toString(16) : "0") };
      if (r !== R_HALT) return { error: "Cannot evaluate expression." };
      const v = st.vs[st.sp - 1];
      if (isAddr && !(node.t === "decay")) return { type, addr: v, node };
      return { type, value: v, node };
    } catch (e) {
      if (e instanceof Fault) return { error: "Cannot access memory at address 0x" + (e.addr || 0).toString(16) };
      if (e instanceof PErr) return { error: "A syntax error in expression." };
      throw e;
    } finally {
      ctx.diag = saveDiag; ctx.curFile = saveFile; ctx.included = saveInc; ctx.funcs = saveFn;
      E.ops.length = base.ops; E.A.length = base.A; E.B.length = base.B; E.LN.length = base.LN; E.FI.length = base.FI; E.ST.length = base.ST;
      E.lastLabel = saveLabel; E.pendingStmt = savePend; E.line = saveLine; E.file = saveFile2;
    }
  }
  evalCond(th, cond) {
    const keep = this.stopTh;
    this.stopTh = th;
    try { const r = this.evalExpr(cond, false); if (r.error) return true; if (r.addr !== undefined) { return !!this.proc.mem.load(r.addr, tcode(r.type)); } return Number(r.value) !== 0; }
    finally { this.stopTh = keep; }
  }
  formatResult(r, fmt) {
    if (r.funcAddr !== undefined) return "{" + typeName(r.type) + "} 0x" + r.funcAddr.toString(16) + " <" + r.name + ">";
    const t = r.type;
    if (r.addr !== undefined) return this.fmt.at(t, r.addr, true, fmt, 0);
    if (t.k === "void") return "void";
    return this.fmt.scalarText(t.k === "arr" ? ptrTo(t.of) : t, r.value, true, fmt);
  }
  print(expr, opts) {
    if (this.state !== "stopped" && this.state !== "dead") return { error: "No frame selected." };
    expr = String(expr).trim();
    let fmt = null, m;
    if ((m = /^\/(\w+)\s+([\s\S]*)$/.exec(expr))) { fmt = m[1].replace(/\d+/g, "").slice(-1); expr = m[2]; }
    const r = this.evalExpr(expr, false);
    if (r.error) return { error: r.error };
    let value;
    try { value = this.formatResult(r, fmt); } catch (e) { if (e instanceof Fault) return { error: "Cannot access memory at address 0x" + (e.addr || 0).toString(16) }; throw e; }
    this.hist++;
    return { text: "$" + this.hist + " = " + value, value, type: typeName(r.type), history: this.hist, address: r.addr };
  }
  setVar(name, value) {
    const r = this.print(name + " = " + value);
    if (r.error) return r;
    this.hist--;
    return { ok: true, text: r.value, value: r.value };
  }
  whatis(expr) { const r = this.evalExpr(expr, false); return r.error ? r : { text: "type = " + typeName(r.type), type: typeName(r.type) }; }
  ptype(expr) {
    const r = this.evalExpr(expr, false);
    if (r.error) return r;
    let t = r.type;
    if (t.k === "struct") return { text: "type = " + (t.def.union ? "union " : "struct ") + (t.def.tag ? t.def.tag + " " : "") + "{\n" + t.def.fields.map(f => "    " + typeName(f.type, f.name) + ";\n").join("") + "}" };
    return { text: "type = " + typeName(t) };
  }
  examine(addrExpr, count, fmt, unit) {
    if (this.state !== "stopped" && this.state !== "dead") return { error: "No frame selected." };
    count = count || 1; fmt = fmt || "x";
    const r = this.evalExpr(addrExpr, false);
    if (r.error) return r;
    let addr;
    if (r.addr !== undefined) addr = r.type.k === "arr" ? r.addr : Number(this.proc.mem.load(r.addr, r.type.k === "ptr" ? 7 : tcode(r.type)));
    else addr = typeof r.value === "number" || typeof r.value === "bigint" ? r.value : 0;
    if (r.funcAddr !== undefined) addr = r.funcAddr;
    const M = this.proc.mem;
    const label = a => "0x" + a.toString(16) + this.fmt.symFor(a) + ":";
    const lines = [];
    try {
      if (fmt === "s") {
        let a = addr;
        for (let i = 0; i < count; i++) { const s = this.fmt.readStr(a, 200); lines.push(label(a) + "\t" + dbgStrBody(s.bytes) + (s.trunc ? "..." : "")); a += s.bytes.length + 1; }
        return { text: lines.join("\n"), lines, next: a };
      }
      if (fmt === "i") {
        let a = addr;
        for (let i = 0; i < count; i++) { lines.push(label(a) + "\tnop"); a += 4; }
        return { text: lines.join("\n"), lines };
      }
      let u = unit ? ({ b: 1, h: 2, w: 4, g: 8 }[unit] || unit) : (fmt === "c" ? 1 : fmt === "a" ? 8 : fmt === "f" ? 8 : 4);
      if (typeof u === "string") u = 4;
      const perLine = u === 1 ? 8 : u === 2 ? 8 : u === 4 ? 4 : 2;
      let a = addr;
      for (let i = 0; i < count; i += perLine) {
        const items = [];
        for (let j = i; j < Math.min(count, i + perLine); j++) {
          const ea = a + (j - i) * u;
          const raw = u === 8 ? M.r64u(ea) : u === 4 ? M.r32u(ea) : u === 2 ? M.r16u(ea) : M.r8u(ea);
          let text;
          const bits = BigInt(u * 8);
          const bu = BigInt.asUintN(Number(bits), big(raw));
          switch (fmt) {
            case "x": text = "0x" + bu.toString(16).padStart(u * 2, "0"); break;
            case "d": text = BigInt.asIntN(Number(bits), bu).toString(); break;
            case "u": text = bu.toString(); break;
            case "o": text = bu === 0n ? "0" : "0" + bu.toString(8); break;
            case "t": text = bu.toString(2).padStart(u * 8, "0"); break;
            case "c": text = Number(BigInt.asIntN(8, bu)) + " " + dbgCharLit(Number(bu & 255n)); break;
            case "a": text = "0x" + bu.toString(16) + this.fmt.symFor(norm(bu)); break;
            case "f": text = u === 8 ? dbgShortest(F64v(bu), false) : dbgShortest(F32v(bu), true); break;
            default: text = "0x" + bu.toString(16).padStart(u * 2, "0");
          }
          items.push(text);
        }
        lines.push(label(a + 0) + "\t" + items.join("\t"));
        a += perLine * u;
      }
      return { text: lines.join("\n"), lines, next: a };
    } catch (e) {
      if (e instanceof Fault) return { error: "Cannot access memory at address 0x" + (e.addr || 0).toString(16) };
      throw e;
    }
  }

  eventFor(ev) {
    const P = this.prog;
    const th = this.stopTh;
    const pc = this.stopPc;
    const loc = this.locOf(pc);
    const fr0 = this.frames()[0];
    const out = Object.assign({}, ev, loc, { srcText: this.srcText(loc.file, loc.line), pc: "0x" + P.RA[pc].toString(16) });
    if (ev.kind === "breakpoint") { out.args = fr0 ? this.frameArgs(fr0) : []; out.text = (ev.temp ? "Temporary breakpoint " : "Breakpoint ") + ev.id + ", " + loc.func + " (" + out.args.map(a => a.name + "=" + a.text).join(", ") + ") at " + loc.file + ":" + loc.line; }
    if (ev.kind === "step") { out.args = fr0 ? this.frameArgs(fr0) : []; out.newFrame = this.stepFn !== loc.func || !!ev.returned; out.text = out.newFrame ? loc.func + " (" + out.args.map(a => a.name + "=" + a.text).join(", ") + ") at " + loc.file + ":" + loc.line : String(loc.line) + "\t" + out.srcText; }
    if (ev.kind === "watchpoint") { out.text = "Hardware watchpoint " + ev.id + ": " + ev.expr + "\n\nOld value = " + ev.old + "\nNew value = " + ev.new; }
    if (ev.kind === "finish") {
      let rv = null;
      if (ev.retType && ev.retType.k !== "void" && ev.retVal !== null && ev.retVal !== undefined) {
        try { rv = ev.retType.k === "struct" ? this.fmt.at(ev.retType, ev.retVal, true, null, 0) : this.fmt.scalarText(ev.retType, ev.retVal, true, null); } catch (e) { rv = "<error>"; }
      }
      this.hist += rv !== null ? 1 : 0;
      out.returned = rv; out.returnedType = ev.retType ? typeName(ev.retType) : "void"; out.returnedValue = ev.retVal === undefined ? null : ev.retVal;
      out.args = fr0 ? this.frameArgs(fr0) : [];
      out.text = "Run till exit from " + this.finishFrom + "\n0x" + P.RA[pc].toString(16).padStart(16, "0") + " in " + loc.func + " (" + out.args.map(a => a.name + "=" + a.text).join(", ") + ") at " + loc.file + ":" + loc.line + "\n" + loc.line + "\t" + out.srcText + (rv !== null ? "\nValue returned is $" + this.hist + " = " + rv : "");
      delete out.retType; delete out.retVal;
    }
    if (ev.kind === "signal") {
      out.name = SIGNAMES[ev.sig] || "SIG" + ev.sig; out.desc = SIGDESC[ev.sig] || out.name;
      out.text = "Program received signal " + out.name + ", " + out.desc + ".";
    }
    return out;
  }
  ensureStarted() {
    if (this.state !== "new") return;
    const sim = this.sim;
    this.proc = sim.start();
    this.state = "running";
  }
  exitEv() {
    this.state = "exited";
    const r = this.sim.finalize();
    const ev = { kind: "exit", status: r.status, signal: r.signal, text: r.signal ? "Program terminated with signal " + r.signal + ", " + (SIGDESC[this.sim.initialProc.termSig] || r.signal) + "." : "[Inferior 1 (process " + this.sim.initialProc.pid + ") exited " + (r.status === 0 ? "normally" : "with code " + r.status.toString(8).padStart(2, "0")) + "]" };
    this.stopTh = null;
    return ev;
  }
  resume() {
    const sim = this.sim, D = this.dbg;
    D.event = null;
    const th0 = this.stopTh;
    if (th0 && th0.faultPending) {
      const f = th0.faultPending; th0.faultPending = null;
      sim.stopped = null;
      this.dbg.suppress = true;
      sim.raiseFault(th0, f);
      this.dbg.suppress = false;
    }
    this.frame0Adj = 0;
    if (th0 && th0.state !== "dead") th0.skipPc = th0.pc;
    this.sel = 0;
    this.state = "running";
    const ev = sim.loop();
    if (ev.kind === "dbg" && D.event) {
      this.state = "stopped";
      return this.eventFor(D.event);
    }
    if (D.sigEv) {
      const se = D.sigEv; D.sigEv = null;
      this.stopTh = se.th; this.stopPc = se.pc; this.state = "dead"; this.frame0Adj = -1;
      const r = this.exitEv();
      this.stopTh = se.th; this.state = "dead";
      this.exitEvent = r;
      return this.eventFor({ kind: "signal", sig: se.sig, fatal: true });
    }
    return this.exitEv();
  }
  guard() {
    if (this.state === "exited") return { error: "The program is not being run." };
    if (this.state === "dead") { this.state = "exited"; const e = this.exitEvent || { kind: "exit", status: 0, signal: null }; this.stopTh = null; return e; }
    return null;
  }
  run() {
    if (this.state !== "new") return { error: "The program is already being run." };
    this.ensureStarted();
    this.stopTh = null;
    this.dbg.mode = "run"; this.dbg.every = false;
    return this.resume();
  }
  start() {
    if (this.state !== "new") return { error: "The program is already being run." };
    const id = this.setBreak("main", { temp: true });
    if (id === null) return { error: this.lastError };
    return this.run();
  }
  cont() {
    if (this.state === "new") return { error: "The program is not being run." };
    const g = this.guard(); if (g) return g;
    this.dbg.mode = "run"; this.dbg.every = false;
    return this.resume();
  }
  stepCommon(mode) {
    if (this.state === "new") { const e = this.start(); return e; }
    const g = this.guard(); if (g) return g;
    const th = this.stopTh, D = this.dbg, P = this.prog;
    D.mode = mode; D.stepTh = th; D.startCsp = th.csp; D.startLine = P.LN[th.pc]; D.startFile = P.FI[th.pc]; D.every = true;
    const f = this.funcOfPc(th.pc); this.stepFn = f ? f.name : "";
    return this.resume();
  }
  step() { return this.stepCommon("step"); }
  next() { return this.stepCommon("next"); }
  until() { return this.stepCommon("until"); }
  stepi() { const g = this.guard(); if (g) return g; const D = this.dbg; D.mode = "step"; D.every = true; return this.stepCommon("step"); }
  finish() {
    if (this.state === "new") return { error: "The program is not being run." };
    const g = this.guard(); if (g) return g;
    const frs = this.frames();
    const fr = frs[this.sel];
    if (!fr || this.sel >= frs.length - 1) return { error: '"finish" not meaningful in the outermost frame.' };
    const th = this.stopTh, D = this.dbg;
    D.mode = "finish"; D.stepTh = th; D.finishCsp = fr.csp - 3; D.finishFn = fr.fi; D.every = true;
    this.finishFrom = this.frameText(fr).replace(/^#\d+\s+/, "#" + fr.level + "  ");
    return this.resume();
  }
  kill() {
    if (this.state === "new" || this.state === "exited") return { error: "The program is not being run." };
    this.sim.halted = true;
    this.sim.result = this.sim.result || { status: 137, signal: "SIGKILL", steps: this.sim.steps };
    this.state = "exited"; this.stopTh = null;
    this.sim.flushDecoders();
    return { kind: "exit", killed: true, status: 137, signal: "SIGKILL", text: "[Inferior 1 (process " + (this.sim.initialProc ? this.sim.initialProc.pid : 0) + ") killed]" };
  }
  info() { return { state: this.state, breakpoints: this.listBreaks() }; }
}

function hasCallNode(n) {
  if (!n || typeof n !== "object") return false;
  if (n.t === "call") return true;
  if (hasCallNode(n.e) || hasCallNode(n.l) || hasCallNode(n.r) || hasCallNode(n.a) || hasCallNode(n.b) || hasCallNode(n.c) || hasCallNode(n.p) || hasCallNode(n.i)) return true;
  if (n.args) for (const x of n.args) if (hasCallNode(x)) return true;
  return false;
}

function debugApi(program, env) {
  if (!program || !program.ops) throw new Error("CC.debug needs a compiled program");
  return new DebugSession(program, env);
}

function assembleProgram(program) {
  if (!program || !program.funcs) return "";
  const P = program;
  const out = ["\t.file\t\"" + (P.filename || "prog.c") + "\"", "\t.text"];
  const regOf = { 0: "%al", 1: "%al", 2: "%ax", 3: "%ax", 4: "%eax", 5: "%eax", 6: "%rax", 7: "%rax", 8: "%xmm0", 9: "%xmm0" };
  const sz = { 0: "b", 1: "b", 2: "w", 3: "w", 4: "l", 5: "l", 6: "q", 7: "q", 8: "ss", 9: "sd" };
  const names = OPN;
  const funcs = P.funcs.filter(f => !f.internal).slice().sort((a, b) => a.entry - b.entry);
  for (const fi of funcs) {
    out.push("\t.globl\t" + fi.name, "\t.type\t" + fi.name + ", @function", fi.name + ":", ".LFB" + fi.entry + ":", "\tpushq\t%rbp", "\tmovq\t%rsp, %rbp");
    if (fi.frameSize) out.push("\tsubq\t$" + fi.frameSize + ", %rsp");
    const argRegs = ["%edi", "%esi", "%edx", "%ecx", "%r8d", "%r9d"];
    fi.params.forEach((p, i) => { if (i < 6) out.push("\tmov" + (szof(p.type) === 8 ? "q" : "l") + "\t" + (szof(p.type) === 8 ? argRegs[i].replace(/^%e/, "%r").replace(/^%r(\d+)d$/, "%r$1") : argRegs[i]) + ", -" + p.off + "(%rbp)"); });
    let lastLine = -1;
    const labels = new Set();
    for (let pc = fi.bodyPc; pc < fi.end; pc++) {
      const n = names[P.ops[pc]];
      if (n && n[0] === "J" && P.A[pc] >= fi.entry && P.A[pc] < fi.end) labels.add(P.A[pc]);
    }
    for (let pc = fi.bodyPc; pc < fi.end; pc++) {
      const op = names[P.ops[pc]], a = P.A[pc], b = P.B[pc];
      if (P.LN[pc] !== lastLine && P.ST[pc] === 1) { out.push("\t# " + (P.files[P.FI[pc]] || "") + ":" + P.LN[pc]); lastLine = P.LN[pc]; }
      if (labels.has(pc)) out.push(".L" + pc + ":");
      let ins;
      switch (op) {
        case "PUSH": ins = "pushq\t$" + a; break;
        case "PUSHK": ins = "movabsq\t$" + b + ", %rax\n\tpushq\t%rax"; break;
        case "LADDR": ins = "leaq\t-" + a + "(%rbp), %rax\n\tpushq\t%rax"; break;
        case "GADDR": ins = "leaq\t0x" + a.toString(16) + "(%rip), %rax\n\tpushq\t%rax"; break;
        case "POP": ins = "addq\t$8, %rsp"; break;
        case "DUP": ins = "pushq\t(%rsp)"; break;
        case "CALL": { const t = funcs.find(f => f.entry === a); ins = "call\t" + (t ? t.name : "*0x" + a.toString(16)); break; }
        case "CALLB": ins = "call\t" + (b && b.fn ? b.fn + "@PLT" : "builtin"); break;
        case "CALLI": ins = "popq\t%rax\n\tcall\t*%rax"; break;
        case "RET": ins = "popq\t%rax\n\tleave\n\tret"; break;
        case "ENTER": continue;
        case "JMP": ins = "jmp\t.L" + a; break;
        case "JZ": ins = "popq\t%rax\n\ttestq\t%rax, %rax\n\tje\t.L" + a; break;
        case "JNZ": ins = "popq\t%rax\n\ttestq\t%rax, %rax\n\tjne\t.L" + a; break;
        default:
          if (/^LLD(\d+)/.test(op)) ins = "mov" + (op.includes("64") ? "q" : "l") + "\t-" + a + "(%rbp), %rax\n\tpushq\t%rax";
          else if (/^LD/.test(op)) ins = "popq\t%rax\n\tmov\t(%rax), %rax\n\tpushq\t%rax";
          else if (/^STN/.test(op)) ins = "popq\t%rdx\n\tpopq\t%rax\n\tmov\t%rdx, (%rax)";
          else if (/^ST/.test(op)) ins = "popq\t%rdx\n\tpopq\t%rax\n\tmov\t%rdx, (%rax)\n\tpushq\t%rdx";
          else if (/^ADD_/.test(op)) ins = "popq\t%rdx\n\tpopq\t%rax\n\taddq\t%rdx, %rax\n\tpushq\t%rax";
          else if (/^SUB_/.test(op)) ins = "popq\t%rdx\n\tpopq\t%rax\n\tsubq\t%rdx, %rax\n\tpushq\t%rax";
          else if (/^MUL_/.test(op)) ins = "popq\t%rdx\n\tpopq\t%rax\n\timulq\t%rdx, %rax\n\tpushq\t%rax";
          else if (/^(DIV|MOD)_/.test(op)) ins = "popq\t%rcx\n\tpopq\t%rax\n\tcqto\n\tidivq\t%rcx\n\tpushq\t" + (op[0] === "D" ? "%rax" : "%rdx");
          else if (/^J(N?)(LT|LE|GT|GE|EQ|NE)$/.test(op)) { const m = /^J(N?)(LT|LE|GT|GE|EQ|NE)$/.exec(op); const cc = { LT: "l", LE: "le", GT: "g", GE: "ge", EQ: "e", NE: "ne" }[m[2]]; const neg = { l: "ge", le: "g", g: "le", ge: "l", e: "ne", ne: "e" }; ins = "popq\t%rdx\n\tpopq\t%rax\n\tcmpq\t%rdx, %rax\n\tj" + (m[1] ? neg[cc] : cc) + "\t.L" + a; }
          else if (/^(LT|LE|GT|GE|EQ|NE)$/.test(op)) { const cc = { LT: "l", LE: "le", GT: "g", GE: "ge", EQ: "e", NE: "ne" }[op]; ins = "popq\t%rdx\n\tpopq\t%rax\n\tcmpq\t%rdx, %rax\n\tset" + cc + "\t%al\n\tmovzbl\t%al, %eax\n\tpushq\t%rax"; }
          else if (op === "LINC32") ins = "addl\t$" + b + ", -" + a + "(%rbp)";
          else ins = "# " + String(op).toLowerCase() + (a ? " " + a : "");
      }
      out.push("\t" + ins);
    }
    out.push("\t.size\t" + fi.name + ", .-" + fi.name);
  }
  out.push("\t.ident\t\"GCC: (simulated) 13.2.0\"", "\t.section\t.note.GNU-stack,\"\",@progbits");
  return out.join("\n") + "\n";
}



function compileApi(sources, opts) {
  try {
    return compileSources(sources, opts);
  } catch (e) {
    if (typeof process !== "undefined" && process.env && process.env.CC_DEBUG) throw e;
    return { ok: false, errors: ["internal compiler error: " + (e && e.message ? e.message : String(e))], warnings: [] };
  }
}

function preprocessApi(sources, opts) {
  try {
    return preprocessSources(sources, opts);
  } catch (e) {
    return { ok: false, text: "", errors: ["internal error: " + (e && e.message ? e.message : String(e))] };
  }
}

const CC = {
  version: VERSION,
  headers: STD_HEADERS.filter(h => !UNSUPPORTED_HEADERS[h]),
  functions: Object.keys(BUILTINS).filter(n => n[0] !== "_"),
  unsupported: [
    "goto and labels", "variadic user functions (va_list, stdarg.h)", "bit-fields", "complex numbers", "wide characters (wchar.h)", "setjmp/longjmp",
    "inline assembly", "variable length arrays", "sockets", "statement expressions", "_Generic", "thread-local storage", "directory access (dirent.h)", "regular expressions",
  ],
  lastRunStats: { heapAllocs: 0, heapFrees: 0, leakedBlocks: 0, leakedBytes: 0 },
  compile: compileApi,
  run: runProgram,
  preprocess: preprocessApi,
  assemble: assembleProgram,
  debug: debugApi,
};


g.CC = CC;
if (typeof module !== "undefined" && module.exports) module.exports = CC;
})(typeof window !== "undefined" ? window : globalThis);

