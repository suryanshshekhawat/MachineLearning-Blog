// Visit counter (bottom right) and the stats dialog it opens.
//
// The site is static (GitHub Pages), so counts live in a free third-party
// counter service (Abacus): plain named numbers that anyone could change. That
// limits what can be known. There is no list of visitors, so every breakdown
// below is a fixed set of named counters (days, devices, a shortlist of
// countries, ...), and "unique" means one per browser, not one per person.
//
// What counts as a view: a visit (a new tab or session) from a visitor who
// stayed on the page at least ENGAGE_MS and moved, scrolled, touched or typed.
// Bots, link previews and anything that just loads the page do neither.
//
// Not counted at all: local previews, automated browsers, and any browser that
// used the "stop counting this browser" button or ?nocount.
//
// Country comes from one lookup to cloudflare.com/cdn-cgi/trace, made once per
// new browser; only the two-letter country code is kept.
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

  const COUNTRIES = ["AU", "US", "IN", "GB", "CA", "DE", "SG", "NZ", "CN"];
  const SECTIONS = ["notes", "projects", "articles", "publications", "misc", "about"];
  const DEVICES = ["desktop", "mobile"];
  const SOURCES = ["direct", "github", "linkedin", "search", "other"];
  const LABELS = {
    desktop: "Desktop", mobile: "Phone or tablet",
    direct: "Direct or bookmark", github: "GitHub", linkedin: "LinkedIn", search: "Search engine", other: "Other sites",
    notes: "Notes", projects: "Projects", articles: "Articles", publications: "Publications", misc: "Misc", about: "About",
  };

  const host = location.hostname;
  const isLocal = host === "" || host === "localhost" || host === "127.0.0.1" || host === "[::1]" || host.endsWith(".local");
  const isBot = navigator.webdriver === true || /bot|crawl|spider|slurp|headless|lighthouse|preview/i.test(navigator.userAgent);

  const store = {
    get(area, k) { try { return window[area].getItem(k); } catch { return null; } },
    set(area, k, v) { try { window[area].setItem(k, v); return true; } catch { return false; } },
    del(area, k) { try { window[area].removeItem(k); } catch { /* ignore */ } },
  };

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

  function sourceOf() {
    let ref = "";
    try { ref = new URL(document.referrer).hostname.replace(/^www\./, ""); } catch { /* no referrer */ }
    if (!ref || ref === host) return "direct";
    if (/(^|\.)github\.(com|io)$/.test(ref)) return "github";
    if (/(^|\.)linkedin\.com$|(^|\.)lnkd\.in$/.test(ref)) return "linkedin";
    if (/(^|\.)(google|bing|duckduckgo|yahoo|ecosia|brave|baidu)\./.test(ref + ".") || /^(search\.)/.test(ref)) return "search";
    return "other";
  }

  const deviceOf = () => (window.matchMedia && matchMedia("(pointer: coarse)").matches ? "mobile" : "desktop");

  async function countryCode() {
    try {
      const res = await fetch("https://www.cloudflare.com/cdn-cgi/trace", { cache: "no-store" });
      const m = /^loc=([A-Z]{2})$/m.exec(await res.text());
      return m ? m[1] : "";
    } catch { return ""; }
  }

  function sectionOfHash() {
    const s = location.hash.replace(/^#/, "").split("/")[0];
    return SECTIONS.includes(s) ? s : (s === "" ? "notes" : "");
  }

  async function countSection() {
    const s = sectionOfHash();
    if (!s) return;
    let seen = [];
    try { seen = JSON.parse(store.get("sessionStorage", "views:secs") || "[]"); } catch { /* ignore */ }
    if (seen.includes(s)) return;
    seen.push(s);
    store.set("sessionStorage", "views:secs", JSON.stringify(seen));
    try { await call("hit", `sec-${s}`); } catch { /* ignore */ }
  }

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
      jobs.push(call("hit", "views"), call("hit", `d-${dayKey(new Date())}`), call("hit", `dev-${deviceOf()}`), call("hit", `ref-${sourceOf()}`));
    }
    if (newBrowser && canRemember) {
      store.set("localStorage", "views:seen", "1");
      jobs.push(call("hit", "visitors"));
      jobs.push(countryCode().then(c => c ? call("hit", `c-${COUNTRIES.includes(c) ? c : "other"}`) : null));
    }
    await Promise.allSettled(jobs);
    await countSection();
    window.addEventListener("hashchange", countSection);
    const old = readJSON("views:stats");
    if (old) store.set("localStorage", "views:stats", JSON.stringify({ ...old, t: 0 })); // keep showing them, but refresh on the next open
    refreshPill();
  }

  // -------------------------------------------------------------------- pill

  // The free counter service can take many seconds to answer, so the last numbers
  // seen are kept in this browser and shown at once, then refreshed.
  const readJSON = k => { try { return JSON.parse(store.get("localStorage", k) || "null"); } catch { return null; } };
  let totals = null; // latest views / unique, reused by the dialog so it doesn't ask again

  function showTotals(t, u) {
    totals = { views: t, visitors: u };
    el.textContent = `${fmtN(t)} ${t === 1 ? "view" : "views"} | ${fmtN(u)} unique`;
    el.setAttribute("aria-label", `${el.textContent}. Open visit statistics.`);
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
        h("div", { class: "vd-head" }, h("h2", { id: "vd-title" }, "Visits"), closeBtn), body);
      dialog.addEventListener("click", e => { if (e.target === dialog) dialog.close(); });
      document.body.append(dialog);
    }
    dialog.showModal();
    loadStats();
  }

  const dayStr = d => `${String(d.getUTCDate()).padStart(2, "0")}.${String(d.getUTCMonth() + 1).padStart(2, "0")}`;

  function barRows(entries, total, label) {
    const rows = entries.filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]);
    if (!rows.length) return h("p", { class: "vd-empty" }, "Nothing counted yet.");
    const max = rows[0][1];
    return h("div", { class: "vd-rows" }, rows.map(([k, v]) => h("div", { class: "vd-row" },
      h("span", { class: "vd-name" }, label(k)),
      h("span", { class: "vd-track" }, h("span", { class: "vd-fill", style: `width:${Math.max(2, Math.round((v / max) * 100))}%` })),
      h("span", { class: "vd-val" }, `${fmtN(v)}${total > 0 ? ` · ${Math.round((v / total) * 100)}%` : ""}`))));
  }

  function graph(days, data) {
    const vals = days.map(d => data[`d-${dayKey(d)}`]);
    const known = vals.filter(v => v !== undefined);
    const max = Math.max(1, ...known);
    const W = 600, H = 150, padL = 4, padB = 22, padT = 16, gap = 4;
    const bw = Math.min(34, (W - padL) / days.length - gap);
    const NS_ = "http://www.w3.org/2000/svg";
    const s = (tag, attrs) => { const n = document.createElementNS(NS_, tag); Object.entries(attrs).forEach(([k, v]) => n.setAttribute(k, v)); return n; };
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
      const r = s("rect", { x, y: H - padB - bh, width: bw, height: Math.max(v ? 2 : 0, bh), rx: 2, class: v === undefined ? "vd-bar pending" : "vd-bar" });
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
    const views = data.views, uniq = data.visitors;
    const todayN = data[`d-${dayKey(new Date())}`];
    const card = (value, name, note) => h("div", { class: "vd-card" },
      h("div", { class: "vd-num" }, value === undefined ? "…" : fmtN(value)), h("div", { class: "vd-cap" }, name), note ? h("div", { class: "vd-note" }, note) : "");
    const countrySum = COUNTRIES.concat("other").reduce((a, c) => a + (data[`c-${c}`] || 0), 0);
    const regionName = (() => { try { return new Intl.DisplayNames(["en"], { type: "region" }); } catch { return null; } })();
    const group = (keys, prefix) => keys.map(k => [k, data[`${prefix}-${k}`] || 0]);
    const sum = arr => arr.reduce((a, [, v]) => a + v, 0);
    const dev = group(DEVICES, "dev"), src = group(SOURCES, "ref"), sec = group(SECTIONS, "sec");
    const cty = group(COUNTRIES.concat("other"), "c");
    const reason = skipReason();

    body.replaceChildren(
      h("div", { class: "vd-cards" },
        card(views, "views", "visits, not page loads"),
        card(uniq, "unique browsers", "one per browser"),
        card(views === undefined || uniq === undefined ? undefined : Math.max(0, views - uniq), "return visits", "views minus first visits"),
        card(todayN, "today (UTC)")),
      h("h3", {}, `Views per day${days.length > 1 ? `, last ${days.length} days` : ""}`),
      graph(days, data),
      h("p", { class: "vd-small" }, `Counting since ${dayStr(new Date(`${START}T00:00:00Z`))}.${new Date(`${START}T00:00:00Z`).getUTCFullYear()}. The graph fills in day by day.`),
      h("div", { class: "vd-cols" },
        h("div", {}, h("h3", {}, "Where unique browsers are from"),
          barRows(cty, countrySum || uniq || 0, k => k === "other" ? "Elsewhere" : (regionName ? (regionName.of(k) || k) : k)),
          h("p", { class: "vd-small" }, `Counts the ${COUNTRIES.length} most likely countries; everywhere else is grouped. Only browsers that arrived since ${dayStr(new Date(`${START}T00:00:00Z`))} are placed.`)),
        h("div", {}, h("h3", {}, "Devices"), barRows(dev, sum(dev), k => LABELS[k]),
          h("h3", {}, "Where visits came from"), barRows(src, sum(src), k => LABELS[k]),
          h("h3", {}, "Sections opened"), barRows(sec, sum(sec), k => LABELS[k]))),
      loading ? h("p", { class: "vd-small" }, "Updating. The free counter service is slow, so this can take up to half a minute; the figures above fill in as they arrive…") : "",
      h("div", { class: "vd-foot" },
        h("h3", {}, "How to read this"),
        h("ul", {},
          h("li", {}, `A view is one visit (a new tab or session) from someone who stayed ${ENGAGE_MS / 1000} seconds and moved, scrolled or typed. Bots and link previews rarely do.`),
          h("li", {}, "Unique counts browsers, not people. A cleared browser, a private window or another device counts again."),
          h("li", {}, "The numbers sit in a free public counter service, so anyone who finds it could change them. Treat them as a rough guide."),
          h("li", {}, "Country is looked up once per new browser (a request to cloudflare.com); only the country code is kept.")),
        h("div", { class: "vd-own" },
          reason ? h("p", { class: "vd-small" }, `This browser is not being counted: ${reason}.`) : "",
          isLocal && !testNamespace ? "" : h("button", { type: "button", class: "vd-btn", onclick: () => {
            if (isIgnored()) store.del("localStorage", "views:ignore"); else store.set("localStorage", "views:ignore", "1");
            render(data, false);
          } }, isIgnored() ? "Count this browser again" : "Stop counting this browser (use this on your own devices)"))));
  }

  async function loadStats() {
    let data = {};
    const cached = readJSON("views:stats");
    const usable = cached && cached.ns === NS && cached.start === START;
    if (usable) {
      data = { ...cached.data };
      if (Date.now() - cached.t < CACHE_MS) { render(data, false); return; }
    }

    const days = dayList().map(d => `d-${dayKey(d)}`);
    if (totals) Object.assign(data, totals);
    const keys = [...(totals ? [] : ["views", "visitors"]), ...days.reverse(),
      ...DEVICES.map(k => `dev-${k}`), ...SOURCES.map(k => `ref-${k}`), ...SECTIONS.map(k => `sec-${k}`),
      ...COUNTRIES.concat("other").map(k => `c-${k}`)];
    render(data, true);

    // One new request every 800 ms (1.25 a second) with up to three in flight, so a
    // slow response delays only its own key and never speeds the rate up. The service
    // allows 30 per 10 seconds but answers very slowly when pushed close to that.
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
