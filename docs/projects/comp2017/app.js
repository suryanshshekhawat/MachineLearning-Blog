(function () {
  "use strict";

  const { el, esc, hl } = Viz;
  const STORE = "comp2017-progress-v1";

  function load() {
    try { return Object.assign({ gates: {}, last: "u1", open: {} }, JSON.parse(localStorage.getItem(STORE) || "{}")); }
    catch { return { gates: {}, last: "u1", open: {} }; }
  }
  const state = load();
  const save = () => { try { localStorage.setItem(STORE, JSON.stringify(state)); } catch { /* storage unavailable */ } };

  const ORDER = [];
  TREE.parts.forEach(p => p.chunks.forEach(c => (c.lessons || []).forEach(id => ORDER.push(id))));

  function gatesOf(id) {
    const keys = [];
    LESSONS[id].blocks.forEach(b => {
      if (b.t === "tasks") b.items.forEach(it => keys.push({ key: `${id}:task:${it.id}`, kind: "task" }));
      if (b.t === "quiz") keys.push({ key: `${id}:quiz:${b.id}`, kind: "quiz" });
      if (b.t === "stepper") keys.push({ key: `${id}:step:${b.id}`, kind: "visual" });
      if (b.t === "padding") keys.push({ key: `${id}:pad:${b.id}`, kind: "visual" });
      if (b.t === "regions") keys.push({ key: `${id}:reg:${b.id}`, kind: "visual" });
    });
    return keys;
  }
  const doneCount = id => gatesOf(id).filter(g => state.gates[g.key]).length;
  const isDone = id => doneCount(id) === gatesOf(id).length;

  const root = document.getElementById("app");
  const treeBox = document.getElementById("tree");
  const lessonBox = document.getElementById("lesson");
  const dockLog = document.getElementById("term-log");
  const dockInput = document.getElementById("term-input");
  const dockPrompt = document.getElementById("term-prompt");
  const dock = document.getElementById("dock");
  let current = null;
  let lessonTasks = [];

  function mark(key) {
    if (state.gates[key]) return;
    state.gates[key] = true;
    save();
    renderTree();
    updateFooter();
  }

  let host = null;
  try { if (window.parent !== window && typeof window.parent.exitImmersive === "function") host = window.parent; } catch (e) { host = null; }

  function hostButtons() {
    const box = el("div", "host-btns");
    const exit = el("button", "host-btn host-exit", "exit");
    exit.type = "button";
    exit.title = "Back to the project page (Esc)";
    exit.onclick = () => host.exitImmersive();
    box.append(exit);
    return box;
  }

  function renderTree() {
    treeBox.innerHTML = "";
    const head = el("div", "tree-head");
    head.appendChild(el("div", "tree-title", "COMP2017"));
    if (host) head.appendChild(hostButtons());
    treeBox.appendChild(head);
    const total = ORDER.length;
    const done = ORDER.filter(isDone).length;
    const prog = el("div", "tree-progress");
    prog.innerHTML = `<div class="tp-bar"><i style="width:${(done / total) * 100}%"></i></div><span>${done} of ${total} lessons done</span>`;
    treeBox.appendChild(prog);
    const rootUl = el("ul", "tree-root");
    TREE.parts.forEach(part => {
      const li = el("li", "t-part");
      li.appendChild(el("div", "t-part-title", esc(part.title)));
      const ul = el("ul", "t-chunks");
      part.chunks.forEach((chunk, ci) => {
        const ckey = part.title + ci;
        const cli = el("li", "t-chunk" + (chunk.soon ? " is-soon" : ""));
        const hasCurrent = chunk.lessons && chunk.lessons.includes(current);
        const shown = state.open[ckey] !== undefined ? state.open[ckey] : (hasCurrent || !chunk.soon);
        const head = el("button", "t-chunk-head");
        head.type = "button";
        head.setAttribute("aria-expanded", String(shown));
        const n = chunk.lessons ? chunk.lessons.filter(isDone).length : 0;
        head.innerHTML = `<span class="caret">${shown ? "▾" : "▸"}</span><span class="t-name">${esc(chunk.title)}</span>` +
          (chunk.soon ? `<span class="badge">soon</span>` : `<span class="t-count">${n}/${chunk.lessons.length}</span>`);
        head.onclick = () => { state.open[ckey] = !shown; save(); renderTree(); };
        cli.appendChild(head);
        if (shown) {
          const lul = el("ul", "t-leaves");
          if (chunk.lessons) {
            chunk.lessons.forEach(id => {
              const total = gatesOf(id).length, d = doneCount(id);
              const st = d === total ? "done" : d > 0 ? "part" : "none";
              const b = el("button", `t-leaf st-${st}${id === current ? " is-current" : ""}`);
              b.type = "button";
              b.innerHTML = `<span class="dot"></span><span class="t-name">${esc(LESSONS[id].title)}</span>`;
              b.onclick = () => { openLesson(id); closeMenu(); };
              const lli = el("li");
              lli.appendChild(b);
              lul.appendChild(lli);
            });
          } else {
            chunk.soon.forEach(s => lul.appendChild(el("li", "t-soon", `<span class="dot"></span><span class="t-name">${esc(s)}</span>`)));
          }
          cli.appendChild(lul);
        }
        ul.appendChild(cli);
      });
      li.appendChild(ul);
      rootUl.appendChild(li);
    });
    treeBox.appendChild(rootUl);
    treeBox.appendChild(el("div", "tree-foot", "Progress is saved in this browser. Terminal files reset when you reload."));
    setStatus(done, total);
  }

  function setStatus(done, total) {
    const file = current ? LESSONS[current].title.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "") + ".c" : "comp2017";
    document.getElementById("st-file").textContent = `comp2017/${file}`;
    document.getElementById("st-prog").textContent = `${done}/${total} done`;
  }

  function renderCode(b) {
    const pre = el("pre", "code");
    if (b.lang === "sh") {
      pre.innerHTML = b.code.split("\n").map(line => {
        if (/^\$ /.test(line)) {
          const cmd = line.slice(2).split(/\s{2,}/)[0];
          return `<div class="sh-line" data-cmd="${esc(cmd).replace(/"/g, "&quot;")}" title="Click to put this in the terminal">${hl(line, "sh")}</div>`;
        }
        return `<div>${hl(line, "sh") || " "}</div>`;
      }).join("");
      pre.querySelectorAll(".sh-line").forEach(d => {
        d.onclick = () => { dockInput.value = d.dataset.cmd; openDock(); dockInput.focus(); };
      });
    } else pre.innerHTML = hl(b.code, b.lang);
    return pre;
  }

  function renderQuiz(b, id) {
    const key = `${id}:quiz:${b.id}`;
    const box = el("div", "quiz");
    box.appendChild(el("div", "quiz-q", `<span class="quiz-tag">Check</span> ${b.q}`));
    if (b.code) box.appendChild(Object.assign(el("pre", "code"), { innerHTML: hl(b.code) }));
    const opts = el("div", "quiz-opts");
    const why = el("div", "quiz-why");
    b.options.forEach((o, i) => {
      const btn = el("button", "quiz-opt", esc(o));
      btn.type = "button";
      btn.onclick = () => {
        if (state.gates[key] && box.classList.contains("is-solved")) return;
        if (i === b.answer) {
          btn.classList.add("is-right");
          box.classList.add("is-solved");
          why.innerHTML = `<b>Yes.</b> ${esc(b.why)}`;
          opts.querySelectorAll("button").forEach(x => { x.disabled = true; });
          mark(key);
        } else {
          btn.classList.add("is-wrong");
          btn.disabled = true;
          why.innerHTML = "Not quite. Have another go.";
        }
      };
      opts.appendChild(btn);
    });
    box.append(opts, why);
    if (state.gates[key]) {
      box.classList.add("is-solved");
      opts.children[b.answer].classList.add("is-right");
      opts.querySelectorAll("button").forEach(x => { x.disabled = true; });
      why.innerHTML = `<b>Done.</b> ${esc(b.why)}`;
    }
    return box;
  }

  function renderBlock(b, id) {
    switch (b.t) {
      case "p": return el("p", "p", b.html);
      case "h": return el("h3", "h", esc(b.text));
      case "code": return renderCode(b);
      case "note": return el("div", "callout note", `<b>From the notes</b>${b.html}`);
      case "warn": return el("div", "callout warn", `<b>Watch out</b>${b.html}`);
      case "list": return el("ul", "list", b.items.map(i => `<li>${i}</li>`).join(""));
      case "html": return el("div", "raw", b.html);
      case "quiz": return renderQuiz(b, id);
      case "tasks": {
        const box = el("div", "tasks");
        box.appendChild(el("div", "tasks-title", "Try it in the terminal"));
        b.items.forEach(it => {
          const row = el("div", "task");
          row.dataset.key = `${id}:task:${it.id}`;
          row.innerHTML = `<span class="tick"></span><span>${it.text}</span>`;
          box.appendChild(row);
          lessonTasks.push({ key: row.dataset.key, check: it.check, row });
        });
        return box;
      }
      case "stepper": {
        const wrap = el("div", "viz-wrap");
        if (b.caption) wrap.appendChild(el("p", "viz-cap", b.caption));
        const host = el("div");
        wrap.appendChild(host);
        const key = `${id}:step:${b.id}`;
        const badge = el("div", "viz-badge", state.gates[key] ? "✓ seen to the end" : "step through to the end to tick this off");
        wrap.appendChild(badge);
        new Viz.Stepper(host, b.make(), { onDone: () => { mark(key); badge.textContent = "✓ seen to the end"; badge.classList.add("ok"); } });
        if (state.gates[key]) badge.classList.add("ok");
        return wrap;
      }
      case "padding": {
        const wrap = el("div", "viz-wrap");
        const host = el("div");
        wrap.appendChild(host);
        const key = `${id}:pad:${b.id}`;
        const badge = el("div", "viz-badge", state.gates[key] ? "✓ all viewed" : "look at every struct and union in the list to tick this off");
        wrap.appendChild(badge);
        Viz.padding(host, b.cfg, { onDone: () => { mark(key); badge.textContent = "✓ all viewed"; badge.classList.add("ok"); } });
        if (state.gates[key]) badge.classList.add("ok");
        return wrap;
      }
      case "regions": {
        const wrap = el("div", "viz-wrap");
        const host = el("div");
        wrap.appendChild(host);
        const key = `${id}:reg:${b.id}`;
        const badge = el("div", "viz-badge", state.gates[key] ? "✓ all placed" : "place every variable to tick this off");
        wrap.appendChild(badge);
        Viz.regions(host, b.cfg, { onDone: () => { mark(key); badge.textContent = "✓ all placed"; badge.classList.add("ok"); } });
        if (state.gates[key]) badge.classList.add("ok");
        return wrap;
      }
      default: return el("div");
    }
  }

  function updateFooter() {
    const f = lessonBox.querySelector(".lesson-foot");
    if (!f || !current) return;
    const total = gatesOf(current).length, d = doneCount(current);
    f.querySelector(".foot-status").innerHTML = d === total ? `<b class="ok">✓ Lesson complete</b>` : `${d} of ${total} checks done`;
    lessonTasks.forEach(t => t.row.classList.toggle("is-done", !!state.gates[t.key]));
  }

  function evalTasks() {
    lessonTasks.forEach(t => {
      if (!state.gates[t.key]) {
        let ok = false;
        try { ok = t.check(sh); } catch { ok = false; }
        if (ok) mark(t.key);
      }
    });
    lessonTasks.forEach(t => t.row.classList.toggle("is-done", !!state.gates[t.key]));
  }

  function openLesson(id) {
    current = id;
    state.last = id;
    save();
    lessonTasks = [];
    const L = LESSONS[id];
    lessonBox.innerHTML = "";
    const inner = el("div", "lesson-inner");
    inner.appendChild(el("div", "lesson-ref", esc(L.ref)));
    inner.appendChild(el("h1", "lesson-title", esc(L.title)));
    L.blocks.forEach(b => inner.appendChild(renderBlock(b, id)));
    const idx = ORDER.indexOf(id);
    const foot = el("div", "lesson-foot");
    const prev = el("button", "nav-btn", "← Previous");
    prev.type = "button";
    prev.disabled = idx === 0;
    prev.onclick = () => openLesson(ORDER[idx - 1]);
    const next = el("button", "nav-btn nav-primary", idx === ORDER.length - 1 ? "That's all for now" : "Next lesson →");
    next.type = "button";
    next.disabled = idx === ORDER.length - 1;
    next.onclick = () => openLesson(ORDER[idx + 1]);
    foot.append(prev, el("span", "foot-status"), next);
    inner.appendChild(foot);
    lessonBox.appendChild(inner);
    lessonBox.scrollTop = 0;
    renderTree();
    evalTasks();
    updateFooter();
  }

  const menuBtn = document.getElementById("menu-btn");
  const closeMenu = () => root.classList.remove("menu-open");
  menuBtn.onclick = () => root.classList.toggle("menu-open");
  document.getElementById("scrim").onclick = closeMenu;

  function openDock() { dock.classList.remove("is-collapsed"); }
  const stMode = document.getElementById("st-mode");
  dockInput.addEventListener("focus", () => { stMode.textContent = "INSERT"; });
  dockInput.addEventListener("blur", () => { stMode.textContent = "NORMAL"; });
  document.getElementById("dock-toggle").onclick = () => dock.classList.toggle("is-collapsed");
  dock.querySelector(".dock-bar").addEventListener("dblclick", () => dock.classList.toggle("is-collapsed"));

  function line(text, cls) {
    const d = el("div", "tl" + (cls ? " " + cls : ""));
    d.textContent = text;
    dockLog.appendChild(d);
    return d;
  }
  function append(text, isErr) {
    if (text === "\u0000CLEAR") { dockLog.innerHTML = ""; return; }
    const span = el("span", isErr ? "t-err" : "t-out");
    span.textContent = text;
    dockLog.appendChild(span);
  }

  const sh = new Shell(append);
  function setPrompt() { dockPrompt.textContent = sh.prompt(); }
  const history = [];
  let hIdx = 0;

  function welcome() {
    dockLog.innerHTML = "";
    const w = el("div", "tl t-hint");
    w.textContent = "Simulated bash: a small sandbox filesystem, nothing here touches your machine. Try  ls  then  cat /usr/share/dict/words | head -3.  Tab completes, ↑ recalls, Ctrl+C/A/E/L work.";
    dockLog.appendChild(w);
  }
  welcome();
  setPrompt();

  function runLine(text) {
    const d = el("div", "tl");
    d.innerHTML = `<span class="t-prompt">${esc(sh.prompt())}</span>${esc(text)}`;
    dockLog.appendChild(d);
    if (text.trim()) {
      history.push(text);
      hIdx = history.length;
      sh.exec(text);
    }
    setPrompt();
    dockLog.scrollTop = dockLog.scrollHeight;
    evalTasks();
  }

  dockInput.addEventListener("keydown", e => {
    const ctrl = e.ctrlKey && !e.metaKey && !e.altKey;
    if (e.key === "Enter") { e.preventDefault(); const t = dockInput.value; dockInput.value = ""; runLine(t); return; }
    if (e.key === "ArrowUp") { e.preventDefault(); if (hIdx > 0) { hIdx--; dockInput.value = history[hIdx]; } return; }
    if (e.key === "ArrowDown") { e.preventDefault(); if (hIdx < history.length - 1) { hIdx++; dockInput.value = history[hIdx]; } else { hIdx = history.length; dockInput.value = ""; } return; }
    if (e.key === "Tab") {
      e.preventDefault();
      const r = sh.complete(dockInput.value);
      if (!r.cands.length) return;
      if (r.cands.length === 1) { dockInput.value = r.head + r.cands[0] + (r.cands[0].endsWith("/") ? "" : " "); return; }
      let pre = r.cands[0];
      r.cands.forEach(c => { while (!c.startsWith(pre)) pre = pre.slice(0, -1); });
      if (pre.length > r.word.length) dockInput.value = r.head + pre;
      else { const d = el("div", "tl"); d.innerHTML = `<span class="t-prompt">${esc(sh.prompt())}</span>${esc(dockInput.value)}`; dockLog.appendChild(d); line(r.cands.join("  "), "t-out"); dockLog.scrollTop = dockLog.scrollHeight; }
      return;
    }
    if (ctrl && e.key.toLowerCase() === "c") { e.preventDefault(); const d = el("div", "tl"); d.innerHTML = `<span class="t-prompt">${esc(sh.prompt())}</span>${esc(dockInput.value)}^C`; dockLog.appendChild(d); dockInput.value = ""; dockLog.scrollTop = dockLog.scrollHeight; return; }
    if (ctrl && e.key.toLowerCase() === "a") { e.preventDefault(); dockInput.setSelectionRange(0, 0); return; }
    if (ctrl && e.key.toLowerCase() === "e") { e.preventDefault(); const n = dockInput.value.length; dockInput.setSelectionRange(n, n); return; }
    if (ctrl && e.key.toLowerCase() === "l") { e.preventDefault(); dockLog.innerHTML = ""; return; }
    if (ctrl && e.key.toLowerCase() === "d") { e.preventDefault(); if (!dockInput.value) line("(Ctrl+D sends end-of-file. A real shell would log out; this one stays open.)", "t-hint"); return; }
  });
  document.getElementById("term-body").addEventListener("click", e => { if (!window.getSelection().toString()) dockInput.focus(); });
  document.getElementById("term-reset").onclick = () => { sh.reset(); welcome(); setPrompt(); dockInput.focus(); };

  const mq = new MutationObserver(syncTheme);
  function syncTheme() {
    const bg = getComputedStyle(document.documentElement).getPropertyValue("--bg").trim().toLowerCase();
    document.documentElement.toggleAttribute("data-dark", bg === "#141417");
  }
  mq.observe(document.documentElement, { attributes: true, attributeFilter: ["style"] });
  syncTheme();

  openLesson(LESSONS[state.last] ? state.last : "u1");
})();
