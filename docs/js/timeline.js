// List layouts for the Articles / Projects / Notes / Misc sections.
//
// Timeline: one line runs straight down the left side through a node for
// every entry, ending in a dotted "more to come" tail. On wide screens each
// entry is a row (label, tile, title and one-line summary, date); on narrow
// screens the pieces stack.
//
// Branches, drawn like a git graph: an entry with a "lane" (any name) sits on
// its own line beside the main one, and the first entry of a lane may say
// "branchFrom": "<id>" to fork that line off the named entry. The main line
// carries on as a dotted tail down past the branch. A lane is only drawn when
// the list also has main-line entries.
//
// Cards: a plain grid of cards with a large tile, used where order doesn't
// matter (Misc).
(function () {
  const TAIL = 48;    // dotted tail after the last entry
  const WIDE = 640;   // list width from which timeline entries are rows
  const LANE_STEP = 28;   // horizontal distance between lines
  const FORK = 34;        // vertical length of the curve where a branch leaves its parent
  const LANE_COLORS = ["var(--ink)", "var(--accent)", "#c2410c", "#15803d"];

  const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  // "2026-08-28" -> "28.08.2026"; anything else is shown as given.
  function formatDate(d) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(d || "");
    return m ? `${m[3]}.${m[2]}.${m[1]}` : (d || "");
  }

  // The entry's label: an explicit "label" field, else a short title prefix
  // such as "ML 1: ...", else the date.
  function split(item) {
    const m = /^([^:]{1,12}):\s*(.+)$/.exec(item.title);
    if (item.label) return { label: item.label, title: m ? m[2] : item.title };
    return m ? { label: m[1], title: m[2] } : { label: formatDate(item.date), title: item.title };
  }

  // Small status mark from an item's optional "status" field: a green tick
  // when complete, an orange half-filled circle while still in progress.
  const STATUS = {
    complete: { text: "Complete", icon: '<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M3.5 8.4 6.6 11.4 12.6 4.8" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>' },
    incomplete: { text: "In progress", icon: '<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><circle cx="8" cy="8" r="5.6" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M8 2.4a5.6 5.6 0 0 1 0 11.2z" fill="currentColor"/></svg>' },
  };

  // withText: icon plus a word (used in the graph's side panel); otherwise
  // just the icon, with the word as its tooltip and accessible name.
  function statusHtml(status, withText = true) {
    const s = STATUS[status];
    if (!s) return "";
    return withText
      ? `<span class="status ${status}">${s.icon}${s.text}</span>`
      : `<span class="status ${status}" role="img" aria-label="${s.text}" title="${s.text}">${s.icon}</span>`;
  }

  const statusText = status => (STATUS[status] ? STATUS[status].text : "");

  function popHtml(item, popId) {
    const { label, title } = split(item);
    const date = formatDate(item.date);
    const topics = (item.topics || []).map(t => `<span>${esc(t)}</span>`).join("");
    return `
      <div class="tl-pop" id="${popId}" role="tooltip">
        <span class="tl-pop-meta">${esc(label)}${date && date !== label ? ` &middot; ${esc(date)}` : ""}${item.status ? ` &middot; ${statusText(item.status)}` : ""}</span>
        <span class="tl-pop-title">${title}</span>
        <span class="tl-pop-summary">${item.summary}</span>
        ${topics ? `<span class="tl-pop-topics">${topics}</span>` : ""}
        <span class="tl-pop-hint">Click to open &rarr;</span>
      </div>`;
  }

  // ---- timeline ----

  // lane name -> 1, 2, ... in order of first appearance; empty when the list
  // has no main-line entries (a branch alone is just a line).
  function laneIndex(items) {
    const map = new Map();
    if (!items.some(i => !i.lane)) return map;
    items.forEach(i => { if (i.lane && !map.has(i.lane)) map.set(i.lane, map.size + 1); });
    return map;
  }

  function itemHtml(item, lane = 0) {
    const { label, title } = split(item);
    const popId = `tl-pop-${esc(item.id)}`;
    const date = formatDate(item.date);
    return `
      <div class="tl-item">
        <span class="tl-node" aria-hidden="true" data-id="${esc(item.id)}" data-lane="${lane}" style="--lane:${lane};--tl-line:${LANE_COLORS[lane % LANE_COLORS.length]}"></span>
        <span class="tl-label">${esc(label)}</span>
        <button type="button" class="tl-card" data-id="${esc(item.id)}" aria-describedby="${popId}">
          ${Thumbs.html(item)}
          <span class="tl-text">
            <span class="tl-title">${title}${item.status ? ` ${statusHtml(item.status, false)}` : ""}</span>
            ${item.source ? `<span class="item-source">${esc(item.source)}</span>` : ""}
            <span class="tl-summary">${item.summary}</span>
          </span>
        </button>
        <span class="tl-date">${date && date !== label ? esc(date) : ""}</span>
        ${popHtml(item, popId)}
      </div>`;
  }

  // Draw each lane's line through its nodes, a curved fork where a branch
  // leaves its parent, and a dotted tail at the end of every lane (the main
  // line's tail runs on past the last entry of any branch).
  function drawLine(el) {
    const svg = el.querySelector(".tl-line");
    const box = el.getBoundingClientRect();
    const W = el.clientWidth, H = el.offsetHeight;
    const nodes = [...el.querySelectorAll(".tl-node")].map(nd => {
      const r = nd.getBoundingClientRect();
      return {
        id: nd.dataset.id,
        lane: Number(nd.dataset.lane),
        x: Math.round(r.left + r.width / 2 - box.left),
        y: Math.round(r.top + r.height / 2 - box.top),
      };
    });
    if (!nodes.length || !W) { svg.innerHTML = ""; return; }
    svg.setAttribute("width", W);
    svg.setAttribute("height", H);
    svg.setAttribute("viewBox", `0 0 ${W} ${H}`);

    const forks = el._tlForks || {};
    const bottom = Math.max(...nodes.map(n => n.y));
    const lanes = [...new Set(nodes.map(n => n.lane))].sort((a, b) => a - b);
    let out = "";
    for (const lane of lanes) {
      const pts = nodes.filter(n => n.lane === lane);
      const first = pts[0], last = pts[pts.length - 1];
      const color = `stroke:${LANE_COLORS[lane % LANE_COLORS.length]}`;
      const parent = lane && forks[lane] && nodes.find(n => n.id === forks[lane] && n.lane !== lane);
      let d;
      if (parent && parent.y < first.y) {
        const R = Math.min(FORK, (first.y - parent.y) / 2);
        d = `M${parent.x},${parent.y} C${parent.x},${parent.y + R / 2} ${first.x},${parent.y + R / 2} ${first.x},${parent.y + R} L${last.x},${last.y}`;
      } else {
        d = `M${first.x},${first.y} L${last.x},${last.y}`;
      }
      const tailTo = (lane === 0 ? Math.max(bottom, last.y) : last.y) + TAIL;
      out += `<path class="tl-path" style="${color}" d="${d}"/><path class="tl-tail" style="${color}" d="M${last.x},${last.y} L${last.x},${tailTo}"/>`;
    }
    svg.innerHTML = out;
  }

  function layout(el) {
    if (!el.querySelector(".tl-item") || !el.clientWidth) return;
    el.classList.toggle("tl-wide", el.clientWidth >= WIDE);
    drawLine(el);
  }

  function reset(el, kind) {
    el.classList.toggle("timeline", kind === "timeline");
    el.classList.toggle("cards", kind === "cards");
    if (kind !== "timeline") { el.classList.remove("tl-wide"); el.style.removeProperty("--lanes"); }
  }

  // Render `items` into `el` as a timeline; onOpen(id) runs when one is clicked.
  function render(el, items, onOpen, emptyText = "Nothing here yet.") {
    reset(el, "timeline");
    if (!items.length) {
      el.innerHTML = `<p class="list-empty">${emptyText}</p>`;
      return;
    }
    const lanes = laneIndex(items);
    el._tlForks = {};
    lanes.forEach((idx, name) => {
      const lead = items.find(i => i.lane === name && i.branchFrom);
      if (lead) el._tlForks[idx] = lead.branchFrom;
    });
    el.style.setProperty("--lanes", lanes.size);
    el.innerHTML = `<svg class="tl-line" aria-hidden="true"></svg>${items.map(i => itemHtml(i, i.lane ? (lanes.get(i.lane) || 0) : 0)).join("")}`;
    Thumbs.mount(el);
    el.querySelectorAll(".tl-card").forEach(btn => btn.addEventListener("click", () => onOpen(btn.dataset.id)));
    layout(el);
    if (!el._tlRO && "ResizeObserver" in window) {
      // Redraw whenever the list changes size (including when a hidden list
      // is shown again). Does nothing when the list is showing cards.
      el._tlRO = new ResizeObserver(() => { if (el.classList.contains("timeline")) layout(el); });
      el._tlRO.observe(el);
    }
  }

  // ---- cards ----

  function cardHtml(item) {
    const { label, title } = split(item);
    const date = formatDate(item.date);
    return `
      <button type="button" class="card" data-id="${esc(item.id)}">
        ${Thumbs.html(item)}
        <span class="card-body">
          <span class="card-top">
            <span class="card-label">${esc(label)}</span>
            ${item.status ? statusHtml(item.status, false) : ""}
            ${date && date !== label ? `<span class="card-date">${esc(date)}</span>` : ""}
          </span>
          <span class="card-title">${title}</span>
          ${item.source ? `<span class="item-source">${esc(item.source)}</span>` : ""}
          <span class="card-summary">${item.summary}</span>
        </span>
      </button>`;
  }

  function renderCards(el, items, onOpen, emptyText = "Nothing here yet.") {
    reset(el, "cards");
    if (!items.length) {
      el.innerHTML = `<p class="list-empty">${emptyText}</p>`;
      return;
    }
    el.innerHTML = items.map(cardHtml).join("");
    Thumbs.mount(el);
    el.querySelectorAll(".card").forEach(btn => btn.addEventListener("click", () => onOpen(btn.dataset.id)));
  }

  window.Timeline = { render, renderCards, split, formatDate, statusHtml };
})();
