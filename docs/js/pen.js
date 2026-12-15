// Pen and Paper section.
//
// PenPapers: the list, one sheet of paper per entry (its first page) with the
// date and topic tag underneath.
//
// PenTracker: green day-by-day tracker, one grid per year, one square per day,
// shaded by how many pages were written that day. Weeks run Monday to Sunday,
// left to right. A square with an entry opens it.
(function () {
  const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const DAY_MS = 86400000;
  const STEP = 14; // square plus gap, in CSS pixels (matches style.css)

  const level = pages => (pages >= 10 ? 4 : pages >= 6 ? 3 : pages >= 3 ? 2 : pages >= 1 ? 1 : 0);
  const key = t => new Date(t).toISOString().slice(0, 10);
  const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
  const longDate = t => {
    const d = new Date(t);
    return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
  };

  function yearHtml(year, days, todayT) {
    const jan1 = Date.UTC(year, 0, 1);
    const count = (Date.UTC(year + 1, 0, 1) - jan1) / DAY_MS;
    const offset = (new Date(jan1).getUTCDay() + 6) % 7; // Monday = 0

    let activeDays = 0, pages = 0;
    let cells = "";
    for (let i = 0; i < count; i++) {
      const t = jan1 + i * DAY_MS;
      const k = key(t);
      const entry = days.get(k);
      const style = i === 0 && offset ? ` style="grid-row-start:${offset + 1}"` : "";
      if (entry) {
        activeDays++;
        pages += entry.pages;
        const text = `${longDate(t)}: ${plural(entry.pages, "page", "pages")}`;
        cells += `<a class="pt-cell l${level(entry.pages)}" href="#pen/${entry.first}" title="${text}" aria-label="${text}"${style}></a>`;
      } else {
        cells += `<span class="pt-cell${t > todayT ? " future" : ""}"${style}></span>`;
      }
    }

    let months = "";
    for (let m = 0; m < 12; m++) {
      const col = Math.floor((offset + (Date.UTC(year, m, 1) - jan1) / DAY_MS) / 7);
      months += `<span style="left:${col * STEP}px">${MONTHS[m]}</span>`;
    }
    const weeks = Math.ceil((offset + count) / 7);

    return `
      <div class="pt-year">
        <h3 class="pt-year-head">${year}<span>${plural(activeDays, "day", "days")}${pages ? `, ${plural(pages, "page", "pages")}` : ""}</span></h3>
        <div class="pt-scroll">
          <div class="pt-body" style="--weeks:${weeks}">
            <div class="pt-months" style="width:${weeks * STEP}px">${months}</div>
            <div class="pt-days" aria-hidden="true"><span>Mon</span><span>Wed</span><span>Fri</span></div>
            <div class="pt-grid">${cells}</div>
          </div>
        </div>
      </div>`;
  }

  function render(el, items, onOpen) {
    const days = new Map(); // "2026-12-11" -> { pages, first: id }
    for (const it of items) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(it.date || "")) continue;
      const d = days.get(it.date) || { pages: 0, first: it.id };
      d.pages += it.pages || 1;
      days.set(it.date, d);
    }
    if (!days.size) { el.innerHTML = ""; return; }

    const now = new Date();
    const todayT = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
    const first = Math.min(...[...days.keys()].map(k => Number(k.slice(0, 4))));
    const last = Math.max(now.getFullYear(), ...[...days.keys()].map(k => Number(k.slice(0, 4))));

    let html = '<h2 class="pt-title">Days at the desk</h2>';
    for (let y = last; y >= first; y--) html += yearHtml(y, days, todayT);
    html += `<div class="pt-legend" aria-hidden="true"><span>Fewer pages</span>${[0, 1, 2, 3, 4].map(l => `<i class="pt-cell l${l}"></i>`).join("")}<span>More</span></div>`;
    el.innerHTML = html;

    el.querySelectorAll("a.pt-cell").forEach(a => a.addEventListener("click", e => {
      e.preventDefault();
      onOpen(a.getAttribute("href").slice("#pen/".length));
    }));
    // Wide grids scroll sideways on small screens: start at the most recent weeks.
    el.querySelectorAll(".pt-scroll").forEach(sc => { sc.scrollLeft = sc.scrollWidth; });
  }

  const esc = t => String(t).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const dotted = d => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(d || ""); return m ? `${m[3]}.${m[2]}.${m[1]}` : (d || ""); };

  function renderPapers(el, items, onOpen, empty = "Nothing here yet.") {
    el.classList.remove("timeline", "cards", "tl-wide");
    el.classList.add("papers");
    if (!items.length) { el.innerHTML = `<p class="list-empty">${esc(empty)}</p>`; return; }
    el.innerHTML = items.map(it => `
      <button type="button" class="paper" data-id="${esc(it.id)}">
        <span class="paper-sheet">${it.thumb ? `<img src="${esc(it.thumb)}" alt="First page, ${esc(dotted(it.date))}" loading="lazy">` : ""}${it.pages ? `<span class="paper-count">${it.pages} ${it.pages === 1 ? "page" : "pages"}</span>` : ""}</span>
        <span class="paper-date">${esc(dotted(it.date))}</span>
        <span class="paper-tags">${(it.topics || []).map(t => `<span class="paper-tag">${esc(t)}</span>`).join("")}</span>
      </button>`).join("");
    el.querySelectorAll(".paper").forEach(b => b.addEventListener("click", () => onOpen(b.dataset.id)));
  }

  window.PenPapers = { render: renderPapers };
  window.PenTracker = { render };
})();
