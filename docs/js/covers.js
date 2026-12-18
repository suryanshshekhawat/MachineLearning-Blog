// Covers: how an entry looks in the tile lists. Documents (and anything else)
// are a sheet of paper showing the first page of the PDF, with the page count
// in the corner. An entry with a "kind" also carries a labelled badge:
//   software  an app window (title bar with three dots) around a screenshot
//   hardware  a plain board card around a diagram or photo
//   maths, document  the paper sheet
// The image is the entry's "thumb" path, else img/covers/<id>.jpg. An entry
// with a "video" (YouTube id) uses that video's thumbnail. An entry with
// nothing to show prints its title on a blank sheet.
(function () {
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  const SVG = '<svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">';
  const KINDS = {
    software: { label: "Software", icon: '<path d="M5.5 4.5 2 8l3.5 3.5M10.5 4.5 14 8l-3.5 3.5"/>' },
    hardware: { label: "Hardware", icon: '<rect x="4.5" y="4.5" width="7" height="7" rx="1"/><path d="M6.5 2v2.5M9.5 2v2.5M6.5 11.5V14M9.5 11.5V14M2 6.5h2.5M2 9.5h2.5M11.5 6.5H14M11.5 9.5H14"/>' },
    maths: { label: "Mathematics", icon: '<path d="M11.5 3.5h-7L8 8l-3.5 4.5h7"/>' },
    document: { label: "Document", icon: '<path d="M4 2h5l3 3v9H4z"/><path d="M9 2v3h3"/>' },
  };

  function src(item) {
    if (item.video) return `https://i.ytimg.com/vi/${encodeURIComponent(item.video)}/hqdefault.jpg`;
    return item.thumb || (item.pdf ? `img/covers/${item.id}.jpg` : "");
  }

  function html(item) {
    const s = src(item);
    const inner = s ? `<img src="${esc(s)}" alt="" loading="lazy">` : `<span class="cover-text">${item.title || ""}</span>`;
    const count = item.pages ? `<span class="cover-count">${item.pages} ${item.pages === 1 ? "page" : "pages"}</span>` : "";
    const k = KINDS[item.kind];
    const badge = k ? `<span class="cover-kind" title="${k.label}">${SVG}${k.icon}</svg><span>${k.label}</span></span>` : "";
    const video = item.video ? " cover-video" : "";
    const shot = !item.pdf && !item.kind && item.thumb ? " cover-shot" : "";
    if (item.kind === "software") {
      return `<span class="cover cover-window${video}" aria-hidden="true"><span class="cw-bar"><i></i><i></i><i></i>${badge}</span><span class="cw-body">${inner}</span>${count}</span>`;
    }
    if (item.kind === "hardware") {
      return `<span class="cover cover-board${video}" aria-hidden="true">${inner}${badge}${count}</span>`;
    }
    return `<span class="cover${video}${shot}" aria-hidden="true">${inner}${badge}${count}</span>`;
  }

  window.Covers = { html };
})();
