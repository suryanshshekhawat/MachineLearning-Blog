// Covers: the first page of an entry's PDF, shown as a sheet of paper with its
// page count in the corner. The image is img/covers/<id>.jpg (or the entry's
// "thumb" path). An entry with no PDF shows its title on a blank sheet.
(function () {
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  function src(item) {
    return item.thumb || (item.pdf ? `img/covers/${item.id}.jpg` : "");
  }

  function html(item) {
    const s = src(item);
    const inner = s ? `<img src="${esc(s)}" alt="" loading="lazy">` : `<span class="cover-text">${item.title || ""}</span>`;
    const count = item.pages ? `<span class="cover-count">${item.pages} ${item.pages === 1 ? "page" : "pages"}</span>` : "";
    return `<span class="cover" aria-hidden="true">${inner}${count}</span>`;
  }

  window.Covers = { html };
})();
