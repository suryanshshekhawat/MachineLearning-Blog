// Videos section: a tile per video (its YouTube thumbnail with a play mark and
// the title), and the embedded player for the detail page. Players use the
// privacy-enhanced youtube-nocookie.com domain.
(function () {
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const PLAY = '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M8 5.5v13l11-6.5z" fill="currentColor"/></svg>';

  const thumb = id => `https://i.ytimg.com/vi/${encodeURIComponent(id)}/hqdefault.jpg`;
  const watchUrl = id => `https://www.youtube.com/watch?v=${encodeURIComponent(id)}`;

  function render(el, items, onOpen, empty) {
    if (!items.length) {
      el.innerHTML = `<p class="empty">${esc(empty || "No videos yet.")}</p>`;
      return;
    }
    el.innerHTML = `<div class="videos">${items.map(it => `
      <button type="button" class="video-card" data-id="${esc(it.id)}">
        <span class="video-thumb"><img src="${thumb(it.youtube)}" alt="" loading="lazy"><span class="video-play">${PLAY}</span></span>
        <span class="video-title">${esc(it.title)}</span>
      </button>`).join("")}</div>`;
    el.querySelectorAll(".video-card").forEach(btn => btn.addEventListener("click", () => onOpen(btn.dataset.id)));
  }

  function player(id, title) {
    const wrap = document.createElement("div");
    wrap.className = "video-player";
    wrap.innerHTML = `<div class="video-frame"><iframe src="https://www.youtube-nocookie.com/embed/${encodeURIComponent(id)}" title="${esc(title || "Video")}" loading="lazy" allow="accelerometer; encrypted-media; gyroscope; picture-in-picture; fullscreen" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe></div>
      <a class="video-link" href="${watchUrl(id)}" target="_blank" rel="noopener">Watch on YouTube</a>`;
    return wrap;
  }

  window.Videos = { render, player, thumb };
})();
