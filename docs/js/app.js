const SECTIONS = ["articles", "projects", "notes", "pen", "videos", "publications", "misc", "about"];
const DEFAULT_SECTION = "notes";
const IFRAME_ASSET_VERSION = "20";

// The top nav is sticky; keep its measured height in a CSS variable so other
// sticky elements and scroll offsets can sit just below it.
const siteHeaderEl = document.querySelector(".site-header");
function headerHeight() { return siteHeaderEl ? siteHeaderEl.offsetHeight : 0; }
function syncHeaderHeight() {
  document.documentElement.style.setProperty("--header-h", `${headerHeight()}px`);
}
syncHeaderHeight();
if (siteHeaderEl) new ResizeObserver(syncHeaderHeight).observe(siteHeaderEl);

// True content height of a same-origin widget document: the bottom of its
// last visible element. documentElement.scrollHeight can't be used because it
// never reports less than the frame's current height, so frames couldn't shrink.
function contentHeight(doc) {
  const win = doc.defaultView;
  let bottom = 0;
  for (const el of doc.body.children) {
    if (el.tagName === "SCRIPT") continue;
    const r = el.getBoundingClientRect();
    bottom = Math.max(bottom, r.bottom + win.scrollY + parseFloat(win.getComputedStyle(el).marginBottom || 0));
  }
  const cs = win.getComputedStyle(doc.body);
  return Math.ceil(bottom + parseFloat(cs.paddingBottom || 0) + parseFloat(cs.marginBottom || 0));
}

// The embedded widgets (docs/projects/*) take all their colours from a few
// CSS variables, so in dark mode we override those from here. SVG text and
// buttons with no colour of their own default to black, so they get one too.
const WIDGET_DARK_VARS = {
  "--bg": "#141417",
  "--ink": "#ececef",
  "--ink-soft": "#a8a8b1",
  "--ink-faint": "#6a6a74",
  "--grid": "#26262b",
};
function applyWidgetTheme(frame) {
  try {
    const doc = frame.contentDocument;
    const style = doc.documentElement.style;
    const dark = window.siteTheme && siteTheme.current() === "dark";
    Object.entries(WIDGET_DARK_VARS).forEach(([name, value]) => {
      if (dark) style.setProperty(name, value);
      else style.removeProperty(name);
    });
    let rule = doc.getElementById("site-dark-text");
    if (dark && !rule) {
      rule = doc.createElement("style");
      rule.id = "site-dark-text";
      rule.textContent = "svg text { fill: var(--ink); } button { color: var(--ink); }";
      doc.head.appendChild(rule);
    } else if (!dark && rule) {
      rule.remove();
    }
  } catch { /* not loaded yet, or cross-origin */ }
}
if (window.siteTheme) {
  siteTheme.onChange(() => document.querySelectorAll(".project-iframe").forEach(applyWidgetTheme));
}

// Tiles / Timeline / Graph switch for a section. Every section opens on tiles;
// a choice lasts until the page is reloaded. onChange re-renders the section.
function createViewSwitch(kind, panelEl, onChange) {
  const el = document.getElementById(`${kind}-view`);
  let view = "tiles";

  function sync() {
    panelEl.classList.toggle("view-graph", view === "graph");
    if (el) el.querySelectorAll("button[data-view]").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.view === view)));
  }

  if (el) {
    el.querySelectorAll("button[data-view]").forEach(b => b.addEventListener("click", () => {
      if (b.dataset.view === view) return;
      view = b.dataset.view;
      sync();
      onChange();
    }));
  }
  sync();

  return {
    get: () => view,
    setHidden(hidden) { if (el) el.hidden = hidden; },
  };
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

// "1 note", "7 notes" (plural is the section name: notes, articles, projects).
function countLabel(n, plural) {
  if (plural === "pen") return `${n} ${n === 1 ? "entry" : "entries"}`;
  if (plural === "misc") plural = "items";
  return `${n} ${n === 1 ? plural.slice(0, -1) : plural}`;
}

const navLinks = document.querySelectorAll(".nav-link");
const panels = {};
SECTIONS.forEach(id => { panels[id] = document.getElementById(id); });

const notesListEl = document.getElementById("notes-list");
const notesDetailEl = document.getElementById("notes-detail");
const noteTitleEl = document.getElementById("note-title");
const noteDownloadsEl = document.getElementById("note-downloads");
const pdfViewerEl = document.getElementById("note-pdf-viewer");
const commentsEl = document.getElementById("note-comments");
const backToNotesBtn = document.getElementById("back-to-notes");

const articlesListEl = document.getElementById("articles-list");
const articleDetailEl = document.getElementById("article-detail");
const articleTitleEl = document.getElementById("article-title");
const articleDownloadsEl = document.getElementById("article-downloads");
const articlePdfViewerEl = document.getElementById("article-pdf-viewer");
const articleCommentsEl = document.getElementById("article-comments");
const backToArticlesBtn = document.getElementById("back-to-articles");

const miscListEl = document.getElementById("misc-list");
const miscDetailEl = document.getElementById("misc-detail");
const miscTitleEl = document.getElementById("misc-title");
const miscDownloadsEl = document.getElementById("misc-downloads");
const miscPdfViewerEl = document.getElementById("misc-pdf-viewer");
const miscCommentsEl = document.getElementById("misc-comments");
const backToMiscBtn = document.getElementById("back-to-misc");

const penListEl = document.getElementById("pen-list");
const penDetailEl = document.getElementById("pen-detail");
const penTitleEl = document.getElementById("pen-title");
const penMetaEl = document.getElementById("pen-meta");
const penDownloadsEl = document.getElementById("pen-downloads");
const penPdfViewerEl = document.getElementById("pen-pdf-viewer");
const penCommentsEl = document.getElementById("pen-comments");
const penTrackerEl = document.getElementById("pen-tracker");
const backToPenBtn = document.getElementById("back-to-pen");
const videosListEl = document.getElementById("videos-list");
const videosDetailEl = document.getElementById("videos-detail");
const videosTitleEl = document.getElementById("videos-title");
const videosPlayerEl = document.getElementById("videos-player");
const videosCommentsEl = document.getElementById("videos-comments");
const backToVideosBtn = document.getElementById("back-to-videos");

