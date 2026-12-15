// Covers: the first page of an entry's PDF, shown as a sheet of paper with its
// page count in the corner. The image is img/covers/<id>.jpg (or the entry's
// "thumb" path). An entry with no PDF shows its title on a blank sheet. An
// entry with a "kind" (software, hardware, maths, document) also gets a small
// symbol in the top left corner.
(function () {
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  const SVG = '<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">';
  const KINDS = {
    software: { label: "Software", icon: '<path d="M5.5 4.5 2 8l3.5 3.5M10.5 4.5 14 8l-3.5 3.5"/>' },
    hardware: { label: "Hardware", icon: '<rect x="4.5" y="4.5" width="7" height="7" rx="1"/><path d="M6.5 2v2.5M9.5 2v2.5M6.5 11.5V14M9.5 11.5V14M2 6.5h2.5M2 9.5h2.5M11.5 6.5H14M11.5 9.5H14"/>' },
    maths: { label: "Mathematics", icon: '<path d="M11.5 3.5h-7L8 8l-3.5 4.5h7"/>' },
    document: { label: "Document", icon: '<path d="M4 2h5l3 3v9H4z"/><path d="M9 2v3h3"/>' },
  };

  function src(item) {
    return item.thumb || (item.pdf ? `img/covers/${item.id}.jpg` : "");
  }

  function html(item) {
    const s = src(item);
    const inner = s ? `<img src="${esc(s)}" alt="" loading="lazy">` : `<span class="cover-text">${item.title || ""}</span>`;
    const count = item.pages ? `<span class="cover-count">${item.pages} ${item.pages === 1 ? "page" : "pages"}</span>` : "";
    const k = KINDS[item.kind];
    const kind = k ? `<span class="cover-kind" title="${k.label}">${SVG}${k.icon}</svg></span>` : "";
    return `<span class="cover" aria-hidden="true">${inner}${kind}${count}</span>`;
  }

  window.Covers = { html };
})();
