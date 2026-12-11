// Visit counter (bottom right) and the graph dialog it opens.
//
// The site is static (GitHub Pages), so counts live in a free third-party
// counter service (Abacus): plain named numbers. Three are kept: total views,
// unique browsers, and views per day.
//
// A view is a visit (a new tab or session) from someone who stayed ENGAGE_MS
// and moved, scrolled, touched or typed, so bots and link previews drop out.
// "Unique" is one per browser, not one per person.
//
// Not counted: local previews, automated browsers, and any browser that used
// the "stop counting this browser" link in the dialog, or ?nocount.
(function () {
  const el = document.getElementById("view-counter");
  if (!el) return;

  const API = "https://abacus.jasoncameron.dev";
  const params = new URLSearchParams(location.search);
  const testNamespace = params.get("counterns"); // testing only: scratch namespace, counts even on localhost
  const NS = testNamespace || "suryanshshekhawat-blog-v2";
  const START = params.get("counterstart") || "2026-12-11"; // first UTC day counted in this namespace
  const ENGAGE_MS = 5000;
  const MAX_DAYS = 14;
  const CACHE_MS = 10 * 60 * 1000;

  const host = location.hostname;
  const isLocal = host === "" || host === "localhost" || host === "127.0.0.1" || host === "[::1]" || host.endsWith(".local");
  const isBot = navigator.webdriver === true || /bot|crawl|spider|slurp|headless|lighthouse|preview/i.test(navigator.userAgent);

  const store = {
    get(area, k) { try { return window[area].getItem(k); } catch { return null; } },
    set(area, k, v) { try { window[area].setItem(k, v); return true; } catch { return false; } },
    del(area, k) { try { window[area].removeItem(k); } catch { /* ignore */ }; },
  };
  const readJSON = k => { try { return JSON.parse(store.get("localStorage", k) || "null"); } catch { return null; } };

  if (params.has("nocount")) store.set("localStorage", "views:ignore", "1");
  if (params.has("count")) store.del("localStorage", "views:ignore");
  const isIgnored = () => store.get("localStorage", "views:ignore") === "1";
  const skipReason = () => (!testNamespace && isLocal) ? "this is a local preview"
    : isBot ? "this looks like an automated browser"
    : isIgnored() ? "you chose to stop counting this browser" : "";
  const mayCount = () => skipReason() === "";

  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const dayKey = d => d.toISOString().slice(0, 10).replace(/-/g, "");
  const fmtN = n => n.toLocaleString("en-AU");

  async function call(action, key, retries = 2) {
    const res = await fetch(`${API}/${action}/${NS}/${key}`, { cache: "no-store", signal: AbortSignal.timeout(25000) });
    if (res.status === 404) return 0; // never counted yet
    if (res.status === 429 && retries) { await sleep(3000); return call(action, key, retries - 1); }
    if (!res.ok) throw new Error(`counter ${res.status}`);
    const n = (await res.json()).value;
    if (!Number.isFinite(n)) throw new Error("bad counter value");
    return n;
  }

  // ---------------------------------------------------------------- counting

  // Resolves once the visitor has been on screen ENGAGE_MS and done something.
  const engaged = new Promise(resolve => {
    let visible = 0, acted = false;
    const events = ["pointermove", "pointerdown", "keydown", "scroll", "touchstart", "wheel"];
    const onAct = () => { acted = true; events.forEach(e => window.removeEventListener(e, onAct, true)); };
    events.forEach(e => window.addEventListener(e, onAct, { capture: true, passive: true }));
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") visible += 500;
      if (acted && visible >= ENGAGE_MS) { clearInterval(timer); resolve(); }
    }, 500);
  });

  async function recordVisit() {
    await engaged;
    if (!mayCount()) return;
    const newSession = store.get("sessionStorage", "views:counted") !== "1";
    const newBrowser = store.get("localStorage", "views:seen") !== "1";
    const canRemember = store.set("localStorage", "views:probe", "1");
    store.del("localStorage", "views:probe");
    const jobs = [];
    // Flags are set before the network calls: a lost count is better than a double one.
    if (newSession) {
      store.set("sessionStorage", "views:counted", "1");
      jobs.push(call("hit", "views"), call("hit", `d-${dayKey(new Date())}`));
    }
    if (newBrowser && canRemember) {
      store.set("localStorage", "views:seen", "1");
      jobs.push(call("hit", "visitors"));
    }
    await Promise.allSettled(jobs);
    const old = readJSON("views:stats");
    if (old) store.set("localStorage", "views:stats", JSON.stringify({ ...old, t: 0 })); // keep showing them, but refresh on the next open
    refreshPill();
  }

  // -------------------------------------------------------------------- pill

  // The free counter service can take many seconds to answer, so the last numbers
  // seen are kept in this browser and shown at once, then refreshed.
  let totals = null;

  function showTotals(t, u) {
    totals = { views: t, visitors: u };
    el.textContent = `${fmtN(t)} ${t === 1 ? "view" : "views"} | ${fmtN(u)} unique`;
    el.setAttribute("aria-label", `${el.textContent}. Open the views graph.`);
    el.hidden = false;
  }

  async function refreshPill() {
    try {
      const [t, u] = await Promise.all([call("get", "views"), call("get", "visitors")]);
      showTotals(t, u);
      store.set("localStorage", "views:totals", JSON.stringify({ ns: NS, views: t, visitors: u }));
    } catch { if (!totals) el.hidden = true; } // counter service down or blocked: keep what we have, or show nothing
  }

  const lastTotals = readJSON("views:totals");
  if (lastTotals && lastTotals.ns === NS) showTotals(lastTotals.views, lastTotals.visitors);

  el.setAttribute("aria-haspopup", "dialog");
  el.addEventListener("click", openDialog);

  // ------------------------------------------------------------------ dialog

  const h = (tag, attrs = {}, ...kids) => {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (k === "class") n.className = v;
      else if (k.startsWith("on")) n.addEventListener(k.slice(2), v);
      else n.setAttribute(k, v);
    }
    kids.flat().forEach(c => n.append(c));
    return n;
  };

  function dayList() {
    const out = [];
    const end = new Date(`${dayKey(new Date()).replace(/(\d{4})(\d{2})(\d{2})/, "$1-$2-$3")}T00:00:00Z`);
    for (let d = new Date(`${START}T00:00:00Z`); d <= end; d = new Date(d.getTime() + 86400000)) out.push(new Date(d));
    return out.slice(-MAX_DAYS);
  }

  let dialog = null, body = null;

  function openDialog() {
    if (!dialog) {
      body = h("div", { class: "vd-body" });
      const closeBtn = h("button", { type: "button", class: "vd-close", "aria-label": "Close", onclick: () => dialog.close() }, "×");
      dialog = h("dialog", { class: "view-dialog", "aria-labelledby": "vd-title" },
        h("div", { class: "vd-head" }, h("h2", { id: "vd-title" }, "Views per day"), closeBtn), body);
      dialog.addEventListener("click", e => { if (e.target === dialog) dialog.close(); });
      document.body.append(dialog);
    }
    dialog.showModal();
    loadStats();
  }

  const dayStr = d => `${String(d.getUTCDate()).padStart(2, "0")}.${String(d.getUTCMonth() + 1).padStart(2, "0")}`;

  function graph(days, data) {
    const vals = days.map(d => data[`d-${dayKey(d)}`]);
    const max = Math.max(1, ...vals.filter(v => v !== undefined));
    const W = 600, H = 170, padL = 4, padB = 22, padT = 16, gap = 4;
    const bw = Math.min(34, (W - padL) / days.length - gap);
    const SVGNS = "http://www.w3.org/2000/svg";
    const s = (tag, attrs) => { const n = document.createElementNS(SVGNS, tag); Object.entries(attrs).forEach(([k, v]) => n.setAttribute(k, v)); return n; };
    const svg = s("svg", { viewBox: `0 0 ${W} ${H}`, class: "vd-graph", role: "img",
      "aria-label": `Views per day, ${dayStr(days[0])} to ${dayStr(days[days.length - 1])}, highest ${max}` });
    svg.append(s("line", { x1: 0, y1: H - padB, x2: W, y2: H - padB, class: "vd-axis" }));
    const top = s("text", { x: 0, y: 11, class: "vd-tick" });
    top.textContent = `${fmtN(max)} max`;
    svg.append(top);
    days.forEach((d, i) => {
      const v = vals[i];
      const x = padL + i * (bw + gap);
      const bh = v === undefined ? 0 : Math.round((v / max) * (H - padB - padT));
      const r = s("rect", { x, y: H - padB - bh, width: bw, height: Math.max(v ? 2 : 0, bh), rx: 2, class: "vd-bar" });
      const t = s("title", {}); t.textContent = `${dayStr(d)}: ${v === undefined ? "loading" : fmtN(v)} ${v === 1 ? "view" : "views"}`;
      r.append(t);
      svg.append(r);
    });
    const lab = (i, anchor) => { const t = s("text", { x: padL + i * (bw + gap) + (anchor === "end" ? bw : 0), y: H - 6, class: "vd-tick", "text-anchor": anchor }); t.textContent = dayStr(days[i]); svg.append(t); };
    lab(0, "start");
    if (days.length > 1) lab(days.length - 1, "end");
    return svg;
  }

  function render(data, loading) {
    const days = dayList();
    const reason = skipReason();
    body.replaceChildren(
      graph(days, data),
      loading ? h("p", { class: "vd-small" }, "Updating…") : "",
      h("p", { class: "vd-small" },
        reason ? `Not counting this browser: ${reason}. ` : "",
        isLocal && !testNamespace ? "" : h("button", { type: "button", class: "vd-link", onclick: () => {
          if (isIgnored()) store.del("localStorage", "views:ignore"); else store.set("localStorage", "views:ignore", "1");
          render(data, false);
        } }, isIgnored() ? "Count this browser again" : "Don't count this browser")));
  }

  async function loadStats() {
    let data = {};
    const cached = readJSON("views:stats");
    if (cached && cached.ns === NS && cached.start === START) {
      data = { ...cached.data };
      if (Date.now() - cached.t < CACHE_MS) { render(data, false); return; }
    }

    const keys = dayList().map(d => `d-${dayKey(d)}`).reverse(); // newest first
    render(data, true);

    // One new request every 800 ms with up to three in flight: the service answers very
    // slowly when pushed close to its limit of 30 requests per 10 seconds.
    const queue = keys.slice();
    let failed = 0, nextStart = 0, pending = keys.length;
    const worker = async () => {
      while (queue.length) {
        const key = queue.shift();
        const startAt = Math.max(Date.now(), nextStart);
        nextStart = startAt + 800;
        await sleep(startAt - Date.now());
        try { data[key] = await call("get", key); } catch { failed++; }
        pending--;
        if (dialog.open) render(data, pending > 0);
      }
    };
    await Promise.all([worker(), worker(), worker()]);
    if (Object.keys(data).length) store.set("localStorage", "views:stats", JSON.stringify({ ns: NS, start: START, t: failed ? 0 : Date.now(), data }));
  }

  recordVisit();
  refreshPill();
})();