const projectsListEl = document.getElementById("projects-list");
const projectDetailEl = document.getElementById("project-detail");
const projectNavEl = document.getElementById("project-nav");
const projectContentEl = document.getElementById("project-content");
const projectCommentsEl = document.getElementById("project-comments");
const backToProjectsBtn = document.getElementById("back-to-projects");
const readingProgressEl = document.getElementById("reading-progress");
const readingProgressBarEl = document.getElementById("reading-progress-bar");

if (window.pdfjsLib) {
  pdfjsLib.GlobalWorkerOptions.workerSrc =
    "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";
}

async function renderPdfInto(container, url, tokenHolder, zoom = 1) {
  const token = ++tokenHolder.value;
  container.innerHTML = '<p class="pdf-status">Loading PDF…</p>';

  const pdf = await pdfjsLib.getDocument(url).promise;
  if (token !== tokenHolder.value) return;

  container.innerHTML = "";
  container.dataset.numPages = pdf.numPages;
  const containerWidth = container.clientWidth - 16;

  for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
    if (token !== tokenHolder.value || !container.isConnected) return;

    const page = await pdf.getPage(pageNum);
    const unscaledViewport = page.getViewport({ scale: 1 });
    const scale = (containerWidth / unscaledViewport.width) * zoom * (window.devicePixelRatio || 1);
    const viewport = page.getViewport({ scale });

    const canvas = document.createElement("canvas");
    canvas.width = viewport.width;
    canvas.height = viewport.height;
    canvas.style.width = `${viewport.width / (window.devicePixelRatio || 1)}px`;
    canvas.dataset.pageNum = pageNum;

    if (token !== tokenHolder.value) return;
    container.appendChild(canvas);

    const ctx = canvas.getContext("2d");
    await page.render({ canvasContext: ctx, viewport }).promise;
  }
}

// Zoom + page-counter controls shared by every PDF surface (inline Notes/
// Articles viewers and the floating modal). Callers own where the returned
// zoomGroup/pageGroup elements get placed; this just wires the behaviour.
const PDF_DEFAULT_ZOOM = 0.75;

function createPdfControls(bodyEl) {
  const tokenHolder = { value: 0 };
  const ZOOM_MIN = 0.5, ZOOM_MAX = 3, ZOOM_STEP = 0.25;
  let zoom = PDF_DEFAULT_ZOOM;
  let src = null;

  const zoomGroup = document.createElement("div");
  zoomGroup.className = "pdf-toolbar-zoom";
  const zoomOutBtn = document.createElement("button");
  zoomOutBtn.type = "button";
  zoomOutBtn.className = "pdf-zoom-btn";
  zoomOutBtn.setAttribute("aria-label", "Zoom out");
  zoomOutBtn.textContent = "−";
  const zoomLevelEl = document.createElement("span");
  zoomLevelEl.className = "pdf-zoom-level";
  zoomLevelEl.textContent = `${Math.round(PDF_DEFAULT_ZOOM * 100)}%`;
  const zoomInBtn = document.createElement("button");
  zoomInBtn.type = "button";
  zoomInBtn.className = "pdf-zoom-btn";
  zoomInBtn.setAttribute("aria-label", "Zoom in");
  zoomInBtn.textContent = "+";
  zoomGroup.append(zoomOutBtn, zoomLevelEl, zoomInBtn);

  const pageGroup = document.createElement("div");
  pageGroup.className = "pdf-toolbar-page";
  const pageCurrentEl = document.createElement("span");
  pageCurrentEl.className = "pdf-page-current";
  pageCurrentEl.textContent = "–";
  const pageTotalEl = document.createElement("span");
  pageTotalEl.className = "pdf-page-total";
  pageTotalEl.textContent = "–";
  pageGroup.append("Page ", pageCurrentEl, " / ", pageTotalEl);

  function updatePageCounter() {
    const canvases = bodyEl.querySelectorAll("canvas[data-page-num]");
    if (!canvases.length) { pageCurrentEl.textContent = "–"; return; }
    // A fixed viewport offset (not tied to bodyEl's own position, which drifts
    // as the surrounding page scrolls) marking "the page currently being read".
    const marker = headerHeight() + 60;
    let current = canvases[0];
    canvases.forEach(c => { if (c.getBoundingClientRect().top <= marker) current = c; });
    pageCurrentEl.textContent = current.dataset.pageNum;
  }

  window.addEventListener("scroll", updatePageCounter, { passive: true });
  bodyEl.addEventListener("scroll", updatePageCounter, { passive: true });

  async function rerender() {
    if (!src) return;
    await renderPdfInto(bodyEl, src, tokenHolder, zoom);
    pageTotalEl.textContent = bodyEl.dataset.numPages || "–";
    updatePageCounter();
  }

  function setZoom(next) {
    zoom = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, next));
    zoomLevelEl.textContent = `${Math.round(zoom * 100)}%`;
    rerender();
  }

  zoomOutBtn.addEventListener("click", () => setZoom(zoom - ZOOM_STEP));
  zoomInBtn.addEventListener("click", () => setZoom(zoom + ZOOM_STEP));

  function load(newSrc) {
    if (src === newSrc) return;
    src = newSrc;
    zoom = PDF_DEFAULT_ZOOM;
    zoomLevelEl.textContent = `${Math.round(PDF_DEFAULT_ZOOM * 100)}%`;
    rerender();
  }

  function reset() {
    src = null;
    tokenHolder.value++;
    bodyEl.innerHTML = "";
    pageCurrentEl.textContent = "–";
    pageTotalEl.textContent = "–";
  }

  return { zoomGroup, pageGroup, load, reset };
}

// Builds the toolbar + scrollable body inside an inline .pdf-viewer mount
// (used by the Notes and Articles detail panels).
function initInlinePdfViewer(mountEl) {
  mountEl.innerHTML = "";
  const toolbar = document.createElement("div");
  toolbar.className = "pdf-toolbar";
  const body = document.createElement("div");
  body.className = "pdf-viewer-body";
  const controls = createPdfControls(body);
  toolbar.append(controls.zoomGroup, controls.pageGroup);
  mountEl.append(toolbar, body);
  return controls;
}

// A single floating PDF modal, reused for every "read this PDF" prompt on the
// page. It renders into its own scroll container that floats above the page
// rather than growing it, and it's fully closable without scrolling anywhere.
let pdfModal = null;

