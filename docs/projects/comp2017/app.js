(function () {
  "use strict";

  const { el, esc, hl } = Viz;
  const COURSE = window.COURSE;
  const LESSONS = COURSE.LESSONS;
  const TREE = COURSE.TREE;
  const STORE = "comp2017-progress-v2";
  const FS_KEY = "comp2017-fs-v1";
  const THEME_KEY = "comp2017-theme";

  function load() {
    const base = { gates: {}, last: "u1", open: {}, side: "missions" };
    try { return Object.assign(base, JSON.parse(localStorage.getItem(STORE) || "{}")); } catch { return base; }
  }
  const state = load();
  const save = () => { try { localStorage.setItem(STORE, JSON.stringify(state)); } catch { /* storage unavailable */ } };

  const ORDER = [];
  TREE.parts.forEach(p => p.chunks.forEach(c => c.lessons.forEach(id => { if (LESSONS[id]) ORDER.push(id); })));
  if (LESSONS[TREE.sandbox]) ORDER.unshift(TREE.sandbox);
  const lessonsOf = chunk => chunk.lessons.filter(id => LESSONS[id]);

  function gatesOf(id) {
    const L = LESSONS[id];
    const keys = [];
    L.missions.forEach(m => keys.push(`${id}:m:${m.id}`));
    L.brief.concat(L.notes).forEach(b => {
      if (b.t === "quiz") keys.push(`${id}:quiz:${b.id}`);
      if (b.t === "stepper") keys.push(`${id}:step:${b.id}`);
      if (b.t === "padding") keys.push(`${id}:pad:${b.id}`);
      if (b.t === "regions") keys.push(`${id}:reg:${b.id}`);
    });
    return keys;
  }
  const doneCount = id => gatesOf(id).filter(k => state.gates[k]).length;
  const missionKeys = id => LESSONS[id].missions.map(m => `${id}:m:${m.id}`);
  const missionsDone = id => missionKeys(id).filter(k => state.gates[k]).length;
  const isDone = id => gatesOf(id).length > 0 && doneCount(id) === gatesOf(id).length;

  const root = document.getElementById("app");
  const treeBox = document.getElementById("tree");
  const lessonBox = document.getElementById("lesson");
  const dockLog = document.getElementById("term-log");
  const dockInput = document.getElementById("term-input");
  const dockPrompt = document.getElementById("term-prompt");
  const dock = document.getElementById("dock");
  const editorHost = document.getElementById("editor-host");
  let current = null;
  let missionCards = [];
  let host = null;
  try { if (window.parent !== window && typeof window.parent.exitImmersive === "function") host = window.parent; } catch (e) { host = null; }

  if (window.DIAG && DIAG.css) {
    const st = document.createElement("style");
    st.textContent = DIAG.css;
    document.head.appendChild(st);
  }

  const sh = new Shell(append);
  try { const saved = localStorage.getItem(FS_KEY); if (saved) sh.restore(saved); } catch { /* ignore */ }

  let saveTimer = null;
  function persistSoon() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => { try { localStorage.setItem(FS_KEY, sh.snapshot()); } catch { /* storage full or blocked */ } }, 250);
  }
  window.addEventListener("beforeunload", () => { try { localStorage.setItem(FS_KEY, sh.snapshot()); } catch { /* ignore */ } });

  function applyTheme(t) {
    document.documentElement.dataset.theme = t;
    try { localStorage.setItem(THEME_KEY, t); } catch { /* ignore */ }
    const b = document.getElementById("theme-btn");
    if (b) b.textContent = t === "dark" ? "Light" : "Dark";
  }
  (function initTheme() {
    let t = null;
    try { t = localStorage.getItem(THEME_KEY); } catch { /* ignore */ }
    if (!t && host && host.siteTheme) t = host.siteTheme.current();
    applyTheme(t === "light" ? "light" : "dark");
    document.getElementById("theme-btn").onclick = () => {
      const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
      applyTheme(next);
      if (host && host.siteTheme) host.siteTheme.set(next);
    };
    const exit = document.getElementById("exit-btn");
    if (host) exit.onclick = () => host.exitImmersive(); else exit.hidden = true;
  })();

  function mark(key) {
    if (state.gates[key]) return;
    state.gates[key] = true;
    save();
    renderTree();
    updateFooter();
  }

  function toast(text) {
    const t = el("div", "toast", esc(text));
    document.getElementById("toasts").appendChild(t);
    setTimeout(() => { t.classList.add("is-out"); setTimeout(() => t.remove(), 400); }, 2600);
  }

  /* ---------------- tree ---------------- */

  function lessonDot(id) {
    const total = gatesOf(id).length, d = doneCount(id);
    return d === total && total > 0 ? "done" : d > 0 ? "part" : "none";
  }

  function renderTree() {
    treeBox.innerHTML = "";
    treeBox.appendChild(el("div", "side-head", `<span class="side-title">COMP2017<small>interactive course</small></span>`));
    const tabs = el("div", "side-tabs");
    ["missions", "files"].forEach(k => {
      const b = el("button", "side-tab" + (state.side === k ? " is-on" : ""), k === "missions" ? "Course" : "Files");
      b.type = "button";
      b.onclick = () => { state.side = k; save(); renderTree(); };
      tabs.appendChild(b);
    });
    treeBox.appendChild(tabs);
    if (state.side === "files") { renderFiles(); return; }

    const real = ORDER.filter(id => id !== TREE.sandbox);
    const done = real.filter(isDone).length;
    const mAll = real.reduce((n, id) => n + LESSONS[id].missions.length, 0);
    const mDone = real.reduce((n, id) => n + missionsDone(id), 0);
    const prog = el("div", "tree-progress");
    prog.innerHTML = `<div class="tp-bar"><i style="width:${mAll ? (mDone / mAll) * 100 : 0}%"></i></div><span>${mDone} of ${mAll} missions, ${done} of ${real.length} lessons</span>`;
    treeBox.appendChild(prog);

    if (LESSONS[TREE.sandbox]) {
      const b = el("button", "t-sandbox" + (current === TREE.sandbox ? " is-current" : ""), `<span class="sb-name">${esc(LESSONS[TREE.sandbox].title)}</span><span class="sb-sub">free play</span>`);
      b.type = "button";
      b.onclick = () => { openLesson(TREE.sandbox); closeMenu(); };
      treeBox.appendChild(b);
    }

    const rootUl = el("ul", "tree-root");
    TREE.parts.forEach(part => {
      const li = el("li", "t-part");
      li.appendChild(el("div", "t-part-title", esc(part.title)));
      const ul = el("ul", "t-chunks");
      part.chunks.forEach((chunk, ci) => {
        const ids = lessonsOf(chunk);
        const ckey = part.title + ci;
        const cli = el("li", "t-chunk" + (ids.length ? "" : " is-soon"));
        const hasCurrent = ids.includes(current);
        const shown = state.open[ckey] !== undefined ? state.open[ckey] : (hasCurrent || ci === 0);
        const head = el("button", "t-chunk-head");
        head.type = "button";
        head.setAttribute("aria-expanded", String(shown));
        const n = ids.filter(isDone).length;
        head.innerHTML = `<span class="caret">${shown ? "▾" : "▸"}</span><span class="t-name">${esc(chunk.title)}</span>` +
          (ids.length ? `<span class="t-count">${n}/${ids.length}</span>` : `<span class="badge">soon</span>`);
        head.onclick = () => { state.open[ckey] = !shown; save(); renderTree(); };
        cli.appendChild(head);
        if (shown && ids.length) {
          const lul = el("ul", "t-leaves");
          ids.forEach(id => {
            const st = lessonDot(id);
            const b = el("button", `t-leaf st-${st}${id === current ? " is-current" : ""}`);
            b.type = "button";
            b.innerHTML = `<span class="dot"></span><span class="t-name">${esc(LESSONS[id].title)}</span>`;
            b.onclick = () => { openLesson(id); closeMenu(); };
            const lli = el("li");
            lli.appendChild(b);
            lul.appendChild(lli);
          });
          cli.appendChild(lul);
        }
        ul.appendChild(cli);
      });
      li.appendChild(ul);
      rootUl.appendChild(li);
    });
    treeBox.appendChild(rootUl);
    treeBox.appendChild(el("div", "tree-foot", "Your files, history and progress are saved in this browser."));
    setStatus(mDone, mAll);
  }

  function renderFiles() {
    const box = el("div", "files");
    const bar = el("div", "files-bar");
    const cwd = el("div", "files-cwd", esc(sh.display()));
    bar.appendChild(cwd);
    box.appendChild(bar);
    const ul = el("ul", "ftree");
    const walk = (node, path, depth, parent) => {
      const names = Object.keys(node.c).sort((a, b) => (node.c[a].t === "d") === (node.c[b].t === "d") ? a.localeCompare(b) : node.c[a].t === "d" ? -1 : 1);
      names.forEach(nm => {
        const child = node.c[nm];
        const full = path === "/" ? "/" + nm : path + "/" + nm;
        if (depth === 0 && !["home"].includes(nm) && !state.showSys) return;
        const li = el("li", "f-row");
        li.style.paddingLeft = `${6 + depth * 12}px`;
        const open = child.t === "d" && !!state.fopen[full];
        li.innerHTML = `<span class="f-ico">${child.t === "d" ? (open ? "▾" : "▸") : ""}</span><span class="f-name${child.t === "d" ? " is-dir" : ""}${child.mode & 0o111 && child.t === "f" ? " is-exec" : ""}">${esc(nm)}${child.t === "d" ? "/" : ""}</span>`;
        li.onclick = () => {
          if (child.t === "d") { state.fopen[full] = !open; renderTree(); }
          else openEditor(full, "nano");
        };
        li.oncontextmenu = e => { e.preventDefault(); sh.cwd = child.t === "d" ? full : path; setPrompt(); renderTree(); };
        ul.appendChild(li);
        if (open) walk(child, full, depth + 1);
      });
    };
    walk(sh.root, "/", 0);
    box.appendChild(ul);
    const foot = el("div", "files-foot");
    foot.innerHTML = `<button type="button" class="host-btn" id="f-sys">${state.showSys ? "hide" : "show"} system dirs</button><button type="button" class="host-btn" id="f-reset">reset workspace</button>`;
    box.appendChild(foot);
    box.appendChild(el("div", "tree-foot", "Click a file to open it in the editor. Right-click a folder to cd into it."));
    treeBox.appendChild(box);
    foot.querySelector("#f-sys").onclick = () => { state.showSys = !state.showSys; renderTree(); };
    foot.querySelector("#f-reset").onclick = resetWorkspace;
  }
  state.fopen = state.fopen || { "/home": true, "/home/user": true, "/home/user/work": true };
  state.showSys = !!state.showSys;

  function setStatus(done, total) {
    const file = current ? `${LESSONS[current].slug}` : "workspace";
    document.getElementById("st-file").textContent = `${sh.display()}  ·  ${file}`;
    document.getElementById("st-prog").textContent = `${done}/${total} missions`;
  }

  /* ---------------- blocks ---------------- */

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
    } else if (b.lang === "out" || b.lang === "text") pre.textContent = b.code;
    else pre.innerHTML = hl(b.code, b.lang === "make" || b.lang === "py" ? "sh" : b.lang);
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
        if (box.classList.contains("is-solved")) return;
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

  function vizBlock(b, id, kind, startText, doneText, build) {
    const wrap = el("div", "viz-wrap");
    if (b.caption) wrap.appendChild(el("p", "viz-cap", b.caption));
    const hostEl = el("div");
    wrap.appendChild(hostEl);
    const key = `${id}:${kind}:${b.id}`;
    const badge = el("div", "viz-badge", state.gates[key] ? doneText : startText);
    wrap.appendChild(badge);
    build(hostEl, () => { mark(key); badge.textContent = doneText; badge.classList.add("ok"); });
    if (state.gates[key]) badge.classList.add("ok");
    return wrap;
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
      case "table": {
        const t = el("table", "tbl");
        t.innerHTML = `<thead><tr>${b.headers.map(h => `<th>${h}</th>`).join("")}</tr></thead><tbody>${b.rows.map(r => `<tr>${r.map(c => `<td>${c}</td>`).join("")}</tr>`).join("")}</tbody>`;
        const w = el("div", "tbl-wrap");
        w.appendChild(t);
        return w;
      }
      case "diagram": {
        if (!window.DIAG) return el("div");
        const f = el("div", "dg-host");
        f.innerHTML = b.caption ? DIAG.svg(b.id) + `<div class="dg-cap">${esc(b.caption)}</div>` : DIAG.figure(b.id);
        return f;
      }
      case "quiz": return renderQuiz(b, id);
      case "stepper": return vizBlock(b, id, "step", "step through to the end to tick this off", "✓ seen to the end", (h, done) => new Viz.Stepper(h, b.make(), { onDone: done }));
      case "padding": return vizBlock(b, id, "pad", "look at every struct and union in the list to tick this off", "✓ all viewed", (h, done) => Viz.padding(h, b.cfg, { onDone: done }));
      case "regions": return vizBlock(b, id, "reg", "place every variable to tick this off", "✓ all placed", (h, done) => Viz.regions(h, b.cfg, { onDone: done }));
      default: return el("div");
    }
  }

  /* ---------------- missions ---------------- */

  function dirOf(L) { return `/home/user/work/${L.slug}`; }

  function renderMission(L, m, idx) {
    const key = `${L.id}:m:${m.id}`;
    const card = el("div", "mission");
    card.dataset.key = key;
    const names = Object.keys(m.files || {});
    const head = el("div", "m-head");
    head.innerHTML = `<span class="m-check"></span><span class="m-num">${idx + 1}</span><span class="m-title">${esc(m.title)}</span>`;
    const body = el("div", "m-body");
    body.appendChild(el("div", "m-text", m.text || ""));
    if (names.length) {
      const chips = el("div", "m-files");
      names.forEach(nm => {
        const c = el("button", "m-chip", `${esc(nm)} <span>edit</span>`);
        c.type = "button";
        c.title = "Open in the editor";
        c.onclick = () => openEditor(dirOf(L) + "/" + nm, /\.(c|h|sh|py)$/.test(nm) || nm === "Makefile" ? "vim" : "nano");
        chips.appendChild(c);
      });
      const go = el("button", "m-chip m-cd", `cd <span>${esc(L.slug)}</span>`);
      go.type = "button";
      go.title = "Change the terminal into this workspace";
      go.onclick = () => { sh.cwd = dirOf(L); setPrompt(); openDock(); dockInput.focus(); renderTree(); };
      chips.appendChild(go);
      body.appendChild(chips);
    } else {
      const chips = el("div", "m-files");
      const go = el("button", "m-chip m-cd", `cd <span>${esc(L.slug)}</span>`);
      go.type = "button";
      go.onclick = () => { sh.cwd = dirOf(L); setPrompt(); openDock(); dockInput.focus(); renderTree(); };
      chips.appendChild(go);
      body.appendChild(chips);
    }
    if (m.hint) {
      const hb = el("button", "m-hint-btn", "Hint");
      hb.type = "button";
      const ht = el("div", "m-hint", m.hint);
      ht.hidden = true;
      hb.onclick = () => { ht.hidden = !ht.hidden; };
      body.append(hb, ht);
    }
    card.append(head, body);
    card.classList.toggle("is-done", !!state.gates[key]);
    missionCards.push({ key, mission: m, card, L });
    return card;
  }

  let evalCache = { rev: -1, hist: -1 };
  function evalMissions(force) {
    const rev = sh.history.length + ":" + (Shell.internals.stamp.peek ? Shell.internals.stamp.peek() : 0);
    const sig = sh.snapshotRev ? sh.snapshotRev() : rev;
    if (!force && evalCache.sig === sig) return;
    evalCache.sig = sig;
    missionCards.forEach(mc => {
      if (!state.gates[mc.key]) {
        let ok = false;
        try { ok = !!mc.mission.check(sh, COURSE.workspace(sh, mc.L)); } catch { ok = false; }
        if (ok) { mark(mc.key); toast(`Mission complete: ${mc.mission.title}`); }
      }
      mc.card.classList.toggle("is-done", !!state.gates[mc.key]);
    });
    updateFooter();
  }

  function updateFooter() {
    const f = lessonBox.querySelector(".lesson-foot");
    if (!f || !current) return;
    const total = gatesOf(current).length, d = doneCount(current);
    f.querySelector(".foot-status").innerHTML = d === total ? `<b class="ok">✓ Lesson complete</b>` : `${d} of ${total} done`;
    const mt = lessonBox.querySelector(".m-summary");
    if (mt) mt.textContent = `${missionsDone(current)} of ${missionKeys(current).length} complete`;
    missionCards.forEach(mc => mc.card.classList.toggle("is-done", !!state.gates[mc.key]));
  }

  function openLesson(id) {
    current = id;
    state.last = id;
    save();
    missionCards = [];
    const L = LESSONS[id];
    COURSE.scaffold(sh, L);
    persistSoon();
    lessonBox.innerHTML = "";
    const inner = el("div", "lesson-inner");
    inner.appendChild(el("div", "lesson-ref", esc(L.ref || "")));
    inner.appendChild(el("h1", "lesson-title", esc(L.title)));
    L.brief.forEach(b => inner.appendChild(renderBlock(b, id)));
    if (L.missions.length) {
      const sec = el("section", "missions");
      const h = el("div", "sec-head");
      h.innerHTML = `<span class="sec-title">Missions</span><span class="m-summary"></span><span class="m-dir">${esc("~/work/" + L.slug)}</span>`;
      sec.appendChild(h);
      L.missions.forEach((m, i) => sec.appendChild(renderMission(L, m, i)));
      inner.appendChild(sec);
    }
    if (L.notes.length) {
      const sec = el("section", "notes");
      sec.appendChild(el("div", "sec-head", `<span class="sec-title">Notes</span><span class="m-dir">the details to know for the exam</span>`));
      L.notes.forEach(b => sec.appendChild(renderBlock(b, id)));
      inner.appendChild(sec);
    }
    const idx = ORDER.indexOf(id);
    const foot = el("div", "lesson-foot");
    const prev = el("button", "nav-btn", "← Previous");
    prev.type = "button";
    prev.disabled = idx <= 0;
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
    evalMissions(true);
    updateFooter();
  }

  const menuBtn = document.getElementById("menu-btn");
  const closeMenu = () => root.classList.remove("menu-open");
  menuBtn.onclick = () => root.classList.toggle("menu-open");
  document.getElementById("scrim").onclick = closeMenu;

  /* ---------------- terminal ---------------- */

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

  const history = sh.history.map(h => h.cmd).slice(-200);
  let hIdx = history.length;
  function setPrompt() { dockPrompt.textContent = sh.prompt(); }

  function welcome() {
    dockLog.innerHTML = "";
    const w = el("div", "tl t-hint");
    w.textContent = "Simulated bash with a persistent home directory. Everything you create is saved in this browser. Try: ls, mkdir, nano notes.txt, vim hello.c, gcc, git init. Tab completes, Up recalls, Ctrl+L clears.";
    dockLog.appendChild(w);
  }
  welcome();
  setPrompt();

  sh.onEdit = info => openEditor(info.path, info.kind === "nano" ? "nano" : "vim", info.isNew);

  function runLine(text) {
    if (sh.sub) {
      const d = el("div", "tl");
      d.innerHTML = `<span class="t-prompt">${esc(sh.prompt())}</span>${esc(text)}`;
      dockLog.appendChild(d);
      sh.sub.line(sh, text);
      setPrompt();
      dockLog.scrollTop = dockLog.scrollHeight;
      return;
    }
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
    persistSoon();
    evalMissions();
    renderStatusOnly();
    if (state.side === "files") renderTree();
  }
  function renderStatusOnly() {
    const real = ORDER.filter(id => id !== TREE.sandbox);
    setStatus(real.reduce((n, id) => n + missionsDone(id), 0), real.reduce((n, id) => n + LESSONS[id].missions.length, 0));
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
    if (ctrl && e.key.toLowerCase() === "c") { e.preventDefault(); const d = el("div", "tl"); d.innerHTML = `<span class="t-prompt">${esc(sh.prompt())}</span>${esc(dockInput.value)}^C`; dockLog.appendChild(d); dockInput.value = ""; if (sh.sub) { sh.sub.interrupt && sh.sub.interrupt(sh); } dockLog.scrollTop = dockLog.scrollHeight; return; }
    if (ctrl && e.key.toLowerCase() === "a") { e.preventDefault(); dockInput.setSelectionRange(0, 0); return; }
    if (ctrl && e.key.toLowerCase() === "e") { e.preventDefault(); const n = dockInput.value.length; dockInput.setSelectionRange(n, n); return; }
    if (ctrl && e.key.toLowerCase() === "l") { e.preventDefault(); dockLog.innerHTML = ""; return; }
    if (ctrl && e.key.toLowerCase() === "d") { e.preventDefault(); if (!dockInput.value) { if (sh.sub) { sh.sub.line(sh, "quit"); setPrompt(); } else line("(Ctrl+D sends end-of-file. A real shell would log out; this one stays open.)", "t-hint"); } return; }
  });
  document.getElementById("term-body").addEventListener("click", () => { if (!window.getSelection().toString()) dockInput.focus(); });

  function resetWorkspace() {
    if (!window.confirm("Reset the workspace? This deletes every file and directory you created and clears the terminal history. Your mission progress is kept.")) return;
    sh.reset();
    try { localStorage.removeItem(FS_KEY); } catch { /* ignore */ }
    history.length = 0;
    hIdx = 0;
    welcome();
    setPrompt();
    if (current) { COURSE.scaffold(sh, LESSONS[current]); }
    persistSoon();
    renderTree();
    evalMissions(true);
  }
  document.getElementById("term-reset").onclick = resetWorkspace;

  /* ---------------- editor ---------------- */

  let editorHandle = null;
  function openEditor(path, kind, isNew) {
    if (!window.Editor) { toast("The editor is not available"); return; }
    if (editorHandle) return;
    const n = sh.get(path);
    if (n && n.t === "d") return;
    editorHost.hidden = false;
    root.classList.add("editing");
    editorHandle = Editor.open(editorHost, {
      kind,
      path,
      text: n ? n.content : "",
      isNew: isNew === undefined ? !n : isNew,
      onSave: (text, name) => {
        const target = name ? (name.startsWith("/") || name.startsWith("~") ? sh.norm(name) : path.slice(0, path.lastIndexOf("/") + 1) + name) : path;
        const ex = sh.get(target);
        if (ex && ex.t === "d") return false;
        const ok = sh.putFile(target, text, undefined, true);
        persistSoon();
        evalMissions();
        return !!ok;
      },
      onClose: () => {
        editorHandle = null;
        editorHost.hidden = true;
        root.classList.remove("editing");
        editorHost.innerHTML = "";
        persistSoon();
        if (state.side === "files") renderTree();
        evalMissions();
        dockInput.focus();
      },
    });
  }
  window.CourseApp = { openEditor, sh, state, evalMissions };

  openLesson(LESSONS[state.last] ? state.last : ORDER[0]);
})();
