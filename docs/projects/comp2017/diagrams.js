(function (g) {
  "use strict";

  var list = [];
  var defs = {};
  var P = "x";
  var KINDS = ["n", "acc", "bad", "warn", "ok", "cyan"];

  function esc(s) {
    return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }
  function num(v) { return Math.round(v * 10) / 10; }

  function T(x, y, s, m, a) {
    return '<text x="' + num(x) + '" y="' + num(y) + '" class="dg-t' + (m ? " " + m : "") + '"' + (a ? ' text-anchor="' + a + '"' : "") + ">" + esc(s) + "</text>";
  }
  function TR(x, y, s, m) {
    return '<text x="' + x + '" y="' + y + '" transform="rotate(-90 ' + x + " " + y + ')" class="dg-t' + (m ? " " + m : "") + '" text-anchor="middle">' + esc(s) + "</text>";
  }
  function TL(x, y, lines, m, a, lh) {
    lh = lh || 16;
    var o = "";
    for (var i = 0; i < lines.length; i++) {
      var it = lines[i];
      var s = it, mm = m || "";
      if (Array.isArray(it)) { s = it[0]; mm = (m ? m + " " : "") + (it[1] || ""); }
      o += T(x, y + i * lh, s, mm, a);
    }
    return o;
  }
  function R(x, y, w, h, k, rx) {
    return '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" rx="' + (rx == null ? 6 : rx) + '" class="dg-box' + (k ? " dg-" + k : "") + '"/>';
  }
  function BX(x, y, w, h, k, lines, m, lh) {
    lines = [].concat(lines);
    lh = lh || 16;
    var y0 = y + h / 2 - ((lines.length - 1) * lh) / 2 + 4.5;
    return R(x, y, w, h, k) + TL(x + w / 2, y0, lines, m, "middle", lh);
  }
  function mk(k) { return "url(#dg-mk-" + P + "-" + (k || "n") + ")"; }
  function A(x1, y1, x2, y2, k, dash) {
    return '<line x1="' + num(x1) + '" y1="' + num(y1) + '" x2="' + num(x2) + '" y2="' + num(y2) + '" class="dg-arrow' + (k ? " dg-a-" + k : "") + (dash ? " dg-dash" : "") + '" marker-end="' + mk(k) + '"/>';
  }
  function AP(d, k, dash) {
    return '<path d="' + d + '" class="dg-arrow' + (k ? " dg-a-" + k : "") + (dash ? " dg-dash" : "") + '" marker-end="' + mk(k) + '"/>';
  }
  function L(x1, y1, x2, y2, dash, c) {
    return '<line x1="' + num(x1) + '" y1="' + num(y1) + '" x2="' + num(x2) + '" y2="' + num(y2) + '" class="dg-ln' + (dash ? " dg-dash" : "") + (c ? " " + c : "") + '"/>';
  }
  function LP(d, c) { return '<path d="' + d + '" class="dg-ln' + (c ? " " + c : "") + '"/>'; }

  function def(id, title, caption, topic, w, h, label, fn) {
    list.push({ id: id, title: title, caption: caption, topic: topic });
    defs[id] = { w: w, h: h, label: label, fn: fn };
  }

  function wrap(id) {
    var d = defs[id];
    if (!d) return "";
    P = id;
    var body = d.fn();
    var m = "<defs>";
    for (var i = 0; i < KINDS.length; i++) {
      var k = KINDS[i];
      m += '<marker id="dg-mk-' + id + "-" + k + '" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" class="dg-mkp' + (k === "n" ? "" : " dg-mkp-" + k) + '"/></marker>';
    }
    m += "</defs>";
    return '<svg xmlns="http://www.w3.org/2000/svg" class="dg-svg" viewBox="0 0 ' + d.w + " " + d.h + '" width="100%" role="img" aria-label="' + esc(d.label) + '">' + m + body + "</svg>";
  }

  var CSS = (function () {
    var c = "";
    c += ".dg-figure{margin:0 0 20px;padding:14px;background:var(--k-panel);border:1px solid var(--k-line);border-radius:10px}";
    c += ".dg-figure figcaption{font:13px/1.55 var(--sans);color:var(--k-dim);margin-top:10px}";
    c += ".dg-svg{display:block;width:100%;height:auto}";
    c += ".dg-t{font-family:var(--sans);font-size:13px;fill:var(--k-ink)}";
    c += ".dg-m{font-family:var(--mono);font-size:12.5px}";
    c += ".dg-b{font-weight:700}";
    c += ".dg-h{font-weight:700;font-size:14px}";
    c += ".dg-s{font-size:11.5px}";
    c += ".dg-d{fill:var(--k-dim)}";
    c += ".dg-f{fill:var(--k-faint)}";
    c += ".dg-c-acc{fill:var(--k-accent)}.dg-c-bad{fill:var(--k-bad)}.dg-c-warn{fill:var(--k-warn)}.dg-c-ok{fill:var(--k-ok)}.dg-c-cyan{fill:var(--k-cyan)}.dg-c-kw{fill:var(--k-kw)}";
    c += ".dg-box{fill:var(--k-bg);stroke:var(--k-line);stroke-width:1.3}";
    c += ".dg-mut{fill:var(--k-panel2)}";
    var K = { acc: "--k-accent", ok: "--k-ok", warn: "--k-warn", bad: "--k-bad", cyan: "--k-cyan", kw: "--k-kw" };
    var alias = { stack: "cyan", heap: "acc", static: "warn", code: "kw", kernel: "bad" };
    var k;
    for (k in K) {
      c += ".dg-" + k + "{fill:var(--k-panel2);fill:color-mix(in srgb," + "var(" + K[k] + ") 20%,var(--k-bg));stroke:var(" + K[k] + ")}";
      c += ".dg-a-" + k + "{stroke:var(" + K[k] + ")}.dg-mkp-" + k + "{fill:var(" + K[k] + ")}";
    }
    for (k in alias) {
      c += ".dg-" + k + "{fill:var(--k-panel2);fill:color-mix(in srgb,var(" + K[alias[k]] + ") 20%,var(--k-bg));stroke:var(" + K[alias[k]] + ")}";
      c += ".dg-region-" + k + "{fill:var(--k-panel2);fill:color-mix(in srgb,var(" + K[alias[k]] + ") 20%,var(--k-bg));stroke:var(" + K[alias[k]] + ")}";
    }
    c += ".dg-hatch{fill:var(--k-panel2);fill:color-mix(in srgb,var(--k-warn) 14%,var(--k-bg));stroke:var(--k-warn);stroke-dasharray:5 3}";
    c += ".dg-ghost{fill:none;stroke:var(--k-faint);stroke-dasharray:5 4}";
    c += ".dg-box-accent{fill:var(--k-panel2);fill:color-mix(in srgb,var(--k-accent) 20%,var(--k-bg));stroke:var(--k-accent)}";
    c += ".dg-box-warn{fill:var(--k-panel2);fill:color-mix(in srgb,var(--k-warn) 20%,var(--k-bg));stroke:var(--k-warn)}";
    c += ".dg-box-bad{fill:var(--k-panel2);fill:color-mix(in srgb,var(--k-bad) 20%,var(--k-bg));stroke:var(--k-bad)}";
    c += ".dg-label{font-family:var(--sans);font-size:13px;fill:var(--k-ink)}";
    c += ".dg-mono{font-family:var(--mono);font-size:12.5px}";
    c += ".dg-dim{fill:var(--k-dim)}";
    c += ".dg-arrow{fill:none;stroke:var(--k-dim);stroke-width:1.6}";
    c += ".dg-ln{fill:none;stroke:var(--k-line);stroke-width:1.4}";
    c += ".dg-grid{fill:none;stroke:var(--k-line);stroke-width:1;opacity:.6}";
    c += ".dg-axis{fill:none;stroke:var(--k-dim);stroke-width:1.5}";
    c += ".dg-dash{stroke-dasharray:6 4}";
    c += ".dg-dot{stroke-dasharray:2 4}";
    c += ".dg-mkp{fill:var(--k-dim)}";
    c += ".dg-arrowhead{fill:var(--k-dim)}";
    c += ".dg-ln-ideal{fill:none;stroke:var(--k-dim);stroke-width:2;stroke-dasharray:7 5}";
    c += ".dg-ln-1{fill:none;stroke:var(--k-accent);stroke-width:2.2}";
    c += ".dg-ln-2{fill:none;stroke:var(--k-cyan);stroke-width:2.2}";
    c += ".dg-ln-3{fill:none;stroke:var(--k-warn);stroke-width:2.2}";
    c += ".dg-pt-1{fill:var(--k-accent)}.dg-pt-2{fill:var(--k-cyan)}.dg-pt-3{fill:var(--k-warn)}";
    c += ".dg-swatch{stroke-width:1.3}";
    return c;
  })();

  /* ---------------- unix ---------------- */

  def("unix-layers", "Layers of a Unix system",
    "Each layer only talks to the one next to it. Programs never touch the hardware directly: they ask the kernel through system calls.",
    "unix", 720, 330,
    "Four stacked layers: the user, the shell and programs, the kernel, and the hardware, joined by arrows labelled commands, system calls and device access.",
    function () {
      var o = "";
      var rows = [
        ["User", "types commands, reads the output", "acc"],
        ["Shell and programs", "bash parses a line, then runs ls, grep, gcc", ""],
        ["Kernel", "processes, memory, files, devices", "kernel"],
        ["Hardware", "CPU, RAM, disk, keyboard, devices under /dev", "mut"]
      ];
      var arrows = ["command line", "system calls (trap, privilege check)", "device drivers"];
      for (var i = 0; i < 4; i++) {
        var y = 14 + i * 80;
        o += BX(150, y, 440, 56, rows[i][2], [[rows[i][0], "dg-b"], [rows[i][1], "dg-d dg-s"]]);
        if (i < 3) {
          o += A(250, y + 56, 250, y + 80, "");
          o += T(264, y + 72, arrows[i], "dg-d dg-s");
        }
      }
      o += T(138, 64, "user space", "dg-d dg-s", "end");
      o += T(138, 224, "kernel space", "dg-d dg-s", "end");
      o += T(138, 304, "machine", "dg-d dg-s", "end");
      return o;
    });

  def("fs-tree", "The Unix filesystem tree",
    "Everything hangs off the single root /. Devices and even live system information show up as files in /dev and /proc.",
    "unix", 720, 360,
    "A tree with the root directory at the top and eight subdirectories: home, bin, boot, lib, dev, proc, usr and etc, with the home folders documents, downloads, desktop and pictures below home.",
    function () {
      var o = "";
      var names = ["home", "bin", "boot", "lib", "dev", "proc", "usr", "etc"];
      o += BX(330, 12, 60, 32, "acc", "/", "dg-m dg-b");
      o += L(360, 44, 360, 62);
      o += L(59, 62, 59 + 7 * 84, 62);
      for (var i = 0; i < 8; i++) {
        var x = 23 + i * 84;
        o += L(x + 36, 62, x + 36, 82);
        o += BX(x, 82, 72, 30, i === 0 ? "cyan" : "mut", names[i], "dg-m");
      }
      o += L(36, 112, 36, 262);
      var sub = ["documents", "downloads", "desktop", "pictures"];
      for (var j = 0; j < 4; j++) {
        var y = 134 + j * 40;
        o += L(36, y + 14, 52, y + 14);
        o += BX(52, y, 108, 28, "", sub[j], "dg-m dg-s");
      }
      var d = [
        ["/home", "one folder per user"],
        ["/bin", "binary executables (ls, cat, gcc)"],
        ["/boot", "separate boot partition (lsblk)"],
        ["/lib", "shared libraries, kernel modules"],
        ["/dev", "devices appear as files (ls /dev)"],
        ["/proc", "live system info (cpuinfo)"],
        ["/usr", "installed programs and data"],
        ["/etc", "system configuration"]
      ];
      for (var k = 0; k < d.length; k++) {
        o += T(250, 150 + k * 24, d[k][0], "dg-m dg-b");
        o += T(315, 150 + k * 24, d[k][1], "dg-d");
      }
      return o;
    });

  def("streams-pipeline", "Streams, redirection and pipes",
    "Every program starts with stdin (0), stdout (1) and stderr (2). Redirection rewires them to files, and a pipe wires one program's stdout to the next one's stdin.",
    "unix", 720, 345,
    "Three rows: default streams from keyboard through a program to the terminal, redirection of a program's input and output to files, and a three stage pipeline.",
    function () {
      var o = "";
      o += T(20, 20, "1  default streams", "dg-b");
      o += BX(20, 34, 110, 44, "mut", "keyboard");
      o += BX(285, 34, 150, 44, "acc", "program", "dg-b");
      o += BX(590, 34, 110, 44, "mut", "terminal");
      o += A(130, 56, 285, 56);
      o += T(207, 48, "stdin (0)", "dg-m dg-s", "middle");
      o += A(435, 56, 590, 56);
      o += T(512, 48, "stdout (1)", "dg-m dg-s", "middle");
      o += AP("M360 78 V102 H645 V80", "bad");
      o += T(500, 118, "stderr (2)", "dg-m dg-s", "middle");

      o += T(20, 150, "2  redirection:", "dg-b");
      o += T(135, 150, "cat < hello.txt > hello2.txt", "dg-m");
      o += BX(20, 164, 110, 44, "cyan", "hello.txt", "dg-m");
      o += BX(285, 164, 150, 44, "acc", "cat", "dg-m dg-b");
      o += BX(590, 164, 110, 44, "cyan", "hello2.txt", "dg-m");
      o += A(130, 186, 285, 186);
      o += T(207, 178, "<  stdin", "dg-m dg-s", "middle");
      o += A(435, 186, 590, 186);
      o += T(512, 178, ">  stdout", "dg-m dg-s", "middle");

      o += T(20, 250, "3  pipeline:", "dg-b");
      o += T(122, 250, 'ls -l | grep "^-" | wc -l', "dg-m");
      o += BX(20, 264, 150, 44, "acc", "ls -l", "dg-m dg-b");
      o += BX(285, 264, 150, 44, "acc", 'grep "^-"', "dg-m dg-b");
      o += BX(550, 264, 150, 44, "acc", "wc -l", "dg-m dg-b");
      o += A(170, 286, 285, 286);
      o += T(227, 278, "pipe", "dg-m dg-s", "middle");
      o += A(435, 286, 550, 286);
      o += T(492, 278, "pipe", "dg-m dg-s", "middle");
      o += T(360, 332, "stdout of one stage is the stdin of the next; stderr still reaches the terminal", "dg-d dg-s", "middle");
      return o;
    });

  /* ---------------- memory ---------------- */

  def("virtual-physical", "Virtual memory mapped onto physical memory",
    "Two processes see the same virtual layout, but the OS maps their pages to different physical frames. Shared code can use one frame, and pages that do not fit in RAM live on disk.",
    "memory", 720, 380,
    "Two processes each with stack, heap, static and code regions, mapped by arrows onto a shared column of physical memory frames, with one region paged out to disk.",
    function () {
      var o = "";
      o += T(85, 22, "process A (virtual)", "dg-b", "middle");
      o += T(360, 22, "physical memory (RAM)", "dg-b", "middle");
      o += T(635, 22, "process B (virtual)", "dg-b", "middle");
      var vn = [["stack", "0x7ffd..."], ["heap", "0x55d0..."], ["static", "0x55d1..."], ["code", "0x4005..."]];
      var i;
      for (i = 0; i < 4; i++) {
        var y = 40 + i * 58;
        o += BX(20, y, 130, 50, "acc", [[vn[i][0], "dg-b"], [vn[i][1], "dg-m dg-s dg-d"]]);
        o += BX(570, y, 130, 50, "cyan", [[vn[i][0], "dg-b"], [vn[i][1], "dg-m dg-s dg-d"]]);
      }
      var fr = [["A stack", "acc"], ["B stack", "cyan"], ["A heap", "acc"], ["B heap", "cyan"], ["B static", "cyan"], ["A + B code", "code"]];
      for (i = 0; i < 6; i++) o += BX(295, 40 + i * 44, 130, 38, fr[i][1], fr[i][0]);
      var fc = function (j) { return 40 + j * 44 + 19; };
      var vc = function (j) { return 40 + j * 58 + 25; };
      o += A(150, vc(0), 295, fc(0), "acc");
      o += A(150, vc(1), 295, fc(2), "acc");
      o += A(150, vc(3), 295, fc(5), "acc");
      o += A(570, vc(0), 425, fc(1), "cyan");
      o += A(570, vc(1), 425, fc(3), "cyan");
      o += A(570, vc(2), 425, fc(4), "cyan");
      o += A(570, vc(3), 425, fc(5), "cyan");
      o += BX(280, 322, 160, 42, "mut", [["disk (swap)", "dg-b"], ["A static paged out", "dg-d dg-s"]]);
      o += AP("M150 " + vc(2) + " L 215 " + vc(2) + " L 215 343 L 280 343", "warn", true);
      return o;
    });

  def("process-layout", "Memory layout of a process",
    "Code and static data are fixed at load time, while the stack grows down and the heap grows up into the gap between them. The kernel sits above everything and is reached only through system calls.",
    "memory", 720, 460,
    "A vertical memory map from high to low addresses: kernel space, environment and arguments, the stack growing down, an unmapped gap, shared libraries, the heap growing up, uninitialised and initialised static data, and code.",
    function () {
      var o = "";
      var regs = [
        ["kernel space", "OS code and data", "kernel", 46, "0xffff...", ""],
        ["environment and args", "argv, envp", "mut", 42, "", "argv[0] is the program name"],
        ["stack", "locals, arguments, return addresses", "stack", 66, "0x7ffd...", "int b;  int *p;"],
        ["unmapped gap", "", "ghost", 44, "", ""],
        ["shared libraries", "mapped .text and .data", "mut", 42, "", "libc, libm ..."],
        ["heap", "malloc, calloc, realloc", "heap", 62, "0x55d0...", "p = malloc(...)"],
        ["uninitialised statics", ".bss", "static", 42, "", "int g[10];"],
        ["initialised statics", ".data", "static", 42, "", "int a = 5;  static int d;"],
        ["code (text)", "program instructions", "code", 46, "0x4005...", "main(), doit()"]
      ];
      var y = 18;
      for (var i = 0; i < regs.length; i++) {
        var r = regs[i];
        var two = r[1] ? [[r[0], "dg-b"], [r[1], "dg-d dg-s"]] : [[r[0], "dg-d"]];
        o += BX(210, y, 270, r[3], r[2], two);
        if (r[4]) o += T(198, y + 12, r[4], "dg-m dg-s dg-d", "end");
        if (r[5]) o += T(494, y + r[3] / 2 + 4, r[5], "dg-m dg-s");
        if (r[0] === "stack") o += A(462, y + 12, 462, y + r[3] - 8, "cyan");
        if (r[0] === "heap") o += A(462, y + r[3] - 12, 462, y + 8, "acc");
        y += r[3];
      }
      o += A(40, 430, 40, 40);
      o += TR(28, 235, "higher addresses", "dg-d dg-s");
      return o;
    });

  def("stack-frames", "Stack frames for main, f and g",
    "Each call pushes a frame holding arguments, a return address, the caller's saved frame pointer and locals. Only the newest frame at the bottom is active, and it is popped when the function returns.",
    "memory", 720, 365,
    "Three stack frames stacked downwards for main calling f calling g, each showing its return address, saved rbp and locals, with rbp and rsp pointing into the newest frame and an arrow showing the stack growing down.",
    function () {
      var o = "";
      var frames = [
        ["main()", "mut", [["return address (to libc)"], ["saved rbp"], ["int a = 5"]]],
        ["f(5)", "cyan", [["arg n = 5"], ["return address (into main)"], ["saved rbp (main's)"], ["int b = 10"]]],
        ["g(10)", "acc", [["arg c = 10"], ["return address (into f)"], ["saved rbp (f's)"], ["int d = 20"]]]
      ];
      var y = 22, addr = 0x7ffd1c80, rowH = 28, rbpY = 0, rspY = 0;
      for (var i = 0; i < frames.length; i++) {
        var f = frames[i];
        o += T(88, y + (f[2].length * rowH) / 2 + 4, f[0], "dg-m dg-b", "end");
        for (var j = 0; j < f[2].length; j++) {
          o += BX(170, y, 250, rowH, f[1], f[2][j][0], "dg-m dg-s", 14);
          o += T(160, y + 18, "0x" + addr.toString(16), "dg-m dg-s dg-d", "end");
          addr -= 8;
          if (i === 2 && j === 2) rbpY = y + rowH / 2;
          if (i === 2 && j === 3) rspY = y + rowH / 2;
          y += rowH;
        }
        y += 14;
      }
      o += A(620, rbpY, 424, rbpY, "acc");
      o += T(628, rbpY + 4, "rbp", "dg-m dg-b");
      o += A(620, rspY, 424, rspY, "warn");
      o += T(628, rspY + 4, "rsp", "dg-m dg-b");
      o += A(700, 40, 700, 340);
      o += TR(686, 190, "stack grows down", "dg-d dg-s");
      return o;
    });

  def("heap-blocks", "Heap blocks, free list, leak and fragmentation",
    "malloc hands out blocks from the heap and free returns them to a free list. Losing the last pointer to a block is a leak, and scattered free gaps can be too small for a large request.",
    "memory", 720, 350,
    "A horizontal heap strip with allocated blocks A, B and C pointed to by p, q and r, a leaked block D with no pointer, two separate free blocks linked on a free list, and a note that malloc of 40 bytes fails despite 40 free bytes.",
    function () {
      var o = "";
      var b = [
        ["A", "16 B", "heap", 100], ["B", "32 B", "heap", 150], ["free", "24 B", "ghost", 90],
        ["C", "8 B", "heap", 70], ["free", "16 B", "ghost", 70], ["D", "32 B", "bad", 110], ["unused", "", "ghost", 70]
      ];
      var x = 30, xs = [];
      for (var i = 0; i < b.length; i++) {
        var two = b[i][1] ? [[b[i][0], "dg-b"], [b[i][1], "dg-d dg-s"]] : [[b[i][0], "dg-d dg-s"]];
        o += BX(x, 100, b[i][3], 56, b[i][2], two);
        xs.push(x);
        x += b[i][3];
      }
      o += T(30, 22, "heap (grows up)", "dg-h");
      var ptr = [["p", 0], ["q", 1], ["r", 3]];
      for (var j = 0; j < ptr.length; j++) {
        var k = ptr[j][1], cx = xs[k] + b[k][3] / 2;
        o += T(cx, 60, ptr[j][0], "dg-m dg-b", "middle");
        o += A(cx, 66, cx, 98, "acc");
      }
      var dx = xs[5] + 55;
      o += T(dx, 60, "no pointer left", "dg-c-bad dg-s dg-b", "middle");
      o += A(dx, 66, dx, 98, "bad", true);
      o += BX(30, 232, 90, 36, "mut", "free list", "dg-m dg-s");
      o += AP("M75 232 V188 H" + (xs[2] + 45) + " V158", "n");
      o += AP("M" + (xs[2] + 70) + " 158 V176 H" + (xs[4] + 35) + " V158", "n");
      o += T(xs[2] + 78, 172, "next", "dg-m dg-s dg-d");
      o += T(150, 248, "D is a leak: allocated, never freed, and unreachable.", "dg-c-bad dg-s");
      o += T(150, 266, "free(p) would put A back on the free list.", "dg-d dg-s");
      o += BX(30, 292, 660, 40, "warn", "free: 24 B + 16 B = 40 B in total, but not contiguous, so malloc(40) fails");
      return o;
    });

  def("pointer-picture", "Pointers hold addresses",
    "A pointer is just a variable whose value is an address, and a double pointer holds the address of a pointer. Pointer arithmetic steps by sizeof(type), so p + 2 lands two ints along.",
    "memory", 720, 330,
    "Three boxes for num, pointer_to_num and pointer_to_pointer with addresses and arrows showing each pointing at the one to its left, and below them an int array x[4] with a pointer p at the first element and p plus 2 at the third.",
    function () {
      var o = "";
      var xs = [20, 265, 510];
      var addr = ["0x7ffdcba54d94", "0x7ffdcba54d98", "0x7ffdcba54da0"];
      var val = ["5", "0x7ffdcba54d94", "0x7ffdcba54d98"];
      var nm = ["int num", "int *pointer_to_num", "int **pointer_to_pointer"];
      for (var i = 0; i < 3; i++) {
        o += T(xs[i] + 95, 30, addr[i], "dg-m dg-s dg-d", "middle");
        o += BX(xs[i], 38, 190, 44, i === 0 ? "mut" : "acc", val[i], "dg-m dg-b");
        o += T(xs[i] + 95, 104, nm[i], "dg-m dg-s", "middle");
      }
      o += A(265, 60, 210, 60, "acc");
      o += A(510, 60, 455, 60, "acc");
      o += T(20, 150, "int x[4];   int *p = x;", "dg-m");
      var cx = [130, 230, 330, 430];
      var off = ["+0", "+4", "+8", "+12"];
      var ad = ["0x7ffd1cf336f0", "0x7ffd1cf336f4", "0x7ffd1cf336f8", "0x7ffd1cf336fc"];
      for (var j = 0; j < 4; j++) {
        o += BX(cx[j], 216, 96, 40, "stack", "x[" + j + "]", "dg-m");
        o += T(cx[j] + 48, 276, off[j], "dg-m dg-s", "middle");
        if (j % 2 === 0) o += T(cx[j] + 48, 294, ad[j], "dg-m dg-s dg-d", "middle");
      }
      o += T(178, 186, "p", "dg-m dg-b", "middle");
      o += A(178, 192, 178, 214, "acc");
      o += T(378, 186, "p + 2", "dg-m dg-b", "middle");
      o += A(378, 192, 378, 214, "acc", true);
      o += T(550, 224, "*(p + 2)  is  x[2]", "dg-m dg-s");
      o += T(550, 244, "address = base + 2 * sizeof(int)", "dg-d dg-s");
      return o;
    });

  def("string-literal-vs-array", "String literal versus char array",
    "A char pointer to a literal points at read-only static data, so writing through it crashes. A char array is its own writable copy on the stack, which is why sizeof(p) is 8 but sizeof(a) is 6.",
    "memory", 720, 340,
    "A pointer p on the stack pointing at the characters hello in read-only static memory, and a separate char array a on the stack holding its own copy, with writing through p marked as a segmentation fault and writing to a marked as fine.",
    function () {
      var o = "";
      o += R(15, 14, 340, 310, "ghost", 8);
      o += R(375, 14, 335, 310, "ghost", 8);
      o += T(30, 36, "stack", "dg-h");
      o += T(390, 36, "static data (read-only)", "dg-h");
      o += T(30, 62, "const char *p = \"hello\";", "dg-m dg-s");
      o += BX(30, 72, 130, 36, "stack", "0x4006f4", "dg-m dg-s");
      var s = ["h", "e", "l", "l", "o", "\\0"];
      var i;
      for (i = 0; i < 6; i++) o += BX(395 + i * 46, 72, 46, 36, "static", s[i], "dg-m");
      o += A(160, 90, 395, 90, "acc");
      o += T(392, 236, "p[1] = 'E';", "dg-m");
      o += T(392, 256, "SIGSEGV: the literal is read-only", "dg-c-bad dg-s");
      o += T(392, 280, "sizeof(p) = 8", "dg-m dg-s");
      o += T(392, 300, "(a pointer, not the characters)", "dg-d dg-s");
      o += T(30, 178, "char a[] = \"hello\";", "dg-m dg-s");
      for (i = 0; i < 6; i++) o += BX(30 + i * 46, 188, 46, 36, "stack", s[i], "dg-m");
      o += AP("M560 110 V164 H200 V186", "n", true);
      o += T(380, 156, "copied when a is created", "dg-d dg-s", "middle");
      o += T(30, 252, "a[1] = 'E';", "dg-m");
      o += T(120, 252, "fine: a is a writable copy", "dg-c-ok dg-s");
      o += T(30, 274, "sizeof(a) = 6", "dg-m dg-s");
      o += T(30, 294, "(five letters plus the null terminator)", "dg-d dg-s");
      return o;
    });

  def("struct-union-layout", "Struct padding versus union overlay",
    "A struct places each member one after another and pads so each member is aligned, so char, int, char takes 12 bytes. A union overlays its members in the same bytes and is as big as its largest one.",
    "memory", 720, 300,
    "A row of twelve bytes for a struct holding char a, three padding bytes, int b, char c and three padding bytes, above a union where int i, float f and double d all start at byte zero and the double fills eight bytes.",
    function () {
      var o = "";
      o += T(30, 24, "struct Example { char a; int b; char c; };", "dg-m dg-b");
      var seg = [["a", "acc", 0, 1], ["pad", "ghost", 1, 3], ["int b", "acc", 4, 4], ["c", "acc", 8, 1], ["pad", "ghost", 9, 3]];
      var u = 40, x0 = 30, i;
      for (i = 0; i < seg.length; i++) o += BX(x0 + seg[i][2] * u, 40, seg[i][3] * u, 40, seg[i][1], seg[i][0], seg[i][0] === "pad" ? "dg-d dg-s" : "dg-m dg-s");
      for (i = 0; i < 12; i++) o += T(x0 + i * u + 20, 92, String(i), "dg-d dg-s", "middle");
      o += T(530, 58, "sizeof = 12", "dg-m dg-b");
      o += T(530, 78, "b must start on a multiple of 4", "dg-d dg-s");
      o += T(30, 140, "union number { int i; float f; double d; };", "dg-m dg-b");
      o += BX(x0, 156, 4 * u, 32, "cyan", "int i", "dg-m dg-s");
      o += BX(x0, 192, 4 * u, 32, "cyan", "float f", "dg-m dg-s");
      o += BX(x0, 228, 8 * u, 32, "cyan", "double d", "dg-m dg-s");
      for (i = 0; i < 8; i++) o += T(x0 + i * u + 20, 280, String(i), "dg-d dg-s", "middle");
      o += T(400, 190, "sizeof = 8", "dg-m dg-b");
      o += T(400, 210, "every member starts at byte 0", "dg-d dg-s");
      o += T(400, 228, "only one holds a valid value at a time", "dg-d dg-s");
      return o;
    });

  def("linked-list", "Linked list and insert at head",
    "Each node holds a value and a pointer to the next node, and the last next is NULL. Inserting at the head needs just two pointer updates: point the new node at the old head, then move head.",
    "memory", 720, 330,
    "A linked list with a head pointer and three nodes ending in NULL, and below it the same list after inserting a new node at the head in two numbered steps.",
    function () {
      var o = "";
      o += T(20, 22, "struct node { int value; struct node* next; };", "dg-m dg-s");
      function node(x, y, v, last, k) {
        var s = R(x, y, 46, 36, k || "stack") + R(x + 46, y, 46, 36, k || "stack");
        s += T(x + 23, y + 23, String(v), "dg-m dg-b", "middle");
        s += T(x + 69, y + 23, last ? "NULL" : "next", "dg-m dg-s dg-d", "middle");
        return s;
      }
      var xs = [260, 390, 520];
      var vals = [3, 7, 9];
      var i;
      o += T(55, 54, "head", "dg-m dg-b", "middle");
      o += BX(20, 62, 70, 36, "mut", "0x55a0", "dg-m dg-s");
      o += A(90, 80, 260, 80, "acc");
      for (i = 0; i < 3; i++) {
        o += T(xs[i] + 46, 54, "0x55" + (i + 1) + "0", "dg-m dg-s dg-d", "middle");
        o += node(xs[i], 62, vals[i], i === 2);
        if (i < 2) o += A(xs[i] + 92, 80, xs[i + 1], 80, "n");
      }
      o += A(612, 80, 650, 80);
      o += BX(650, 62, 56, 36, "ghost", "NULL", "dg-m dg-s");

      o += T(20, 142, "insert 1 at the head", "dg-h");
      o += T(55, 190, "head", "dg-m dg-b", "middle");
      o += BX(20, 198, 70, 36, "mut", "0x55b0", "dg-m dg-s");
      o += T(176, 190, "new_node", "dg-m dg-s dg-d", "middle");
      o += node(130, 198, 1, false, "acc");
      o += A(90, 216, 130, 216, "acc");
      var xs2 = [260, 390, 520];
      for (i = 0; i < 3; i++) {
        o += node(xs2[i], 198, vals[i], i === 2);
        if (i < 2) o += A(xs2[i] + 92, 216, xs2[i + 1], 216, "n");
      }
      o += A(612, 216, 650, 216);
      o += BX(650, 198, 56, 36, "ghost", "NULL", "dg-m dg-s");
      o += A(222, 216, 260, 216, "acc");
      o += T(20, 270, "1   new_node->next = head;", "dg-m dg-s");
      o += T(20, 292, "2   head = new_node;", "dg-m dg-s");
      return o;
    });

  def("function-pointer-table", "Table of function pointers",
    "An array of function pointers holds the address of each function's first instruction. Calling ops[i](6, 3) is a jump to whichever address the table holds, chosen at run time.",
    "memory", 720, 300,
    "An array ops of three function pointers, each with an arrow to the code of add, sub and mul, with the entry ops[1] highlighted as the target of the call ops[1] of 6 and 3.",
    function () {
      var o = "";
      o += T(20, 24, "int (*ops[3])(int, int) = { add, sub, mul };", "dg-m dg-s");
      o += T(20, 44, "int result = ops[1](6, 3);   /* calls sub, result = 3 */", "dg-m dg-s");
      o += R(15, 62, 235, 174, "ghost", 8);
      o += T(28, 82, "ops (array of pointers)", "dg-b dg-s");
      o += R(420, 62, 285, 174, "ghost", 8);
      o += T(433, 82, "code segment", "dg-b dg-s");
      var fn = [["add", "0x401136"], ["sub", "0x401150"], ["mul", "0x40116a"]];
      for (var i = 0; i < 3; i++) {
        var y = 96 + i * 44, hot = i === 1;
        o += BX(28, y, 60, 36, "mut", "ops[" + i + "]", "dg-m dg-s");
        o += BX(88, y, 142, 36, hot ? "acc" : "mut", fn[i][1], "dg-m dg-s");
        o += BX(440, y, 250, 36, hot ? "code" : "mut", "int " + fn[i][0] + "(int a, int b)", "dg-m dg-s");
        o += A(230, y + 18, 440, y + 18, hot ? "acc" : "n", !hot);
      }
      o += T(360, 266, "same idea: qsort(base, n, size, compare) calls your comparator through a pointer", "dg-d dg-s", "middle");
      o += T(360, 286, "the table index can change at run time, so the target is not known at compile time", "dg-d dg-s", "middle");
      return o;
    });

  /* ---------------- build ---------------- */

  def("compile-pipeline", "The C compiler pipeline",
    "gcc runs four stages in turn: preprocess, compile, assemble and link. Flags -E, -S and -c stop after a stage so you can inspect its output file.",
    "build", 720, 262,
    "Five files in a row, hello.c, hello.i, hello.s, hello.o and the executable hello, joined by arrows labelled cpp with -E, cc1 with -S, as with -c and ld, with a description of each stage below.",
    function () {
      var o = "";
      var f = [["hello.c", "C source"], ["hello.i", "expanded C"], ["hello.s", "assembly text"], ["hello.o", "relocatable code"], ["hello", "executable"]];
      var tool = [["cpp", "-E"], ["cc1", "-S"], ["as", "-c"], ["ld", "-o"]];
      for (var i = 0; i < 5; i++) {
        var x = 10 + i * 152;
        o += BX(x, 50, 84, 50, i === 4 ? "acc" : "cyan", f[i][0], "dg-m dg-b dg-s");
        o += T(x + 42, 118, f[i][1], "dg-d dg-s", "middle");
        if (i < 4) {
          o += A(x + 84, 75, x + 152, 75, "n");
          o += T(x + 118, 66, tool[i][0], "dg-m dg-b", "middle");
          o += T(x + 118, 94, tool[i][1], "dg-m dg-s dg-c-acc", "middle");
        }
      }
      var st = [
        ["1  Preprocess", ["#include and #define are", "pasted in as text"]],
        ["2  Compile", ["C becomes assembly", "for the target CPU"]],
        ["3  Assemble", ["assembly becomes machine", "code in a .o file"]],
        ["4  Link", ["merge .o files and", "libraries, fix addresses"]]
      ];
      for (var j = 0; j < 4; j++) {
        var sx = 10 + j * 178;
        o += BX(sx, 150, 166, 70, "mut", [[st[j][0], "dg-b"], [st[j][1][0], "dg-d dg-s"], [st[j][1][1], "dg-d dg-s"]]);
      }
      o += T(360, 256, "gcc hello.c -o hello", "dg-m dg-b", "middle");
      o += T(360, 276, "runs all four stages and keeps only the executable", "dg-d dg-s", "middle");
      return '<g transform="translate(0,-26)">' + o + "</g>";
    });

  def("linking-multi-file", "Linking a multi-file program",
    "Each .c file is compiled to its own .o file. The linker matches main.o's undefined add() with util.o's external definition, adds libraries, and writes one executable.",
    "build", 720, 440,
    "Two source files main.c and util.c both including util.h, compiled separately to main.o and util.o, then joined by the linker together with the libc and libm libraries into one executable named prog.",
    function () {
      var o = "";
      o += BX(40, 16, 150, 44, "cyan", "main.c", "dg-m dg-b");
      o += BX(285, 16, 150, 44, "code", "util.h", "dg-m dg-b");
      o += BX(530, 16, 150, 44, "cyan", "util.c", "dg-m dg-b");
      o += A(190, 38, 285, 38, "n", true);
      o += A(530, 38, 435, 38, "n", true);
      o += T(237, 30, "#include", "dg-m dg-s dg-d", "middle");
      o += T(483, 30, "#include", "dg-m dg-s dg-d", "middle");
      o += A(115, 60, 115, 120);
      o += A(605, 60, 605, 120);
      o += T(124, 94, "gcc -c", "dg-m dg-s dg-d");
      o += T(614, 94, "gcc -c", "dg-m dg-s dg-d");
      o += BX(25, 120, 220, 84, "mut", [["main.o", "dg-m dg-b"], ["calls add()", "dg-s"], ["not defined here (extern)", "dg-s dg-c-warn"]]);
      o += BX(475, 120, 220, 84, "mut", [["util.o", "dg-m dg-b"], ["defines add()  (external)", "dg-s dg-c-ok"], ["static helper()  (internal)", "dg-s dg-d"]]);
      o += BX(100, 262, 370, 76, "acc", [["linker (ld)", "dg-b"], ["resolves add: main.o uses util.o's definition", "dg-s"], ["a missing definition is a link error", "dg-s dg-d"]]);
      o += AP("M135 204 V232 H200 V262", "n");
      o += AP("M585 204 V232 H400 V262", "n");
      o += BX(530, 256, 170, 36, "code", "libc (default)", "dg-m dg-s");
      o += BX(530, 308, 170, 36, "code", "libm (-lm)", "dg-m dg-s");
      o += A(530, 274, 470, 292, "n");
      o += A(530, 326, 470, 312, "n");
      o += A(285, 338, 285, 372);
      o += BX(215, 372, 140, 38, "acc", "prog", "dg-m dg-b");
      o += T(360, 392, "gcc main.o util.o -o prog -lm", "dg-m dg-s dg-d");
      o += T(365, 430, "static = visible only in its own file;  extern = defined in another file", "dg-d dg-s", "middle");
      return o;
    });

  def("make-graph", "Makefile dependency graph",
    "A target is rebuilt only when a prerequisite is newer than it. After editing stack.c, make rebuilds stack.o and relinks program but leaves main.o alone.",
    "build", 720, 340,
    "A dependency tree with all above program, program above main.o and stack.o, and those above main.c and stack.c, each labelled with a timestamp, showing stack.c edited later so stack.o and program are rebuilt while main.o is up to date.",
    function () {
      var o = "";
      function nd(x, y, name, t, k) {
        return BX(x, y, 120, 46, k, [[name, "dg-m dg-b dg-s"], [t, "dg-d dg-s"]]);
      }
      o += nd(160, 14, "all", "phony target", "mut");
      o += nd(160, 88, "program", "09:06  rebuilt", "warn");
      o += nd(40, 172, "main.o", "09:05  up to date", "ok");
      o += nd(280, 172, "stack.o", "09:31  rebuilt", "warn");
      o += nd(40, 256, "main.c", "09:00", "mut");
      o += nd(280, 256, "stack.c", "09:30  edited", "cyan");
      o += A(220, 60, 220, 88);
      o += A(190, 134, 110, 172);
      o += A(250, 134, 330, 172);
      o += A(100, 218, 100, 256);
      o += A(340, 218, 340, 256);
      o += T(490, 30, "Rule", "dg-h");
      o += TL(490, 52, ["Rebuild a target when any", "prerequisite is newer than", "the target file.", "", "stack.c (09:30) is newer than", "stack.o (09:05): rebuild it.", "stack.o is then newer than", "program: relink.", "main.o is untouched."], "dg-s", "start", 17);
      o += T(490, 252, "arrow: depends on", "dg-d dg-s");
      o += R(490, 266, 14, 14, "cyan", 3);
      o += T(512, 278, "edited source", "dg-s");
      o += R(490, 288, 14, 14, "warn", 3);
      o += T(512, 300, "rebuilt", "dg-s");
      o += R(490, 310, 14, 14, "ok", 3);
      o += T(512, 322, "up to date, skipped", "dg-s");
      return o;
    });

  def("header-guards", "Header guards",
    "Without a guard, a header included twice pastes its contents twice and the compiler reports a redefinition. With #ifndef, #define and #endif the second copy is skipped.",
    "build", 720, 370,
    "Two columns comparing a header included twice: without guards the preprocessor output contains struct point twice and compilation fails, with guards the second include is skipped and it compiles.",
    function () {
      var o = "";
      var col = [{ x: 10, t: "Without guards", g: false }, { x: 370, t: "With guards", g: true }];
      for (var c = 0; c < 2; c++) {
        var x = col[c].x, g = col[c].g;
        o += T(x + 170, 22, col[c].t, "dg-h", "middle");
        var lines = g ? ["#ifndef UTIL_H", "#define UTIL_H", "struct point { int x, y; };", "#endif"] : ["struct point {", "    int x, y;", "};"];
        o += R(x, 36, 340, g ? 86 : 70, "code", 6);
        o += TL(x + 14, 58, lines, "dg-m dg-s", "start", 18);
        o += T(x + 328, 36 + (g ? 86 : 70) - 8, "util.h", "dg-m dg-s dg-d", "end");
        o += A(x + 80, 130, x + 80, 162, "n");
        o += T(x + 90, 150, "1st include", "dg-s");
        o += A(x + 240, 130, x + 240, 162, g ? "warn" : "n", g);
        o += T(x + 250, 150, g ? "2nd: skipped" : "2nd include", "dg-s");
        o += BX(x, 162, 340, 36, "mut", "main.c: a.h and b.h both include util.h", "dg-s");
        o += A(x + 170, 198, x + 170, 226, "n");
        o += T(x + 180, 218, "after cpp", "dg-m dg-s dg-d");
        if (g) {
          o += BX(x, 226, 340, 70, "ok", [["struct point { int x, y; };", "dg-m dg-s"], ["(second copy skipped)", "dg-s dg-d"]]);
          o += BX(x, 314, 340, 38, "ok", "compiles: one definition", "dg-b");
        } else {
          o += BX(x, 226, 340, 70, "bad", [["struct point { int x, y; };", "dg-m dg-s"], ["struct point { int x, y; };", "dg-m dg-s"]]);
          o += BX(x, 314, 340, 38, "bad", "error: redefinition of 'struct point'", "dg-b");
        }
      }
      return o;
    });

  /* ---------------- processes ---------------- */

  def("fork-copy", "fork() clones the process",
    "fork() copies the parent's memory image into a new child process that continues from the same point. The only difference is the return value: 0 in the child and the child's pid in the parent.",
    "processes", 720, 380,
    "A parent process with pid 58 before the fork on the left, and two processes after it on the right: the parent where fork returned 59 and the child with pid 59 where fork returned 0, with a note about copy on write.",
    function () {
      var o = "";
      o += R(20, 65, 200, 180, "mut");
      o += T(120, 88, "parent (pid 58)", "dg-b", "middle");
      o += T(120, 104, "before fork()", "dg-d dg-s", "middle");
      var cells = ["stack", "heap", "static", "code"], i;
      for (i = 0; i < 4; i++) o += BX(36, 114 + i * 26, 168, 22, "mut", cells[i], "dg-m dg-s");
      o += T(120, 232, "PC at fork()", "dg-m dg-s dg-d", "middle");
      function box(y, t, k, ret, res) {
        var s = R(330, y, 370, 124, "");
        s += T(346, y + 22, t, "dg-b");
        for (var j = 0; j < 4; j++) s += BX(346 + j * 88, y + 34, 82, 24, k, cells[j], "dg-m dg-s");
        s += T(346, y + 84, "fork() returned " + ret, "dg-m dg-s");
        s += T(346, y + 104, "result = " + res, "dg-m dg-s dg-b");
        return s;
      }
      o += box(20, "parent (pid 58), after fork()", "acc", "59", "59");
      o += box(166, "child (pid 59), after fork()", "cyan", "0", "0");
      o += A(220, 130, 330, 82, "acc");
      o += A(220, 180, 330, 228, "cyan");
      o += T(275, 142, "fork()", "dg-m dg-s dg-b");
      o += BX(20, 306, 680, 52, "ghost", [["copy-on-write: parent and child start out sharing the same pages;", "dg-s"], ["a page is copied only when one of them writes to it", "dg-s"]]);
      return o;
    });

  def("process-states", "Process states",
    "A process moves between ready and running as the scheduler dispatches it, blocks while waiting, and ends as a zombie until its parent calls wait().",
    "processes", 720, 255,
    "A state diagram with new, ready, running, blocked, zombie and terminated, and labelled arrows: admit, dispatch, preempted, wait for I/O, I/O done, exit and wait.",
    function () {
      var o = "";
      var w = 84, h = 44, y = 110;
      o += BX(10, y, w, h, "mut", "new");
      o += BX(162, y, w, h, "cyan", "ready");
      o += BX(314, y, w, h, "acc", "running", "dg-b");
      o += BX(466, y, w, h, "bad", "zombie");
      o += BX(618, y, w, h, "mut", "terminated", "dg-s");
      o += BX(238, 232, w, h, "warn", "blocked");
      o += A(94, y + 22, 162, y + 22);
      o += T(128, y + 14, "admit", "dg-s dg-d", "middle");
      o += A(246, y + 12, 314, y + 12, "acc");
      o += T(280, y + 4, "dispatch", "dg-s", "middle");
      o += A(314, y + 34, 246, y + 34);
      o += T(280, y + 54, "preempted", "dg-s", "middle");
      o += A(398, y + 22, 466, y + 22);
      o += T(432, y + 14, "exit()", "dg-s dg-m", "middle");
      o += A(550, y + 22, 618, y + 22);
      o += T(584, y + 14, "wait()", "dg-s dg-m", "middle");
      o += A(350, y + 44, 316, 232, "warn");
      o += T(358, 202, "waits for I/O", "dg-s");
      o += A(250, 232, 214, y + 46, "cyan");
      o += T(228, 202, "I/O done", "dg-s", "end");
      o += T(510, 190, "zombie: has exited, but the parent", "dg-s dg-d");
      o += T(510, 208, "has not called wait() yet", "dg-s dg-d");
      o += T(10, 310, "only one process per core is running at any instant; the rest wait as ready or blocked", "dg-s dg-d");
      return '<g transform="translate(0,-70)">' + o + "</g>";
    });

  def("zombie-orphan", "Zombie and orphan processes",
    "A child that exits before its parent calls wait() stays a zombie until it is reaped. If the parent exits first, init (pid 1) adopts the running child.",
    "processes", 720, 390,
    "Two timelines. In the first the child exits, remains a zombie until the parent calls wait, and is then reaped. In the second the parent exits first and the still running child is adopted by init with pid 1.",
    function () {
      var o = "";
      o += T(10, 22, "A  zombie: the child exits before the parent calls wait()", "dg-h");
      o += T(10, 58, "parent", "dg-s dg-d");
      o += T(10, 114, "child", "dg-s dg-d");
      o += BX(80, 44, 110, 26, "mut", "run", "dg-s");
      o += BX(190, 44, 240, 26, "mut", "other work, no wait yet", "dg-s");
      o += BX(430, 44, 90, 26, "acc", "wait()", "dg-s dg-m");
      o += BX(520, 44, 180, 26, "mut", "continues", "dg-s");
      o += A(190, 70, 190, 100);
      o += T(198, 90, "fork()", "dg-m dg-s");
      o += BX(190, 100, 130, 26, "cyan", "child runs", "dg-s");
      o += BX(320, 100, 110, 26, "hatch", "zombie", "dg-s dg-b");
      o += A(430, 70, 430, 100, "bad");
      o += T(438, 90, "reaped", "dg-s");
      o += T(320, 144, "exit()", "dg-m dg-s", "middle");
      o += T(10, 208, "B  orphan: the parent exits first, init (pid 1) adopts the child", "dg-h");
      o += T(10, 244, "parent", "dg-s dg-d");
      o += T(10, 300, "child", "dg-s dg-d");
      o += BX(80, 230, 110, 26, "mut", "run", "dg-s");
      o += BX(190, 230, 170, 26, "mut", "keeps going", "dg-s");
      o += A(190, 256, 190, 286);
      o += T(198, 276, "fork()", "dg-m dg-s");
      o += BX(190, 286, 170, 26, "cyan", "child runs", "dg-s");
      o += T(360, 268, "exit()", "dg-m dg-s", "start");
      o += BX(360, 286, 340, 26, "acc", "still running, parent is now init (pid 1)", "dg-s");
      o += A(80, 352, 700, 352);
      o += T(700, 372, "time", "dg-s dg-d", "end");
      return o;
    });

  def("fd-table", "File descriptor tables",
    "Each process has its own table of small integers that point at entries in the kernel. After fork() both tables point at the same terminal and pipe ends, which is why a pipe created before the fork works.",
    "processes", 720, 360,
    "Two file descriptor tables, parent and child, each with entries 0 to 4. Entries 0, 1 and 2 of both point to the terminal, entry 3 of both to the pipe read end and entry 4 of both to the pipe write end, inside a pipe with a kernel buffer.",
    function () {
      var o = "";
      o += T(85, 30, "parent fd table", "dg-b", "middle");
      o += T(635, 30, "child fd table", "dg-b", "middle");
      var nm = ["0  stdin", "1  stdout", "2  stderr", "3  fd[0]", "4  fd[1]"];
      var i, cy = [];
      for (i = 0; i < 5; i++) {
        var y = 44 + i * 34;
        cy.push(y + 17);
        var k = i < 3 ? "mut" : "acc";
        o += BX(20, y, 130, 34, k, nm[i], "dg-m dg-s");
        o += BX(570, y, 130, 34, k, nm[i], "dg-m dg-s");
      }
      o += BX(300, 44, 120, 102, "mut", [["terminal", "dg-b"], ["stdin, stdout,", "dg-s dg-d"], ["stderr", "dg-s dg-d"]]);
      for (i = 0; i < 3; i++) {
        o += A(150, cy[i], 300, cy[i]);
        o += A(570, cy[i], 420, cy[i]);
      }
      o += R(280, 168, 160, 176, "ghost", 8);
      o += T(360, 186, "pipe (kernel buffer)", "dg-s dg-d", "middle");
      o += BX(300, 198, 120, 44, "acc", "read end", "dg-s");
      o += BX(300, 282, 120, 44, "acc", "write end", "dg-s");
      o += A(360, 282, 360, 244, "acc");
      o += T(370, 266, "bytes", "dg-s dg-d");
      o += A(150, cy[3], 300, 220, "acc");
      o += A(150, cy[4], 300, 304, "acc");
      o += A(570, cy[3], 420, 220, "acc");
      o += A(570, cy[4], 420, 304, "acc");
      return o;
    });

  def("pipe-two-process", "One pipe between parent and child",
    "Create the pipe before fork() so both processes hold both ends, then each closes the end it does not use. Data written to fd[1] is read from fd[0], and read() blocks until something arrives.",
    "processes", 720, 300,
    "A parent whose write end fd[1] is open and read end fd[0] closed, a pipe in the middle carrying Hello, and a child whose read end fd[0] is open and write end fd[1] is closed.",
    function () {
      var o = "";
      o += R(20, 30, 210, 190, "mut");
      o += T(125, 52, "parent", "dg-b", "middle");
      o += BX(36, 66, 178, 34, "ghost", "fd[0] closed", "dg-m dg-s dg-d");
      o += BX(36, 110, 178, 34, "acc", "fd[1] write end", "dg-m dg-s");
      o += TL(36, 172, ["close(fd[0]);", "write(fd[1], msg, len);"], "dg-m dg-s", "start", 18);
      o += R(490, 30, 210, 190, "mut");
      o += T(595, 52, "child", "dg-b", "middle");
      o += BX(506, 66, 178, 34, "acc", "fd[0] read end", "dg-m dg-s");
      o += BX(506, 110, 178, 34, "ghost", "fd[1] closed", "dg-m dg-s dg-d");
      o += TL(506, 172, ["close(fd[1]);", "read(fd[0], buf, 128);"], "dg-m dg-s", "start", 18);
      o += BX(290, 68, 140, 84, "heap", [["pipe", "dg-b"], ["Hello", "dg-m dg-s"]]);
      o += A(214, 127, 290, 127, "acc");
      o += A(430, 83, 506, 83, "acc");
      o += T(360, 172, "kernel buffer", "dg-d dg-s", "middle");
      o += T(360, 192, "read blocks until data arrives", "dg-d dg-s", "middle");
      o += T(360, 262, "pipe() before fork(): both hold both ends, each closes the end it does not use", "dg-d dg-s", "middle");
      return o;
    });

  def("pipe-bidirectional", "Two pipes for two-way talk",
    "A pipe is one-way, so two-way communication uses two: p2c carries data from parent to child and c2p carries replies back. Each side closes the ends it does not use on each pipe.",
    "processes", 720, 320,
    "A parent and a child connected by two pipes: p2c carrying Hello from parent to child above, and c2p carrying the reply from child to parent below, with the numbered order of the reads and writes.",
    function () {
      var o = "";
      o += R(20, 40, 180, 220, "mut");
      o += T(110, 62, "parent", "dg-b", "middle");
      o += TL(32, 130, [["1  write(p2c[1])", "dg-m dg-s"], ["", ""], ["4  read(c2p[0])", "dg-m dg-s"]], "", "start", 32);
      o += R(520, 40, 180, 220, "mut");
      o += T(610, 62, "child", "dg-b", "middle");
      o += TL(532, 130, [["2  read(p2c[0])", "dg-m dg-s"], ["", ""], ["3  write(c2p[1])", "dg-m dg-s"]], "", "start", 32);
      o += BX(250, 82, 220, 48, "acc", [["pipe p2c", "dg-b dg-m dg-s"], ["parent to child: Hello", "dg-s"]]);
      o += A(200, 106, 250, 106, "acc");
      o += A(470, 106, 520, 106, "acc");
      o += T(225, 98, "[1]", "dg-m dg-s", "middle");
      o += T(495, 98, "[0]", "dg-m dg-s", "middle");
      o += BX(250, 170, 220, 48, "cyan", [["pipe c2p", "dg-b dg-m dg-s"], ["child to parent: Hi", "dg-s"]]);
      o += A(520, 194, 470, 194, "cyan");
      o += A(250, 194, 200, 194, "cyan");
      o += T(495, 186, "[1]", "dg-m dg-s", "middle");
      o += T(225, 186, "[0]", "dg-m dg-s", "middle");
      o += T(360, 296, "each side closes the two ends it does not use", "dg-d dg-s", "middle");
      return o;
    });

  def("named-pipe", "Named pipe (FIFO)",
    "A FIFO has a name in the filesystem, so unrelated processes can find it and talk through it. The data passes through the kernel, not the disk, and unlink() removes the name.",
    "ipc", 720, 300,
    "Two unrelated processes, a writer A and a reader B, connected through a FIFO special file at a path in the filesystem created by mkfifo.",
    function () {
      var o = "";
      o += R(15, 50, 195, 130, "mut");
      o += T(112, 72, "process A (writer)", "dg-b", "middle");
      o += TL(28, 104, ["open(name, O_WRONLY);", "write(fd, data, n);", "close(fd);"], "dg-m dg-s", "start", 20);
      o += R(510, 50, 195, 130, "mut");
      o += T(607, 72, "process B (reader)", "dg-b", "middle");
      o += TL(523, 104, ["open(name, O_RDONLY);", "read(fd, buf, n);", "close(fd);"], "dg-m dg-s", "start", 20);
      o += R(235, 30, 250, 190, "ghost", 8);
      o += T(360, 52, "filesystem", "dg-d dg-s", "middle");
      o += T(360, 74, "mkfifo(name, 0600);", "dg-m dg-s", "middle");
      o += BX(255, 90, 210, 56, "code", [["/tmp/my_pipe", "dg-m dg-b"], ["file type p (FIFO)", "dg-s dg-d"]]);
      o += A(210, 118, 255, 118, "acc");
      o += A(465, 118, 510, 118, "acc");
      o += T(360, 172, "data flows through the kernel,", "dg-d dg-s", "middle");
      o += T(360, 190, "nothing is stored on disk", "dg-d dg-s", "middle");
      o += T(360, 256, "A and B need no parent and child relationship; open() blocks until both ends are open", "dg-d dg-s", "middle");
      o += T(360, 276, "unlink(name);  removes the special file", "dg-m dg-s", "middle");
      return o;
    });

  def("signal-flow", "Signal delivery and handlers",
    "One process asks the kernel to send a signal, and the target is interrupted to run its handler before resuming where it left off. Some signals, like SIGKILL, cannot be caught.",
    "processes", 720, 400,
    "Process A calls kill, the kernel delivers the signal to process B, whose main flow pauses while its handler runs and then resumes. A table lists the default actions of SIGINT, SIGKILL, SIGSEGV and SIGALRM.",
    function () {
      var o = "";
      o += BX(20, 30, 170, 64, "mut", [["process A", "dg-b"], ["kill(pid, SIGINT);", "dg-m dg-s"]]);
      o += BX(250, 30, 170, 64, "kernel", [["kernel", "dg-b"], ["marks signal pending", "dg-s dg-d"]]);
      o += A(190, 62, 250, 62);
      o += A(320, 94, 320, 240, "bad");
      o += T(332, 150, "delivered to", "dg-s");
      o += T(332, 166, "process B", "dg-s");
      o += T(20, 222, "process B", "dg-b");
      o += BX(20, 290, 180, 34, "mut", "main flow", "dg-s");
      o += BX(240, 240, 150, 44, "acc", [["handler(int sig)", "dg-m dg-s"], ["2  handler runs", "dg-s dg-d"]]);
      o += BX(430, 290, 180, 34, "mut", "main flow resumes", "dg-s");
      o += A(200, 300, 240, 266, "n");
      o += A(390, 266, 430, 300, "n");
      o += T(114, 282, "1  interrupted here", "dg-s", "middle");
      o += T(520, 282, "3  continues after", "dg-s", "middle");
      o += T(20, 360, "no code is skipped: the main flow is paused, not abandoned", "dg-d dg-s");
      o += R(470, 20, 240, 226, "mut");
      o += T(484, 42, "default action", "dg-h");
      var rows = [
        ["SIGINT", ["terminate (Ctrl+C)"]],
        ["SIGKILL", ["terminate, cannot be", "caught or ignored"]],
        ["SIGSEGV", ["terminate, core dump", "(bad memory access)"]],
        ["SIGALRM", ["terminate unless a", "handler is set (alarm)"]]
      ];
      var y = 70;
      for (var i = 0; i < rows.length; i++) {
        o += L(478, y - 16, 702, y - 16);
        o += T(484, y + 2, rows[i][0], "dg-m dg-s dg-b");
        o += TL(560, y + 2, rows[i][1], "dg-s", "start", 15);
        y += 44;
      }
      return o;
    });

  def("exec-replace", "exec replaces the program image",
    "exec keeps the process, its pid and its open files, but throws away the old code, heap and stack and starts the new program's main(). It only returns if it fails.",
    "processes", 720, 300,
    "One process with pid 123 before exec running program A with a heap chunk, and after execl running the echo program with a fresh empty heap, with the pid unchanged.",
    function () {
      var o = "";
      o += BX(20, 16, 680, 30, "ghost", "pid 123 stays the same", "dg-m dg-s");
      function img(x, t, rows, k) {
        var s = R(x, 64, 230, 170, "mut");
        s += T(x + 115, 88, t, "dg-b", "middle");
        for (var i = 0; i < rows.length; i++) s += BX(x + 14, 100 + i * 32, 202, 28, k[i], rows[i], "dg-m dg-s");
        return s;
      }
      o += img(20, "before execl()", ["code: program A", "heap: malloc(10000)", "stack: main() frame", "open file descriptors"], ["code", "heap", "stack", "mut"]);
      o += img(470, "after execl()", ["code: echo", "heap: empty", "stack: fresh main()", "open file descriptors"], ["code", "heap", "stack", "mut"]);
      o += A(250, 150, 470, 150, "acc");
      o += TL(360, 126, ["execl(\"/usr/bin/echo\",", "\"echo\", \"Moe\", NULL);"], "dg-m dg-s", "middle", 16);
      o += T(360, 178, "old image discarded", "dg-d dg-s", "middle");
      o += T(360, 262, "no free() needed: the heap goes with the old image; execl only returns (-1) on failure", "dg-d dg-s", "middle");
      return o;
    });

  def("mmap-shared", "Shared memory with mmap",
    "mmap maps the same physical pages into two processes' address spaces, so a write by one is visible to the other with no copying. The virtual addresses can differ between the processes.",
    "ipc", 720, 350,
    "Two processes, each with an mmap region in its virtual address space, both mapped to the same shared physical pages that are backed by a file or anonymous memory.",
    function () {
      var o = "";
      o += T(105, 30, "process A", "dg-b", "middle");
      o += T(360, 30, "physical memory", "dg-b", "middle");
      o += T(615, 30, "process B", "dg-b", "middle");
      var names = [["stack", "stack"], ["heap", "heap"], ["mmap region", "acc"], ["code", "code"]];
      var ad = ["0x7f3a...000", "0x7f91...000"];
      for (var i = 0; i < 4; i++) {
        var y = 44 + i * 50, nm = names[i][0];
        var l1 = i === 2 ? [[nm, "dg-b"], [ad[0], "dg-m dg-s dg-d"]] : nm;
        var l2 = i === 2 ? [[nm, "dg-b"], [ad[1], "dg-m dg-s dg-d"]] : nm;
        o += BX(20, y, 170, 44, names[i][1], l1);
        o += BX(530, y, 170, 44, names[i][1], l2);
      }
      o += BX(290, 118, 140, 76, "acc", [["shared pages", "dg-b"], ["same RAM", "dg-s dg-d"]]);
      o += A(190, 166, 290, 156, "acc");
      o += A(530, 166, 430, 156, "acc");
      o += A(190, 166, 290, 156, "acc");
      o += BX(290, 238, 140, 40, "mut", "file or anonymous", "dg-s");
      o += A(360, 238, 360, 196, "n", true);
      o += T(360, 312, "p = mmap(NULL, len, PROT_READ | PROT_WRITE, MAP_SHARED, fd, 0);", "dg-m dg-s", "middle");
      o += T(360, 334, "a write through p in A is seen through p in B", "dg-d dg-s", "middle");
      return o;
    });

  /* ---------------- threads ---------------- */

  def("process-vs-thread", "Threads inside one process",
    "Threads share the process's code, static data and heap, but each has its own stack, registers, program counter and thread ID. That is why they are cheap to start and need care when writing shared data.",
    "threads", 720, 370,
    "One process box containing shared code, static and heap regions at the top, and three threads below, each with its own stack, registers and PC, and thread ID.",
    function () {
      var o = "";
      o += R(15, 14, 690, 344, "ghost", 10);
      o += T(30, 36, "one process, one virtual address space", "dg-h");
      o += T(30, 62, "shared by all threads", "dg-d dg-s");
      var sh = [["code", "code"], ["static (globals)", "static"], ["heap", "heap"]];
      var i, j;
      for (i = 0; i < 3; i++) o += BX(30 + i * 220, 70, 200, 56, sh[i][1], sh[i][0], "dg-b");
      o += T(30, 158, "private to each thread", "dg-d dg-s");
      var th = [["thread 1", "main()"], ["thread 2", "threadF()"], ["thread 3", "threadF()"]];
      var pr = [["stack", "stack"], ["registers, PC", "mut"], ["thread ID", "mut"]];
      for (i = 0; i < 3; i++) {
        var x = 30 + i * 220;
        o += R(x, 168, 200, 170, "mut");
        o += T(x + 100, 190, th[i][0] + "  " + th[i][1], "dg-m dg-s dg-b", "middle");
        for (j = 0; j < 3; j++) o += BX(x + 12, 204 + j * 42, 176, 36, pr[j][1], pr[j][0], "dg-s");
      }
      return o;
    });

  def("race-timeline", "Race condition: a lost update",
    "counter++ is really load, add, store. If two threads interleave those steps, both load the old value and one increment is lost.",
    "threads", 720, 330,
    "A timeline of six steps where thread 1 and thread 2 both load counter as 5, both add one, and both store 6, so the final value is 6 instead of 7.",
    function () {
      var o = "";
      o += T(10, 70, "T1", "dg-b");
      o += T(10, 134, "T2", "dg-b");
      o += T(10, 214, "counter", "dg-b dg-s");
      o += T(10, 230, "in memory", "dg-d dg-s");
      var x = function (c) { return 84 + c * 106; };
      var t1 = [[0, "load", "r1 = 5"], [2, "add", "r1 = 6"], [4, "store", "counter = 6"]];
      var t2 = [[1, "load", "r2 = 5"], [3, "add", "r2 = 6"], [5, "store", "counter = 6"]];
      var i;
      for (i = 0; i < 3; i++) {
        o += BX(x(t1[i][0]), 40, 98, 48, "acc", [[t1[i][1], "dg-b dg-m dg-s"], [t1[i][2], "dg-m dg-s"]]);
        o += BX(x(t2[i][0]), 104, 98, 48, "cyan", [[t2[i][1], "dg-b dg-m dg-s"], [t2[i][2], "dg-m dg-s"]]);
      }
      o += A(84, 172, 712, 172);
      o += T(712, 190, "time", "dg-d dg-s", "end");
      var cv = [5, 5, 5, 5, 6, 6];
      for (i = 0; i < 6; i++) o += BX(x(i), 200, 98, 34, i === 5 ? "bad" : "mut", String(cv[i]), "dg-m dg-b");
      o += BX(84, 254, 628, 56, "bad", [["Expected 7 after two increments, but the final value is 6.", "dg-b"], ["T2 loaded the old 5 before T1 stored, so T1's update is lost.", "dg-s"]]);
      return o;
    });

  def("mutex-timeline", "Mutex protecting a critical section",
    "lock() lets one thread into the critical section while the other blocks. When the holder calls unlock(), the waiting thread gets the mutex and proceeds, so the updates never overlap.",
    "threads", 720, 290,
    "A timeline with thread 1 locking and running its critical section, thread 2 blocked while waiting, then thread 2 acquiring the mutex after thread 1 unlocks, with a lane showing who holds the mutex.",
    function () {
      var o = "";
      o += T(10, 70, "thread 1", "dg-s dg-b");
      o += T(10, 134, "thread 2", "dg-s dg-b");
      o += T(10, 198, "mutex m", "dg-s dg-b");
      o += BX(110, 52, 70, 32, "mut", "work", "dg-s");
      o += BX(180, 52, 150, 32, "acc", "critical section", "dg-s");
      o += BX(330, 52, 90, 32, "mut", "work", "dg-s");
      o += BX(110, 116, 100, 32, "mut", "work", "dg-s");
      o += BX(210, 116, 120, 32, "hatch", "blocked", "dg-s dg-b");
      o += BX(330, 116, 150, 32, "cyan", "critical section", "dg-s");
      o += BX(480, 116, 80, 32, "mut", "work", "dg-s");
      o += BX(110, 180, 70, 32, "ghost", "free", "dg-s dg-d");
      o += BX(180, 180, 150, 32, "acc", "held by T1", "dg-s");
      o += BX(330, 180, 150, 32, "cyan", "held by T2", "dg-s");
      o += BX(480, 180, 220, 32, "ghost", "free", "dg-s dg-d");
      var ev = [[180, "T1 lock(&m)"], [330, "T1 unlock, T2 enters"], [480, "T2 unlock(&m)"]];
      for (var i = 0; i < 3; i++) {
        o += L(ev[i][0], 36, ev[i][0], 222, true, "dg-dot");
        o += T(ev[i][0], 28, ev[i][1], "dg-m dg-s", "middle");
      }
      o += T(195, 104, "T2 lock(&m) waits", "dg-s dg-d");
      o += A(110, 254, 700, 254);
      o += T(700, 276, "time", "dg-d dg-s", "end");
      return o;
    });

  def("deadlock-graph", "Deadlock: circular wait",
    "Thread 1 holds lock A and wants B while thread 2 holds B and wants A, so neither can ever continue. Break any one of the four conditions, for example by always locking in the same order.",
    "threads", 720, 390,
    "A cycle graph with two threads and two locks: lock A held by T1, T1 waiting for lock B, lock B held by T2, T2 waiting for lock A, beside a list of the four necessary conditions for deadlock.",
    function () {
      var o = "";
      function th(cx, cy, t) {
        return '<circle cx="' + cx + '" cy="' + cy + '" r="30" class="dg-box dg-cyan"/>' + T(cx, cy + 5, t, "dg-b", "middle");
      }
      o += th(100, 100, "T1");
      o += th(300, 260, "T2");
      o += BX(268, 78, 64, 44, "code", "lock B", "dg-m dg-s");
      o += BX(68, 238, 64, 44, "code", "lock A", "dg-m dg-s");
      o += A(100, 236, 100, 132, "acc");
      o += T(110, 190, "holds", "dg-s");
      o += A(132, 100, 266, 100, "bad", true);
      o += T(199, 92, "waits for", "dg-s", "middle");
      o += A(300, 124, 300, 228, "acc");
      o += T(310, 180, "holds", "dg-s");
      o += A(268, 260, 134, 260, "bad", true);
      o += T(201, 252, "waits for", "dg-s", "middle");
      o += T(40, 330, "T1:  lock(A);  lock(B);", "dg-m dg-s");
      o += T(40, 350, "T2:  lock(B);  lock(A);", "dg-m dg-s");
      o += T(40, 372, "solid arrow: holds.  dashed arrow: waits for.", "dg-d dg-s");
      o += T(400, 30, "Four necessary conditions", "dg-h");
      var c = [
        ["1  Mutual exclusion", "a lock is held by at most one thread", "mut"],
        ["2  Hold and wait", "a thread holds one lock and asks for another", "mut"],
        ["3  No preemption", "only the holder can release a lock", "mut"],
        ["4  Circular wait", "T1 waits for T2 and T2 waits for T1", "bad"]
      ];
      for (var i = 0; i < 4; i++) o += BX(400, 46 + i * 62, 305, 54, c[i][2], [[c[i][0], "dg-b"], [c[i][1], "dg-s dg-d"]]);
      o += T(400, 330, "Break any one: for example, always lock", "dg-s");
      o += T(400, 348, "in the same order (a locking hierarchy).", "dg-s");
      return o;
    });

  def("semaphore-dependency", "Semaphores enforcing task dependencies",
    "Each arrow in the task graph becomes a semaphore that starts at 0. A task that depends on another calls sem_wait, which blocks, and the finishing task calls sem_post, which never blocks.",
    "threads", 720, 330,
    "A diamond shaped task graph where T1 feeds T2 and T3, which both feed T4, with a small semaphore label a, b, c or d on each arrow, and a list of the wait and post calls each task makes.",
    function () {
      var o = "";
      o += BX(20, 128, 84, 44, "acc", "T1", "dg-b");
      o += BX(190, 48, 84, 44, "cyan", "T2", "dg-b");
      o += BX(190, 208, 84, 44, "cyan", "T3", "dg-b");
      o += BX(360, 128, 84, 44, "acc", "T4", "dg-b");
      o += A(104, 138, 190, 82);
      o += A(104, 162, 190, 218);
      o += A(274, 82, 360, 138);
      o += A(274, 218, 360, 162);
      var pills = [[147, 110, "a"], [147, 190, "b"], [317, 110, "c"], [317, 190, "d"]];
      for (var i = 0; i < 4; i++) o += BX(pills[i][0] - 12, pills[i][1] - 11, 24, 22, "warn", pills[i][2], "dg-m dg-s dg-b");
      o += R(480, 24, 230, 190, "mut");
      o += T(494, 46, "sem_t a, b, c, d = 0;", "dg-m dg-s dg-b");
      var code = [["T1", "work; post(a); post(b);"], ["T2", "wait(a); work; post(c);"], ["T3", "wait(b); work; post(d);"], ["T4", "wait(c); wait(d); work;"]];
      for (var j = 0; j < 4; j++) {
        o += T(494, 80 + j * 34, code[j][0], "dg-b dg-s");
        o += T(522, 80 + j * 34, code[j][1], "dg-m dg-s");
      }
      o += T(20, 290, "a, b, c and d are the semaphores, one per arrow.", "dg-d dg-s");
      o += T(20, 310, "wait blocks while the count is 0; post adds 1 and never blocks.", "dg-d dg-s");
      return o;
    });

  def("producer-consumer", "Producer and consumer with a bounded buffer",
    "The empty semaphore counts free slots and full counts filled ones, so the producer blocks when the buffer is full and the consumer blocks when it is empty. A mutex protects the buffer itself.",
    "threads", 720, 392,
    "A producer on the left, a six slot bounded buffer in the middle with three filled slots, and a consumer on the right, with three boxes for the empty and full semaphores and the mutex, and the loop of each side listed below.",
    function () {
      var o = "";
      o += BX(20, 60, 150, 56, "acc", "producer", "dg-b");
      o += BX(550, 60, 150, 56, "cyan", "consumer", "dg-b");
      o += T(360, 52, "bounded buffer (N = 6)", "dg-s dg-d", "middle");
      for (var i = 0; i < 6; i++) {
        var filled = i >= 1 && i <= 3;
        o += BX(228 + i * 44, 64, 44, 48, filled ? "heap" : "ghost", filled ? "item" : "", "dg-s");
        o += T(250 + i * 44, 130, String(i), "dg-m dg-s dg-d", "middle");
      }
      o += A(170, 88, 228, 88, "acc");
      o += A(492, 88, 550, 88, "cyan");
      o += A(294, 158, 294, 138, "n");
      o += T(294, 174, "out (next read)", "dg-m dg-s dg-b", "middle");
      o += A(426, 158, 426, 138, "n");
      o += T(426, 174, "in (next write)", "dg-m dg-s dg-b", "middle");
      o += BX(20, 192, 210, 52, "warn", [["empty = 3", "dg-m dg-b"], ["free slots, starts at N", "dg-s dg-d"]]);
      o += BX(255, 192, 210, 52, "warn", [["full = 3", "dg-m dg-b"], ["filled slots, starts at 0", "dg-s dg-d"]]);
      o += BX(490, 192, 210, 52, "mut", [["mutex", "dg-m dg-b"], ["guards the buffer and indices", "dg-s dg-d"]]);
      o += R(20, 264, 330, 112, "mut");
      o += R(370, 264, 330, 112, "mut");
      o += T(34, 284, "producer loop", "dg-b dg-s");
      o += TL(34, 304, ["wait(empty);   /* a slot is free */", "lock(mutex);   put(item);   unlock(mutex);", "post(full);    /* one more item */"], "dg-m dg-s", "start", 20);
      o += T(384, 284, "consumer loop", "dg-b dg-s");
      o += TL(384, 304, ["wait(full);    /* an item exists */", "lock(mutex);   get(item);   unlock(mutex);", "post(empty);   /* one more free slot */"], "dg-m dg-s", "start", 20);
      return o;
    });

  def("barrier-sync", "Barrier synchronisation",
    "Threads that arrive early wait at the barrier. Only when the last thread arrives are all of them released to start the next phase together.",
    "threads", 720, 310,
    "Four thread lanes where each finishes phase one at a different time and waits at a vertical barrier line, then all four start phase two together once the last one arrives.",
    function () {
      var o = "";
      var arr = [270, 340, 220, 420];
      var bx = 420;
      for (var i = 0; i < 4; i++) {
        var y = 48 + i * 46;
        o += T(10, y + 21, "T" + (i + 1), "dg-b");
        o += BX(60, y, arr[i] - 60, 32, "acc", i === 0 ? "phase 1 work" : "work", "dg-s");
        if (arr[i] < bx) o += BX(arr[i], y, bx - arr[i], 32, "hatch", "waiting", "dg-s");
        o += BX(bx + 12, y, 230, 32, "cyan", "phase 2", "dg-s");
      }
      o += L(bx + 6, 34, bx + 6, 232, true);
      o += T(bx + 6, 24, "pthread_barrier_wait()", "dg-m dg-s", "middle");
      o += T(bx + 14, 252, "last thread (T4) arrives: all released", "dg-s", "start");
      o += A(60, 276, 700, 276);
      o += T(700, 298, "time", "dg-d dg-s", "end");
      return o;
    });

  /* ---------------- performance ---------------- */

  def("divide-conquer-reduction", "Divide and conquer with a reduction",
    "Split the range so four threads each sum a pair in parallel, then combine the partial sums pairwise. The reduction takes log n steps instead of n sequential additions.",
    "performance", 720, 330,
    "A tree summing the numbers 1 to 8: four threads each add a pair to get 3, 7, 11 and 15, these combine into 10 and 26, and finally into the result 36.",
    function () {
      var o = "";
      var cx = [178, 322, 466, 610];
      var i;
      o += T(10, 54, "result", "dg-d dg-s");
      o += T(10, 128, "combine", "dg-d dg-s");
      o += T(10, 198, "partial sums", "dg-d dg-s");
      o += T(10, 268, "data", "dg-d dg-s");
      for (i = 0; i < 8; i++) o += BX(110 + i * 72, 250, 64, 34, "mut", String(i + 1), "dg-m dg-b");
      var ps = ["3", "7", "11", "15"], pe = ["1 + 2", "3 + 4", "5 + 6", "7 + 8"];
      for (i = 0; i < 4; i++) {
        o += BX(cx[i] - 48, 170, 96, 44, "acc", [["T" + (i + 1) + ":  " + ps[i], "dg-m dg-b dg-s"], ["= " + pe[i], "dg-m dg-s dg-d"]]);
        o += A(cx[i], 250, cx[i], 216, "n");
      }
      var mid = [250, 538], mv = ["10", "26"], me = ["3 + 7", "11 + 15"];
      for (i = 0; i < 2; i++) {
        o += BX(mid[i] - 48, 100, 96, 44, "cyan", [[mv[i], "dg-m dg-b"], ["= " + me[i], "dg-m dg-s dg-d"]]);
        o += A(cx[2 * i], 170, mid[i] - 10, 146, "cyan");
        o += A(cx[2 * i + 1], 170, mid[i] + 10, 146, "cyan");
      }
      o += BX(334, 28, 120, 44, "bad", [["36", "dg-m dg-b"], ["= 10 + 26", "dg-m dg-s dg-d"]]);
      o += A(mid[0], 100, 374, 74, "n");
      o += A(mid[1], 100, 414, 74, "n");
      o += T(360, 312, "four sums run in parallel, then two combine steps: log2(4) = 2", "dg-d dg-s", "middle");
      return o;
    });

  def("speedup-curve", "Amdahl's law: speedup against cores",
    "Speedup is capped by the serial fraction s: with s = 0.10 no number of cores can beat 10 times. The ideal line is only reachable when almost nothing is serial.",
    "performance", 720, 420,
    "A line chart of speedup against the number of cores from 1 to 16, showing the ideal straight line and three Amdahl curves for serial fractions of 0.05, 0.10 and 0.25 that flatten towards limits of 20, 10 and 4.",
    function () {
      var o = "";
      var x0 = 80, y0 = 340, pw = 550, ph = 300, ymax = 16;
      var px = function (n) { return x0 + ((n - 1) / 15) * pw; };
      var py = function (s) { return y0 - (s / ymax) * ph; };
      var i, v;
      var yt = [0, 4, 8, 12, 16];
      for (i = 0; i < yt.length; i++) {
        v = yt[i];
        o += L(x0, py(v), x0 + pw, py(v), false, "dg-grid");
        o += T(x0 - 10, py(v) + 4, String(v), "dg-m dg-s dg-d", "end");
      }
      var xt = [1, 2, 4, 8, 12, 16];
      for (i = 0; i < xt.length; i++) {
        o += L(px(xt[i]), y0, px(xt[i]), 40, false, "dg-grid");
        o += T(px(xt[i]), y0 + 18, String(xt[i]), "dg-m dg-s dg-d", "middle");
      }
      o += '<line x1="' + x0 + '" y1="' + y0 + '" x2="' + (x0 + pw) + '" y2="' + y0 + '" class="dg-axis"/>';
      o += '<line x1="' + x0 + '" y1="' + y0 + '" x2="' + x0 + '" y2="40" class="dg-axis"/>';
      o += T(x0 + pw / 2, y0 + 44, "number of cores (threads), n", "dg-s", "middle");
      o += TR(24, y0 - ph / 2, "speedup S(n)", "dg-s");
      o += T(x0 + 14, 60, "S(n) = 1 / (s + (1 - s) / n)", "dg-m dg-s dg-b");
      o += T(x0 + 14, 78, "s = serial fraction", "dg-s dg-d");
      o += '<path d="M' + num(px(1)) + " " + num(py(1)) + " L" + num(px(16)) + " " + num(py(16)) + '" class="dg-ln-ideal"/>';
      o += T(px(16) + 10, py(16) + 4, "ideal", "dg-s dg-b");
      var ss = [0.05, 0.1, 0.25], cl = ["dg-ln-1", "dg-ln-2", "dg-ln-3"], pt = ["dg-pt-1", "dg-pt-2", "dg-pt-3"];
      var mks = [1, 2, 4, 8, 16];
      for (var s = 0; s < 3; s++) {
        var d = "";
        for (var n = 1; n <= 16; n++) {
          var sp = 1 / (ss[s] + (1 - ss[s]) / n);
          d += (n === 1 ? "M" : " L") + num(px(n)) + " " + num(py(sp));
        }
        o += '<path d="' + d + '" class="' + cl[s] + '"/>';
        for (i = 0; i < mks.length; i++) {
          var sv = 1 / (ss[s] + (1 - ss[s]) / mks[i]);
          var cx = num(px(mks[i])), cy = num(py(sv));
          if (s === 0) o += '<circle cx="' + cx + '" cy="' + cy + '" r="4" class="' + pt[s] + '"/>';
          else if (s === 1) o += '<rect x="' + (cx - 4) + '" y="' + (cy - 4) + '" width="8" height="8" class="' + pt[s] + '"/>';
          else o += '<path d="M' + cx + " " + (cy - 5) + " L" + (cx + 5) + " " + (cy + 4) + " L" + (cx - 5) + " " + (cy + 4) + 'z" class="' + pt[s] + '"/>';
        }
        o += T(px(16) + 10, py(1 / (ss[s] + (1 - ss[s]) / 16)) + 4, "s = " + ss[s].toFixed(2), "dg-s dg-b");
      }
      o += L(x0, py(10), x0 + pw, py(10), true, "dg-dot");
      o += T(x0 + 8, py(10) - 6, "limit 10 for s = 0.10", "dg-s dg-d");
      o += L(x0, py(4), x0 + pw, py(4), true, "dg-dot");
      o += T(x0 + 8, py(4) - 6, "limit 4 for s = 0.25", "dg-s dg-d");
      return o;
    });

  def("thread-pool", "Thread pool and work queue",
    "A fixed number of worker threads are created once and pull tasks from a shared queue, which avoids creating a thread per task. The queue is guarded by a mutex and a condition variable.",
    "performance", 720, 320,
    "The main thread submitting tasks into a work queue holding tasks t5 to t9, from which four worker threads each take the next task.",
    function () {
      var o = "";
      o += BX(20, 100, 110, 56, "mut", [["main thread", "dg-b dg-s"], ["submits tasks", "dg-d dg-s"]]);
      o += T(300, 66, "work queue (FIFO)", "dg-b dg-s", "middle");
      for (var i = 0; i < 5; i++) o += BX(180 + i * 50, 80, 44, 44, "warn", "t" + (5 + i), "dg-m dg-s");
      o += A(130, 128, 180, 102, "n");
      o += T(300, 148, "guarded by a mutex and a condition variable", "dg-d dg-s", "middle");
      for (var j = 0; j < 4; j++) {
        var y = 30 + j * 58;
        o += BX(540, y, 160, 44, "acc", [["worker " + (j + 1), "dg-b dg-s"], ["running t" + (j + 1), "dg-m dg-s dg-d"]]);
        o += A(432, 102, 540, y + 22, "n");
      }
      o += T(360, 276, "pthread_create is called once per worker, not once per task", "dg-d dg-s", "middle");
      o += T(360, 296, "pool size is usually about the number of cores", "dg-d dg-s", "middle");
      return o;
    });

  /* ---------------- debugging ---------------- */

  def("gdb-frame", "A stack frame as gdb sees it",
    "rbp points at the saved frame pointer, the return address sits just above it and locals sit below. Each gdb command shows one slice of this layout.",
    "debugging", 720, 380,
    "A stack frame drawn from high to low addresses with return address at rbp plus 8, saved rbp at rbp, two locals below and free space down to rsp, each linked by an arrow to the gdb command bt, info frame, p address of ret, info locals or x at rsp that displays it.",
    function () {
      var o = "";
      o += T(150, 24, "stack frame (high to low)", "dg-b dg-s");
      o += T(420, 24, "gdb command", "dg-b dg-s");
      var rows = [
        ["return address", "rbp+8", "code", "bt", "call chain: #0 g, #1 f, #2 main"],
        ["saved rbp", "rbp", "acc", "info frame", "saved rip and the caller's rbp"],
        ["int ret", "rbp-4", "stack", "p &ret", "address of a local, e.g. 0x7ffd1c4c"],
        ["int i", "rbp-8", "stack", "info locals", "ret and i in this frame"],
        ["(free space)", "rbp-16", "ghost", "x/8xw $rsp", "raw words from rsp upward"]
      ];
      for (var i = 0; i < rows.length; i++) {
        var y = 40 + i * 66;
        o += R(150, y, 210, 50, rows[i][2], 6);
        o += T(162, y + 30, rows[i][0], "dg-m dg-s");
        o += T(350, y + 30, rows[i][1], "dg-m dg-s dg-d", "end");
        o += R(420, y, 285, 50, "mut", 6);
        o += T(432, y + 22, rows[i][3], "dg-m dg-b");
        o += T(432, y + 40, rows[i][4], "dg-s dg-d");
        o += A(420, y + 25, 362, y + 25, "n");
      }
      o += A(80, 40 + 66 + 25, 148, 40 + 66 + 25, "acc");
      o += T(72, 40 + 66 + 29, "rbp", "dg-m dg-b", "end");
      o += A(80, 40 + 4 * 66 + 25, 148, 40 + 4 * 66 + 25, "warn");
      o += T(72, 40 + 4 * 66 + 29, "rsp", "dg-m dg-b", "end");
      return o;
    });

  /* ---------------- public API ---------------- */

  var DIAG = {
    list: list,
    css: CSS,
    svg: function (id) { return wrap(id); },
    figure: function (id) {
      var s = wrap(id);
      if (!s) return "";
      var cap = "";
      for (var i = 0; i < list.length; i++) if (list[i].id === id) cap = list[i].caption;
      return '<figure class="dg-figure">' + s + "<figcaption>" + esc(cap) + "</figcaption></figure>";
    }
  };

  g.DIAG = DIAG;
  if (typeof module !== "undefined") module.exports = g.DIAG;
})(typeof window !== "undefined" ? window : globalThis);