function ensurePdfModal() {
  if (pdfModal) return pdfModal;

  const backdrop = document.createElement("div");
  backdrop.className = "pdf-modal-backdrop";
  backdrop.hidden = true;

  const modal = document.createElement("div");
  modal.className = "pdf-modal";

  const header = document.createElement("div");
  header.className = "pdf-modal-header";
  const titleEl = document.createElement("span");
  titleEl.className = "pdf-modal-title";

  const body = document.createElement("div");
  body.className = "pdf-modal-body pdf-viewer-body";
  const controls = createPdfControls(body);

  const tools = document.createElement("div");
  tools.className = "pdf-modal-tools";
  tools.append(controls.zoomGroup, controls.pageGroup);

  const closeBtn = document.createElement("button");
  closeBtn.type = "button";
  closeBtn.className = "pdf-modal-close";
  closeBtn.textContent = "[ close ]";

  header.append(titleEl, tools, closeBtn);
  modal.append(header, body);
  backdrop.appendChild(modal);
  document.body.appendChild(backdrop);

  function close() {
    backdrop.hidden = true;
    document.body.classList.remove("modal-open");
  }

  closeBtn.addEventListener("click", close);
  backdrop.addEventListener("click", (e) => { if (e.target === backdrop) close(); });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !backdrop.hidden) close();
  });

  pdfModal = { backdrop, titleEl, controls };
  return pdfModal;
}

function openPdfModal(title, src) {
  const m = ensurePdfModal();
  m.titleEl.textContent = title;
  m.backdrop.hidden = false;
  document.body.classList.add("modal-open");
  m.controls.load(src);
}

async function fetchJSON(url, opts) {
  const res = await fetch(url, opts);
  if (!res.ok) throw new Error(`Request failed: ${res.status}`);
  return res.json();
}

function trackDownload(kind, id, type) {
  fetch(`/api/${kind}/${id}/downloads/${type}`, { method: "POST" }).catch(() => {});
}

function formatCommentDate(iso) {
  const d = new Date(iso);
  return d.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
}

const COMMENT_SORTS = {
  newest: (a, b) => new Date(b.createdAt) - new Date(a.createdAt),
  oldest: (a, b) => new Date(a.createdAt) - new Date(b.createdAt),
  top: (a, b) => (b.votes.up - b.votes.down) - (a.votes.up - a.votes.down)
    || new Date(b.createdAt) - new Date(a.createdAt),
};

function buildCommentTree(comments, sortMode) {
  const nodes = new Map(comments.map(c => [c.id, { ...c, replies: [] }]));
  const roots = [];
  nodes.forEach(node => {
    if (node.parentId && nodes.has(node.parentId)) {
      nodes.get(node.parentId).replies.push(node);
    } else {
      roots.push(node);
    }
  });
  // Replies always stay in chronological order — sorting only reorders top-level threads.
  const sortReplies = list => {
    list.sort(COMMENT_SORTS.oldest);
    list.forEach(n => sortReplies(n.replies));
  };
  sortReplies(roots);
  roots.sort(COMMENT_SORTS[sortMode] || COMMENT_SORTS.newest);
  return roots;
}

function commentFormHTML(placeholder) {
  return `
    <form class="comment-form">
      <input type="text" name="name" maxlength="60" placeholder="Name (optional)">
      <textarea name="body" maxlength="2000" rows="3" placeholder="${placeholder}" required></textarea>
      <div class="comment-form-actions">
        <button type="submit">Post</button>
      </div>
      <p class="comment-status" hidden></p>
    </form>
  `;
}

