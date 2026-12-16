(function (g) {
  "use strict";

  const esc = s => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const el = (tag, cls, html) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (html !== undefined) e.innerHTML = html;
    return e;
  };

  const KEYWORDS = "int|char|void|struct|union|enum|typedef|return|if|else|while|for|sizeof|static|const|unsigned|long|float|double|size_t|ssize_t|pid_t|uint8_t|NULL|extern|FILE";
  const C_RE = new RegExp(`(\\/\\/.*$)|("(?:\\\\.|[^"\\\\])*")|('(?:\\\\.|[^'\\\\])*')|(#\\w+)|\\b(${KEYWORDS})\\b|\\b(\\d+)\\b`, "gm");

  function hl(code, lang) {
    const safe = esc(code);
    if (lang === "sh") {
      return safe.split("\n").map(line => {
        if (/^\s*#/.test(line)) return `<span class="c-com">${line}</span>`;
        const m = line.match(/^(\$ )(.*)$/);
        if (m) return `<span class="c-prompt">$ </span>${m[2]}`;
        return line;
      }).join("\n");
    }
    if (lang === "out") return safe;
    return safe.replace(C_RE, (all, com, str, chr, pre, kw, num) => {
      if (com) return `<span class="c-com">${com}</span>`;
      if (str || chr) return `<span class="c-str">${all}</span>`;
      if (pre) return `<span class="c-pre">${all}</span>`;
      if (kw) return `<span class="c-kw">${all}</span>`;
      return `<span class="c-num">${all}</span>`;
    });
  }

  const hex = n => "0x" + (n >>> 0).toString(16).padStart(8, "0");
  const STACK_BASE = 0x7ffd3c80, HEAP_BASE = 0x55a4e2a0, STATIC_BASE = 0x00404040;

  function sizeOf(type) {
    if (/\*/.test(type)) return 8;
    const arr = type.match(/\[(\d+)\]/);
    const base = type.replace(/\[\d+\]/, "").trim();
    const one = /^(char|uint8_t)$/.test(base) ? 1 : /^(double|long|size_t|ssize_t)$/.test(base) ? 8 : 4;
    return arr ? one * +arr[1] : one;
  }

  function Builder() { this.d = { panels: [], shared: [], out: [], who: null }; }
  const B = Builder.prototype;
  B.p = function (id) { return this.d.panels.find(x => x.id === id); };
  B.panel = function (id, o) {
    let p = this.p(id);
    if (!p) {
      p = { id, title: id, pid: null, status: "", note: "", frames: [], heap: [], statics: [], fds: null, sp: 0, hp: 0, gp: 0 };
      this.d.panels.push(p);
    }
    Object.assign(p, o || {});
    return p;
  };
  B.copyPanel = function (from, id, o) {
    const src = this.p(from);
    const clone = JSON.parse(JSON.stringify(src));
    clone.id = id;
    this.d.panels.push(clone);
    Object.assign(clone, o || {});
    return clone;
  };
  B.frame = function (id, fn, o) { this.p(id).frames.push(Object.assign({ fn, vars: [] }, o || {})); };
  B.pop = function (id) {
    const p = this.p(id);
    p.frames.pop();
    p.sp = p.frames.reduce((s, f) => s + f.vars.reduce((t, v) => t + v.size, 0), 0);
  };
  B.v = function (id, name, type, value, o) {
    o = o || {};
    const p = this.p(id);
    const size = o.size || sizeOf(type);
    const v = { n: name, t: type, v: value, size, es: o.es || (/\[/.test(type) ? sizeOf(type.replace(/\[\d+\]/, "")) : size) };
    if (o.static) { v.a = STATIC_BASE + p.gp; p.gp += size; p.statics.push(v); }
    else { p.sp += size; v.a = STACK_BASE - p.sp; p.frames[p.frames.length - 1].vars.push(v); }
  };
  B.find = function (id, name) {
    const p = this.p(id);
    for (let i = p.frames.length - 1; i >= 0; i--) { const v = p.frames[i].vars.find(x => x.n === name); if (v) return v; }
    return p.statics.find(x => x.n === name);
  };
  B.set = function (id, name, value) { const v = this.find(id, name); if (v) v.v = value; };
  B.alloc = function (id, hid, size, label, value) {
    const p = this.p(id);
    p.heap.push({ id: hid, size, label: label || "", v: value === undefined ? "?" : value, freed: false, a: HEAP_BASE + p.hp });
    p.hp += Math.ceil(size / 16) * 16 + 16;
  };
  B.heapSet = function (id, hid, value) { const b = this.p(id).heap.find(x => x.id === hid); if (b) b.v = value; };
  B.free = function (id, hid) { const b = this.p(id).heap.find(x => x.id === hid); if (b) b.freed = true; };
  B.print = function (text, who, cont) {
    const last = this.d.out[this.d.out.length - 1];
    if (cont && last) last.t += text; else this.d.out.push({ t: text, w: who || null });
  };
  B.drop = function (id) { this.p(id).hidden = true; };
  B.share = function (key, value) {
    const i = this.d.shared.findIndex(x => x.k === key);
    if (value === null || value === undefined) { if (i >= 0) this.d.shared.splice(i, 1); return; }
    if (i >= 0) this.d.shared[i].v = value; else this.d.shared.push({ k: key, v: value });
  };
  B.status = function (id, status, note) { const p = this.p(id); p.status = status; if (note !== undefined) p.note = note; };
  B.fds = function (id, list) { this.p(id).fds = list; };

  const snap = d => JSON.parse(JSON.stringify(d));

  function trace(spec) {
    const b = new Builder();
    const code = spec.code.replace(/^\n/, "").replace(/\s+$/, "").split("\n");
    if (spec.init) spec.init(b);
    const steps = [{ line: null, say: spec.intro || "Press Next to run the first line.", snap: snap(b.d) }];
    spec.steps.forEach(s => {
      if (s.run) s.run(b);
      if (s.who !== undefined) b.d.who = s.who;
      steps.push({ line: s.line === undefined ? null : s.line, say: s.say || "", snap: snap(b.d) });
    });
    return { code, steps, lang: spec.lang || "c" };
  }

  function lookup(panel, name) {
    for (let i = panel.frames.length - 1; i >= 0; i--) { const v = panel.frames[i].vars.find(x => x.n === name); if (v) return v; }
    return panel.statics.find(x => x.n === name) || null;
  }

  function fmtValue(panel, v, varObj) {
    if (v === null || v === undefined || v === "?") return `<span class="val-garbage">garbage</span>`;
    if (typeof v === "object") {
      if (v.arr) {
        const es = varObj ? varObj.es : 1;
        return `<span class="cells">${v.arr.map((x, i) => `<span class="cell${v.hot === i ? " cell-hot" : ""}" title="${hex((varObj ? varObj.a : 0) + i * es)}"><i>${i}</i>${esc(x)}</span>`).join("")}</span>`;
      }
      if (v.ptr !== undefined) {
        const t = lookup(panel, v.ptr);
        const addr = t ? (v.idx !== undefined ? t.a + v.idx * t.es : t.a) : 0;
        const label = v.idx !== undefined ? `${v.ptr}[${v.idx}]` : v.ptr;
        return `<span class="val-ptr">${hex(addr)}</span> <span class="val-arrow">&rarr; ${esc(label)}</span>`;
      }
      if (v.heap !== undefined) {
        const blk = panel.heap.find(x => x.id === v.heap);
        const dead = blk && blk.freed;
        return `<span class="val-ptr${dead ? " val-dangling" : ""}">${hex(blk ? blk.a : 0)}</span> <span class="val-arrow">&rarr; heap ${esc(v.heap)}${dead ? " (freed!)" : ""}</span>`;
      }
      if (v.raw !== undefined) return `<span class="${esc(v.cls || "")}">${esc(v.raw)}</span>`;
      if (v.fn) return `<span class="val-ptr">${esc(v.fn)}</span> <span class="val-arrow">&rarr; code</span>`;
    }
    if (v === "NULL") return `<span class="val-null">NULL</span>`;
    return esc(v);
  }

  function renderPanel(panel, prev, current) {
    const box = el("div", "mem-panel" + (current ? " is-running" : ""));
    const status = panel.status ? `<span class="chip chip-${esc(panel.status.split(" ")[0])}">${esc(panel.status)}</span>` : "";
    const pid = panel.pid !== null && panel.pid !== undefined ? `<span class="chip chip-pid">PID ${esc(panel.pid)}</span>` : "";
    box.appendChild(el("div", "mem-head", `<b>${esc(panel.title)}</b>${pid}${status}`));
    if (panel.note) box.appendChild(el("div", "mem-note", esc(panel.note)));
    if (panel.fds) box.appendChild(el("div", "fds", panel.fds.map(f => `<span class="fd"><b>${esc(f.n)}</b> ${esc(f.t)}</span>`).join("")));

    const prevVals = {};
    if (prev) {
      prev.frames.forEach((f, fi) => f.vars.forEach(v => { prevVals[fi + ":" + v.n] = JSON.stringify(v.v); }));
      prev.statics.forEach(v => { prevVals["s:" + v.n] = JSON.stringify(v.v); });
    }
    const row = (v, key) => {
      const before = prevVals[key];
      const now = JSON.stringify(v.v);
      const cls = before === undefined ? "is-new" : before !== now ? "is-changed" : "";
      return `<tr class="${cls}"><td class="m-name">${esc(v.n)}</td><td class="m-type">${esc(v.t)}</td><td class="m-addr">${hex(v.a)}</td><td class="m-val">${fmtValue(panel, v.v, v)}</td></tr>`;
    };

    if (panel.frames.length || panel.statics.length || !panel.heap.length) {
      const stack = el("div", "mem-sec");
      stack.appendChild(el("div", "mem-label", "Stack <small>newest frame on top</small>"));
      if (!panel.frames.length) stack.appendChild(el("div", "mem-empty", "empty"));
      panel.frames.slice().reverse().forEach((f, ri) => {
        const fi = panel.frames.length - 1 - ri;
        const fb = el("div", "frame" + (ri === 0 ? " frame-top" : ""));
        fb.appendChild(el("div", "frame-head", `${esc(f.fn)}${f.ret ? ` <small>returns to ${esc(f.ret)}</small>` : ""}`));
        if (f.vars.length) fb.appendChild(el("table", "mem-table", f.vars.map(v => row(v, fi + ":" + v.n)).join("")));
        else fb.appendChild(el("div", "mem-empty", "no variables yet"));
        stack.appendChild(fb);
      });
      box.appendChild(stack);
    }
    if (panel.statics.length) {
      const sec = el("div", "mem-sec");
      sec.appendChild(el("div", "mem-label", "Static / global"));
      sec.appendChild(el("table", "mem-table", panel.statics.map(v => row(v, "s:" + v.n)).join("")));
      box.appendChild(sec);
    }
    if (panel.heap.length) {
      const sec = el("div", "mem-sec");
      sec.appendChild(el("div", "mem-label", "Heap"));
      panel.heap.forEach(b => {
        sec.appendChild(el("div", "heap-block" + (b.freed ? " is-freed" : ""),
          `<span class="hb-id">${esc(b.id)}</span><span class="hb-addr">${hex(b.a)}</span><span class="hb-size">${b.size} bytes</span><span class="hb-val">${b.freed ? "freed" : fmtValue(panel, b.v)}</span>${b.label ? `<span class="hb-label">${esc(b.label)}</span>` : ""}`));
      });
      box.appendChild(sec);
    }
    return box;
  }

  function Stepper(root, input, opts) {
    opts = opts || {};
    const variants = input.variants || [{ label: "", trace: input }];
    let vi = 0, idx = 0, timer = null, finished = false;

    root.classList.add("stp");
    if (variants.some(v => v.trace.steps.some(st => st.snap.panels.length > 1))) root.classList.add("stp-wide");
    const bar = el("div", "stp-bar");
    const select = el("select", "stp-variant");
    variants.forEach((v, i) => select.appendChild(new Option(v.label, i)));
    if (variants.length > 1) bar.appendChild(select);
    const btn = (label, title) => { const b = el("button", "stp-btn", label); b.type = "button"; b.title = title || ""; return b; };
    const bReset = btn("&#8634; Reset", "Back to the start");
    const bBack = btn("&#9664; Back");
    const bNext = btn("Next &#9654;");
    bNext.classList.add("stp-primary");
    const bPlay = btn("&#9654;&#9654; Auto-play");
    const counter = el("span", "stp-count");
    [bReset, bBack, bNext, bPlay, counter].forEach(x => bar.appendChild(x));
    const grid = el("div", "stp-grid");
    const codeBox = el("pre", "stp-code");
    const memBox = el("div", "stp-mem");
    grid.appendChild(codeBox);
    grid.appendChild(memBox);
    const say = el("div", "stp-say");
    const out = el("div", "stp-out");
    root.append(bar, grid, say, out);

    const tr = () => variants[vi].trace;

    function render() {
      const t = tr();
      const s = t.steps[idx];
      const prev = idx > 0 ? t.steps[idx - 1].snap : null;
      codeBox.innerHTML = t.code.map((ln, i) => `<div class="cl${s.line === i + 1 ? " cl-on" : ""}"><span class="ln">${i + 1}</span><span class="lc">${hl(ln, t.lang) || " "}</span></div>`).join("");
      memBox.innerHTML = "";
      s.snap.panels.filter(p => !p.hidden).forEach(p => {
        const pp = prev && prev.panels.find(x => x.id === p.id);
        memBox.appendChild(renderPanel(p, pp, s.snap.who === p.id));
      });
      if (s.snap.shared.length) {
        const sh = el("div", "mem-shared", s.snap.shared.map(x => `<span class="shared"><b>${esc(x.k)}</b> ${esc(x.v)}</span>`).join(""));
        memBox.appendChild(sh);
      }
      memBox.classList.toggle("multi", s.snap.panels.filter(p => !p.hidden).length > 1);
      say.classList.toggle("is-quiet", !s.say);
      say.innerHTML = s.say ? esc(s.say) : (s.line ? `Line ${s.line} runs.` : "&nbsp;");
      const lines = s.snap.out;
      out.innerHTML = `<span class="out-label">Output</span>` + (lines.length
        ? lines.map(o => `<div class="out-line">${o.w ? `<span class="out-tag out-${esc(o.w)}">${esc(o.w)}</span>` : ""}${esc(o.t)}</div>`).join("")
        : `<span class="out-empty">nothing printed yet</span>`);
      counter.textContent = `step ${idx} / ${t.steps.length - 1}`;
      bBack.disabled = idx === 0;
      bNext.disabled = idx === t.steps.length - 1;
      const on = codeBox.querySelector(".cl-on");
      if (on) {
        const top = on.offsetTop - codeBox.clientHeight / 2 + on.clientHeight / 2;
        codeBox.scrollTop = Math.max(0, top);
      }
      if (idx === t.steps.length - 1 && !finished) { finished = true; if (opts.onDone) opts.onDone(); }
    }
    function stop() { if (timer) { clearInterval(timer); timer = null; bPlay.innerHTML = "&#9654;&#9654; Auto-play"; } }
    function go(n) { idx = Math.max(0, Math.min(tr().steps.length - 1, n)); render(); }
    bNext.onclick = () => { stop(); go(idx + 1); };
    bBack.onclick = () => { stop(); go(idx - 1); };
    bReset.onclick = () => { stop(); go(0); };
    bPlay.onclick = () => {
      if (timer) { stop(); return; }
      if (idx === tr().steps.length - 1) go(0);
      bPlay.innerHTML = "&#10074;&#10074; Pause";
      timer = setInterval(() => { if (idx >= tr().steps.length - 1) { stop(); return; } go(idx + 1); }, 1300);
    };
    select.onchange = () => { stop(); vi = +select.value; idx = 0; render(); };
    root.tabIndex = 0;
    root.addEventListener("keydown", e => {
      if (e.key === "ArrowRight") { e.preventDefault(); bNext.click(); }
      if (e.key === "ArrowLeft") { e.preventDefault(); bBack.click(); }
    });
    render();
  }

  const PAD_COLOURS = ["#3b82f6", "#10b981", "#f59e0b", "#ec4899", "#8b5cf6", "#14b8a6"];

  function layoutStruct(st, reorder) {
    let fields = st.fields.slice();
    if (reorder) fields.sort((a, b) => b.align - a.align);
    const cells = [];
    let off = 0, maxAlign = 1;
    fields.forEach((f, i) => {
      maxAlign = Math.max(maxAlign, f.align);
      while (off % f.align) { cells.push({ pad: true }); off++; }
      for (let k = 0; k < f.size; k++) cells.push({ f: i, first: k === 0, name: f.n });
      off += f.size;
    });
    while (off % maxAlign) { cells.push({ pad: true }); off++; }
    return { cells, size: off, align: maxAlign, fields };
  }

  function padding(root, cfg, opts) {
    opts = opts || {};
    const viewed = new Set();
    let cur = 0, reorder = false;
    root.classList.add("pad");
    const bar = el("div", "pad-bar");
    const select = el("select", "stp-variant");
    cfg.structs.forEach((s, i) => select.appendChild(new Option(s.name, i)));
    const lab = el("label", "pad-reorder", `<input type="checkbox"> reorder fields, biggest first`);
    bar.append(select, lab);
    const decl = el("pre", "stp-code pad-decl");
    const map = el("div", "pad-map");
    const sum = el("div", "stp-say pad-sum");
    root.append(bar, decl, map, sum);
    function render() {
      const st = cfg.structs[cur];
      viewed.add(cur);
      decl.innerHTML = hl(st.decl);
      map.innerHTML = "";
      if (st.union) {
        const size = Math.max(...st.fields.map(f => f.size));
        const align = Math.max(...st.fields.map(f => f.align));
        const total = Math.ceil(size / align) * align;
        st.fields.forEach((f, i) => {
          const row = el("div", "pad-row");
          row.appendChild(el("span", "pad-name", esc(f.n)));
          const bytes = el("div", "pad-bytes");
          for (let k = 0; k < total; k++) {
            const c = el("span", "pad-cell" + (k >= f.size ? " is-pad" : ""), k < f.size ? (k === 0 ? esc(f.size) : "") : "");
            if (k < f.size) c.style.background = PAD_COLOURS[i % PAD_COLOURS.length];
            bytes.appendChild(c);
          }
          row.appendChild(bytes);
          map.appendChild(row);
        });
        sum.innerHTML = `All members share the same bytes, so the union is as big as its biggest member: <b>${total} bytes</b>${total !== size ? ` (${size} rounded up to a multiple of ${align})` : ""}.`;
      } else {
        const lay = layoutStruct(st, reorder);
        const bytes = el("div", "pad-bytes pad-wrap");
        lay.cells.forEach((c, i) => {
          const cell = el("span", "pad-cell" + (c.pad ? " is-pad" : ""), c.pad ? "pad" : c.first ? esc(lay.fields[c.f].n.split(" ").pop()) : "");
          if (!c.pad) cell.style.background = PAD_COLOURS[c.f % PAD_COLOURS.length];
          cell.title = `byte ${i}`;
          bytes.appendChild(cell);
        });
        map.appendChild(bytes);
        const wasted = lay.cells.filter(c => c.pad).length;
        sum.innerHTML = `Each member must start at a multiple of its own size, and the whole struct is padded to a multiple of its largest member (<b>${lay.align}</b>). Total: <b>${lay.size} bytes</b>, of which <b>${wasted}</b> ${wasted === 1 ? "is" : "are"} padding.`;
      }
      if (viewed.size >= cfg.structs.length && opts.onDone) { opts.onDone(); opts.onDone = null; }
    }
    select.onchange = () => { cur = +select.value; render(); };
    lab.querySelector("input").onchange = e => { reorder = e.target.checked; render(); };
    render();
  }

  const REGIONS = [
    { id: "code", label: "Code" },
    { id: "static", label: "Static / global" },
    { id: "heap", label: "Heap" },
    { id: "stack", label: "Stack" },
  ];

  function regions(root, cfg, opts) {
    opts = opts || {};
    root.classList.add("reg");
    const solved = new Set();
    const code = el("pre", "stp-code reg-code");
    code.innerHTML = hl(cfg.code);
    const side = el("div", "reg-map");
    const layout = [["stack", "Stack", "grows down"], ["gap", "free space", ""], ["heap", "Heap", "grows up"], ["static", "Static / global", "fixed at compile time"], ["code", "Code", "the instructions"]];
    layout.forEach(([id, label, sub]) => side.appendChild(el("div", `reg-region reg-${id}`, `<b>${label}</b><small>${sub}</small>`)));
    const list = el("div", "reg-list");
    cfg.items.forEach((it, i) => {
      const row = el("div", "reg-item");
      row.appendChild(el("div", "reg-q", `Where does <code>${esc(it.q)}</code> live?`));
      const btns = el("div", "reg-btns");
      REGIONS.forEach(r => {
        const b = el("button", "stp-btn", r.label);
        b.type = "button";
        b.onclick = () => {
          if (solved.has(i)) return;
          if (r.id === it.a) {
            solved.add(i);
            row.classList.add("is-right");
            row.querySelector(".reg-why").textContent = it.why;
            const reg = side.querySelector(`.reg-${r.id}`);
            reg.classList.add("pulse", "used");
            setTimeout(() => reg.classList.remove("pulse"), 700);
            btns.querySelectorAll("button").forEach(x => { x.disabled = true; });
            b.classList.add("is-correct");
            if (solved.size === cfg.items.length && opts.onDone) opts.onDone();
          } else {
            b.classList.add("is-wrong");
            b.disabled = true;
            row.querySelector(".reg-why").textContent = it.hint || "Not quite, try another region.";
          }
        };
        btns.appendChild(b);
      });
      row.appendChild(btns);
      row.appendChild(el("div", "reg-why"));
      list.appendChild(row);
    });
    const left = el("div", "reg-left");
    left.append(code, list);
    root.append(left, side);
  }

  g.Viz = { hl, esc, el, hex, trace, Stepper, padding, regions };
})(window);
