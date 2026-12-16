(function (g) {
  "use strict";

  const COURSE = { LESSONS: {}, ORDER: [], TREE: { parts: [] } };

  const P = html => ({ t: "p", html });
  const H = text => ({ t: "h", text });
  const CODE = (code, lang) => ({ t: "code", code: code.replace(/^\n/, "").replace(/\s+$/, ""), lang: lang || "c" });
  const NOTE = html => ({ t: "note", html });
  const WARN = html => ({ t: "warn", html });
  const LIST = items => ({ t: "list", items });
  const HTML = html => ({ t: "html", html });
  const TABLE = (headers, rows) => ({ t: "table", headers, rows });
  const QUIZ = (id, q, options, answer, why, code) => ({ t: "quiz", id, q, options, answer, why, code });
  const STEP = (id, make, caption) => ({ t: "stepper", id, make, caption });
  const DIAGRAM = (id, caption) => ({ t: "diagram", id, caption });
  const REGIONS = (id, cfg) => ({ t: "regions", id, cfg });
  const PADDING = (id, cfg) => ({ t: "padding", id, cfg });

  const ran = (sh, re, test) => sh.history.some(h => re.test(h.cmd) && (!test || test(h)));
  const outHas = (sh, re, text) => sh.history.some(h => re.test(h.cmd) && h.out.includes(text));

  function add(def) {
    const L = Object.assign({ brief: [], missions: [], notes: [] }, def);
    if (!L.id || !L.slug || !L.title) throw new Error("lesson needs id, slug and title");
    L.missions.forEach(m => {
      if (!m.id || !m.title || typeof m.check !== "function") throw new Error(`mission in ${L.id} needs id, title and check`);
    });
    COURSE.LESSONS[L.id] = L;
    return L;
  }

  function workspace(sh, L) {
    const dir = `/home/user/work/${L.slug}`;
    const w = {
      dir,
      path: n => (n.startsWith("/") || n.startsWith("~") ? n : dir + "/" + n),
      node: n => sh.get(w.path(n)),
      exists: n => !!w.node(n),
      isDir: n => { const x = w.node(n); return !!x && x.t === "d"; },
      isExec: n => { const x = w.node(n); return !!x && x.t === "f" && (x.mode & 0o111) !== 0; },
      mode: n => { const x = w.node(n); return x ? x.mode : null; },
      read: n => { const x = w.node(n); return x && x.t === "f" ? x.content : null; },
      list: n => { const x = n === undefined ? sh.get(dir) : w.node(n); return x && x.t === "d" ? Object.keys(x.c).sort() : []; },
      history: sh.history,
      ran: (re, pred) => sh.history.some(h => re.test(h.cmd) && (!pred || pred(h))),
      ranHere: (re, pred) => sh.history.some(h => h.cwd === dir && re.test(h.cmd) && (!pred || pred(h))),
      outHas: (re, text) => sh.history.some(h => re.test(h.cmd) && h.out.includes(text)),
      compile: (names, opts) => sh.compileFiles([].concat(names).map(n => w.path(n)), opts || {}),
      run: (name, opts) => sh.runSource([].concat(name).map(n => w.path(n)), opts || {}),
      sh: (line, opts) => sh.sandbox(line, Object.assign({ cwd: dir }, opts || {})),
    };
    return w;
  }

  function scaffold(sh, L) {
    const dir = `/home/user/work/${L.slug}`;
    sh.mkdirp(dir);
    L.missions.forEach(m => {
      const files = m.files || {};
      Object.keys(files).forEach(name => {
        const spec = files[name];
        const path = name.startsWith("/") ? name : dir + "/" + name;
        if (sh.get(path)) return;
        const slash = path.lastIndexOf("/");
        sh.mkdirp(path.slice(0, slash));
        sh.putFile(path, typeof spec === "string" ? spec : spec.content, typeof spec === "string" ? undefined : spec.mode);
      });
    });
    return dir;
  }

  function applySolution(sh, L, m) {
    const sol = m.solution || {};
    const dir = scaffold(sh, L);
    Object.keys(sol.files || {}).forEach(name => {
      const spec = sol.files[name];
      const path = name.startsWith("/") ? name : dir + "/" + name;
      sh.mkdirp(path.slice(0, path.lastIndexOf("/")));
      sh.putFile(path, typeof spec === "string" ? spec : spec.content, typeof spec === "string" ? undefined : spec.mode, true);
    });
    sh.cwd = dir;
    (sol.cmds || []).forEach(c => sh.exec(c));
  }

  function selfTest(makeShell, L) {
    const report = [];
    L.missions.forEach(m => {
      const row = { id: m.id, startsFalse: null, solves: null, error: null };
      try {
        const fresh = makeShell();
        scaffold(fresh, L);
        row.startsFalse = !m.check(fresh, workspace(fresh, L));
        const sh = makeShell();
        applySolution(sh, L, m);
        row.solves = !!m.check(sh, workspace(sh, L));
      } catch (e) { row.error = String(e && e.stack || e); }
      report.push(row);
    });
    return report;
  }

  Object.assign(COURSE, { scaffold, applySolution, selfTest, P, H, CODE, NOTE, WARN, LIST, HTML, TABLE, QUIZ, STEP, DIAGRAM, REGIONS, PADDING, ran, outHas, add, workspace });
  g.COURSE = COURSE;
  if (typeof module !== "undefined") module.exports = COURSE;
})(typeof window !== "undefined" ? window : globalThis);
