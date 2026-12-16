(function (g) {
  "use strict";

  const HOME = "/home/user";
  let clock = 1;
  const stamp = () => clock++;
  const SEED_DATE = "Jan 10 11:49";
  const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

  function nowShort() {
    const d = new Date();
    const p = n => String(n).padStart(2, "0");
    return `${MONTHS[d.getMonth()]} ${String(d.getDate()).padStart(2, " ")} ${p(d.getHours())}:${p(d.getMinutes())}`;
  }

  const dir = (o = {}) => Object.assign({ t: "d", c: {}, mode: 0o755, m: stamp(), d: nowShort() }, o);
  const file = (content, o = {}) => Object.assign({ t: "f", content, mode: 0o644, m: stamp(), d: nowShort() }, o);

  const WORDS = ("aardvark abacus abandon ability able about above absent absorb abstract accept access account achieve acid across act action " +
    "active actor add adjust admit adult advance after again age agree ahead air alarm album alert alive all allow almost alone along already " +
    "also always among amount an and angle animal answer any apple april area arm army around art ask at author avoid awake away " +
    "banana basket bread bridge cable camera cat dog eagle engine fish forest green garden house island jungle kitchen lemon mountain night " +
    "ocean paper pencil quokka quoll river sunset tower umbrella valley water xylophone yellow zebra").split(" ").sort();

  const EXTERNALS = ["ls", "cat", "echo", "grep", "wc", "cp", "mv", "rm", "mkdir", "touch", "find", "sort", "uniq", "head", "tail", "diff", "date",
    "which", "man", "gcc", "clang", "make", "basename", "printf", "chmod", "seq", "sleep", "env", "test", "true", "false", "whoami", "uname"];

  const C = {
    hello: {
      src: '#include <stdio.h>\n\nint main(void) {\n    printf("Hello, World!\\n");\n    return 0;\n}\n',
      run: "Hello, World!\n",
    },
    square: {
      src: '#include <stdio.h>\n#define SQUARE(x) x * x\n\nint main() {\n    int result = SQUARE(3 + 2);\n    printf("Result: %d\\n", result);\n    return 0;\n}\n',
      run: "Result: 11\n",
    },
    sizes: {
      src: '#include <stdio.h>\n\nint main(void) {\n    printf("The sizeof int datatype is %ld\\n", sizeof(int));\n    printf("The sizeof float datatype is %ld\\n", sizeof(float));\n    printf("The sizeof double datatype is %ld\\n", sizeof(double));\n    printf("The sizeof char datatype is %ld\\n", sizeof(char));\n    return 0;\n}\n',
      run: "The sizeof int datatype is 4\nThe sizeof float datatype is 4\nThe sizeof double datatype is 8\nThe sizeof char datatype is 1\n",
    },
    pointer: {
      src: '#include <stdio.h>\n\nint main(void) {\n    int x = 5;\n    int* pointer;\n    pointer = &x;\n    *pointer = 7;\n    printf("%p\\n", pointer);\n    printf("%d\\n", *pointer);\n    printf("%d\\n", x);\n    return 0;\n}\n',
      run: "0x7fff7a917b3c\n7\n7\n",
    },
    swap: {
      src: '#include <stdio.h>\n\nvoid swap(int *a, int *b) {\n    int temp;\n    temp = *a;\n    *a = *b;\n    *b = temp;\n}\n\nint main(void) {\n    int a = 2;\n    int b = 3;\n    swap(&a, &b);\n    printf("%d %d\\n", a, b);\n    return 0;\n}\n',
      run: "3 2\n",
    },
    ptrsize: {
      src: '#include <stdio.h>\n\nint main(void) {\n    const char * ptr = "hello";\n    const char array[] = "hello";\n    printf("%zu %zu\\n", sizeof(ptr), sizeof(array));\n    printf("%zu %zu\\n", sizeof(*ptr), sizeof(&array));\n    return 0;\n}\n',
      run: "8 6\n1 8\n",
    },
  };

  function buildFs() {
    const root = dir();
    const put = (path, node) => {
      const parts = path.split("/").filter(Boolean);
      let cur = root;
      parts.slice(0, -1).forEach(p => { cur = cur.c[p] || (cur.c[p] = dir()); });
      cur.c[parts[parts.length - 1]] = node;
    };
    const f = (path, content, o) => put(path, file(content, Object.assign({ d: SEED_DATE }, o)));
    ["bin", "boot", "dev", "etc", "lib", "proc", "tmp", "usr/bin", "usr/share/dict", "home/user/documents", "home/user/pictures", "home/user/scripts", "home/user/c"]
      .forEach(p => put(p, dir({ d: SEED_DATE })));
    EXTERNALS.forEach(n => f("usr/bin/" + n, "\u007fELF", { mode: 0o755 }));
    f("usr/share/dict/words", WORDS.join("\n") + "\n");
    ["null", "tty", "random", "sda", "sda1"].forEach(n => f("dev/" + n, "", { mode: 0o666 }));
    f("proc/cpuinfo", "processor\t: 0\nmodel name\t: Example CPU @ 2.60GHz\ncpu cores\t: 2\nflags\t\t: fpu vme sse sse2 avx\n");
    f("etc/hostname", "user\n");
    f("home/user/.bashrc", "# ~/.bashrc\nexport PATH=$PATH:~/scripts\n");
    f("home/user/.profile", "# ~/.profile\n");
    f("home/user/documents/a.txt", "apple\n");
    f("home/user/documents/b.txt", "banana\n");
    f("home/user/documents/c.txt", "cherry\n");
    f("home/user/documents/todo.txt", "finish tutorial\nread week 1 notes\nrevise pointers\n");
    f("home/user/pictures/DS1234.jpg", "JFIF-data");
    f("home/user/scripts/count_files.sh", '#!/bin/bash\ndir_name=$(basename "$1")\nfile_count=$(find "$1" -maxdepth 1 -type f | wc -l)\necho "$dir_name has $file_count files"\n');
    f("home/user/scripts/myscript.sh", '#!/bin/bash\nprintf "Enter a number : "\nread x\necho $x\n');
    f("home/user/scripts/number.txt", "45\n");
    f("home/user/scripts/test1.in", "456\n");
    f("home/user/scripts/test1.expected", "Enter a number : 456\n");
    Object.keys(C).forEach(n => f(`home/user/c/${n}.c`, C[n].src, { run: C[n].run }));
    f("home/user/c/Makefile",
      "CC=gcc\n\nall: hello square sizes\n\nhello: hello.c\n\t${CC} -o hello hello.c\n\nsquare: square.c\n\t${CC} -o square square.c\n\nsizes: sizes.c\n\t${CC} -o sizes sizes.c\n\nclean:\n\trm -f hello square sizes\n");
    return root;
  }

  function permString(node) {
    const m = node.mode;
    let s = node.t === "d" ? "d" : node.t === "p" ? "p" : "-";
    for (let i = 8; i >= 0; i--) s += (m >> i) & 1 ? "rwx"[(8 - i) % 3] : "-";
    return s;
  }

  function tokenize(src) {
    const toks = [];
    let i = 0;
    const n = src.length;
    const isStop = c => c === " " || c === "\t" || "|&;<>\n".includes(c);
    while (i < n) {
      const c = src[i];
      if (c === " " || c === "\t") { i++; continue; }
      if (c === "#") { while (i < n && src[i] !== "\n") i++; continue; }
      if (c === "\n") { toks.push({ op: "\n" }); i++; continue; }
      if (c === "|") { if (src[i + 1] === "|") { toks.push({ op: "||" }); i += 2; } else { toks.push({ op: "|" }); i++; } continue; }
      if (c === "&") { if (src[i + 1] === "&") { toks.push({ op: "&&" }); i += 2; } else i++; continue; }
      if (c === ";") { toks.push({ op: ";" }); i++; continue; }
      if (c === "<") { toks.push({ op: "<" }); i++; continue; }
      if (c === ">") { if (src[i + 1] === ">") { toks.push({ op: ">>" }); i += 2; } else { toks.push({ op: ">" }); i++; } continue; }
      const fdm = /^([12])>(>|&1|&2)?/.exec(src.slice(i, i + 4));
      if (fdm && (i === 0 || " \t\n;|&".includes(src[i - 1]))) {
        i += fdm[0].length;
        const kind = fdm[2];
        toks.push({ op: kind === "&1" ? "2>&1" : kind === "&2" ? "1>&2" : fdm[1] === "2" ? (kind === ">" ? "2>>" : "2>") : (kind === ">" ? ">>" : ">") });
        continue;
      }
      let w = "";
      while (i < n && !isStop(src[i])) {
        const d = src[i];
        if (d === "'") { const j = src.indexOf("'", i + 1); if (j < 0) throw new Error("unexpected EOF while looking for matching `''"); w += src.slice(i, j + 1); i = j + 1; continue; }
        if (d === '"') {
          let j = i + 1;
          while (j < n && src[j] !== '"') { if (src[j] === "\\") j++; j++; }
          if (j >= n) throw new Error("unexpected EOF while looking for matching `\"'");
          w += src.slice(i, j + 1); i = j + 1; continue;
        }
        if (d === "\\") { w += src.slice(i, i + 2); i += 2; continue; }
        if (d === "`") { const j = src.indexOf("`", i + 1); if (j < 0) throw new Error("unexpected EOF while looking for matching ``'"); w += src.slice(i, j + 1); i = j + 1; continue; }
        if (d === "$" && src[i + 1] === "(") {
          let depth = 0, j = i + 1;
          for (; j < n; j++) { if (src[j] === "(") depth++; else if (src[j] === ")") { depth--; if (depth === 0) break; } }
          w += src.slice(i, j + 1); i = j + 1; continue;
        }
        w += d; i++;
      }
      toks.push({ w });
    }
    return toks;
  }

  function parse(toks) {
    let p = 0;
    const peek = () => toks[p];
    const isW = (t, w) => t && t.w === w;
    const bad = t => new Error(`syntax error near unexpected token '${t ? (t.w !== undefined ? t.w : t.op === "\n" ? "newline" : t.op) : "newline"}'`);
    const skipSeps = () => { while (peek() && (peek().op === ";" || peek().op === "\n")) p++; };
    const skipNl = () => { while (peek() && peek().op === "\n") p++; };
    function parseList(stops) {
      const items = [];
      skipSeps();
      while (peek() && !(peek().w !== undefined && stops.includes(peek().w))) {
        items.push(parseAndOr());
        skipSeps();
      }
      return items;
    }
    function parseAndOr() {
      const first = parsePipeline();
      const rest = [];
      while (peek() && (peek().op === "&&" || peek().op === "||")) {
        const op = toks[p++].op;
        skipNl();
        rest.push({ op, pl: parsePipeline() });
      }
      return { first, rest };
    }
    function parsePipeline() {
      const cmds = [parseCommand()];
      while (peek() && peek().op === "|") { p++; skipNl(); cmds.push(parseCommand()); }
      return cmds;
    }
    function expectKw(w) { skipSeps(); if (!isW(peek(), w)) throw new Error(`syntax error: expected '${w}'`); p++; }
    function parseCommand() {
      const t = peek();
      if (!t) throw bad(t);
      if (t.w === "if") {
        p++;
        const cond = parseList(["then"]);
        expectKw("then");
        const then = parseList(["elif", "else", "fi"]);
        let els = null;
        const chain = [];
        while (isW(peek(), "elif")) {
          p++;
          const c2 = parseList(["then"]);
          expectKw("then");
          chain.push({ cond: c2, then: parseList(["elif", "else", "fi"]) });
        }
        if (isW(peek(), "else")) { p++; els = parseList(["fi"]); }
        expectKw("fi");
        for (let q = chain.length - 1; q >= 0; q--) els = [{ first: [{ k: "if", cond: chain[q].cond, then: chain[q].then, els }], rest: [] }];
        return { k: "if", cond, then, els };
      }
      if (t.w === "for") {
        p++;
        const name = toks[p++] && toks[p - 1].w;
        if (!isW(peek(), "in")) throw new Error("syntax error: expected 'in'");
        p++;
        const words = [];
        while (peek() && peek().w !== undefined) words.push(toks[p++].w);
        skipSeps();
        expectKw("do");
        const body = parseList(["done"]);
        expectKw("done");
        return { k: "for", name, words, body };
      }
      if (t.w === "while") {
        p++;
        const cond = parseList(["do"]);
        expectKw("do");
        const body = parseList(["done"]);
        expectKw("done");
        return { k: "while", cond, body };
      }
      const words = [], redirs = [];
      while (peek() && (peek().w !== undefined || ["<", ">", ">>", "2>", "2>>", "2>&1", "1>&2"].includes(peek().op))) {
        const tk = toks[p];
        if (tk.op) {
          p++;
          if (tk.op === "2>&1" || tk.op === "1>&2") { redirs.push({ op: tk.op, target: "" }); continue; }
          const target = toks[p++];
          if (!target || target.w === undefined) throw bad(target);
          redirs.push({ op: tk.op, target: target.w });
        } else { words.push(tk.w); p++; }
      }
      if (!words.length && !redirs.length) throw bad(peek());
      return { k: "simple", words, redirs };
    }
    const list = parseList([]);
    if (p < toks.length) throw bad(peek());
    return list;
  }

  const rx = s => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

  function calc(sh, expr) {
    const e = expr.replace(/[A-Za-z_]\w*/g, id => { const v = parseInt(sh.vars[id], 10); return isNaN(v) ? "0" : String(v); });
    if (!/^[\d\s+\-*/%()]*$/.test(e)) return "0";
    try { return String(Math.trunc(Function(`"use strict"; return (${e || 0})`)())); } catch { return "0"; }
  }

  function Shell(sink) {
    this.sink = sink;
    this.reset();
  }
  const P = Shell.prototype;

  P.reset = function () {
    this.root = buildFs();
    this.cwd = HOME;
    this.vars = { HOME, USER: "user", PATH: "/usr/local/bin:/usr/bin:/bin", SHELL: "/bin/bash" };
    this.exported = new Set(["HOME", "USER", "PATH", "SHELL"]);
    this.args = [];
    this.script = "bash";
    this.status = 0;
    this.history = [];
    this.bufs = [];
    this.inh = [];
    this.curLog = null;
    this.exiting = false;
  };

  P.norm = function (path) {
    let p = path;
    if (p === "~" || p.startsWith("~/")) p = this.vars.HOME + p.slice(1);
    if (!p.startsWith("/")) p = this.cwd + "/" + p;
    const out = [];
    p.split("/").forEach(s => { if (!s || s === ".") return; if (s === "..") out.pop(); else out.push(s); });
    return "/" + out.join("/");
  };
  P.get = function (path) {
    const abs = this.norm(path);
    if (abs === "/") return this.root;
    let cur = this.root;
    for (const s of abs.slice(1).split("/")) {
      if (!cur || cur.t !== "d") return null;
      cur = cur.c[s];
    }
    return cur || null;
  };
  P.parentOf = function (path) {
    const abs = this.norm(path);
    const i = abs.lastIndexOf("/");
    return { dir: this.get(abs.slice(0, i) || "/"), name: abs.slice(i + 1), abs };
  };
  P.write = function (path, node) {
    const { dir: d, name } = this.parentOf(path);
    if (!d || d.t !== "d") return false;
    node.m = stamp();
    d.c[name] = node;
    return true;
  };
  P.mkdirp = function (path) {
    const parts = this.norm(path).split("/").filter(Boolean);
    let cur = this.root;
    parts.forEach(s => {
      if (!cur.c[s]) cur.c[s] = dir();
      cur = cur.c[s];
    });
    return cur;
  };
  P.putFile = function (path, content, mode, overwrite) {
    const abs = this.norm(path);
    const ex = this.get(abs);
    if (ex && ex.t === "f") {
      if (!overwrite) return false;
      ex.content = content;
      ex.m = stamp();
      if (mode !== undefined) ex.mode = mode;
      return true;
    }
    this.mkdirp(abs.slice(0, abs.lastIndexOf("/")) || "/");
    return this.write(abs, file(content, mode === undefined ? {} : { mode }));
  };
  P.snapshot = function () {
    return JSON.stringify({
      v: 1,
      root: this.root,
      cwd: this.cwd,
      vars: this.vars,
      exported: [...this.exported],
      history: this.history.slice(-400),
      clock,
    });
  };
  P.restore = function (text) {
    try {
      const o = typeof text === "string" ? JSON.parse(text) : text;
      if (!o || o.v !== 1 || !o.root || o.root.t !== "d") return false;
      this.root = o.root;
      this.cwd = this.get(o.cwd) ? o.cwd : HOME;
      this.vars = Object.assign({ HOME, USER: "user", PATH: "/usr/local/bin:/usr/bin:/bin", SHELL: "/bin/bash" }, o.vars || {});
      this.exported = new Set(o.exported || ["HOME", "USER", "PATH", "SHELL"]);
      this.history = Array.isArray(o.history) ? o.history : [];
      if (o.clock > clock) clock = o.clock;
      this.migrate();
      return true;
    } catch { return false; }
  };
  P.migrate = function () {
    const seed = buildFs();
    const fill = (have, want) => {
      Object.keys(want.c).forEach(k => {
        if (!have.c[k]) have.c[k] = want.c[k];
        else if (have.c[k].t === "d" && want.c[k].t === "d") fill(have.c[k], want.c[k]);
      });
    };
    ["bin", "boot", "dev", "etc", "lib", "proc", "tmp", "usr"].forEach(top => {
      if (!this.root.c[top]) this.root.c[top] = seed.c[top];
      else fill(this.root.c[top], seed.c[top]);
    });
    if (!this.root.c.home) this.root.c.home = seed.c.home;
  };
  P.clone = function () {
    const c = new Shell(() => {});
    c.restore(this.snapshot());
    c.history = [];
    return c;
  };
  P.sandbox = function (line, opts) {
    const c = this.clone();
    const o = opts || {};
    if (o.cwd && c.get(o.cwd)) c.cwd = c.norm(o.cwd);
    let out = "", err = "";
    c.sink = (t, isErr) => { if (isErr) err += t; else out += t; };
    c.editorOff = true;
    const status = c.exec(line);
    return { out, err, status, sh: c };
  };
  P.display = function () {
    if (this.cwd === this.vars.HOME) return "~";
    if (this.cwd.startsWith(this.vars.HOME + "/")) return "~" + this.cwd.slice(this.vars.HOME.length);
    return this.cwd;
  };
  P.prompt = function () { return this.sub ? this.sub.prompt : `user:${this.display()}$ `; };
  P.snapshotRev = function () { return clock + ":" + this.history.length; };

  P.emit = function (text) {
    if (this.bufs.length) this.bufs[this.bufs.length - 1].push(text);
    else { this.sink(text, false); if (this.curLog) this.curLog.out += text; }
  };
  P.err = function (text) {
    const e = this.errTo;
    if (e && e.merge) { this.emit(text); return; }
    if (e && e.file) { e.text += text; return; }
    this.sink(text, true);
    if (this.curLog) this.curLog.out += text;
  };

  P.exec = function (line) {
    const log = { cmd: line, out: "", status: 0, cwd: this.cwd };
    this.curLog = log;
    this.exiting = false;
    const st = this.runString(line);
    this.status = st;
    log.status = st;
    this.history.push(log);
    this.curLog = null;
    return st;
  };

  P.runString = function (src) {
    let ast;
    try { ast = parse(tokenize(src)); } catch (e) { this.err(`bash: ${e.message}\n`); return (this.status = 2); }
    return this.runList(ast);
  };
  P.runList = function (items) {
    let st = this.status;
    for (const it of items) {
      st = this.runAndOr(it);
      this.status = st;
      if (this.exiting) break;
    }
    return st;
  };
  P.runAndOr = function (it) {
    let st = this.runPipeline(it.first);
    this.status = st;
    for (const r of it.rest) {
      if ((r.op === "&&" && st === 0) || (r.op === "||" && st !== 0)) { st = this.runPipeline(r.pl); this.status = st; }
    }
    return st;
  };
  P.runPipeline = function (cmds) {
    let input = null, st = 0;
    cmds.forEach((c, i) => {
      const last = i === cmds.length - 1;
      if (!last) this.bufs.push([]);
      st = this.runCommand(c, input);
      if (!last) input = { text: this.bufs.pop().join(""), pos: 0 };
    });
    return st;
  };

  P.runCommand = function (c, stdin) {
    if (c.k === "if") {
      if (this.runList(c.cond) === 0) return this.runList(c.then);
      return c.els ? this.runList(c.els) : 0;
    }
    if (c.k === "for") {
      let st = 0;
      const items = [].concat(...c.words.map(w => this.expand(w)));
      for (const v of items) { this.vars[c.name] = v; st = this.runList(c.body); if (this.exiting) break; }
      return st;
    }
    if (c.k === "while") {
      let st = 0, guard = 0;
      while (this.runList(c.cond) === 0) {
        st = this.runList(c.body);
        if (this.exiting) break;
        if (++guard > 500) { this.err("bash: loop stopped after 500 iterations\n"); break; }
      }
      return st;
    }
    return this.runSimple(c, stdin);
  };

  P.runSimple = function (c, stdin) {
    const words = c.words.slice();
    const assigns = [];
    while (words.length && /^[A-Za-z_][A-Za-z0-9_]*=/.test(words[0])) assigns.push(words.shift());
    assigns.forEach(a => {
      const i = a.indexOf("=");
      this.vars[a.slice(0, i)] = this.expandStr(a.slice(i + 1));
    });
    if (!words.length) return 0;
    const args = [].concat(...words.map(w => this.expand(w)));
    if (!args.length) return 0;

    let input = stdin;
    let outFile = null;
    let errFile = null;
    let errToOut = false;
    for (const r of c.redirs) {
      const target = this.expandStr(r.target);
      if (r.op === "2>&1") { errToOut = true; continue; }
      if (r.op === "1>&2") continue;
      if (r.op === "2>" || r.op === "2>>") { errFile = { path: target, append: r.op === "2>>" }; continue; }
      if (r.op === "<") {
        const n = this.get(target);
        if (!n || n.t !== "f") { this.err(`bash: ${target}: No such file or directory\n`); return 1; }
        input = { text: n.content, pos: 0 };
      } else outFile = { path: target, append: r.op === ">>" };
    }
    if (outFile) this.bufs.push([]);
    const errStack = this.errTo;
    if (errFile) this.errTo = { file: errFile, text: "" };
    else if (errToOut) this.errTo = { merge: true };
    let st;
    try { st = this.dispatch(args, input); } finally {
      if (errFile) {
        const text = this.errTo.text;
        this.errTo = errStack;
        if (errFile.path !== "/dev/null") {
          const ex = this.get(errFile.path);
          if (ex && ex.t === "f") { ex.content = errFile.append ? ex.content + text : text; ex.m = stamp(); }
          else if (!ex) this.write(errFile.path, file(text));
        }
      } else if (errToOut) this.errTo = errStack;
      if (outFile) {
        const text = this.bufs.pop().join("");
        if (outFile.path !== "/dev/null") {
          const ex = this.get(outFile.path);
          if (ex && ex.t === "d") { this.err(`bash: ${outFile.path}: Is a directory\n`); st = 1; }
          else if (ex && outFile.append) { ex.content += text; ex.m = stamp(); }
          else if (ex) { ex.content = text; ex.m = stamp(); }
          else if (!this.write(outFile.path, file(text))) { this.err(`bash: ${outFile.path}: No such file or directory\n`); st = 1; }
        }
      }
    }
    return st;
  };

  P.dispatch = function (args, input) {
    const name = args[0];
    const rest = args.slice(1);
    if (name.includes("/")) return this.runFile(name, rest, input);
    const fn = CMDS[name];
    this._cmdName = name;
    if (fn) return fn(this, rest, input || this.inh[this.inh.length - 1] || null) || 0;
    this.err(`${name}: command not found\n`);
    return 127;
  };

  P.readSources = function (paths) {
    const out = [];
    for (const p of paths) {
      const n = this.get(p);
      if (!n || n.t !== "f") return { error: `${p}: No such file or directory` };
      if (n.obj) out.push(...n.obj);
      else out.push({ name: this.norm(p).split("/").pop(), src: n.content });
    }
    return { sources: out };
  };
  P.compileFiles = function (paths, opts) {
    const o = opts || {};
    if (typeof CC === "undefined") return { ok: false, errors: ["gcc: the C compiler is not loaded"], warnings: [] };
    const r = this.readSources(paths);
    if (r.error) return { ok: false, errors: [`gcc: error: ${r.error}`], warnings: [] };
    const res = CC.compile(r.sources.length === 1 ? r.sources[0].src : r.sources, {
      filename: r.sources[0] ? r.sources[0].name : "a.c",
      flags: o.flags || [],
      readFile: p => {
        const base = this.norm(p);
        const n = this.get(base) || this.get(this.cwd + "/" + p) || (paths[0] && this.get(this.norm(paths[0]).replace(/[^/]*$/, "") + p));
        return n && n.t === "f" ? n.content : null;
      },
    });
    res.sources = r.sources;
    return res;
  };
  P.ccEnv = function (o) {
    const sh = this;
    return {
      argv: o.argv || ["./a.out"],
      stdin: o.stdin === undefined ? null : o.stdin,
      stdoutIsTty: o.tty === undefined ? true : o.tty,
      schedule: o.schedule || "parent-first",
      threadSchedule: o.threadSchedule || "cooperative",
      seed: o.seed || 1,
      maxSteps: o.maxSteps || 3000000,
      cwd: sh.cwd,
      vars: Object.assign({}, sh.vars),
      write: (fd, t) => { if (fd === 2) o.onErr(t); else o.onOut(t); },
      readFile: p => { const n = sh.get(p); return n && n.t === "f" ? n.content : null; },
      writeFile: (p, t, append) => {
        const n = sh.get(p);
        if (n && n.t === "d") return false;
        if (n) { n.content = append ? n.content + t : t; n.m = stamp(); return true; }
        return sh.write(p, file(t));
      },
      exists: p => !!sh.get(p),
      exec: (argv, io) => sh.execForCC(argv, io),
      fifos: sh.fifos || (sh.fifos = {}),
    };
  };
  P.execForCC = function (argv, io) {
    const name = argv[0];
    if (!CMDS[name] && !(name.includes("/") && this.get(name))) return null;
    this.bufs.push([]);
    const saveErr = this.err;
    let errText = "";
    this.err = t => { errText += t; };
    let st;
    try { st = this.dispatch(argv, io && io.stdin != null ? { text: io.stdin, pos: 0 } : null); } finally {
      this.err = saveErr;
    }
    const text = this.bufs.pop().join("");
    if (io && io.write) { if (text) io.write(1, text); if (errText) io.write(2, errText); }
    return st;
  };
  P.runProgram = function (prog, args, input, o) {
    const out = [], err = [];
    const emitOut = t => { out.push(t); if (o.live) this.emit(t); };
    const emitErr = t => { err.push(t); if (o.live) this.err(t); };
    const key = JSON.stringify(prog.sources) + JSON.stringify(prog.flags || []);
    let program = this.progCache && this.progCache.key === key ? this.progCache.program : null;
    if (!program) {
      const c = CC.compile(prog.sources.length === 1 ? prog.sources[0].src : prog.sources, {
        filename: prog.sources[0].name,
        flags: prog.flags || [],
        readFile: p => { const n = this.get(p) || this.get(this.cwd + "/" + p); return n && n.t === "f" ? n.content : null; },
      });
      if (!c.ok) return { out: "", err: c.errors.join("\n") + "\n", status: 1, signal: null, compile: c };
      program = c.program;
      this.progCache = { key, program };
    }
    const env = this.ccEnv(Object.assign({}, o, { argv: args, stdin: input ? input.text.slice(input.pos) : o.stdin, onOut: emitOut, onErr: emitErr, tty: o.tty === undefined ? this.bufs.length === 0 : o.tty }));
    const r = CC.run(program, env);
    if (input) input.pos = input.text.length;
    return { out: out.join(""), err: err.join(""), status: r.status, signal: r.signal || null, steps: r.steps, compile: { ok: true }, stats: CC.lastRunStats };
  };
  P.runSource = function (paths, opts) {
    const o = opts || {};
    if (typeof CC === "undefined") return { out: "", err: "no compiler", status: 1, signal: null, compile: { ok: false, errors: ["no compiler"] } };
    const r = this.readSources(paths);
    if (r.error) return { out: "", err: r.error, status: 1, signal: null, compile: { ok: false, errors: [r.error] } };
    const flags = (o.flags || []).concat(["-lm", "-lpthread"]);
    const c = this.clone();
    const res = c.runProgram({ sources: r.sources, flags }, (o.args && o.args.length && /^\.?\.?\//.test(o.args[0]) ? o.args : ["./a.out"].concat(o.args || [])), o.stdin === undefined ? null : { text: o.stdin, pos: 0 }, Object.assign({}, o, { live: false }));
    return res;
  };

  P.runFile = function (path, args, input) {
    const n = this.get(path);
    if (!n) { this.err(`bash: ${path}: No such file or directory\n`); return 127; }
    if (n.t === "d") { this.err(`bash: ${path}: Is a directory\n`); return 126; }
    if (!(n.mode & 0o111)) { this.err(`bash: ${path}: Permission denied\n`); return 126; }
    if (n.binary) {
      if (n.prog && typeof CC !== "undefined") {
        const r = this.runProgram(n.prog, [path].concat(args), input, { live: true });
        return r.status;
      }
      this.emit(n.out != null ? n.out : "(the simulator can only run the example programs in ~/c)\n");
      return 0;
    }
    if (/^#!\s*\/\S*python/.test(n.content) && this.runPython) return this.runPython(n.content, args, input || { text: "", pos: 0 });
    const saved = { args: this.args, script: this.script };
    this.args = args;
    this.script = path;
    this.inh.push(input || { text: "", pos: 0 });
    const st = this.runString(n.content);
    this.inh.pop();
    this.args = saved.args;
    this.script = saved.script;
    this.exiting = false;
    return st;
  };

  P.capture = function (src) {
    this.bufs.push([]);
    const keep = this.status;
    this.runString(src);
    const out = this.bufs.pop().join("");
    this.status = keep;
    return out.replace(/\n+$/, "");
  };

  P.expandDollar = function (raw, i) {
    const n = raw.length;
    if (raw[i] === "`") {
      const j = raw.indexOf("`", i + 1);
      return { text: this.capture(raw.slice(i + 1, j)), next: j + 1 };
    }
    const c = raw[i + 1];
    if (c === "(") {
      let depth = 0, j = i + 1;
      for (; j < n; j++) { if (raw[j] === "(") depth++; else if (raw[j] === ")") { depth--; if (depth === 0) break; } }
      const inner = raw.slice(i + 2, j);
      if (inner.startsWith("(") && inner.endsWith(")")) return { text: calc(this, inner.slice(1, -1)), next: j + 1 };
      return { text: this.capture(inner), next: j + 1 };
    }
    if (c === "{") {
      const j = raw.indexOf("}", i);
      return { text: this.vars[raw.slice(i + 2, j)] || "", next: j + 1 };
    }
    if (c === "?") return { text: String(this.status), next: i + 2 };
    if (c === "#") return { text: String(this.args.length), next: i + 2 };
    if (c === "@" || c === "*") return { text: this.args.join(" "), next: i + 2 };
    if (c === "0") return { text: this.script, next: i + 2 };
    if (c >= "1" && c <= "9") return { text: this.args[+c - 1] || "", next: i + 2 };
    const m = raw.slice(i + 1).match(/^[A-Za-z_][A-Za-z0-9_]*/);
    if (m) return { text: this.vars[m[0]] || "", next: i + 1 + m[0].length };
    return { text: "$", next: i + 1 };
  };

  P.fields = function (raw, split) {
    const fields = [];
    let cur = null;
    const start = () => { if (!cur) cur = { chars: [], quoted: false }; };
    const end = () => { if (cur) { fields.push(cur); cur = null; } };
    const push = (str, quoted) => { start(); for (const ch of str) cur.chars.push({ ch, quoted }); if (quoted) cur.quoted = true; };
    const pushSplit = str => {
      if (!split) { push(str, false); return; }
      str.split(/(\s+)/).forEach(part => { if (!part) return; if (/^\s+$/.test(part)) end(); else push(part, false); });
    };
    const n = raw.length;
    let i = 0;
    while (i < n) {
      const c = raw[i];
      if (c === "'") { const j = raw.indexOf("'", i + 1); push(raw.slice(i + 1, j), true); i = j + 1; continue; }
      if (c === '"') {
        let j = i + 1, buf = "";
        while (j < n && raw[j] !== '"') {
          if (raw[j] === "\\" && '"$`\\'.includes(raw[j + 1])) { buf += raw[j + 1]; j += 2; continue; }
          if (raw[j] === "$" || raw[j] === "`") { const r = this.expandDollar(raw, j); buf += r.text; j = r.next; continue; }
          buf += raw[j]; j++;
        }
        push(buf, true); i = j + 1; continue;
      }
      if (c === "\\") { push(raw[i + 1] || "", true); i += 2; continue; }
      if (c === "$" || c === "`") { const r = this.expandDollar(raw, i); pushSplit(r.text); i = r.next; continue; }
      if (c === "~" && i === 0 && (n === 1 || raw[1] === "/")) { push(this.vars.HOME, true); i++; continue; }
      push(c, false); i++;
    }
    end();
    return fields;
  };

  P.expandStr = function (raw) {
    return this.fields(raw, false).map(f => f.chars.map(c => c.ch).join("")).join("");
  };

  P.expand = function (raw) {
    const out = [];
    this.fields(raw, true).forEach(f => {
      const s = f.chars.map(c => c.ch).join("");
      const hasGlob = f.chars.some(c => !c.quoted && (c.ch === "*" || c.ch === "?"));
      if (!s && !f.quoted) return;
      if (!hasGlob) { out.push(s); return; }
      const slash = s.lastIndexOf("/");
      const dirPart = s.slice(0, slash + 1);
      const baseChars = f.chars.slice(slash + 1);
      const re = new RegExp("^" + baseChars.map(c => (!c.quoted && c.ch === "*") ? ".*" : (!c.quoted && c.ch === "?") ? "." : rx(c.ch)).join("") + "$");
      const d = this.get(dirPart || ".");
      let hits = [];
      if (d && d.t === "d") {
        const dotted = baseChars.length && baseChars[0].ch === ".";
        hits = Object.keys(d.c).filter(nm => re.test(nm) && (dotted || !nm.startsWith("."))).sort().map(nm => dirPart + nm);
      }
      if (hits.length) out.push(...hits); else out.push(s);
    });
    return out;
  };

  P.complete = function (line) {
    const m = line.match(/^([\s\S]*?)(\S*)$/);
    const head = m[1], word = m[2];
    const cands = [];
    if (!head.trim() && !word.includes("/")) Object.keys(CMDS).filter(c => c.startsWith(word)).forEach(c => cands.push(c));
    const slash = word.lastIndexOf("/");
    const dirPart = word.slice(0, slash + 1);
    const base = word.slice(slash + 1);
    const d = this.get(dirPart || ".");
    if (d && d.t === "d") {
      Object.keys(d.c).filter(nm => nm.startsWith(base) && (base.startsWith(".") || !nm.startsWith("."))).sort()
        .forEach(nm => cands.push(dirPart + nm + (d.c[nm].t === "d" ? "/" : "")));
    }
    return { head, word, cands: Array.from(new Set(cands)) };
  };

  function flagsOf(args) {
    const flags = {}, rest = [];
    let stop = false;
    args.forEach(a => {
      if (!stop && a === "--") { stop = true; return; }
      if (!stop && /^-[A-Za-z]+$/.test(a) && a.length > 1) [...a.slice(1)].forEach(f => { flags[f] = true; });
      else rest.push(a);
    });
    return { flags, rest };
  }

  function readAll(sh, files, input, cmdName) {
    if (!files.length) return input ? [{ name: null, text: input.text.slice(input.pos) }] : [];
    const out = [];
    for (const f of files) {
      if (f === "-" && input) { out.push({ name: "-", text: input.text.slice(input.pos) }); continue; }
      const n = sh.get(f);
      if (!n) { sh.err(`${cmdName}: ${f}: No such file or directory\n`); out.push({ name: f, missing: true }); continue; }
      if (n.t === "d") { sh.err(`${cmdName}: ${f}: Is a directory\n`); out.push({ name: f, missing: true }); continue; }
      out.push({ name: f, text: n.content });
    }
    return out;
  }

  function fmtPrintf(fmt, args) {
    let ai = 0;
    const esc = s => s.replace(/\\(n|t|\\|"|e)/g, (_, c) => ({ n: "\n", t: "\t", "\\": "\\", '"': '"', e: "\u001b" }[c]));
    const body = esc(fmt);
    return body.replace(/%(-?)(\d*)(?:\.(\d+))?([sdfc%])/g, (all, left, width, prec, conv) => {
      if (conv === "%") return "%";
      let v = args[ai++];
      if (v === undefined) v = conv === "s" || conv === "c" ? "" : "0";
      let s;
      if (conv === "d") s = String(parseInt(v, 10) || 0);
      else if (conv === "f") s = (parseFloat(v) || 0).toFixed(prec === undefined ? 6 : +prec);
      else if (conv === "c") s = String(v).slice(0, 1);
      else s = prec !== undefined ? String(v).slice(0, +prec) : String(v);
      const w = +width || 0;
      return left ? s.padEnd(w) : s.padStart(w);
    });
  }

  function testExpr(sh, a) {
    const args = a.slice();
    if (args[args.length - 1] === "]") args.pop();
    const num = x => parseInt(x, 10);
    if (args.length === 0) return 1;
    if (args.length === 1) return args[0] !== "" ? 0 : 1;
    if (args.length === 2) {
      const [op, v] = args;
      if (op === "-z") return v === "" ? 0 : 1;
      if (op === "-n") return v !== "" ? 0 : 1;
      if (op === "-f") { const n = sh.get(v); return n && n.t === "f" ? 0 : 1; }
      if (op === "-d") { const n = sh.get(v); return n && n.t === "d" ? 0 : 1; }
      if (op === "-e") return sh.get(v) ? 0 : 1;
      if (op === "!") return v !== "" ? 1 : 0;
    }
    if (args.length === 3) {
      const [l, op, r] = args;
      switch (op) {
        case "=": case "==": return l === r ? 0 : 1;
        case "!=": return l !== r ? 0 : 1;
        case "-eq": return num(l) === num(r) ? 0 : 1;
        case "-ne": return num(l) !== num(r) ? 0 : 1;
        case "-lt": return num(l) < num(r) ? 0 : 1;
        case "-le": return num(l) <= num(r) ? 0 : 1;
        case "-gt": return num(l) > num(r) ? 0 : 1;
        case "-ge": return num(l) >= num(r) ? 0 : 1;
      }
    }
    sh.err("bash: test: unsupported expression\n");
    return 2;
  }

  function copyNode(n) {
    if (n.t === "f") return Object.assign({}, n, { m: stamp(), d: nowShort() });
    const c = Object.assign({}, n, { c: {}, m: stamp(), d: nowShort() });
    Object.keys(n.c).forEach(k => { c.c[k] = copyNode(n.c[k]); });
    return c;
  }

  function removeNode(sh, path, flags) {
    const { dir: d, name, abs } = sh.parentOf(path);
    const n = sh.get(path);
    if (!n) { if (!flags.f) { sh.err(`rm: cannot remove '${path}': No such file or directory\n`); return 1; } return 0; }
    if (n.t === "d" && !flags.r && !flags.R) { sh.err(`rm: cannot remove '${path}': Is a directory\n`); return 1; }
    if (abs === "/" || abs === sh.vars.HOME) { sh.err(`rm: refusing to remove '${path}': this is your sandbox's home\n`); return 1; }
    delete d.c[name];
    return 0;
  }

  const USAGE = {
    ls: "Usage: ls [OPTION]... [FILE]...\nList information about the FILEs (the current directory by default).\n  -a   do not ignore entries starting with .\n  -l   use a long listing format",
  };

  const MAN = {
    ls: "LS(1)\n\nNAME\n       ls - list directory contents\n\nSYNOPSIS\n       ls [OPTION]... [FILE]...\n\nOPTIONS\n       -a     do not ignore entries starting with .\n       -l     use a long listing format (permissions, owner, size, date)\n",
    man: "MAN(1)\n\nNAME\n       man - an interface to the system reference manuals\n\nDESCRIPTION\n       man is the system's manual pager. Try: man ls\n",
    grep: "GREP(1)\n\nNAME\n       grep - print lines that match patterns\n\nSYNOPSIS\n       grep [OPTION]... PATTERN [FILE]...\n\nOPTIONS\n       -i  ignore case   -v  invert   -c  count   -n  line numbers\n",
    chmod: "CHMOD(1)\n\nNAME\n       chmod - change file mode bits\n\nSYNOPSIS\n       chmod MODE FILE...\n\nEXAMPLES\n       chmod u+x myscript.sh    make a file executable for its owner\n",
    cp: "CP(1)\n\nNAME\n       cp - copy files and directories\n\nSYNOPSIS\n       cp [OPTION]... SOURCE... DEST\n       -r   copy directories recursively\n",
  };

  const CMDS = {};

  CMDS.pwd = sh => { sh.emit(sh.cwd + "\n"); };
  CMDS.echo = (sh, a) => {
    let nl = true, esc = false;
    while (a.length && /^-[neE]+$/.test(a[0])) { const f = a.shift(); if (f.includes("n")) nl = false; if (f.includes("e")) esc = true; }
    let s = a.join(" ");
    if (esc) s = s.replace(/\\n/g, "\n").replace(/\\t/g, "\t");
    sh.emit(s + (nl ? "\n" : ""));
  };
  CMDS.printf = (sh, a) => { if (!a.length) return 1; sh.emit(fmtPrintf(a[0], a.slice(1))); };
  CMDS.date = sh => {
    const d = new Date();
    const wd = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][d.getDay()];
    const p = n => String(n).padStart(2, "0");
    const h = d.getHours() % 12 || 12;
    sh.emit(`${wd} ${p(d.getDate())} ${MONTHS[d.getMonth()]} ${d.getFullYear()} ${p(h)}:${p(d.getMinutes())}:${p(d.getSeconds())} ${d.getHours() >= 12 ? "PM" : "AM"} UTC\n`);
  };
  CMDS.whoami = sh => { sh.emit(sh.vars.USER + "\n"); };
  CMDS.uname = sh => { sh.emit("Linux\n"); };
  CMDS.clear = sh => { sh.sink("\u0000CLEAR", false); };
  CMDS.true = () => 0;
  CMDS.false = () => 1;
  CMDS.sleep = () => 0;
  CMDS.exit = (sh, a) => { sh.exiting = true; return a[0] ? parseInt(a[0], 10) : sh.status; };
  CMDS.history = sh => { sh.history.forEach((h, i) => sh.emit(`${String(i + 1).padStart(4)}  ${h.cmd}\n`)); };
  CMDS.env = CMDS.printenv = sh => { sh.exported.forEach(k => sh.emit(`${k}=${sh.vars[k]}\n`)); };
  CMDS.export = (sh, a) => { a.forEach(x => { const i = x.indexOf("="); if (i > 0) { sh.vars[x.slice(0, i)] = x.slice(i + 1); sh.exported.add(x.slice(0, i)); } else sh.exported.add(x); }); };
  CMDS.let = (sh, a) => { a.forEach(x => { const i = x.indexOf("="); if (i > 0) sh.vars[x.slice(0, i)] = calc(sh, x.slice(i + 1)); }); };
  CMDS.test = (sh, a) => testExpr(sh, a);
  CMDS["["] = (sh, a) => testExpr(sh, a);
  CMDS.read = (sh, a, input) => {
    let prompt = "";
    if (a[0] === "-p") { prompt = a[1]; a = a.slice(2); }
    if (prompt) sh.emit(prompt);
    if (!input || input.pos >= input.text.length) return 1;
    let j = input.text.indexOf("\n", input.pos);
    if (j < 0) j = input.text.length;
    const line = input.text.slice(input.pos, j);
    input.pos = j + 1;
    sh.vars[a[0] || "REPLY"] = line;
    return 0;
  };
  CMDS.sudo = sh => { sh.err("user is not in the sudoers file. This sandbox has no root.\n"); return 1; };
  CMDS.nano = CMDS.vim = CMDS.vi = sh => { sh.err("(editors aren't simulated here: make files with echo, printf and > instead)\n"); return 1; };
  CMDS["xdg-open"] = CMDS.nano;
  CMDS.git = sh => { sh.err("(git isn't simulated in this environment)\n"); return 1; };

  CMDS.which = (sh, a) => {
    let st = 0;
    a.forEach(n => { if (EXTERNALS.includes(n)) sh.emit(`/usr/bin/${n}\n`); else st = 1; });
    return st;
  };

  CMDS.man = (sh, a) => {
    if (!a.length) { sh.err("What manual page do you want?\n"); return 1; }
    if (MAN[a[0]]) { sh.emit(MAN[a[0]]); return 0; }
    sh.err(`No manual entry for ${a[0]}\n`);
    return 16;
  };

  CMDS.cd = (sh, a) => {
    const target = a[0] || sh.vars.HOME;
    const n = sh.get(target);
    if (!n) { sh.err(`bash: cd: ${target}: No such file or directory\n`); return 1; }
    if (n.t !== "d") { sh.err(`bash: cd: ${target}: Not a directory\n`); return 1; }
    sh.cwd = sh.norm(target);
  };

  CMDS.ls = (sh, a) => {
    if (a.includes("--help")) { sh.emit(USAGE.ls + "\n"); return 0; }
    const { flags, rest } = flagsOf(a);
    const paths = rest.length ? rest : ["."];
    let st = 0;
    const fileArgs = [], dirArgs = [];
    paths.forEach(p => {
      const n = sh.get(p);
      if (!n) { sh.err(`ls: cannot access '${p}': No such file or directory\n`); st = 2; return; }
      (n.t === "d" ? dirArgs : fileArgs).push({ p, n });
    });
    const show = entries => {
      if (flags.l) {
        entries.forEach(e => {
          const size = e.n.t === "d" ? 4096 : e.n.content.length;
          sh.emit(`${permString(e.n)} 1 user user ${String(size).padStart(5)} ${e.n.d || SEED_DATE} ${e.name}\n`);
        });
      } else if (entries.length) sh.emit(entries.map(e => e.name).join(sh.bufs.length || sh.inh.length ? "\n" : "  ") + "\n");
    };
    if (fileArgs.length) show(fileArgs.map(x => ({ name: x.p, n: x.n })));
    dirArgs.forEach((x, idx) => {
      if (paths.length > 1) sh.emit((idx || fileArgs.length ? "\n" : "") + x.p + ":\n");
      let names = Object.keys(x.n.c).sort();
      if (!flags.a) names = names.filter(nm => !nm.startsWith("."));
      const entries = names.map(nm => ({ name: nm, n: x.n.c[nm] }));
      if (flags.a) { entries.unshift({ name: "..", n: x.n }); entries.unshift({ name: ".", n: x.n }); }
      if (flags.l) sh.emit(`total ${entries.length * 4}\n`);
      show(entries);
    });
    return st;
  };

  CMDS.cat = (sh, a, input) => {
    let st = 0;
    if (!a.length && !input) { sh.err("(cat is waiting for input: give it a file, or pipe something in)\n"); return 1; }
    readAll(sh, a, input, "cat").forEach(r => { if (r.missing) st = 1; else sh.emit(r.text); });
    return st;
  };

  CMDS.mkdir = (sh, a) => {
    const { flags, rest } = flagsOf(a);
    let st = 0;
    rest.forEach(p => {
      if (sh.get(p)) { if (!flags.p) { sh.err(`mkdir: cannot create directory '${p}': File exists\n`); st = 1; } return; }
      if (flags.p) {
        const parts = sh.norm(p).split("/").filter(Boolean);
        let cur = sh.root;
        parts.forEach(s => { if (!cur.c[s]) cur.c[s] = dir(); cur = cur.c[s]; });
        return;
      }
      if (!sh.write(p, dir())) { sh.err(`mkdir: cannot create directory '${p}': No such file or directory\n`); st = 1; }
    });
    return st;
  };

  CMDS.touch = (sh, a) => {
    let st = 0;
    a.forEach(p => {
      const n = sh.get(p);
      if (n) { n.m = stamp(); n.d = nowShort(); return; }
      if (!sh.write(p, file(""))) { sh.err(`touch: cannot touch '${p}': No such file or directory\n`); st = 1; }
    });
    return st;
  };

  CMDS.rm = (sh, a) => {
    const { flags, rest } = flagsOf(a);
    if (!rest.length) { sh.err("rm: missing operand\n"); return 1; }
    let st = 0;
    rest.forEach(p => { if (removeNode(sh, p, flags)) st = 1; });
    return st;
  };

  function copyOrMove(sh, a, move) {
    const { flags, rest } = flagsOf(a);
    const name = move ? "mv" : "cp";
    if (rest.length < 2) { sh.err(`${name}: missing destination file operand\n`); return 1; }
    const dest = rest[rest.length - 1];
    const srcs = rest.slice(0, -1);
    const dn = sh.get(dest);
    if (srcs.length > 1 && !(dn && dn.t === "d")) { sh.err(`${name}: target '${dest}' is not a directory\n`); return 1; }
    let st = 0;
    srcs.forEach(s => {
      const n = sh.get(s);
      if (!n) { sh.err(`${name}: cannot stat '${s}': No such file or directory\n`); st = 1; return; }
      if (n.t === "d" && !move && !flags.r && !flags.R) { sh.err(`cp: -r not specified; omitting directory '${s}'\n`); st = 1; return; }
      const base = sh.norm(s).split("/").pop();
      const target = dn && dn.t === "d" ? sh.norm(dest) + "/" + base : dest;
      if (move) {
        const { dir: sd, name: sn } = sh.parentOf(s);
        if (sh.norm(target) === sh.norm(s)) return;
        if (!sh.write(target, n)) { sh.err(`mv: cannot move '${s}' to '${dest}': No such file or directory\n`); st = 1; return; }
        delete sd.c[sn];
      } else if (!sh.write(target, copyNode(n))) { sh.err(`cp: cannot create regular file '${dest}': No such file or directory\n`); st = 1; }
    });
    return st;
  }
  CMDS.cp = (sh, a) => copyOrMove(sh, a, false);
  CMDS.mv = (sh, a) => copyOrMove(sh, a, true);

  CMDS.chmod = (sh, a) => {
    if (a.length < 2) { sh.err("chmod: missing operand\n"); return 1; }
    const [mode, ...files] = a;
    let st = 0;
    files.forEach(f => {
      const n = sh.get(f);
      if (!n) { sh.err(`chmod: cannot access '${f}': No such file or directory\n`); st = 1; return; }
      if (/^[0-7]{3}$/.test(mode)) { n.mode = parseInt(mode, 8); return; }
      mode.split(",").forEach(clause => {
        const m = clause.match(/^([ugoa]*)([+\-=])([rwx]*)$/);
        if (!m) { sh.err(`chmod: invalid mode: '${mode}'\n`); st = 1; return; }
        const who = m[1] || "a";
        let bits = 0;
        [...m[3]].forEach(ch => { bits |= { r: 4, w: 2, x: 1 }[ch]; });
        let mask = 0;
        if (who.includes("u") || who.includes("a")) mask |= bits << 6;
        if (who.includes("g") || who.includes("a")) mask |= bits << 3;
        if (who.includes("o") || who.includes("a")) mask |= bits;
        if (m[2] === "+") n.mode |= mask;
        else if (m[2] === "-") n.mode &= ~mask;
        else n.mode = mask;
      });
    });
    return st;
  };

  CMDS.grep = (sh, a, input) => {
    const { flags, rest } = flagsOf(a);
    if (!rest.length) { sh.err("Usage: grep [OPTION]... PATTERN [FILE]...\n"); return 2; }
    const pat = rest[0];
    let re;
    try { re = new RegExp(pat, flags.i ? "i" : ""); } catch { sh.err(`grep: invalid pattern '${pat}'\n`); return 2; }
    const srcs = readAll(sh, rest.slice(1), input, "grep");
    const multi = rest.length > 2;
    let any = false;
    srcs.forEach(s => {
      if (s.missing) return;
      const lines = s.text.split("\n");
      if (lines[lines.length - 1] === "") lines.pop();
      let count = 0;
      lines.forEach((ln, i) => {
        const hit = re.test(ln) !== !!flags.v;
        if (!hit) return;
        count++; any = true;
        if (flags.c) return;
        sh.emit(`${multi ? s.name + ":" : ""}${flags.n ? (i + 1) + ":" : ""}${ln}\n`);
      });
      if (flags.c) sh.emit(`${multi ? s.name + ":" : ""}${count}\n`);
    });
    return any || flags.c ? 0 : 1;
  };

  CMDS.wc = (sh, a, input) => {
    const { flags, rest } = flagsOf(a);
    const all = !flags.l && !flags.w && !flags.c;
    readAll(sh, rest, input, "wc").forEach(s => {
      if (s.missing) return;
      const t = s.text;
      const l = (t.match(/\n/g) || []).length;
      const w = (t.trim() ? t.trim().split(/\s+/).length : 0);
      const parts = [];
      if (all || flags.l) parts.push(all ? String(l).padStart(7) : String(l));
      if (all || flags.w) parts.push(all ? String(w).padStart(7) : String(w));
      if (all || flags.c) parts.push(all ? String(t.length).padStart(7) : String(t.length));
      sh.emit(parts.join(" ") + (s.name && s.name !== "-" ? " " + s.name : "") + "\n");
    });
  };

  function lineList(text) {
    const l = text.split("\n");
    if (l[l.length - 1] === "") l.pop();
    return l;
  }
  function takeCount(a) {
    let n = 10;
    const rest = [];
    for (let i = 0; i < a.length; i++) {
      if (a[i] === "-n") n = parseInt(a[++i], 10);
      else if (/^-\d+$/.test(a[i])) n = -parseInt(a[i], 10);
      else rest.push(a[i]);
    }
    return { n, rest };
  }
  CMDS.head = (sh, a, input) => {
    const { n, rest } = takeCount(a);
    readAll(sh, rest, input, "head").forEach(s => { if (!s.missing) lineList(s.text).slice(0, n).forEach(l => sh.emit(l + "\n")); });
  };
  CMDS.tail = (sh, a, input) => {
    const { n, rest } = takeCount(a);
    readAll(sh, rest, input, "tail").forEach(s => { if (!s.missing) lineList(s.text).slice(-n).forEach(l => sh.emit(l + "\n")); });
  };
  CMDS.sort = (sh, a, input) => {
    const { flags, rest } = flagsOf(a);
    let lines = [];
    readAll(sh, rest, input, "sort").forEach(s => { if (!s.missing) lines = lines.concat(lineList(s.text)); });
    lines.sort(flags.n ? (x, y) => parseFloat(x) - parseFloat(y) : (x, y) => (x < y ? -1 : x > y ? 1 : 0));
    if (flags.r) lines.reverse();
    lines.forEach(l => sh.emit(l + "\n"));
  };
  CMDS.uniq = (sh, a, input) => {
    const { flags, rest } = flagsOf(a);
    const groups = [];
    readAll(sh, rest, input, "uniq").forEach(s => { if (!s.missing) lineList(s.text).forEach(l => { const g = groups[groups.length - 1]; if (g && g.l === l) g.n++; else groups.push({ l, n: 1 }); }); });
    groups.forEach(g => {
      if (flags.d && g.n < 2) return;
      if (flags.u && g.n > 1) return;
      sh.emit((flags.c ? String(g.n).padStart(7) + " " : "") + g.l + "\n");
    });
  };
  CMDS.seq = (sh, a) => {
    const nums = a.map(Number);
    const [s, e] = nums.length === 1 ? [1, nums[0]] : nums;
    for (let i = s; i <= e; i++) sh.emit(i + "\n");
  };
  CMDS.basename = (sh, a) => { sh.emit((a[0] || "").replace(/\/+$/, "").split("/").pop() + "\n"); };

  CMDS.diff = (sh, a, input) => {
    if (a.length < 2) { sh.err("diff: missing operand\n"); return 2; }
    const get = f => {
      if (f === "-" && input) return input.text.slice(input.pos);
      const n = sh.get(f);
      if (!n || n.t !== "f") { sh.err(`diff: ${f}: No such file or directory\n`); return null; }
      return n.content;
    };
    const x = get(a[0]), y = get(a[1]);
    if (x === null || y === null) return 2;
    if (x === y) return 0;
    const lx = lineList(x), ly = lineList(y);
    const len = Math.max(lx.length, ly.length);
    for (let i = 0; i < len; i++) {
      if (lx[i] === ly[i]) continue;
      sh.emit(`${i + 1}c${i + 1}\n< ${lx[i] === undefined ? "" : lx[i]}\n---\n> ${ly[i] === undefined ? "" : ly[i]}\n`);
    }
    return 1;
  };

  CMDS.find = (sh, a) => {
    let start = ".", maxdepth = Infinity, type = null, name = null;
    for (let i = 0; i < a.length; i++) {
      if (a[i] === "-maxdepth") maxdepth = parseInt(a[++i], 10);
      else if (a[i] === "-type") type = a[++i];
      else if (a[i] === "-name") name = a[++i];
      else if (!a[i].startsWith("-")) start = a[i];
    }
    const n = sh.get(start);
    if (!n) { sh.err(`find: '${start}': No such file or directory\n`); return 1; }
    const nameRe = name ? new RegExp("^" + name.split("*").map(rx).join(".*") + "$") : null;
    const walk = (node, path, depth) => {
      const kind = node.t === "d" ? "d" : "f";
      if ((!type || type === kind) && (!nameRe || nameRe.test(path.split("/").pop()))) sh.emit(path + "\n");
      if (node.t === "d" && depth < maxdepth) Object.keys(node.c).sort().forEach(k => walk(node.c[k], path.replace(/\/$/, "") + "/" + k, depth + 1));
    };
    walk(n, start, 0);
  };

  CMDS.gcc = CMDS.clang = CMDS.cc = (sh, a) => {
    let out = null, compileOnly = false, pre = false, asm = false;
    const srcs = [], flags = [];
    for (let i = 0; i < a.length; i++) {
      if (a[i] === "-o") out = a[++i];
      else if (a[i] === "-c") compileOnly = true;
      else if (a[i] === "-E") pre = true;
      else if (a[i] === "-S") asm = true;
      else if (a[i] === "-I" || a[i] === "-L") i++;
      else if (a[i].startsWith("-")) flags.push(a[i]);
      else srcs.push(a[i]);
    }
    if (!srcs.length) { sh.err("gcc: fatal error: no input files\ncompilation terminated.\n"); return 1; }
    for (const s0 of srcs) {
      const n = sh.get(s0);
      if (!n) { sh.err(`gcc: error: ${s0}: No such file or directory\n`); return 1; }
      if (n.t === "d") { sh.err(`gcc: error: ${s0}: Is a directory\n`); return 1; }
    }
    if (typeof CC === "undefined") {
      let run;
      srcs.forEach(s0 => { const n = sh.get(s0); if (n.run !== undefined && run === undefined) run = n.run; });
      sh.write(out || "a.out", file("", { binary: true, mode: 0o755, out: run !== undefined ? run : null }));
      return 0;
    }
    const report = r => {
      (r.warnings || []).forEach(w => sh.err(w + "\n"));
      if (!r.ok) { r.errors.forEach(e => sh.err(e + "\n")); }
    };
    if (pre) {
      const rs = sh.readSources(srcs);
      if (rs.error) { sh.err(`gcc: error: ${rs.error}\n`); return 1; }
      const r = CC.preprocess(rs.sources.length === 1 ? rs.sources[0].src : rs.sources, { filename: rs.sources[0].name, flags, readFile: p => { const n = sh.get(p) || sh.get(sh.cwd + "/" + p); return n && n.t === "f" ? n.content : null; } });
      if (!r.ok) { r.errors.forEach(e => sh.err(e + "\n")); return 1; }
      if (out) sh.putFile(out, r.text, undefined, true); else sh.emit(r.text.replace(/\n*$/, "\n"));
      return 0;
    }
    if (asm) {
      for (const s0 of srcs) {
        const r = sh.compileFiles([s0], { flags: flags.concat(["-c"]) });
        report(r);
        if (!r.ok) return 1;
        const text = CC.assemble ? CC.assemble(r.program) : "\t.text\n";
        sh.putFile(out && srcs.length === 1 ? out : s0.replace(/\.c$/, ".s"), text, undefined, true);
      }
      return 0;
    }
    if (compileOnly) {
      for (const s0 of srcs) {
        const r = sh.compileFiles([s0], { flags: flags.concat(["-c"]) });
        report(r);
        if (!r.ok) return 1;
        const o = out && srcs.length === 1 ? out : s0.replace(/\.c$/, ".o");
        sh.putFile(o, "\u007fELF relocatable object", 0o644, true);
        sh.get(o).obj = r.sources;
      }
      return 0;
    }
    const r = sh.compileFiles(srcs, { flags });
    report(r);
    if (!r.ok) return 1;
    const exe = out || "a.out";
    sh.putFile(exe, "\u007fELF executable", 0o755, true);
    const node = sh.get(exe);
    node.binary = true;
    node.prog = { sources: r.sources, flags };
    return 0;
  };

  CMDS.make = (sh, a) => {
    let mfName = null, dry = false;
    const goals = [], cmdVars = {};
    for (let i = 0; i < a.length; i++) {
      if (a[i] === "-f") mfName = a[++i];
      else if (a[i] === "-n") dry = true;
      else if (a[i] === "-s" || a[i] === "-B" || a[i] === "-k") continue;
      else if (/^\w+=/.test(a[i])) { const j = a[i].indexOf("="); cmdVars[a[i].slice(0, j)] = a[i].slice(j + 1); }
      else if (!a[i].startsWith("-")) goals.push(a[i]);
    }
    const mf = mfName ? sh.get(mfName) : (sh.get("Makefile") || sh.get("makefile") || sh.get("GNUmakefile"));
    if (!mf || mf.t !== "f") {
      sh.err(mfName ? `make: ${mfName}: No such file or directory\nmake: *** No rule to make target '${mfName}'.  Stop.\n` : "make: *** No targets specified and no makefile found.  Stop.\n");
      return 2;
    }
    const mfLabel = mfName || "Makefile";
    const vars = Object.assign({}, cmdVars);
    const flavour = {};
    const rules = {};
    const patterns = [];
    const phony = new Set();
    const order = [];
    const fn = {
      wildcard: args => {
        const out = [];
        args.split(/\s+/).filter(Boolean).forEach(pat => {
          const slash = pat.lastIndexOf("/");
          const d = slash < 0 ? "." : pat.slice(0, slash) || "/";
          const dn = sh.get(d);
          if (!dn || dn.t !== "d") return;
          const re = new RegExp("^" + pat.slice(slash + 1).replace(/[.+^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*").replace(/\?/g, ".") + "$");
          Object.keys(dn.c).sort().forEach(nm => { if (re.test(nm)) out.push(slash < 0 ? nm : pat.slice(0, slash + 1) + nm); });
        });
        return out.join(" ");
      },
      patsubst: args => {
        const [pat, rep, text] = args.split(/\s*,\s*/);
        const re = new RegExp("^" + (pat || "").replace(/[.+^${}()|[\]\\]/g, "\\$&").replace("%", "(.*)") + "$");
        return (text || "").split(/\s+/).filter(Boolean).map(w => { const m = re.exec(w); return m ? (rep || "").replace("%", m[1]) : w; }).join(" ");
      },
      subst: args => { const [f, t, text] = args.split(/\s*,\s*/); return (text || "").split(f).join(t || ""); },
      addprefix: args => { const [p, text] = args.split(/\s*,\s*/); return (text || "").split(/\s+/).filter(Boolean).map(w => p + w).join(" "); },
      addsuffix: args => { const [p, text] = args.split(/\s*,\s*/); return (text || "").split(/\s+/).filter(Boolean).map(w => w + p).join(" "); },
      notdir: args => args.split(/\s+/).filter(Boolean).map(w => w.split("/").pop()).join(" "),
      basename: args => args.split(/\s+/).filter(Boolean).map(w => w.replace(/\.[^./]*$/, "")).join(" "),
      shell: args => { const r = sh.sandbox(args, { cwd: sh.cwd }); return r.out.replace(/\n+$/, "").replace(/\n/g, " "); },
    };
    const expand = (s, auto, depth) => {
      if (depth > 12) return s;
      let out = "", i = 0;
      while (i < s.length) {
        if (s[i] !== "$") { out += s[i++]; continue; }
        const c = s[i + 1];
        if (c === "$") { out += "$"; i += 2; continue; }
        if (c === "(" || c === "{") {
          const close = c === "(" ? ")" : "}";
          let d = 1, j = i + 2;
          while (j < s.length && d) { if (s[j] === c) d++; else if (s[j] === close) d--; j++; }
          const inner = s.slice(i + 2, j - 1);
          const fm = /^(\w+)\s+(.*)$/.exec(inner);
          const sr = /^(\w+):(.*)=(.*)$/.exec(inner);
          if (fm && fn[fm[1]]) out += fn[fm[1]](expand(fm[2], auto, depth + 1));
          else if (sr) {
            const base = expand("$(" + sr[1] + ")", auto, depth + 1).split(/\s+/).filter(Boolean);
            out += base.map(w => w.endsWith(sr[2]) ? w.slice(0, w.length - sr[2].length) + sr[3] : w).join(" ");
          } else if (auto && /^[@<^?*]F?$/.test(inner)) out += lookupAuto(inner, auto);
          else out += lookup(inner, auto, depth + 1);
          i = j;
          continue;
        }
        if (auto && c && /[@<^?*]/.test(c)) { out += lookupAuto(c, auto); i += 2; continue; }
        out += s[i++];
      }
      return out;
    };
    const lookupAuto = (k, auto) => {
      const base = k.replace(/F$/, "");
      let v = base === "@" ? auto.target : base === "<" ? auto.deps[0] || "" : base === "^" ? [...new Set(auto.deps)].join(" ") : base === "?" ? auto.newer.join(" ") : base === "*" ? auto.stem || "" : "";
      if (k.endsWith("F")) v = v.split("/").pop();
      return v;
    };
    const lookup = (k, auto, depth) => {
      if (k in cmdVars) return cmdVars[k];
      if (k in vars) {
        if (flavour[k] === ":=") return vars[k];
        return expand(vars[k], auto, depth);
      }
      if (k in sh.vars) return sh.vars[k];
      if (k === "CC") return "cc";
      if (k === "RM") return "rm -f";
      return "";
    };
    const lines = mf.content.replace(/\\\n\s*/g, " ").split("\n");
    let cur = null;
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (!line.trim() || line.trim().startsWith("#")) continue;
      if (line[0] === "\t") {
        if (!cur) { sh.err(`${mfLabel}:${i + 1}: *** recipe commences before first target.  Stop.\n`); return 2; }
        cur.targets.forEach(t => t.cmds.push(line.slice(1)));
        continue;
      }
      if (/^ +\S/.test(line) && !/^\s*(ifeq|ifneq|endif|else)/.test(line)) { sh.err(`${mfLabel}:${i + 1}: *** missing separator (did you mean TAB instead of 8 spaces?).  Stop.\n`); return 2; }
      let m = line.match(/^([A-Za-z_]\w*)\s*(:=|\+=|\?=|=)\s*(.*)$/);
      if (m) {
        const [, k, op, v] = m;
        if (k in cmdVars) continue;
        if (op === "+=") vars[k] = (vars[k] ? vars[k] + " " : "") + (flavour[k] === ":=" ? expand(v.trim(), null, 0) : v.trim());
        else if (op === "?=") { if (!(k in vars) && !(k in sh.vars)) vars[k] = v.trim(); }
        else { vars[k] = op === ":=" ? expand(v.trim(), null, 0) : v.trim(); flavour[k] = op; }
        cur = null;
        continue;
      }
      m = line.match(/^([^:=\s][^:=]*?)\s*:(?!=)\s*([^;]*?)(?:\s*;\s*(.*))?$/);
      if (m) {
        const names = expand(m[1], null, 0).split(/\s+/).filter(Boolean);
        const deps = expand(m[2], null, 0).split(/\s+/).filter(Boolean);
        if (names[0] === ".PHONY") { deps.forEach(d => phony.add(d)); cur = null; continue; }
        if (names[0].startsWith(".")) { cur = null; continue; }
        const ts = names.map(nm => {
          const r = { name: nm, deps, cmds: m[3] ? [m[3]] : [], line: i + 1 };
          if (nm.includes("%")) patterns.push(r);
          else { if (rules[nm] && rules[nm].cmds.length === 0 && r.cmds.length) { rules[nm].deps = rules[nm].deps.concat(deps); rules[nm].cmds = r.cmds; return rules[nm]; } rules[nm] = r; if (!order.length || !names[0].includes("%")) order.push(nm); }
          return r;
        });
        cur = { targets: ts };
        continue;
      }
      sh.err(`${mfLabel}:${i + 1}: *** missing separator.  Stop.\n`);
      return 2;
    }
    const firstDefault = order.find(n => !n.startsWith("."));
    const findRule = t => {
      if (rules[t]) return { r: rules[t], stem: null };
      for (const p of patterns) {
        const re = new RegExp("^" + p.name.replace(/[.+^${}()|[\]\\]/g, "\\$&").replace("%", "(.+)") + "$");
        const mm = re.exec(t);
        if (!mm) continue;
        const deps = p.deps.map(d => d.replace(/%/g, mm[1]));
        if (deps.every(d => sh.get(d) || rules[d] || patterns.some(q => new RegExp("^" + q.name.replace(/[.+^${}()|[\]\\]/g, "\\$&").replace("%", "(.+)") + "$").test(d)))) return { r: { name: t, deps, cmds: p.cmds, line: p.line }, stem: mm[1] };
      }
      return null;
    };
    let ran = 0;
    const done = new Set();
    const build = (t, stack) => {
      if (stack.includes(t)) { sh.err(`make: Circular ${stack[stack.length - 1]} <- ${t} dependency dropped.\n`); return 0; }
      const found = findRule(t);
      const node = sh.get(t);
      if (!found) {
        if (node) return 0;
        sh.err(stack.length ? `make: *** No rule to make target '${t}', needed by '${stack[stack.length - 1]}'.  Stop.\n` : `make: *** No rule to make target '${t}'.  Stop.\n`);
        return 2;
      }
      if (done.has(t)) return 0;
      const { r, stem } = found;
      let newest = 0;
      const newer = [];
      const deps = r.deps.map(d => expand(d, null, 0)).join(" ").split(/\s+/).filter(Boolean);
      for (const d of deps) {
        const before = ran;
        const st = build(d, stack.concat(t));
        if (st) return st;
        const dn = sh.get(d);
        if (dn && dn.m > newest) newest = dn.m;
        if (dn && node && dn.m > node.m) newer.push(d);
        if (ran > before && node) newer.push(d);
      }
      const isPhony = phony.has(t);
      const fresh = node && !isPhony && (deps.length ? node.m >= newest : true);
      if (fresh && !(ran > 0 && newer.length)) { done.add(t); return 0; }
      const auto = { target: t, deps, newer, stem };
      for (const c0 of r.cmds) {
        let c = c0;
        let silent = false, ignore = false;
        while (/^[@-]/.test(c)) { if (c[0] === "@") silent = true; else ignore = true; c = c.slice(1); }
        const cmdStr = expand(c, auto, 0).trim();
        if (!silent || dry) sh.emit(cmdStr + "\n");
        if (dry) { ran++; continue; }
        const st = sh.runString(cmdStr);
        if (st && !ignore) { sh.err(`make: *** [${mfLabel}:${r.line}: ${t}] Error ${st}\n`); return 2; }
        ran++;
      }
      done.add(t);
      return 0;
    };
    const targets = goals.length ? goals : (firstDefault ? [firstDefault] : []);
    if (!targets.length) { sh.err("make: *** No targets.  Stop.\n"); return 2; }
    for (const target of targets) {
      const before = ran;
      const st = build(target, []);
      if (st) return st;
      if (ran === before) {
        const f = findRule(target);
        sh.emit(f && !f.r.cmds.length ? `make: Nothing to be done for '${target}'.\n` : `make: '${target}' is up to date.\n`);
      }
    }
    return 0;
  };

  Shell.CMDS = CMDS;
  Shell.internals = { dir, file, stamp, buildFs, permString, flagsOf: typeof flagsOf === "function" ? flagsOf : null, readAll: typeof readAll === "function" ? readAll : null, nowShort, HOME, MAN, EXTERNALS };
  g.Shell = Shell;
  if (typeof module !== "undefined") module.exports = Shell;
})(typeof window !== "undefined" ? window : globalThis);