function wireCommentForm(formEl, kind, id, parentId, onPosted) {
  formEl.addEventListener("submit", async (e) => {
    e.preventDefault();
    const name = formEl.name.value;
    const body = formEl.body.value;
    if (!body.trim()) return;

    const statusEl = formEl.querySelector(".comment-status");
    const submitBtn = formEl.querySelector("button");
    submitBtn.disabled = true;
    statusEl.hidden = true;

    try {
      await fetchJSON(`/api/${kind}/${id}/comments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, body, parentId }),
      });
      formEl.reset();
      onPosted();
    } catch {
      statusEl.hidden = false;
      statusEl.textContent = "Couldn't post — try again.";
    } finally {
      submitBtn.disabled = false;
    }
  });
}

async function castVote(kind, id, commentId, direction, upBtn, downBtn) {
  const votedKey = `voted:${commentId}`;
  if (localStorage.getItem(votedKey)) return;

  upBtn.disabled = true;
  downBtn.disabled = true;
  try {
    const updated = await fetchJSON(`/api/${kind}/${id}/comments/${commentId}/vote`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ direction }),
    });
    upBtn.textContent = `▲ ${updated.votes.up}`;
    downBtn.textContent = `▼ ${updated.votes.down}`;
    localStorage.setItem(votedKey, direction);
  } catch {
    upBtn.disabled = false;
    downBtn.disabled = false;
  }
}

function renderCommentNode(node, kind, id, listEl, depth) {
  const item = document.createElement("div");
  item.className = "comment";
  if (depth > 0) item.classList.add("comment-reply");

  const meta = document.createElement("p");
  meta.className = "comment-meta";
  meta.textContent = `${node.name} — ${formatCommentDate(node.createdAt)}`;

  const body = document.createElement("p");
  body.className = "comment-body";
  body.textContent = node.body;

  const actions = document.createElement("div");
  actions.className = "comment-actions";

  const upBtn = document.createElement("button");
  upBtn.type = "button";
  upBtn.className = "vote-btn";
  upBtn.textContent = `▲ ${node.votes.up}`;

  const downBtn = document.createElement("button");
  downBtn.type = "button";
  downBtn.className = "vote-btn";
  downBtn.textContent = `▼ ${node.votes.down}`;

  if (localStorage.getItem(`voted:${node.id}`)) {
    upBtn.disabled = true;
    downBtn.disabled = true;
  }

  upBtn.addEventListener("click", () => castVote(kind, id, node.id, "up", upBtn, downBtn));
  downBtn.addEventListener("click", () => castVote(kind, id, node.id, "down", upBtn, downBtn));

  const replyBtn = document.createElement("button");
  replyBtn.type = "button";
  replyBtn.className = "reply-btn";
  replyBtn.textContent = "Reply";

  actions.append(upBtn, downBtn, replyBtn);
  item.append(meta, body, actions);

  const replyFormWrap = document.createElement("div");
  replyFormWrap.className = "reply-form-wrap";
  replyFormWrap.hidden = true;
  item.appendChild(replyFormWrap);

  replyBtn.addEventListener("click", () => {
    const isHidden = replyFormWrap.hidden;
    replyFormWrap.hidden = !isHidden;
    if (isHidden) {
      replyFormWrap.innerHTML = commentFormHTML("Write a reply");
      const formEl = replyFormWrap.querySelector("form");
      formEl.querySelector("textarea").focus();
      wireCommentForm(formEl, kind, id, node.id, () => {
        replyFormWrap.hidden = true;
        replyFormWrap.innerHTML = "";
        reloadComments(kind, id, listEl);
      });
    } else {
      replyFormWrap.innerHTML = "";
    }
  });

  listEl.appendChild(item);

  if (node.replies.length) {
    const repliesWrap = document.createElement("div");
    repliesWrap.className = "comment-replies";
    item.appendChild(repliesWrap);
    node.replies.forEach(child => renderCommentNode(child, kind, id, repliesWrap, depth + 1));
  }
}

let currentCommentSort = "newest";
let cachedComments = [];

function renderCommentTree(listEl, comments) {
  cachedComments = comments;
  listEl.innerHTML = "";
  if (!comments.length) {
    listEl.innerHTML = '<p class="comments-empty">No comments yet.</p>';
    return;
  }
  const tree = buildCommentTree(comments, currentCommentSort);
  tree.forEach(node => renderCommentNode(node, listEl.dataset.kind, listEl.dataset.id, listEl, 0));
}

function reloadComments(kind, id, listEl) {
  return fetchJSON(`/api/${kind}/${id}/comments`)
    .then(comments => renderCommentTree(listEl, comments))
    .catch(() => { listEl.innerHTML = '<p class="comments-empty">Couldn\'t load comments.</p>'; });
}

function renderComments(kind, id, containerEl) {
  currentCommentSort = "newest";
  containerEl.innerHTML = `
    <div class="comments-header">
      <h4 class="comments-title">Comments</h4>
      <label class="comments-sort">
        Sort by
        <select>
          <option value="newest">Newest</option>
          <option value="oldest">Oldest</option>
          <option value="top">Top voted</option>
        </select>
      </label>
    </div>
    <div class="comments-list"></div>
    ${commentFormHTML("Leave a comment")}
  `;

  const sortSelect = containerEl.querySelector(".comments-sort select");
  sortSelect.value = currentCommentSort;
  const listEl = containerEl.querySelector(".comments-list");
  sortSelect.addEventListener("change", () => {
    currentCommentSort = sortSelect.value;
    renderCommentTree(listEl, cachedComments);
  });

  listEl.dataset.kind = kind;
  listEl.dataset.id = id;
  listEl.innerHTML = '<p class="comments-empty">Loading comments…</p>';

  const formEl = containerEl.querySelector(".comment-form");
  wireCommentForm(formEl, kind, id, null, () => reloadComments(kind, id, listEl));

  reloadComments(kind, id, listEl);
}

// Shared by any section that's just "a list of PDFs with downloads and comments"
// (notes, articles). Projects are structurally different (composed blocks), so
// they get their own logic further down.
function createPdfLibrary({ kind, contentUrl, listEl, detailEl, titleEl, metaEl, downloadsEl, pdfViewerEl, commentsEl, backBtn, draw: customDraw }) {
  let index = null;
  const pdfControls = initInlinePdfViewer(pdfViewerEl);

  async function loadIndex() {
    if (!index) index = await fetch(contentUrl, { cache: "no-cache" }).then(r => r.json());
    return index;
  }

  // Topic filters. An item's first topic is its branch (e.g. "Machine
  // Learning", "Mathematics"); the rest are sub-topics. The first row of
  // chips picks a branch, and a second row offers that branch's sub-topics.
  // The choice survives opening and closing an item.
  const chipsEl = document.getElementById(`${kind}-topics`);
  const countEl = document.getElementById(`${kind}-count`);
  let activeBranch = "all";
  let activeSub = "all";

  // Free-text search over title, label, summary, topics and date; every word
  // typed must match. Works together with the topic chips.
  const searchEl = document.getElementById(`${kind}-search`);
  let query = "";
  let allCache = null;
  if (searchEl) {
    searchEl.addEventListener("input", () => {
      query = searchEl.value.trim().toLowerCase();
      if (allCache) renderList(allCache);
    });
    searchEl.addEventListener("keydown", e => {
      if (e.key === "Escape" && searchEl.value) { e.stopPropagation(); searchEl.value = ""; query = ""; if (allCache) renderList(allCache); }
    });
    // "/" jumps to the search box while this section is open.
    document.addEventListener("keydown", e => {
      if (e.key !== "/" || e.ctrlKey || e.metaKey || e.altKey) return;
      const t = e.target;
      if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
      if (!listEl.closest(".panel").classList.contains("active") || listEl.hidden) return;
      e.preventDefault();
      searchEl.focus();
    });
  }

  function matchesQuery(it) {
    if (!query) return true;
    const hay = [it.title, it.label, it.summary, it.source, it.date, ...(it.topics || [])].filter(Boolean).join(" ").toLowerCase()
      .replace(/<[^>]*>/g, " ");
    return query.split(/\s+/).every(w => hay.includes(w));
  }

  // Tiles / Timeline / Graph switch for this section (see createViewSwitch).
  const graphEl = document.getElementById(`${kind}-graph`);
  let lastRender = null;
  const viewSwitch = createViewSwitch(kind, listEl.closest(".panel"), () => { if (allCache) renderList(allCache); });

  function renderGraph(items, allItems, empty) {
    if (!graphEl || viewSwitch.get() !== "graph" || !window.NotesGraph) return;
    NotesGraph.render(graphEl, items, allItems, id => { location.hash = `#${kind}/${id}`; }, empty);
  }

  const branchOf = it => (it.topics || [])[0];

  // Most common first; ties keep the order they first appear in.
  function tally(values) {
    const counts = new Map();
    values.forEach(v => counts.set(v, (counts.get(v) || 0) + 1));
    return [...counts.entries()].sort((a, b) => b[1] - a[1]);
  }

  function chip(value, label, n, on, level, small) {
    return `<button type="button" class="topic-chip${small ? " sub" : ""}${on ? " active" : ""}" data-${level}="${escapeHtml(value)}" aria-pressed="${on}">${escapeHtml(label)}<span class="topic-chip-count">${n}</span></button>`;
  }

  function renderChips(items) {
    if (!chipsEl) return;
    const branches = tally(items.map(branchOf).filter(Boolean));
    if (!branches.length) { chipsEl.hidden = true; return; }
    // With a single branch the branch row adds nothing: go straight to its
    // sub-topics, shown as the main row.
    const single = branches.length === 1;
    if (single) activeBranch = branches[0][0];
    let html = single ? "" : `<div class="topic-row">${chip("all", "All", items.length, activeBranch === "all", "branch")}${branches.map(([b, n]) => chip(b, b, n, b === activeBranch, "branch")).join("")}</div>`;
    if (activeBranch !== "all") {
      const inBranch = items.filter(it => branchOf(it) === activeBranch);
      const subs = tally(inBranch.flatMap(it => (it.topics || []).slice(1)));
      if (subs.length) {
        html += `<div class="topic-row${single ? "" : " sub"}">${chip("all", single ? "All" : `All ${activeBranch}`, inBranch.length, activeSub === "all", "sub", !single)}${subs.map(([t, n]) => chip(t, t, n, t === activeSub, "sub", !single)).join("")}</div>`;
      }
    }
    if (!html) { chipsEl.hidden = true; return; }
    chipsEl.innerHTML = html;
    chipsEl.hidden = false;
    chipsEl.querySelectorAll("[data-branch]").forEach(btn => btn.addEventListener("click", () => {
      activeBranch = btn.dataset.branch;
      activeSub = "all";
      renderList(items);
    }));
    chipsEl.querySelectorAll("[data-sub]").forEach(btn => btn.addEventListener("click", () => {
      activeSub = btn.dataset.sub;
      renderList(items);
    }));
  }

  function renderList(allItems) {
    allCache = allItems;
    if (activeBranch !== "all" && !allItems.some(it => branchOf(it) === activeBranch)) { activeBranch = "all"; activeSub = "all"; }
    renderChips(allItems);
    let items = allItems;
    if (activeBranch !== "all") items = items.filter(it => branchOf(it) === activeBranch);
    if (activeSub !== "all") items = items.filter(it => (it.topics || []).slice(1).includes(activeSub));
    items = items.filter(matchesQuery);
    if (countEl) countEl.textContent = items.length === allItems.length
      ? countLabel(allItems.length, kind)
      : `${items.length} of ${allItems.length}`;

    // With nothing in the section at all, show its own message and hide the
    // search box and view switch (there is nothing to search or arrange).
    if (searchEl) searchEl.closest(".search").hidden = !allItems.length;
    viewSwitch.setHidden(!allItems.length);
    const empty = !allItems.length
      ? (listEl.dataset.empty || `No ${kind} here yet.`)
      : query ? `Nothing matches “${escapeHtml(searchEl.value.trim())}”.` : `No ${kind} here yet.`;
    // Tiles by default; in graph view the list underneath is hidden.
    const draw = customDraw || (viewSwitch.get() === "tiles" ? Timeline.renderCards : Timeline.render);
    draw(listEl, items, id => { location.hash = `#${kind}/${id}`; }, empty);

    lastRender = [items, allItems, empty];
    renderGraph(items, allItems, empty);
  }

  async function showItem(id) {
    const items = await loadIndex();
    const item = items.find(x => x.id === id);
    if (!item) {
      listEl.hidden = false;
      detailEl.hidden = true;
      return;
    }

    titleEl.textContent = item.title;
    if (metaEl) {
      const bits = [];
      if (item.source) bits.push(`Source: ${item.source}`);
      if (item.topics && item.topics.length) bits.push(`Topic: ${item.topics.join(", ")}`);
      if (item.pages) bits.push(`${item.pages} ${item.pages === 1 ? "page" : "pages"}`);
      metaEl.textContent = bits.join(" · ");
    }

    let extraEl = detailEl.querySelector(".item-extra");
    if (!extraEl) {
      extraEl = document.createElement("div");
      extraEl.className = "item-extra";
      downloadsEl.before(extraEl);
    }
    extraEl.innerHTML = (item.image ? `<figure class="project-figure"><img src="${escapeHtml(item.image.src)}" alt="${escapeHtml(item.image.alt || "")}"></figure>` : "") + (item.body || "");
    extraEl.hidden = !extraEl.innerHTML;

    downloadsEl.innerHTML = "";
    (item.links || []).forEach(l => {
      downloadsEl.innerHTML += `<a href="${escapeHtml(l.href)}"${l.external ? ' target="_blank" rel="noopener"' : ""}>${escapeHtml(l.label)}</a>`;
    });
    if (item.pdf) {
      downloadsEl.innerHTML += `<a href="${item.pdf}" download data-download-type="pdf">Download PDF <span class="download-count" data-count-type="pdf"></span></a>`;
    }
    if (item.zip) {
      downloadsEl.innerHTML += `<a href="${item.zip}" download data-download-type="zip">Download LaTeX source (.zip) <span class="download-count" data-count-type="zip"></span></a>`;
    }
    downloadsEl.querySelectorAll("a[data-download-type]").forEach(link => {
      link.addEventListener("click", () => trackDownload(kind, id, link.dataset.downloadType));
    });
    fetchJSON(`/api/${kind}/${id}/downloads`)
      .then(counts => {
        downloadsEl.querySelectorAll("[data-count-type]").forEach(el => {
          el.textContent = `(${counts[el.dataset.countType] || 0})`;
        });
      })
      .catch(() => {});

    listEl.hidden = true;
    detailEl.hidden = false;

    pdfViewerEl.hidden = !item.pdf;
    if (item.pdf) pdfControls.load(item.pdf);
    else pdfControls.reset();
    renderComments(kind, id, commentsEl);
  }

  async function enterList() {
    renderList(await loadIndex());
    listEl.hidden = false;
    detailEl.hidden = true;
    pdfControls.reset();
    commentsEl.innerHTML = "";
  }

  backBtn.addEventListener("click", () => { location.hash = `#${kind}`; });

  async function has(id) {
    return (await loadIndex()).some(x => x.id === id);
  }

  return { showItem, enterList, has, items: loadIndex };
}

const notesLibrary = createPdfLibrary({
  kind: "notes",
  contentUrl: "content/notes.json",
  listEl: notesListEl,
  detailEl: notesDetailEl,
  titleEl: noteTitleEl,
  downloadsEl: noteDownloadsEl,
  pdfViewerEl: pdfViewerEl,
  commentsEl: commentsEl,
  backBtn: backToNotesBtn,
});

const articlesLibrary = createPdfLibrary({
  kind: "articles",
  contentUrl: "content/articles.json",
  listEl: articlesListEl,
  detailEl: articleDetailEl,
  titleEl: articleTitleEl,
  downloadsEl: articleDownloadsEl,
  pdfViewerEl: articlePdfViewerEl,
  commentsEl: articleCommentsEl,
  backBtn: backToArticlesBtn,
});

// Handwritten maths, scanned the day it was done (with the day-by-day tracker).
const penLibrary = createPdfLibrary({
  kind: "pen",
  contentUrl: "content/pen.json",
  listEl: penListEl,
  detailEl: penDetailEl,
  titleEl: penTitleEl,
  metaEl: penMetaEl,
  downloadsEl: penDownloadsEl,
  pdfViewerEl: penPdfViewerEl,
  commentsEl: penCommentsEl,
  backBtn: backToPenBtn,
  draw: (el, items, onOpen, empty) => PenPapers.render(el, items, onOpen, empty),
});

// Everything outside machine learning (maths notes, older write-ups).
const miscLibrary = createPdfLibrary({
  kind: "misc",
  contentUrl: "content/misc.json",
  listEl: miscListEl,
  detailEl: miscDetailEl,
  titleEl: miscTitleEl,
  downloadsEl: miscDownloadsEl,
  pdfViewerEl: miscPdfViewerEl,
  commentsEl: miscCommentsEl,
  backBtn: backToMiscBtn,
});

let projectsIndex = null;

async function loadProjectsIndex() {
  if (projectsIndex) return projectsIndex;
  const res = await fetch("content/projects.json", { cache: "no-cache" });
  projectsIndex = await res.json();
  return projectsIndex;
}

const projectsGraphEl = document.getElementById("projects-graph");
let projectsCache = null;
const projectsView = createViewSwitch("projects", projectsListEl.closest(".panel"), () => { if (projectsCache) renderProjectsList(projectsCache); });

function renderProjectsList(projects) {
  projectsCache = projects;
  const countEl = document.getElementById("projects-count");
  if (countEl) countEl.textContent = countLabel(projects.length, "projects");
  const open = id => { location.hash = `#projects/${id}`; };
  const draw = projectsView.get() === "tiles" ? Timeline.renderCards : Timeline.render;
  draw(projectsListEl, projects, open);
  if (projectsView.get() === "graph" && window.NotesGraph) NotesGraph.render(projectsGraphEl, projects, projects, open);
}

function renderProjectBlock(block) {
  if (block.type === "chapter") {
    const el = document.createElement("div");
    el.className = "project-chapter";
    el.id = block.id;
    el.innerHTML = `<span class="project-chapter-number">${block.number}</span><h2 class="project-chapter-title">${block.title}</h2>`;
    return el;
  }

  if (block.type === "tldr") {
    const el = document.createElement("div");
    el.className = "project-tldr";
    el.innerHTML = `<p class="project-tldr-label">At a glance</p><ul>${block.items.map(i => `<li>${i}</li>`).join("")}</ul>`;
    return el;
  }

  if (block.type === "stat") {
    const el = document.createElement("div");
    el.className = "project-stat";
    el.innerHTML = `<p class="project-stat-value">${block.value}</p><p class="project-stat-label">${block.label}</p>`;
    return el;
  }

  if (block.type === "text") {
    const el = document.createElement("div");
    el.className = "project-text";
    el.innerHTML = block.html;
    return el;
  }

  if (block.type === "image") {
    const figure = document.createElement("figure");
    figure.className = "project-figure";
    const img = document.createElement("img");
    img.src = block.src;
    img.alt = block.caption || "";
    figure.appendChild(img);
    if (block.caption) {
      const cap = document.createElement("figcaption");
      cap.innerHTML = block.caption;
      figure.appendChild(cap);
    }
    return figure;
  }

  if (block.type === "iframe") {
    const wrap = document.createElement("div");
    wrap.className = "project-iframe-wrap";
    const frame = document.createElement("iframe");
    frame.className = "project-iframe";
    // Bump IFRAME_ASSET_VERSION whenever a widget under docs/projects/*
    // changes, so GitHub Pages' 10-minute cache doesn't serve a stale one.
    frame.src = `${block.src}?v=${IFRAME_ASSET_VERSION}`;
    frame.style.height = `${block.height || 600}px`;
    frame.loading = "lazy";
    frame.scrolling = "no";
    // Same-origin widget pages: keep the frame exactly as tall as its content
    // (growing and shrinking) so it never needs an internal scrollbar -- the
    // surrounding page scrolls instead. A widget that is a fixed-viewport app
    // sets "fixedHeightFrom": N in projects.json: it keeps its fixed height
    // when the frame is at least N px wide, and is content-sized below that
    // (where its layout stacks vertically).
    frame.addEventListener("load", () => {
      try {
        const doc = frame.contentDocument;
        doc.documentElement.style.overflow = "hidden";
        applyWidgetTheme(frame);
        const fit = () => {
          const fixed = block.fixedHeightFrom && frame.clientWidth >= block.fixedHeightFrom;
          const h = fixed ? (block.height || 600) : contentHeight(doc);
          if (h && frame.offsetHeight !== h) frame.style.height = `${h}px`;
        };
        fit();
        const ro = new ResizeObserver(fit);
        ro.observe(doc.body);
        ro.observe(frame);
      } catch { /* cross-origin fallback: keep the fixed height */ }
    });
    wrap.appendChild(frame);
    if (block.caption) {
      const cap = document.createElement("p");
      cap.className = "project-iframe-caption";
      cap.innerHTML = block.caption;
      wrap.appendChild(cap);
    }
    return wrap;
  }

  if (block.type === "fullscreen") {
    const card = document.createElement("div");
    card.className = "project-launch";
    const title = document.createElement("h2");
    title.textContent = block.title || "Interactive course";
    const text = document.createElement("p");
    text.innerHTML = block.caption || "";
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "project-launch-btn";
    btn.textContent = block.button || "Launch full screen";
    btn.addEventListener("click", () => openImmersive(block));
    card.append(title, text, btn);
    return card;
  }

  if (block.type === "table") {
    const wrap = document.createElement("div");
    wrap.className = "project-table-wrap";
    const table = document.createElement("table");
    const thead = document.createElement("tr");
    block.headers.forEach(h => {
      const th = document.createElement("th");
      th.innerHTML = h;
      thead.appendChild(th);
    });
    table.appendChild(thead);
    block.rows.forEach(row => {
      const tr = document.createElement("tr");
      row.forEach(cell => {
        const td = document.createElement("td");
        td.innerHTML = cell;
        tr.appendChild(td);
      });
      table.appendChild(tr);
    });
    wrap.appendChild(table);
    if (block.note) {
      const note = document.createElement("p");
      note.className = "project-table-note";
      note.textContent = block.note;
      wrap.appendChild(note);
    }
    return wrap;
  }

  if (block.type === "downloads") {
    const wrap = document.createElement("div");
    wrap.className = "note-downloads";
    block.items.forEach((item, i) => {
      const a = document.createElement("a");
      a.href = item.href;
      a.download = "";
      a.dataset.downloadType = item.type || `file${i}`;
      a.innerHTML = `${item.label} <span class="download-count" data-count-type="${item.type || `file${i}`}"></span>`;
      wrap.appendChild(a);
    });
    return wrap;
  }

  if (block.type === "video") return Videos.player(block.id, block.title);

  if (block.type === "pdf-inline") {
    const mount = document.createElement("div");
    mount.className = "pdf-viewer";
    initInlinePdfViewer(mount).load(block.src);
    return mount;
  }

  if (block.type === "collapsible-pdf") {
    const wrap = document.createElement("div");
    wrap.className = "project-collapsible";

    const toggle = document.createElement("button");
    toggle.type = "button";
    toggle.className = "project-collapsible-toggle";
    toggle.textContent = `[ ${block.label} ]`;
    toggle.addEventListener("click", () => openPdfModal(block.label, block.src));

    wrap.appendChild(toggle);
    return wrap;
  }

  return document.createElement("div");
}

let activeChapterEls = [];

function teardownScrollSpy() {
  activeChapterEls = [];
}

function updateActiveChapter() {
  if (!activeChapterEls.length) return;
  const threshold = headerHeight() + 30;
  let current = activeChapterEls[0];
  for (const entry of activeChapterEls) {
    if (entry.el.getBoundingClientRect().top - threshold <= 0) {
      current = entry;
    } else {
      break;
    }
  }
  projectNavEl.querySelectorAll("button").forEach(btn => {
    btn.classList.toggle("active", btn.dataset.chapter === current.id);
  });
}

function setupProjectNav(blocks) {
  const chapters = blocks.filter(b => b.type === "chapter");
  if (!chapters.length) {
    projectNavEl.hidden = true;
    projectNavEl.innerHTML = "";
    teardownScrollSpy();
    return;
  }

  projectNavEl.hidden = false;
  projectNavEl.innerHTML = chapters.map(c => `<button type="button" data-chapter="${c.id}">${c.number} ${c.title}</button>`).join("");

  projectNavEl.querySelectorAll("button").forEach(btn => {
    btn.addEventListener("click", () => {
      const target = document.getElementById(btn.dataset.chapter);
      if (target) target.scrollIntoView({ block: "start" });
      updateReadingProgress();
    });
  });

  activeChapterEls = chapters
    .map(c => ({ id: c.id, el: document.getElementById(c.id) }))
    .filter(entry => entry.el);
  updateActiveChapter();
}

function updateReadingProgress() {
  if (!document.body.classList.contains("project-reading")) return;
  const scrollable = document.documentElement.scrollHeight - window.innerHeight;
  const pct = scrollable > 0 ? Math.min(100, (window.scrollY / scrollable) * 100) : 0;
  readingProgressBarEl.style.width = `${pct}%`;
  updateActiveChapter();
}

window.addEventListener("scroll", updateReadingProgress, { passive: true });

// A project can hold several views of itself (a write-up, a video, a PDF).
// In its blocks, a { "type": "tab", "id", "label" } marker starts a view; the
// blocks before the first marker are the header, shown above every view.
function splitProjectTabs(project) {
  const header = [];
  const tabs = [];
  project.blocks.forEach(block => {
    if (block.type === "tab") tabs.push({ id: block.id, label: block.label, blocks: [] });
    else (tabs.length ? tabs[tabs.length - 1].blocks : header).push(block);
  });
  return { header, tabs };
}

function renderProjectTabs(projectId, tabs, active) {
  const bar = document.createElement("div");
  bar.className = "project-tabs";
  bar.setAttribute("role", "tablist");
  tabs.forEach(tab => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "project-tab";
    btn.setAttribute("role", "tab");
    btn.setAttribute("aria-selected", tab === active ? "true" : "false");
    btn.textContent = tab.label;
    btn.addEventListener("click", () => { location.hash = `#projects/${projectId}/${tab.id}`; });
    bar.appendChild(btn);
  });
  return bar;
}

let immersiveEl = null;
let immersiveBlock = null;

function closeImmersive() {
  if (!immersiveEl) return;
  immersiveEl.remove();
  immersiveEl = null;
  immersiveBlock = null;
  document.body.classList.remove("immersive-open");
}

function exitImmersive() {
  const block = immersiveBlock;
  closeImmersive();
  location.hash = block && block.exit ? `#projects/${block.exit}` : "#projects";
}

function openImmersive(block) {
  if (immersiveEl) return;
  immersiveBlock = block;
  const shell = document.createElement("div");
  shell.className = "immersive";
  const frame = document.createElement("iframe");
  frame.className = "project-iframe immersive-frame";
  frame.src = `${block.src}?v=${IFRAME_ASSET_VERSION}`;
  frame.title = block.title || "Interactive course";
  frame.addEventListener("load", () => {
    applyWidgetTheme(frame);
    try { frame.contentDocument.addEventListener("keydown", e => { if (e.key === "Escape") exitImmersive(); }); } catch { /* cross-origin */ }
    try { frame.contentWindow.focus(); } catch { /* ignore */ }
  });
  shell.appendChild(frame);
  document.body.appendChild(shell);
  document.body.classList.add("immersive-open");
  immersiveEl = shell;
}

window.exitImmersive = exitImmersive;
document.addEventListener("keydown", e => { if (e.key === "Escape" && immersiveEl) exitImmersive(); });

async function showProject(projectId, tabId) {
  const projects = await loadProjectsIndex();
  const project = projects.find(p => p.id === projectId);
  if (!project) {
    projectsListEl.hidden = false;
    projectDetailEl.hidden = true;
    return;
  }

  project.blocks.forEach(b => {
    if (b.type === "fullscreen" && !String(b.exit || "").startsWith(`${project.id}`)) b.exit = b.exit ? `${project.id}/${b.exit}` : project.id;
  });

  const { header, tabs } = splitProjectTabs(project);
  const active = tabs.length ? (tabs.find(t => t.id === tabId) || tabs[0]) : null;
  const shown = active ? [...header, ...active.blocks] : header;

  projectContentEl.innerHTML = "";
  header.forEach(block => projectContentEl.appendChild(renderProjectBlock(block)));
  if (tabs.length > 1) projectContentEl.appendChild(renderProjectTabs(project.id, tabs, active));
  if (active) active.blocks.forEach(block => projectContentEl.appendChild(renderProjectBlock(block)));

  projectContentEl.querySelectorAll(".note-downloads a[data-download-type]").forEach(link => {
    link.addEventListener("click", () => trackDownload("projects", project.id, link.dataset.downloadType));
  });
  fetchJSON(`/api/projects/${project.id}/downloads`)
    .then(counts => {
      projectContentEl.querySelectorAll("[data-count-type]").forEach(el => {
        const count = counts[el.dataset.countType] || 0;
        el.textContent = `(${count})`;
      });
    })
    .catch(() => {});

  readingProgressBarEl.style.width = "0%";
  readingProgressEl.hidden = false;

  projectsListEl.hidden = true;
  projectDetailEl.hidden = false;

  setupProjectNav(shown);
  renderComments("projects", project.id, projectCommentsEl);

  const launch = (active ? active.blocks : header).find(b => b.type === "fullscreen");
  if (launch) openImmersive(launch);
}

async function enterProjectsList() {
  const projects = await loadProjectsIndex();
  renderProjectsList(projects);
  projectsListEl.hidden = false;
  projectDetailEl.hidden = true;
  projectContentEl.innerHTML = "";
  projectCommentsEl.innerHTML = "";
  teardownScrollSpy();
  readingProgressEl.hidden = true;
}

backToProjectsBtn.addEventListener("click", () => {
  location.hash = "#projects";
});

function setActiveNav(section) {
  navLinks.forEach(link => {
    link.classList.toggle("active", link.dataset.section === section);
  });
}

function showPanel(section) {
  SECTIONS.forEach(id => panels[id].classList.toggle("active", id === section));
  setActiveNav(section);
}

let videosCache = null;
async function loadVideos() {
  if (!videosCache) videosCache = await fetchJSON("content/videos.json");
  return videosCache;
}

async function enterVideosList() {
  const items = await loadVideos();
  const countEl = document.getElementById("videos-count");
  if (countEl) countEl.textContent = countLabel(items.length, "videos");
  Videos.render(videosListEl, items, id => { location.hash = `#videos/${id}`; }, videosListEl.dataset.empty);
  videosListEl.hidden = false;
  videosDetailEl.hidden = true;
  videosPlayerEl.innerHTML = "";
  videosCommentsEl.innerHTML = "";
}

async function showVideo(id) {
  const item = (await loadVideos()).find(x => x.id === id);
  if (!item) return enterVideosList();
  videosTitleEl.textContent = item.title;
  videosPlayerEl.innerHTML = "";
  videosPlayerEl.appendChild(Videos.player(item.youtube, item.title));
  videosListEl.hidden = true;
  videosDetailEl.hidden = false;
  renderComments("videos", id, videosCommentsEl);
}

backToVideosBtn.addEventListener("click", () => { location.hash = "#videos"; });

async function route() {
  const hash = location.hash.replace(/^#/, "");
  const [section, sub, tab] = hash.split("/");
  const validSection = SECTIONS.includes(section) ? section : DEFAULT_SECTION;

  closeImmersive();

  // Old links to maths notes and Cancelling Sequences (now under Misc).
  if (sub && (validSection === "notes" || validSection === "projects") && await miscLibrary.has(sub)) {
    location.replace(`#misc/${sub}`);
    return;
  }

  if (validSection === "projects" && sub === "thesis-document") {
    location.replace("#projects/fl-secagg-dp-thesis/thesis");
    return;
  }

  showPanel(validSection);
  document.body.classList.toggle("note-reading", ["notes", "articles", "misc", "pen", "videos"].includes(validSection) && !!sub);
  document.body.classList.toggle("project-reading", validSection === "projects" && !!sub);

  if (validSection === "notes") {
    if (sub) {
      await notesLibrary.showItem(sub);
    } else {
      await notesLibrary.enterList();
    }
  }

  if (validSection === "articles") {
    if (sub) {
      await articlesLibrary.showItem(sub);
    } else {
      await articlesLibrary.enterList();
    }
  }

  if (validSection === "pen") {
    if (sub) {
      await penLibrary.showItem(sub);
    } else {
      await penLibrary.enterList();
    }
    penTrackerEl.hidden = !!sub;
    if (!sub && window.PenTracker) PenTracker.render(penTrackerEl, await penLibrary.items(), id => { location.hash = `#pen/${id}`; });
  }

  if (validSection === "videos") {
    if (sub) await showVideo(sub);
    else await enterVideosList();
  }

  if (validSection === "misc") {
    if (sub) {
      await miscLibrary.showItem(sub);
    } else {
      await miscLibrary.enterList();
    }
  }

  if (validSection === "projects") {
    if (sub) {
      await showProject(sub, tab);
    } else {
      await enterProjectsList();
    }
  }

  window.scrollTo(0, 0);
}

navLinks.forEach(link => {
  link.addEventListener("click", () => {
    location.hash = `#${link.dataset.section}`;
  });
});

window.addEventListener("hashchange", route);
route();
