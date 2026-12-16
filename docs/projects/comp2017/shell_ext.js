(function (g) {
  "use strict";

  const Shell = g.Shell;
  const CMDS = Shell.CMDS;
  const I = Shell.internals;
  const { file, dir, stamp, nowShort, HOME } = I;
  const P = Shell.prototype;

  const readText = (sh, files, input, name) => {
    if (!files.length) return input ? [{ text: input.text.slice(input.pos) }] : [];
    return files.map(f => {
      const n = sh.get(f);
      if (!n) { sh.err(`${name}: ${f}: No such file or directory\n`); return { missing: true, text: "" }; }
      if (n.t === "d") { sh.err(`${name}: ${f}: Is a directory\n`); return { missing: true, text: "" }; }
      return { text: n.content, name: f };
    });
  };
  const linesOf = text => { const l = text.split("\n"); if (l[l.length - 1] === "") l.pop(); return l; };
  const flags = a => {
    const f = {}, rest = [], vals = {};
    for (let i = 0; i < a.length; i++) {
      const x = a[i];
      if (x === "--") { rest.push(...a.slice(i + 1)); break; }
      if (/^-[A-Za-z]+$/.test(x)) x.slice(1).split("").forEach(c => { f[c] = true; });
      else rest.push(x);
    }
    return { f, rest, vals };
  };

  ["nano", "vim", "vi", "view", "git", "gdb", "valgrind", "ps", "kill", "stat", "file", "tree", "du", "df", "lsblk", "tr", "cut", "tee", "xargs", "sed", "awk", "nl",
    "rev", "tac", "cmp", "dirname", "rmdir", "ln", "mkfifo", "ldd", "nproc", "python3", "python", "less", "more", "xdg-open", "sudo", "readlink", "realpath", "id", "hostname",
    "pgrep", "wait", "jobs", "time", "usleep", "nm", "objdump", "strings", "hexdump", "xxd"].forEach(n => { if (!I.EXTERNALS.includes(n)) I.EXTERNALS.push(n); });

  CMDS.xdg_open = null;
  CMDS["xdg-open"] = (sh, a) => { if (!a.length) { sh.err("xdg-open: no file specified\n"); return 1; } };
  CMDS.sudo = (sh, a) => { sh.err(`user is not in the sudoers file. This incident will be reported.\n`); return 1; };
  CMDS.sleep = () => 0;
  CMDS.usleep = () => 0;
  CMDS.hostname = sh => { sh.emit("user\n"); };
  CMDS.id = sh => { sh.emit("uid=1000(user) gid=1000(user) groups=1000(user)\n"); };
  CMDS.nproc = sh => { sh.emit("2\n"); };
  CMDS.less = CMDS.more = (sh, a, input) => CMDS.cat(sh, a, input);
  CMDS.dirname = (sh, a) => { a.forEach(p => { const t = p.replace(/\/+$/, ""); const i = t.lastIndexOf("/"); sh.emit((i < 0 ? "." : i === 0 ? "/" : t.slice(0, i)) + "\n"); }); };
  CMDS.basename = (sh, a) => {
    if (!a.length) { sh.err("basename: missing operand\n"); return 1; }
    let b = a[0].replace(/\/+$/, "").split("/").pop() || "/";
    if (a[1] && b.endsWith(a[1]) && b !== a[1]) b = b.slice(0, -a[1].length);
    sh.emit(b + "\n");
  };
  CMDS.readlink = CMDS.realpath = (sh, a) => { a.forEach(p => sh.emit(sh.norm(p) + "\n")); };

  const sources = (sh, f) => (f && f.length ? f : null);

  CMDS.nano = CMDS.vim = CMDS.vi = CMDS.view = (sh, a) => {
    const prog = (sh._cmdName || "vim");
    const path = a.find(x => !x.startsWith("-"));
    if (!path) { sh.err("(name a file to edit, for example: nano notes.txt)\n"); return 1; }
    const abs = sh.norm(path);
    const n = sh.get(abs);
    if (n && n.t === "d") { sh.err(`${prog}: ${path} is a directory\n`); return 1; }
    if (sh.editorOff || typeof sh.onEdit !== "function") return 0;
    sh.onEdit({ path: abs, isNew: !n, text: n ? n.content : "", kind: prog });
    return 0;
  };

  const gitFs = sh => ({
    cwd: sh.cwd,
    home: sh.vars.HOME,
    read: p => { const n = sh.get(p); return n && n.t === "f" ? n.content : null; },
    write: (p, t) => sh.putFile(p, t, undefined, true),
    exists: p => !!sh.get(p),
    isDir: p => { const n = sh.get(p); return !!n && n.t === "d"; },
    list: p => { const n = sh.get(p); return n && n.t === "d" ? Object.keys(n.c) : []; },
    mkdirp: p => { sh.mkdirp(p); },
    remove: p => { const r = sh.parentOf(p); if (r.dir && r.dir.c[r.name]) delete r.dir.c[r.name]; },
    mode: p => { const n = sh.get(p); return n ? n.mode : 0o644; },
    setMode: (p, m) => { const n = sh.get(p); if (n) n.mode = m; },
  });
  let lastNow = 0;
  CMDS.git = (sh, a) => {
    if (typeof Git === "undefined") { sh.err("git: the git simulator is not loaded\n"); return 1; }
    const io = { out: t => sh.emit(t), err: t => sh.err(t), now: () => { lastNow = Math.max(Date.now(), lastNow + 1000); return lastNow; }, user: null };
    return Git.run(a, gitFs(sh), io);
  };

  CMDS.ps = (sh, a) => {
    const f = flags(a).f;
    if (f.A || f.e || f.a || f.x) {
      sh.emit("    PID TTY          TIME CMD\n      1 ?        00:00:00 systemd\n   3999 pts/0    00:00:00 bash\n   4101 pts/0    00:00:00 ps\n");
    } else if (f.u) {
      sh.emit("USER         PID %CPU %MEM    VSZ   RSS TTY      STAT START   TIME COMMAND\nuser        3999  0.0  0.1  10224  5120 pts/0    Ss   10:00   0:00 -bash\nuser        4101  0.0  0.0  11492  3328 pts/0    R+   10:01   0:00 ps aux\n");
    } else sh.emit("    PID TTY          TIME CMD\n   3999 pts/0    00:00:00 bash\n   4101 pts/0    00:00:00 ps\n");
  };
  CMDS.pgrep = (sh, a) => { if (a.includes("bash")) { sh.emit("3999\n"); return 0; } return 1; };
  const SIGNALS = ["HUP", "INT", "QUIT", "ILL", "TRAP", "ABRT", "BUS", "FPE", "KILL", "USR1", "SEGV", "USR2", "PIPE", "ALRM", "TERM", "STKFLT", "CHLD", "CONT", "STOP", "TSTP", "TTIN", "TTOU", "URG", "XCPU", "XFSZ", "VTALRM", "PROF", "WINCH", "IO", "PWR", "SYS"];
  CMDS.kill = (sh, a) => {
    if (a[0] === "-l") { sh.emit(SIGNALS.map((s, i) => `${String(i + 1).padStart(2)}) SIG${s}`).join("\n") + "\n"); return 0; }
    const pids = a.filter(x => !x.startsWith("-"));
    if (!pids.length) { sh.err("kill: usage: kill [-s sigspec | -n signum | -sigspec] pid | jobspec ... or kill -l [sigspec]\n"); return 2; }
    let st = 0;
    pids.forEach(p => {
      if (!/^\d+$/.test(p)) { sh.err(`bash: kill: ${p}: arguments must be process or job IDs\n`); st = 1; }
      else if (p !== "3999") { sh.err(`bash: kill: (${p}) - No such process\n`); st = 1; }
    });
    return st;
  };
  CMDS.jobs = () => 0;
  CMDS.wait = () => 0;
  CMDS.time = (sh, a, input) => {
    if (!a.length) return 0;
    const st = sh.dispatch(a, input);
    sh.err("\nreal\t0m0.003s\nuser\t0m0.002s\nsys\t0m0.001s\n");
    return st;
  };

  const modeOct = n => (n.mode & 0o777).toString(8).padStart(4, "0");
  CMDS.stat = (sh, a) => {
    let st = 0;
    a.filter(x => !x.startsWith("-")).forEach(p => {
      const n = sh.get(p);
      if (!n) { sh.err(`stat: cannot statx '${p}': No such file or directory\n`); st = 1; return; }
      const size = n.t === "d" ? 4096 : n.content.length;
      sh.emit(`  File: ${p}\n  Size: ${size}\t\tBlocks: ${Math.ceil(size / 512)}\t   IO Block: 4096   ${n.t === "d" ? "directory" : size ? "regular file" : "regular empty file"}\nDevice: 8,1\tInode: ${1000 + (n.m || 0)}\tLinks: 1\nAccess: (${modeOct(n)}/${I.permString(n)})  Uid: ( 1000/    user)   Gid: ( 1000/    user)\nModify: 2026-01-10 11:49:31.000000000 +0000\n`);
    });
    return st;
  };
  CMDS.file = (sh, a) => {
    let st = 0;
    a.filter(x => !x.startsWith("-")).forEach(p => {
      const n = sh.get(p);
      if (!n) { sh.err(`${p}: cannot open (No such file or directory)\n`); st = 1; return; }
      let d;
      if (n.t === "d") d = "directory";
      else if (n.binary) d = "ELF 64-bit LSB pie executable, x86-64, version 1 (SYSV), dynamically linked, interpreter /lib64/ld-linux-x86-64.so.2, not stripped";
      else if (n.obj) d = "ELF 64-bit LSB relocatable, x86-64, version 1 (SYSV), not stripped";
      else if (!n.content.length) d = "empty";
      else if (/^#!\s*\/\S*python/.test(n.content)) d = "Python script, ASCII text executable";
      else if (/^#!/.test(n.content)) d = "Bourne-Again shell script, ASCII text executable";
      else if (/\.c$/.test(p)) d = "C source, ASCII text";
      else if (/\.h$/.test(p)) d = "C source, ASCII text";
      else d = "ASCII text";
      sh.emit(`${p}: ${d}\n`);
    });
    return st;
  };
  CMDS.ln = (sh, a) => {
    const { f, rest } = flags(a);
    if (rest.length < 2) { sh.err("ln: missing file operand\n"); return 1; }
    const n = sh.get(rest[0]);
    if (!n && !f.s) { sh.err(`ln: failed to access '${rest[0]}': No such file or directory\n`); return 1; }
    if (sh.get(rest[1])) { sh.err(`ln: failed to create ${f.s ? "symbolic " : "hard "}link '${rest[1]}': File exists\n`); return 1; }
    sh.putFile(rest[1], n ? n.content : "");
    return 0;
  };
  CMDS.rmdir = (sh, a) => {
    let st = 0;
    a.filter(x => !x.startsWith("-")).forEach(p => {
      const n = sh.get(p);
      if (!n) { sh.err(`rmdir: failed to remove '${p}': No such file or directory\n`); st = 1; }
      else if (n.t !== "d") { sh.err(`rmdir: failed to remove '${p}': Not a directory\n`); st = 1; }
      else if (Object.keys(n.c).length) { sh.err(`rmdir: failed to remove '${p}': Directory not empty\n`); st = 1; }
      else { const r = sh.parentOf(p); delete r.dir.c[r.name]; }
    });
    return st;
  };
  CMDS.mkfifo = (sh, a) => {
    let st = 0;
    a.filter(x => !x.startsWith("-")).forEach(p => {
      if (sh.get(p)) { sh.err(`mkfifo: cannot create fifo '${p}': File exists\n`); st = 1; return; }
      if (!sh.putFile(p, "", 0o644)) { sh.err(`mkfifo: cannot create fifo '${p}': No such file or directory\n`); st = 1; return; }
      sh.get(p).t = "p";
    });
    return st;
  };
  CMDS.tree = (sh, a) => {
    const target = a.find(x => !x.startsWith("-")) || ".";
    const n = sh.get(target);
    if (!n) { sh.err(`${target} [error opening dir]\n\n0 directories, 0 files\n`); return 2; }
    let dirs = 0, files = 0;
    const showAll = a.includes("-a");
    sh.emit(target + "\n");
    const walk = (node, prefix) => {
      const names = Object.keys(node.c).filter(k => showAll || !k.startsWith(".")).sort();
      names.forEach((k, i) => {
        const last = i === names.length - 1;
        sh.emit(`${prefix}${last ? "└── " : "├── "}${k}\n`);
        if (node.c[k].t === "d") { dirs++; walk(node.c[k], prefix + (last ? "    " : "│   ")); } else files++;
      });
    };
    if (n.t === "d") walk(n, "");
    sh.emit(`\n${dirs} director${dirs === 1 ? "y" : "ies"}, ${files} file${files === 1 ? "" : "s"}\n`);
    return 0;
  };
  const sizeOf = n => (n.t === "d" ? 4096 + Object.keys(n.c).reduce((s, k) => s + sizeOf(n.c[k]), 0) : n.content.length);
  CMDS.du = (sh, a) => {
    const { f, rest } = flags(a);
    (rest.length ? rest : ["."]).forEach(p => {
      const n = sh.get(p);
      if (!n) { sh.err(`du: cannot access '${p}': No such file or directory\n`); return; }
      const fmt = b => { const k = Math.max(4, Math.ceil(b / 1024)); if (!f.h) return String(k); return k < 1024 ? k + "K" : (k / 1024).toFixed(1) + "M"; };
      const walk = (node, path) => { if (node.t === "d") Object.keys(node.c).sort().forEach(k => { if (node.c[k].t === "d") walk(node.c[k], path + "/" + k); }); sh.emit(`${fmt(sizeOf(node))}\t${path}\n`); };
      walk(n, p);
    });
    return 0;
  };
  CMDS.df = sh => { sh.emit("Filesystem     1K-blocks     Used Available Use% Mounted on\n/dev/sda1       41152736 12457324  26582216  32% /\ntmpfs            1013628        0   1013628   0% /dev/shm\n"); };
  CMDS.lsblk = sh => { sh.emit("NAME   MAJ:MIN RM   SIZE RO TYPE MOUNTPOINTS\nsda      8:0    0    40G  0 disk \n├─sda1   8:1    0    39G  0 part /\n├─sda2   8:2    0     1K  0 part \n└─sda5   8:5    0   975M  0 part [SWAP]\n"); };
  CMDS.ldd = (sh, a) => {
    const n = a[0] && sh.get(a[0]);
    if (!n) { sh.err(`ldd: ${a[0] || ""}: No such file or directory\n`); return 1; }
    if (!n.binary) { sh.err("\tnot a dynamic executable\n"); return 1; }
    sh.emit("\tlinux-vdso.so.1 (0x00007ffd5a7f4000)\n\tlibc.so.6 => /lib/x86_64-linux-gnu/libc.so.6 (0x00007f2c7a000000)\n\t/lib64/ld-linux-x86-64.so.2 (0x00007f2c7a3a2000)\n");
  };
  CMDS.nm = (sh, a) => {
    const n = a.find(x => !x.startsWith("-")) && sh.get(a.find(x => !x.startsWith("-")));
    if (!n || !(n.binary || n.obj)) { sh.err("nm: no symbols\n"); return 1; }
    const src = (n.prog ? n.prog.sources : n.obj).map(s => s.src).join("\n");
    const out = [];
    const re = /^\s*(?:static\s+)?(?:[A-Za-z_][\w\s\*]*?)\b([A-Za-z_]\w*)\s*\([^;{]*\)\s*\{/gm;
    let m, addr = 0x1129;
    while ((m = re.exec(src))) { if (!["if", "for", "while", "switch"].includes(m[1])) { out.push(`0000000000${addr.toString(16).padStart(6, "0")} T ${m[1]}`); addr += 0x2e; } }
    sh.emit(out.join("\n") + "\n");
    return 0;
  };
  CMDS.objdump = CMDS.strings = CMDS.hexdump = CMDS.xxd = sh => { sh.err("(binary inspection tools are not simulated)\n"); return 1; };

  CMDS.tr = (sh, a, input) => {
    const { f, rest } = flags(a);
    const expand = s => s.replace(/\[:lower:\]/g, "a-z").replace(/\[:upper:\]/g, "A-Z").replace(/\[:digit:\]/g, "0-9").replace(/\[:space:\]/g, " \\t\\n").replace(/(.)-(.)/g, (m, x, y) => { let o = ""; for (let c = x.charCodeAt(0); c <= y.charCodeAt(0); c++) o += String.fromCharCode(c); return o; }).replace(/\\n/g, "\n").replace(/\\t/g, "\t");
    const text = input ? input.text.slice(input.pos) : "";
    if (f.d) { const set = expand(rest[0] || ""); sh.emit([...text].filter(c => !set.includes(c)).join("")); return 0; }
    if (rest.length < 2) { sh.err("tr: missing operand\n"); return 1; }
    const A = expand(rest[0]);
    let B = expand(rest[1]);
    if (f.s) { const out = []; [...text].forEach(c => { if (A.includes(c) && out[out.length - 1] === c) return; out.push(c); }); sh.emit(out.join("")); return 0; }
    sh.emit([...text].map(c => { const i = A.indexOf(c); return i < 0 ? c : B[Math.min(i, B.length - 1)]; }).join(""));
    return 0;
  };
  CMDS.cut = (sh, a, input) => {
    let delim = "\t", fields = null, chars = null;
    const files = [];
    for (let i = 0; i < a.length; i++) {
      if (a[i] === "-d") delim = a[++i];
      else if (a[i].startsWith("-d")) delim = a[i].slice(2);
      else if (a[i] === "-f") fields = a[++i];
      else if (a[i].startsWith("-f")) fields = a[i].slice(2);
      else if (a[i] === "-c") chars = a[++i];
      else if (a[i].startsWith("-c")) chars = a[i].slice(2);
      else files.push(a[i]);
    }
    const pick = (spec, n) => { const set = new Set(); spec.split(",").forEach(r => { const m = r.match(/^(\d*)-?(\d*)$/); if (!m) return; if (!r.includes("-")) set.add(+m[1]); else for (let x = +m[1] || 1; x <= (+m[2] || n); x++) set.add(x); }); return [...set].sort((x, y) => x - y); };
    readText(sh, files, input, "cut").forEach(r => linesOf(r.text).forEach(l => {
      if (fields) { if (!l.includes(delim)) { sh.emit(l + "\n"); return; } const parts = l.split(delim); sh.emit(pick(fields, parts.length).filter(i => i <= parts.length).map(i => parts[i - 1]).join(delim) + "\n"); }
      else if (chars) { const cs = [...l]; sh.emit(pick(chars, cs.length).filter(i => i <= cs.length).map(i => cs[i - 1]).join("") + "\n"); }
    }));
    return 0;
  };
  CMDS.tee = (sh, a, input) => {
    const { f, rest } = flags(a);
    const text = input ? input.text.slice(input.pos) : "";
    rest.forEach(p => { const n = sh.get(p); if (n && n.t === "f" && f.a) { n.content += text; n.m = stamp(); } else sh.putFile(p, text, undefined, true); });
    sh.emit(text);
    return 0;
  };
  CMDS.nl = (sh, a, input) => { readText(sh, a.filter(x => !x.startsWith("-")), input, "nl").forEach(r => linesOf(r.text).forEach((l, i) => sh.emit(l.trim() ? `${String(i + 1).padStart(6)}\t${l}\n` : "\n"))); return 0; };
  CMDS.rev = (sh, a, input) => { readText(sh, a, input, "rev").forEach(r => linesOf(r.text).forEach(l => sh.emit([...l].reverse().join("") + "\n"))); return 0; };
  CMDS.tac = (sh, a, input) => { readText(sh, a, input, "tac").forEach(r => linesOf(r.text).reverse().forEach(l => sh.emit(l + "\n"))); return 0; };
  CMDS.cmp = (sh, a) => {
    const [x, y] = a.filter(v => !v.startsWith("-"));
    const nx = sh.get(x), ny = sh.get(y);
    if (!nx || !ny) { sh.err(`cmp: ${!nx ? x : y}: No such file or directory\n`); return 2; }
    if (nx.content === ny.content) return 0;
    let i = 0; while (nx.content[i] === ny.content[i]) i++;
    const line = nx.content.slice(0, i).split("\n").length;
    sh.emit(`${x} ${y} differ: byte ${i + 1}, line ${line}\n`);
    return 1;
  };
  CMDS.xargs = (sh, a, input) => {
    const cmd = a.length ? a : ["echo"];
    const items = (input ? input.text.slice(input.pos) : "").split(/\s+/).filter(Boolean);
    if (!items.length && cmd[0] !== "echo") return 0;
    return sh.dispatch(cmd.concat(items), null);
  };

  const unq = s => (s.length > 1 && ((s[0] === "'" && s.endsWith("'")) || (s[0] === '"' && s.endsWith('"'))) ? s.slice(1, -1) : s);
  CMDS.sed = (sh, a, input) => {
    let quiet = false, expr = [];
    const files = [];
    for (let i = 0; i < a.length; i++) {
      if (a[i] === "-n") quiet = true;
      else if (a[i] === "-e") expr.push(a[++i]);
      else if (a[i] === "-i" || a[i] === "-E" || a[i] === "-r") continue;
      else if (!expr.length) expr.push(a[i]);
      else files.push(a[i]);
    }
    if (!expr.length) { sh.err("Usage: sed [OPTION]... {script-only-if-no-other-script} [input-file]...\n"); return 1; }
    const cmds = [];
    for (const e of expr) {
      for (const part of e.split(";")) {
        const t = part.trim();
        if (!t) continue;
        let m = t.match(/^(?:(\d+|\$|\/[^/]*\/)(?:,(\d+|\$))?)?\s*([pd])$/);
        if (m) { cmds.push({ kind: m[3], a: m[1], b: m[2] }); continue; }
        m = t.match(/^(?:(\d+|\$|\/[^/]*\/)(?:,(\d+|\$))?)?\s*s(.)(.*?)\3(.*?)\3([gp]*)$/);
        if (m) { cmds.push({ kind: "s", a: m[1], b: m[2], re: m[4], rep: m[5], fl: m[6] }); continue; }
        sh.err(`sed: -e expression #1, char ${t.length}: unknown command: \`${t}'\n`);
        return 1;
      }
    }
    const inplace = a.includes("-i");
    const handle = (text, label) => {
      const lines = linesOf(text);
      const out = [];
      const inRange = (c, n, l) => {
        if (!c.a) return true;
        const test = x => (x === "$" ? n === lines.length : x[0] === "/" ? new RegExp(x.slice(1, -1)).test(l) : +x === n);
        if (!c.b) return test(c.a);
        const lo = c.a === "$" ? lines.length : c.a[0] === "/" ? -1 : +c.a;
        return n >= lo && (c.b === "$" ? true : n <= +c.b);
      };
      lines.forEach((l, i) => {
        let cur = l, deleted = false, printed = false;
        cmds.forEach(c => {
          if (deleted || !inRange(c, i + 1, l)) return;
          if (c.kind === "d") deleted = true;
          else if (c.kind === "p") { out.push(cur); }
          else if (c.kind === "s") {
            let re;
            try { re = new RegExp(c.re, c.fl.includes("g") ? "g" : ""); } catch { return; }
            const next = cur.replace(re, c.rep.replace(/\\(\d)/g, "$$$1").replace(/&/g, "$$&"));
            if (next !== cur && c.fl.includes("p")) printed = true;
            cur = next;
          }
        });
        if (!deleted && !quiet) out.push(cur);
        else if (!deleted && printed) out.push(cur);
      });
      return out.length ? out.join("\n") + "\n" : "";
    };
    if (inplace) {
      files.forEach(f => { const n = sh.get(f); if (n && n.t === "f") { n.content = handle(n.content); n.m = stamp(); } });
      return 0;
    }
    readText(sh, files, input, "sed").forEach(r => { if (!r.missing) sh.emit(handle(r.text)); });
    return 0;
  };

  CMDS.awk = (sh, a, input) => {
    let fs = /\s+/, prog = null;
    const files = [];
    for (let i = 0; i < a.length; i++) {
      if (a[i] === "-F") { fs = new RegExp(a[++i].replace(/^\\t$/, "\t")); }
      else if (a[i].startsWith("-F")) fs = new RegExp(a[i].slice(2));
      else if (prog === null) prog = a[i];
      else files.push(a[i]);
    }
    if (prog === null) { sh.err("Usage: awk [POSIX or GNU style options] -f progfile [--] file ...\n"); return 2; }
    const m = prog.match(/^\s*(?:(NR\s*[=!<>]=?\s*\d+|\/[^/]*\/|NF|[$]\d+\s*(?:==|~)\s*\S+)\s*)?(?:\{([^}]*)\})?\s*(?:END\s*\{([^}]*)\})?\s*$/);
    if (!m) { sh.err("awk: syntax not supported in this simulator\n"); return 2; }
    const [, pat, body, end] = m;
    let NR = 0;
    const vars = {};
    const evalExpr = (e, f, line) => {
      e = e.trim();
      if (/^"[^"]*"$/.test(e)) return e.slice(1, -1);
      if (e === "$0") return line;
      if (e === "NR") return NR;
      if (e === "NF") return f.length;
      if (e === "$NF") return f[f.length - 1];
      let mm = e.match(/^\$(\d+)$/);
      if (mm) return f[+mm[1] - 1] === undefined ? "" : f[+mm[1] - 1];
      if (/^-?\d+(\.\d+)?$/.test(e)) return +e;
      if (e in vars) return vars[e];
      const t = e.replace(/\$(\d+)/g, (x, n) => (isNaN(+f[+n - 1]) ? 0 : +f[+n - 1])).replace(/[A-Za-z_]\w*/g, v => (v in vars ? vars[v] : v === "NR" ? NR : v === "NF" ? f.length : 0));
      try { return Function(`return (${t})`)(); } catch { return ""; }
    };
    const run = (code, f, line) => {
      code.split(";").forEach(stmt => {
        const s = stmt.trim();
        if (!s) return;
        let mm = s.match(/^print(?:\s+(.*))?$/);
        if (mm) { sh.emit((mm[1] === undefined ? line : mm[1].split(",").map(x => evalExpr(x, f, line)).join(" ")) + "\n"); return; }
        mm = s.match(/^([A-Za-z_]\w*)\s*(\+=|-=|=)\s*(.*)$/);
        if (mm) { const v = evalExpr(mm[3], f, line); vars[mm[1]] = mm[2] === "=" ? v : (+vars[mm[1]] || 0) + (mm[2] === "+=" ? +v : -v); return; }
        mm = s.match(/^([A-Za-z_]\w*)\+\+$/);
        if (mm) vars[mm[1]] = (+vars[mm[1]] || 0) + 1;
      });
    };
    const test = (f, line) => {
      if (!pat) return true;
      let mm = pat.match(/^NR\s*(==|!=|<=|>=|<|>)\s*(\d+)$/);
      if (mm) return Function("a", "b", `return a ${mm[1]} b`)(NR, +mm[2]);
      if (pat[0] === "/") return new RegExp(pat.slice(1, -1)).test(line);
      if (pat === "NF") return f.length > 0;
      mm = pat.match(/^\$(\d+)\s*(==|~)\s*(\S+)$/);
      if (mm) { const v = f[+mm[1] - 1] || ""; const rhs = unq(mm[3]); return mm[2] === "==" ? v === rhs : new RegExp(rhs.replace(/^\/|\/$/g, "")).test(v); }
      return true;
    };
    readText(sh, files, input, "awk").forEach(r => linesOf(r.text).forEach(line => {
      NR++;
      const f = line.trim() === "" ? [] : (fs.source === "\\s+" ? line.trim().split(/\s+/) : line.split(fs));
      if (test(f, line)) run(body !== undefined ? body : "print", f, line);
    }));
    if (end) run(end, [], "");
    return 0;
  };

  CMDS.source = CMDS["."] = (sh, a) => {
    const n = a[0] && sh.get(a[0]);
    if (!n || n.t !== "f") { sh.err(`bash: ${a[0] || "source"}: No such file or directory\n`); return 1; }
    return sh.runString(n.content);
  };

  const GDB_BANNER = "GNU gdb (Ubuntu 12.1-0ubuntu1~22.04) 12.1\nCopyright (C) 2022 Free Software Foundation, Inc.\nLicense GPLv3+: GNU GPL version 3 or later <http://gnu.org/licenses/gpl.html>\nThis is free software: you are free to change and redistribute it.\nType \"help\" for help.\n";
  const gdbHelp = "List of classes of commands:\n\nbreakpoints -- Making program stop at certain points\ndata -- Examining data\nrunning -- Running the program\nstack -- Examining the stack\n\nCommon commands: break (b), run (r), continue (c), next (n), step (s), finish, print (p), backtrace (bt), frame (f), up, down, list (l), x, info, display, watch, delete, quit (q)\n";

  CMDS.gdb = (sh, a) => {
    const batch = [], rest = [];
    let quiet = false, progArgs = null, isBatch = false;
    for (let i = 0; i < a.length; i++) {
      if (a[i] === "-q" || a[i] === "-quiet" || a[i] === "--quiet") quiet = true;
      else if (a[i] === "-batch" || a[i] === "--batch") { isBatch = true; quiet = true; }
      else if (a[i] === "-ex" || a[i] === "--ex") batch.push(a[++i]);
      else if (a[i] === "--args") { progArgs = a.slice(i + 1); break; }
      else if (a[i].startsWith("-")) continue;
      else rest.push(a[i]);
    }
    const argv = progArgs || rest;
    if (!argv.length) { if (!quiet) sh.emit(GDB_BANNER); sh.err("(give gdb a program to debug, for example: gdb ./prog)\n"); return 1; }
    const path = argv[0];
    const n = sh.get(path);
    if (!n) { sh.err(`${path}: No such file or directory.\n`); return 1; }
    if (!n.binary || !n.prog || typeof CC === "undefined" || !CC.debug) { sh.err(`"${sh.norm(path)}": not in executable format: file format not recognized\n`); return 1; }
    const hasG = (n.prog.flags || []).some(f => /^-g/.test(f));
    const c = CC.compile(n.prog.sources.length === 1 ? n.prog.sources[0].src : n.prog.sources, {
      filename: n.prog.sources[0].name,
      flags: (n.prog.flags || []).concat(hasG ? [] : ["-g"]),
      readFile: p => { const x = sh.get(p) || sh.get(sh.cwd + "/" + p); return x && x.t === "f" ? x.content : null; },
    });
    if (!c.ok) { sh.err(c.errors.join("\n") + "\n"); return 1; }
    if (!quiet) sh.emit(GDB_BANNER);
    sh.emit(`Reading symbols from ${path}...\n`);
    if (!hasG) sh.emit("(No debugging symbols found in " + path + ")\n");
    let progArgv = [path].concat(argv.slice(1));
    let session = null;
    let last = "";
    const displays = [];
    const fresh = () => {
      session = CC.debug(c.program, Object.assign(sh.ccEnv({ argv: progArgv, tty: true, onOut: t => sh.emit(t), onErr: t => sh.err(t) })));
    };
    fresh();
    const out = t => sh.emit(t.endsWith("\n") ? t : t + "\n");
    const srcLine = r => `${r.line}\t${r.srcText}\n`;
    const frameLine = r => `${r.func} (${(r.args || []).map(x => x.name + "=" + x.text).join(", ")}) at ${r.file}:${r.line}`;
    const showDisplays = () => {
      displays.forEach(d => { const r = session.print(d.expr); if (!r.error) out(`${d.id}: ${d.expr} = ${r.value !== undefined ? r.value : r.text.replace(/^\$\d+ = /, "")}`); });
    };
    const report = r => {
      if (!r) return;
      if (r.error) { sh.err(r.error + "\n"); return; }
      switch (r.kind) {
        case "breakpoint": out("\n" + r.text + "\n" + srcLine(r).replace(/\n$/, "")); showDisplays(); break;
        case "step": out(r.newFrame ? r.text + "\n" + srcLine(r).replace(/\n$/, "") : r.text); showDisplays(); break;
        case "finish": out(r.text); showDisplays(); break;
        case "watchpoint": out("\n" + r.text + "\n" + frameLine(r) + "\n" + srcLine(r).replace(/\n$/, "")); showDisplays(); break;
        case "signal": out("\n" + r.text + "\n" + frameLine(r) + "\n" + srcLine(r).replace(/\n$/, "")); break;
        default: out(r.text || "");
      }
    };
    const needLive = () => {
      if (session.state === "new" || session.state === "exited") { sh.err("The program is not being run.\n"); return false; }
      return true;
    };
    const handlers = {
      run: rest0 => {
        if (session.state !== "new") { fresh(); }
        if (rest0) progArgv = [path].concat(rest0.split(/\s+/).filter(Boolean));
        sh.emit(`Starting program: ${sh.norm(path)}${progArgv.length > 1 ? " " + progArgv.slice(1).join(" ") : ""}\n`);
        report(session.run());
      },
      start: () => { sh.emit(`Temporary breakpoint 1 at 0x1131: file ${c.program.files[0]}, line 1.\nStarting program: ${sh.norm(path)}\n`); report(session.start()); },
      cont: () => { if (needLive()) report(session.cont()); },
      next: rest0 => { for (let i = 0, k = Math.max(1, parseInt(rest0, 10) || 1); i < k; i++) { const r = session.next(); report(r); if (!r || r.kind !== "step") break; } },
      step: rest0 => { for (let i = 0, k = Math.max(1, parseInt(rest0, 10) || 1); i < k; i++) { const r = session.step(); report(r); if (!r || r.kind !== "step") break; } },
      finish: () => { if (needLive()) report(session.finish()); },
      until: () => { if (needLive()) report(session.until()); },
    };
    const brk = (spec, temp) => {
      if (!spec) { sh.err("No default breakpoint location.\n"); return; }
      let cond = null;
      const m = /^(.*?)\s+if\s+(.*)$/.exec(spec);
      if (m) { spec = m[1]; cond = m[2]; }
      const id = temp ? session.tbreak(spec) : session.setBreak(spec, cond ? { cond } : undefined);
      if (id === null || id === undefined) { sh.err((session.lastError || `Function "${spec}" not defined.`) + "\n"); return; }
      const b = session.listBreaks().find(x => x.id === id);
      out(`${temp ? "Temporary breakpoint" : "Breakpoint"} ${id} at ${b ? b.address : "0x1131"}: file ${b ? b.file : ""}, line ${b ? b.line : 0}.`);
    };
    const info = rest0 => {
      const [what, ...more] = rest0.trim().split(/\s+/);
      const w = what || "";
      if ("breakpoints".startsWith(w) && w.length >= 1 && w[0] === "b") {
        const bs = session.listBreaks();
        if (!bs.length) { out("No breakpoints or watchpoints."); return; }
        let t = "Num     Type           Disp Enb Address            What\n";
        bs.forEach(b => { t += `${String(b.id).padEnd(8)}${(b.type === "watchpoint" ? "hw watchpoint" : "breakpoint").padEnd(15)}${(b.temp ? "del" : "keep").padEnd(5)}${(b.enabled ? "y" : "n").padEnd(4)}${(b.address || "").padEnd(19)}in ${b.func} at ${b.file}:${b.line}\n`; if (b.hits) t += `\tbreakpoint already hit ${b.hits} time${b.hits > 1 ? "s" : ""}\n`; });
        sh.emit(t);
      } else if (w === "locals") { if (!needLive()) return; const l = session.locals(); if (!l.length) out("No locals."); else out(l.map(x => `${x.name} = ${x.text}`).join("\n")); }
      else if (w === "args") { if (!needLive()) return; const l = session.args(); if (!l.length) out("No arguments."); else out(l.map(x => `${x.name} = ${x.text}`).join("\n")); }
      else if (w === "frame" || w === "f") { if (!needLive()) return; const f = session.frameInfo(); if (f.error) sh.err(f.error + "\n"); else out(f.text); }
      else if (w === "registers" || w === "reg" || w === "r") { if (!needLive()) return; const regs = session.registers(); const want = more.map(x => x.replace(/^\$/, "")); out(regs.filter(r => !want.length || want.includes(r.name)).map(r => r.text).join("\n")); }
      else if (w === "source") { const L = session.currentLocation(); out(L && L.file ? `Current source file is ${L.file}` : "No current source file."); }
      else if (w === "display") { if (!displays.length) out("There are no auto-display expressions now."); else out("Auto-display expressions now in effect:\nNum Enb Expression\n" + displays.map(d => `${d.id}:   y  ${d.expr}`).join("\n")); }
      else if (w === "watchpoints") { const bs = session.listBreaks().filter(b => b.type === "watchpoint"); out(bs.length ? bs.map(b => `${b.id} hw watchpoint ${b.spec}`).join("\n") : "No watchpoints."); }
      else sh.err(`Undefined info command: "${rest0}".  Try "help info".\n`);
    };
    const list = rest0 => {
      let lines;
      if (!rest0 || /^\s*$/.test(rest0)) {
        const cur = session.state === "stopped" || session.state === "dead" ? session.currentLocation() : null;
        if (cur && cur.line) { if (listState.last && listState.after === cur.line) { lines = session.sourceLines(listState.last + 1, listState.last + 10); } else lines = session.listAround(cur.line); }
        else if (listState.last) lines = session.sourceLines(listState.last + 1, listState.last + 10);
        else { const mf = c.program.funcs.find(f => f.name === "main"); const ln = mf ? c.program.LN[mf.bodyPc] || 1 : 1; lines = session.listAround(Math.max(1, ln + 1)); }
        if (cur && cur.line) listState.after = cur.line;
      } else if (/^\d+$/.test(rest0.trim())) lines = session.listAround(+rest0.trim());
      else if (/^(\d+)\s*,\s*(\d+)$/.test(rest0.trim())) { const m = /^(\d+)\s*,\s*(\d+)$/.exec(rest0.trim()); lines = session.sourceLines(+m[1], +m[2]); }
      else { const f = c.program.funcs.find(x => x.name === rest0.trim() && !x.internal); if (!f) { sh.err(`Function "${rest0.trim()}" not defined.\n`); return; } lines = session.listAround(c.program.LN[f.bodyPc] || 1); }
      if (!lines || !lines.length) { sh.err(`Line number ${(listState.last || 0) + 1} out of range; "${c.program.files[0]}" has ${(c.program.sources[0] || "").split("\n").length} lines.\n`); return; }
      listState.last = lines[lines.length - 1].line;
      sh.emit(lines.map(l => `${l.line}\t${l.text}`).join("\n") + "\n");
    };
    const listState = { last: 0, after: 0 };
    const xcmd = (fmtSpec, expr) => {
      if (!needLive()) return;
      const m = /^(\d*)([a-z]*)$/.exec(fmtSpec || "");
      let count = 1, fmt = "x", unit;
      if (m) { if (m[1]) count = +m[1]; m[2].split("").forEach(ch => { if ("bhwg".includes(ch)) unit = ch; else fmt = ch; }); }
      const r = session.examine(expr, count, fmt, unit);
      if (r.error) sh.err(r.error + "\n"); else out(r.text);
    };
    const exec1 = raw => {
      let line = raw.trim();
      if (!line) { line = last; if (!line) return true; }
      else last = /^(n|next|s|step|c|continue)(\s|$)/.test(line) ? line : last;
      const m = /^([A-Za-z_\-]+)(\/\S+)?\s*(.*)$/.exec(line);
      if (!m) { sh.err(`Undefined command: "${line}".  Try "help".\n`); return true; }
      const cmd = m[1], fmtSpec = m[2] ? m[2].slice(1) : "", arg = m[3];
      switch (cmd) {
        case "q": case "quit": case "exit": if (session.state === "stopped") session.kill(); return false;
        case "r": case "run": handlers.run(arg); break;
        case "start": handlers.start(); break;
        case "c": case "cont": case "continue": handlers.cont(); break;
        case "n": case "next": if (needLive()) handlers.next(arg); break;
        case "s": case "step": if (needLive()) handlers.step(arg); break;
        case "u": case "until": handlers.until(); break;
        case "fin": case "finish": handlers.finish(); break;
        case "b": case "br": case "break": brk(arg, false); break;
        case "tb": case "tbreak": brk(arg, true); break;
        case "d": case "delete": { if (/^breakpoints?$/.test(arg) || !arg) session.listBreaks().forEach(b => session.delBreak(b.id)); else arg.split(/\s+/).forEach(x => { if (!session.delBreak(+x)) sh.err(`No breakpoint number ${x}.\n`); }); break; }
        case "disable": arg.split(/\s+/).filter(Boolean).forEach(x => session.enableBreak(+x, false)); break;
        case "enable": arg.split(/\s+/).filter(Boolean).forEach(x => session.enableBreak(+x, true)); break;
        case "watch": { if (!arg) { sh.err("Argument required (expression to compute).\n"); break; } const r = session.watch(arg); if (r && r.error) sh.err(r.error + "\n"); else out(`Hardware watchpoint ${r && r.id ? r.id : "2"}: ${arg}`); break; }
        case "bt": case "backtrace": case "where": if (needLive()) out(session.backtrace()); break;
        case "f": case "frame": if (needLive()) { const r = arg ? session.selectFrame(+arg) : session.curFrame(); if (r && r.error) sh.err(r.error + "\n"); else { const fr = session.where()[session.sel]; out(fr.text + "\n" + fr.line + "\t" + fr.srcText); } } break;
        case "up": if (needLive()) { const r = session.up(); if (r && r.error) sh.err(r.error + "\n"); else { const fr = session.where()[session.sel]; out(fr.text + "\n" + fr.line + "\t" + fr.srcText); } } break;
        case "down": if (needLive()) { const r = session.down(); if (r && r.error) sh.err(r.error + "\n"); else { const fr = session.where()[session.sel]; out(fr.text + "\n" + fr.line + "\t" + fr.srcText); } } break;
        case "p": case "print": case "inspect": case "call": {
          if (!arg) { sh.err("The history is empty.\n"); break; }
          if (session.state === "new" && !/^[&*]?\w+$/.test(arg) ) { }
          const r = session.print(fmtSpec ? "/" + fmtSpec + " " + arg : arg);
          if (r.error) sh.err(r.error + "\n"); else out(r.text);
          break;
        }
        case "x": xcmd(fmtSpec, arg); break;
        case "display": { if (!arg) { showDisplays(); break; } displays.push({ id: displays.length + 1, expr: arg }); if (session.state === "stopped") { const r = session.print(arg); if (!r.error) out(`${displays.length}: ${arg} = ${r.text.replace(/^\$\d+ = /, "")}`); } break; }
        case "undisplay": displays.length = 0; break;
        case "set": {
          const mv = /^var(?:iable)?\s+(.+?)\s*=\s*(.+)$/.exec(arg) || /^([A-Za-z_]\w*(?:\[[^\]]*\]|\.\w+|->\w+)*)\s*=\s*(.+)$/.exec(arg);
          if (/^args\s/.test(arg)) { progArgv = [path].concat(arg.replace(/^args\s+/, "").split(/\s+/).filter(Boolean)); break; }
          if (/^(confirm|pagination|width|height|listsize|print|disassembly-flavor)/.test(arg)) break;
          if (!mv) { sh.err("Undefined set command: \"" + arg + "\".  Try \"help set\".\n"); break; }
          const r = session.setVar(mv[1], mv[2]);
          if (r && r.error) sh.err(r.error + "\n");
          break;
        }
        case "ptype": { const r = session.ptype(arg); if (r.error) sh.err(r.error + "\n"); else out(r.text); break; }
        case "whatis": { const r = session.whatis(arg); if (r.error) sh.err(r.error + "\n"); else out(r.text); break; }
        case "l": case "list": list(arg); break;
        case "i": case "info": info(arg); break;
        case "k": case "kill": { if (needLive()) { out(session.kill().text); } break; }
        case "h": case "help": sh.emit(gdbHelp); break;
        case "echo": sh.emit(arg.replace(/\\n/g, "\n")); break;
        case "shell": case "file": case "directory": case "source": sh.err("(not available in this simulator)\n"); break;
        default: sh.err(`Undefined command: "${cmd}".  Try "help".\n`);
      }
      return true;
    };
    if (isBatch || batch.length) {
      for (const b of batch) { sh.emit(`\n`); if (!exec1(b)) break; }
      return 0;
    }
    sh.sub = {
      prompt: "(gdb) ",
      line: (shell, text) => {
        const keep = exec1(text);
        if (!keep) { shell.sub = null; }
      },
      interrupt: () => { },
    };
    return 0;
  };
  CMDS.gdb.interactive = true;

  CMDS.valgrind = (sh, a) => {
    const rest = a.filter(x => !x.startsWith("-"));
    if (!rest.length) { sh.err("valgrind: no program specified\n"); return 1; }
    const n = sh.get(rest[0]);
    if (!n || !n.prog || typeof CC === "undefined") { sh.err(`valgrind: ${rest[0]}: No such file or directory\n`); return 1; }
    const pid = 4200;
    const tag = `==${pid}== `;
    sh.err(`${tag}Memcheck, a memory error detector\n${tag}Copyright (C) 2002-2022, and GNU GPL'd, by Julian Seward et al.\n${tag}Command: ${rest.join(" ")}\n${tag}\n`);
    const r = sh.runProgram(n.prog, rest, null, { live: true });
    const s = (typeof CC !== "undefined" && CC.lastRunStats) || { heapAllocs: 0, heapFrees: 0, leakedBlocks: 0, leakedBytes: 0 };
    sh.err(`${tag}\n${tag}HEAP SUMMARY:\n${tag}    in use at exit: ${s.leakedBytes} bytes in ${s.leakedBlocks} blocks\n${tag}  total heap usage: ${s.heapAllocs} allocs, ${s.heapFrees} frees${s.heapBytes ? ", " + s.heapBytes + " bytes allocated" : ""}\n${tag}\n`);
    if (s.leakedBlocks) sh.err(`${tag}LEAK SUMMARY:\n${tag}   definitely lost: ${s.leakedBytes} bytes in ${s.leakedBlocks} blocks\n${tag}\n${tag}For lists of detected and suppressed errors, rerun with: -s\n${tag}ERROR SUMMARY: ${s.leakedBlocks} errors from ${s.leakedBlocks} contexts (suppressed: 0 from 0)\n`);
    else sh.err(`${tag}All heap blocks were freed -- no leaks are possible\n${tag}\n${tag}ERROR SUMMARY: 0 errors from 0 contexts (suppressed: 0 from 0)\n`);
    return r.status;
  };

  function pyTranslate(src) {
    const lines = src.replace(/\r/g, "").split("\n");
    const out = [];
    const stack = [0];
    const names = new Set();
    const xp = e => {
      const strs = [];
      let t = e.replace(/f(["'])((?:\\.|(?!\1).)*)\1/g, (m, q, body) => { strs.push("`" + body.replace(/`/g, "\\`").replace(/\{([^}]*)\}/g, (mm, ex) => "${str(" + xp(ex) + ")}") + "`"); return `\u0001${strs.length - 1}\u0002`; });
      t = t.replace(/(["'])((?:\\.|(?!\1).)*)\1/g, m => { strs.push(m); return `\u0001${strs.length - 1}\u0002`; });
      t = t.replace(/\bTrue\b/g, "true").replace(/\bFalse\b/g, "false").replace(/\bNone\b/g, "null").replace(/\band\b/g, "&&").replace(/\bor\b/g, "||").replace(/\bnot\b/g, "!").replace(/\bis not\b/g, "!==").replace(/\bis\b/g, "===");
      t = t.replace(/([\w\)\]\.]+)\s*\/\/\s*([\w\(\.]+)/g, "Math.floor($1/$2)");
      t = t.replace(/(\w+)\s*==\s*/g, "$1 === ").replace(/!=(?!=)/g, "!==").replace(/ ={3} =/g, " ===");
      t = t.replace(/\u0001(\d+)\u0002/g, (m, i) => strs[+i]);
      return t;
    };
    lines.forEach(raw => {
      if (/^\s*(#.*)?$/.test(raw)) return;
      const indent = raw.match(/^\s*/)[0].replace(/\t/g, "    ").length;
      while (indent < stack[stack.length - 1]) { stack.pop(); out.push("}"); }
      let l = raw.trim().replace(/\s+#.*$/, "");
      if (/^import\s|^from\s/.test(l)) return;
      let m;
      if ((m = l.match(/^(if|elif|while)\s+(.*):$/))) { const kw = m[1] === "elif" ? "else if" : m[1]; out.push(`${kw} (${xp(m[2])}) {`); stack.push(indent + 1); return; }
      if (/^else\s*:$/.test(l)) { out.push("else {"); stack.push(indent + 1); return; }
      if ((m = l.match(/^for\s+(\w+)\s+in\s+(.*):$/))) { names.add(m[1]); out.push(`for (${m[1]} of iter(${xp(m[2])})) {`); stack.push(indent + 1); return; }
      if ((m = l.match(/^def\s+(\w+)\((.*)\):$/))) { out.push(`function ${m[1]}(${m[2]}) {`); stack.push(indent + 1); return; }
      if ((m = l.match(/^(\w+)\s*(\+=|-=|\*=|\/=|%=|=)\s*(.*)$/)) && !/^\w+\s*==/.test(l)) { names.add(m[1]); out.push(`${m[1]} ${m[2]} ${xp(m[3])};`); return; }
      if (/^(pass)$/.test(l)) return;
      if (/^break$|^continue$/.test(l)) { out.push(l + ";"); return; }
      if ((m = l.match(/^return(?:\s+(.*))?$/))) { out.push(`return ${m[1] ? xp(m[1]) : ""};`); return; }
      out.push(xp(l) + ";");
    });
    while (stack.length > 1) { stack.pop(); out.push("}"); }
    return `let ${[...names].join(", ") || "_"};\n` + out.join("\n");
  }

  P.runPython = function (src, args, input) {
    let js;
    try { js = pyTranslate(src); } catch (e) { this.err("  File \"<stdin>\"\nSyntaxError: invalid syntax\n"); return 1; }
    const sh = this;
    const pos = input ? { text: input.text, pos: input.pos } : { text: "", pos: 0 };
    const pyStr = v => (v === true ? "True" : v === false ? "False" : v === null || v === undefined ? "None" : Array.isArray(v) ? "[" + v.map(pyRepr).join(", ") + "]" : String(v));
    const pyRepr = v => (typeof v === "string" ? `'${v}'` : pyStr(v));
    const env = {
      print: (...xs) => { sh.emit(xs.map(pyStr).join(" ") + "\n"); },
      input: prompt => {
        if (prompt !== undefined) sh.emit(String(prompt));
        if (pos.pos >= pos.text.length) { throw { eof: true }; }
        let j = pos.text.indexOf("\n", pos.pos);
        if (j < 0) j = pos.text.length;
        const line = pos.text.slice(pos.pos, j);
        pos.pos = j + 1;
        return line;
      },
      int: v => { const n = parseInt(v, 10); if (isNaN(n)) throw { py: `ValueError: invalid literal for int() with base 10: '${v}'` }; return n; },
      float: v => { const n = parseFloat(v); if (isNaN(n)) throw { py: `ValueError: could not convert string to float: '${v}'` }; return n; },
      str: v => pyStr(v),
      len: v => v.length,
      abs: Math.abs, min: Math.min, max: Math.max,
      sum: v => [...v].reduce((x, y) => x + y, 0),
      range: (a, b, c) => { const out = []; let s = 0, e = a, st = 1; if (b !== undefined) { s = a; e = b; } if (c !== undefined) st = c; for (let i = s; st > 0 ? i < e : i > e; i += st) out.push(i); return out; },
      iter: v => (typeof v === "string" ? [...v] : v),
      sys: { argv: [sh.script].concat(args), exit: c => { throw { exit: c || 0 }; }, stdin: { read: () => { const t = pos.text.slice(pos.pos); pos.pos = pos.text.length; return t; }, readline: () => { if (pos.pos >= pos.text.length) return ""; let j = pos.text.indexOf("\n", pos.pos); if (j < 0) j = pos.text.length - 1; const l = pos.text.slice(pos.pos, j + 1); pos.pos = j + 1; return l; } } },
      Math,
    };
    try {
      Function(...Object.keys(env), `"use strict"; ${js}`)(...Object.values(env));
      return 0;
    } catch (e) {
      if (e && e.exit !== undefined) return e.exit;
      if (e && e.eof) { this.err("Traceback (most recent call last):\nEOFError: EOF when reading a line\n"); return 1; }
      if (e && e.py) { this.err(`Traceback (most recent call last):\n${e.py}\n`); return 1; }
      this.err(`Traceback (most recent call last):\n${e && e.name ? e.name : "Error"}: ${e && e.message ? e.message : e}\n`);
      return 1;
    }
  };
  CMDS.python3 = CMDS.python = (sh, a, input) => {
    if (!a.length) { sh.err("(interactive Python is not simulated: run a script, for example python3 hello.py)\n"); return 1; }
    const n = sh.get(a[0]);
    if (!n || n.t !== "f") { sh.err(`python3: can't open file '${a[0]}': [Errno 2] No such file or directory\n`); return 2; }
    return sh.runPython(n.content, a.slice(1), input || sh.inh[sh.inh.length - 1] || null);
  };

  const ASCII_NAMES = ["NUL", "SOH", "STX", "ETX", "EOT", "ENQ", "ACK", "BEL", "BS", "HT", "LF", "VT", "FF", "CR", "SO", "SI", "DLE", "DC1", "DC2", "DC3", "DC4", "NAK", "SYN", "ETB", "CAN", "EM", "SUB", "ESC", "FS", "GS", "RS", "US"];
  const asciiPage = () => {
    const rows = [];
    for (let i = 0; i < 128; i += 4) {
      const cell = c => `${c.toString(8).padStart(3, "0")} ${c.toString(16).padStart(2, "0").toUpperCase()}  ${String(c).padStart(3)}  ${c < 32 ? ASCII_NAMES[c] : c === 32 ? "SP" : c === 127 ? "DEL" : String.fromCharCode(c)}`;
      rows.push("  " + [0, 1, 2, 3].map(k => cell(i + k).padEnd(18)).join(""));
    }
    return "ASCII(7)\n\nNAME\n       ascii - ASCII character set encoded in octal, decimal, and hexadecimal\n\nDESCRIPTION\n       Oct Hex Dec Char\n" + rows.join("\n") + "\n";
  };

  const SIG_TABLE = [["SIGHUP", 1, "Term", "Hangup detected on controlling terminal"], ["SIGINT", 2, "Term", "Interrupt from keyboard (Ctrl+C)"], ["SIGQUIT", 3, "Core", "Quit from keyboard"], ["SIGILL", 4, "Core", "Illegal instruction"], ["SIGABRT", 6, "Core", "Abort signal from abort(3)"], ["SIGFPE", 8, "Core", "Floating-point exception"], ["SIGKILL", 9, "Term", "Kill signal (cannot be caught or ignored)"], ["SIGSEGV", 11, "Core", "Invalid memory reference"], ["SIGPIPE", 13, "Term", "Broken pipe: write to pipe with no readers"], ["SIGALRM", 14, "Term", "Timer signal from alarm(2)"], ["SIGTERM", 15, "Term", "Termination signal"], ["SIGUSR1", 10, "Term", "User-defined signal 1"], ["SIGUSR2", 12, "Term", "User-defined signal 2"], ["SIGCHLD", 17, "Ign", "Child stopped or terminated"], ["SIGCONT", 18, "Cont", "Continue if stopped"], ["SIGSTOP", 19, "Stop", "Stop process (cannot be caught or ignored)"]];
  const sigPage = () => "SIGNAL(7)\n\nNAME\n       signal - overview of signals\n\nDESCRIPTION\n       Standard signals (x86-64 Linux numbers):\n\n       Signal     Value   Action   Comment\n" + SIG_TABLE.map(s => `       ${s[0].padEnd(10)} ${String(s[1]).padStart(5)}   ${s[2].padEnd(6)}   ${s[3]}`).join("\n") + "\n\n       Term = terminate the process, Core = terminate and dump core, Ign = ignore, Stop = stop the process, Cont = continue.\n       SIGKILL and SIGSTOP cannot be caught, blocked or ignored.\n       Standard signals are not queued: if the same signal is sent twice before it is delivered, the process may see it only once.\n";

  const page = (name, sec, syn, desc, extra) => `${name.toUpperCase()}(${sec})\n\nNAME\n       ${desc[0]}\n\nSYNOPSIS\n${syn.map(s => "       " + s).join("\n")}\n\nDESCRIPTION\n${desc.slice(1).map(s => "       " + s).join("\n")}\n${extra ? "\n" + extra.map(s => "       " + s).join("\n") + "\n" : ""}`;
  const MANX = {
    "ascii": asciiPage(),
    "signal.7": sigPage(),
    "signal.2": page("signal", 2, ["#include <signal.h>", "typedef void (*sighandler_t)(int);", "sighandler_t signal(int signum, sighandler_t handler);"], ["signal - ANSI C signal handling", "Sets the disposition of the signal signum to handler, which is SIG_IGN, SIG_DFL, or the address of a programmer-defined function that takes one int argument and returns void.", "SIGKILL and SIGSTOP cannot be caught or ignored."], ["RETURN VALUE", "signal() returns the previous value of the signal handler, or SIG_ERR on error."]),
    "kill.2": page("kill", 2, ["#include <signal.h>", "int kill(pid_t pid, int sig);"], ["kill - send signal to a process", "Sends the signal sig to the process pid. If sig is 0 no signal is sent but error checking is still performed."], ["RETURN VALUE", "On success zero is returned. On error -1 is returned and errno is set."]),
    "fork.2": page("fork", 2, ["#include <unistd.h>", "pid_t fork(void);"], ["fork - create a child process", "fork() creates a new process by duplicating the calling process. The child has its own copy of the parent's memory, and the same open file descriptors."], ["RETURN VALUE", "On success the PID of the child is returned in the parent, and 0 is returned in the child. On failure -1 is returned in the parent and errno is set."]),
    "wait.2": page("wait", 2, ["#include <sys/wait.h>", "pid_t wait(int *wstatus);", "pid_t waitpid(pid_t pid, int *wstatus, int options);"], ["wait, waitpid - wait for a child to change state", "wait() blocks until one of the children terminates. waitpid() can wait for a particular child (pid) or any child (-1) and accepts options such as WNOHANG.", "Inspect wstatus with WIFEXITED(), WEXITSTATUS(), WIFSIGNALED() and WTERMSIG()."], ["RETURN VALUE", "The PID of the child whose state changed, or -1 on error."]),
    "pipe.2": page("pipe", 2, ["#include <unistd.h>", "int pipe(int pipefd[2]);"], ["pipe - create a pipe", "pipe() creates a unidirectional data channel. pipefd[0] refers to the read end and pipefd[1] to the write end. Data written to the write end is buffered by the kernel until read."], ["RETURN VALUE", "On success zero is returned. On error -1 is returned and errno is set."]),
    "open.2": page("open", 2, ["#include <fcntl.h>", "int open(const char *pathname, int flags);", "int open(const char *pathname, int flags, mode_t mode);"], ["open - open a file and return a file descriptor", "flags must include one of O_RDONLY, O_WRONLY or O_RDWR. Others: O_CREAT (create if missing, mode sets permissions), O_TRUNC (truncate to zero length), O_APPEND (writes go to the end)."], ["RETURN VALUE", "The new file descriptor (the lowest unused number), or -1 on error with errno set."]),
    "read.2": page("read", 2, ["#include <unistd.h>", "ssize_t read(int fd, void *buf, size_t count);"], ["read - read from a file descriptor", "Attempts to read up to count bytes from fd into buf."], ["RETURN VALUE", "The number of bytes read (0 means end of file), or -1 on error."]),
    "write.2": page("write", 2, ["#include <unistd.h>", "ssize_t write(int fd, const void *buf, size_t count);"], ["write - write to a file descriptor", "Writes up to count bytes from buf to fd."], ["RETURN VALUE", "The number of bytes written, or -1 on error."]),
    "close.2": page("close", 2, ["#include <unistd.h>", "int close(int fd);"], ["close - close a file descriptor", "Closes a file descriptor so that it no longer refers to any file and may be reused."]),
    "dup2.2": page("dup2", 2, ["#include <unistd.h>", "int dup2(int oldfd, int newfd);"], ["dup2 - duplicate a file descriptor", "Makes newfd a copy of oldfd, closing newfd first if necessary."]),
    "execvp.3": page("exec", 3, ["#include <unistd.h>", "int execl(const char *path, const char *arg, ... /* (char *) NULL */);", "int execvp(const char *file, char *const argv[]);"], ["execl, execvp - execute a program", "Replaces the current process image with a new one. The exec functions only return if an error occurred; the return value is -1 and errno is set."]),
    "exec.3": null,
    "malloc.3": page("malloc", 3, ["#include <stdlib.h>", "void *malloc(size_t size);", "void free(void *ptr);", "void *calloc(size_t nmemb, size_t size);", "void *realloc(void *ptr, size_t size);"], ["malloc, free, calloc, realloc - allocate and free dynamic memory", "malloc() allocates size bytes and returns a pointer to the uninitialised memory. calloc() zeroes it. free() releases memory previously returned by one of these functions; freeing twice is undefined behaviour."], ["RETURN VALUE", "malloc, calloc and realloc return a pointer to the allocated memory, or NULL on error."]),
    "printf.3": page("printf", 3, ["#include <stdio.h>", "int printf(const char *format, ...);"], ["printf - formatted output", "Conversions: %d int, %u unsigned, %ld long, %zu size_t, %c char, %s string, %f double, %x hex, %o octal, %p pointer, %% a percent sign. Flags: - (left align) 0 (zero pad) + (sign); width and .precision follow, for example %5.2f."]),
    "fopen.3": page("fopen", 3, ["#include <stdio.h>", "FILE *fopen(const char *pathname, const char *mode);"], ["fopen - open a stream", "Modes: r (read), r+ (read and write), w (write, truncate or create), w+ (read and write, truncate or create), a (append), a+ (read and append)."], ["RETURN VALUE", "A FILE pointer, or NULL on error with errno set."]),
    "errno.3": page("errno", 3, ["#include <errno.h>"], ["errno - number of last error", "A thread-local integer set by system calls and library functions on failure. Common values: ENOENT (2) no such file, EACCES (13) permission denied, EEXIST (17), EINTR (4) interrupted, EAGAIN (11), EPIPE (32), EBADF (9). Use perror() or strerror() to print them."]),
    "pthread_create.3": page("pthread_create", 3, ["#include <pthread.h>", "int pthread_create(pthread_t *thread, const pthread_attr_t *attr, void *(*start_routine)(void *), void *arg);"], ["pthread_create - create a new thread", "Starts a new thread in the calling process executing start_routine(arg). Compile with -lpthread. Returns 0 on success."]),
    "pthread_mutex_lock.3": page("pthread_mutex_lock", 3, ["#include <pthread.h>", "int pthread_mutex_lock(pthread_mutex_t *mutex);", "int pthread_mutex_unlock(pthread_mutex_t *mutex);"], ["pthread_mutex_lock, pthread_mutex_unlock - lock and unlock a mutex", "lock blocks until the mutex is available. Initialise with PTHREAD_MUTEX_INITIALIZER or pthread_mutex_init."]),
    "sem_init.3": page("sem_init", 3, ["#include <semaphore.h>", "int sem_init(sem_t *sem, int pshared, unsigned int value);", "int sem_wait(sem_t *sem);", "int sem_post(sem_t *sem);"], ["sem_init, sem_wait, sem_post - semaphores", "sem_wait decrements the semaphore, blocking while it is zero. sem_post increments it and wakes a waiter."]),
    "qsort.3": page("qsort", 3, ["#include <stdlib.h>", "void qsort(void *base, size_t nmemb, size_t size, int (*compar)(const void *, const void *));"], ["qsort - sort an array", "The comparison function must return a negative number, zero or a positive number if the first argument is less than, equal to or greater than the second."]),
    "mkfifo.3": page("mkfifo", 3, ["#include <sys/stat.h>", "int mkfifo(const char *pathname, mode_t mode);"], ["mkfifo - make a FIFO special file (a named pipe)", "Creates a FIFO. Opening it for reading blocks until another process opens it for writing."]),
  };
  MANX["exec.3"] = MANX["execvp.3"];
  const MAN_ALIAS = { fork: "fork.2", wait: "wait.2", waitpid: "wait.2", pipe: "pipe.2", open: "open.2", read: "read.2", write: "write.2", close: "close.2", dup2: "dup2.2", execvp: "execvp.3", execl: "execvp.3", exec: "execvp.3", malloc: "malloc.3", free: "malloc.3", calloc: "malloc.3", realloc: "malloc.3", printf: "printf.3", fopen: "fopen.3", errno: "errno.3", perror: "errno.3", pthread_create: "pthread_create.3", pthread_join: "pthread_create.3", pthread_mutex_lock: "pthread_mutex_lock.3", pthread_mutex_unlock: "pthread_mutex_lock.3", sem_init: "sem_init.3", sem_wait: "sem_init.3", sem_post: "sem_init.3", qsort: "qsort.3", mkfifo: "mkfifo.3", signal: "signal.2", kill: "kill.2", ascii: "ascii" };
  const SIMPLE = {
    gcc: "GCC(1)\n\nNAME\n       gcc - GNU C compiler\n\nSYNOPSIS\n       gcc [options] file...\n\nOPTIONS\n       -o file   write output to file\n       -c        compile and assemble only, do not link (produces .o)\n       -E        stop after preprocessing\n       -S        stop after compiling, produce assembly (.s)\n       -g        include debugging information (for gdb)\n       -Wall     enable most warnings\n       -std=c11  choose the C standard\n       -lm       link the maths library\n       -lpthread link the POSIX threads library\n       -DNAME    define a macro\n",
    make: "MAKE(1)\n\nNAME\n       make - build programs from a Makefile\n\nSYNOPSIS\n       make [target...]\n\nDESCRIPTION\n       Reads Makefile (or makefile). A rule is target: prerequisites followed by recipe lines that start with a TAB. A target is rebuilt when it does not exist or a prerequisite is newer. VAR=value defines a variable, used as $(VAR).\n",
    gdb: "GDB(1)\n\nNAME\n       gdb - the GNU debugger\n\nSYNOPSIS\n       gdb program\n\nCOMMANDS\n       break f|line  run  next  step  continue  finish  print expr  x/NFU addr  backtrace  info frame  info locals  list  quit\n",
    git: "GIT(1)\n\nNAME\n       git - the stupid content tracker\n\nCOMMANDS\n       init add status commit log diff branch checkout merge remote push pull clone restore reset\n",
    nano: "NANO(1)\n\nNAME\n       nano - Nano's ANOther editor\n\nSYNOPSIS\n       nano [file]\n\nKEYS\n       ^O write out   ^X exit   ^K cut line   ^U paste   ^W search   ^G help   (^ means Ctrl)\n",
    vim: "VIM(1)\n\nNAME\n       vim - Vi IMproved, a programmer's text editor\n\nSYNOPSIS\n       vim [file]\n\nKEYS\n       i insert   Esc normal mode   :w write   :q quit   :q! quit without saving   :wq write and quit   dd delete line   yy copy line   p paste   u undo   /text search\n",
    ps: "PS(1)\n\nNAME\n       ps - report a snapshot of the current processes\n\nSYNOPSIS\n       ps [-A] [aux]\n\nDESCRIPTION\n       -A lists every process. Combine with grep to find one: ps -A | grep name\n",
    kill: "KILL(1)\n\nNAME\n       kill - send a signal to a process\n\nSYNOPSIS\n       kill [-signal] pid...\n       kill -l\n",
    grep: "GREP(1)\n\nNAME\n       grep - print lines that match patterns\n\nSYNOPSIS\n       grep [OPTION]... PATTERN [FILE]...\n\nOPTIONS\n       -i ignore case  -v invert match  -c count  -n line numbers  -r recursive\n",
    wc: "WC(1)\n\nNAME\n       wc - print newline, word, and byte counts\n\nOPTIONS\n       -l lines  -w words  -c bytes\n",
    find: "FIND(1)\n\nNAME\n       find - search for files in a directory hierarchy\n\nSYNOPSIS\n       find [path] [-maxdepth N] [-type f|d] [-name pattern]\n",
    diff: "DIFF(1)\n\nNAME\n       diff - compare files line by line\n\nDESCRIPTION\n       No output means the files are identical (exit status 0).\n",
    sort: "SORT(1)\n\nNAME\n       sort - sort lines of text files\n\nOPTIONS\n       -r reverse  -n numeric  -u unique\n",
    head: "HEAD(1)\n\nNAME\n       head - output the first part of files\n\nOPTIONS\n       -n N first N lines\n",
    tail: "TAIL(1)\n\nNAME\n       tail - output the last part of files\n\nOPTIONS\n       -n N last N lines\n",
    mkdir: "MKDIR(1)\n\nNAME\n       mkdir - make directories\n\nOPTIONS\n       -p make parent directories as needed\n",
    rm: "RM(1)\n\nNAME\n       rm - remove files or directories\n\nOPTIONS\n       -r recursive  -f force\n",
    mv: "MV(1)\n\nNAME\n       mv - move (rename) files\n",
    touch: "TOUCH(1)\n\nNAME\n       touch - change file timestamps, creating the file if it does not exist\n",
    cat: "CAT(1)\n\nNAME\n       cat - concatenate files and print on the standard output\n",
    echo: "ECHO(1)\n\nNAME\n       echo - display a line of text\n\nOPTIONS\n       -n no trailing newline   -e interpret backslash escapes\n",
    valgrind: "VALGRIND(1)\n\nNAME\n       valgrind - a suite of tools for debugging and profiling programs\n\nSYNOPSIS\n       valgrind [options] program [args]\n\nDESCRIPTION\n       The default tool, memcheck, reports memory leaks and invalid memory use. Compile with -g for line numbers.\n",
  };
  const baseMan = CMDS.man;
  CMDS.man = (sh, a) => {
    const args = a.filter(x => !x.startsWith("-"));
    if (!args.length) { sh.err("What manual page do you want?\nFor example, try 'man man'.\n"); return 1; }
    let sec = null, name = args[0];
    if (/^\d$/.test(args[0]) && args[1]) { sec = args[0]; name = args[1]; }
    const key = sec ? `${name}.${sec}` : null;
    if (key && MANX[key]) { sh.emit(MANX[key]); return 0; }
    if (!sec && MAN_ALIAS[name] && MANX[MAN_ALIAS[name]]) { sh.emit(MANX[MAN_ALIAS[name]]); return 0; }
    if (!sec && SIMPLE[name]) { sh.emit(SIMPLE[name]); return 0; }
    if (sec && SIMPLE[name]) { sh.emit(SIMPLE[name]); return 0; }
    const r = baseMan(sh, [name], null);
    return r;
  };

  P.history_dump = null;
})(typeof window !== "undefined" ? window : globalThis);
