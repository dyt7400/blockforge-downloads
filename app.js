const CATEGORIES = [
  { slug: "add-ons", name: "Add-ons", description: "New possibilities for your world.", image: "./assets/dragons.webp" },
  { slug: "mods", name: "Mods", description: "Change the rules. Play your way.", image: "./assets/adventure.webp" },
  { slug: "texture-packs", name: "Texture Packs", description: "A fresh look for every block.", image: "./assets/textures.webp" },
  { slug: "resource-packs", name: "Resource Packs", description: "Little details. A whole new feel.", image: "./assets/world.webp" },
  { slug: "shaders", name: "Shaders", description: "Lighting, sky and atmosphere upgrades.", image: "./assets/textures.webp" },
  { slug: "maps", name: "Maps", description: "Your next adventure starts here.", image: "./assets/castle.webp" },
  { slug: "skins", name: "Skins", description: "Stand out in every world.", image: "./assets/adventure.webp" },
];

const SAVED_KEY = "blockforge_saved_mods_v1";
const app = document.getElementById("app");
const toastEl = document.getElementById("toast");

let catalog = [];
let loaded = false;
let loadError = "";
let toastTimer = null;

function esc(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function catName(slug) {
  return CATEGORIES.find((c) => c.slug === slug)?.name ?? "Content";
}

function validUrl(url) {
  if (!url) return false;
  if (url.startsWith("./") || url.startsWith("/")) return true;
  try {
    return ["https:", "http:"].includes(new URL(url).protocol);
  } catch {
    return false;
  }
}

function getSaved() {
  try {
    const raw = JSON.parse(localStorage.getItem(SAVED_KEY) || "[]");
    return new Set(Array.isArray(raw) ? raw : []);
  } catch {
    return new Set();
  }
}

function toggleSaved(slug) {
  const saved = getSaved();
  if (saved.has(slug)) {
    saved.delete(slug);
    showToast("Removed from Saved Mods");
  } else {
    saved.add(slug);
    showToast("Saved for later");
  }
  localStorage.setItem(SAVED_KEY, JSON.stringify([...saved]));
  return saved.has(slug);
}

function showToast(msg) {
  toastEl.textContent = msg;
  toastEl.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove("show"), 2200);
}

function modUrl(slug) {
  return `${location.origin}${location.pathname}#/mod/${encodeURIComponent(slug)}`;
}

async function shareMod(addon) {
  const url = modUrl(addon.slug);
  if (navigator.share) {
    try {
      await navigator.share({ title: addon.name, url });
      return;
    } catch (e) {
      if (e && e.name === "AbortError") return;
    }
  }
  if (navigator.clipboard) {
    await navigator.clipboard.writeText(url);
    showToast("Share link copied!");
  } else {
    showToast("Copy the link from the address bar");
  }
}

function filenameFor(addon) {
  if (addon.fileName) return addon.fileName;
  if (addon.downloadUrl) {
    try {
      const last = decodeURIComponent(new URL(addon.downloadUrl, location.href).pathname.split("/").pop() || "");
      if (/\.(mcpack|mcaddon|mcworld|zip)$/i.test(last)) return last;
    } catch {}
  }
  const clean = (addon.name || "blockforge-pack").replace(/[\\/:*?"<>|]+/g, "").trim();
  const ext = addon.fileType || ".mcpack";
  return clean.toLowerCase().endsWith(ext.toLowerCase()) ? clean : `${clean}${ext}`;
}

function cardHtml(addon) {
  const saved = getSaved().has(addon.slug);
  const canDl = validUrl(addon.downloadUrl);
  const dlName = filenameFor(addon);
  return `
    <article class="content-card">
      <a href="#/mod/${encodeURIComponent(addon.slug)}" class="card-image-link" aria-label="View ${esc(addon.name)}">
        <img src="${esc(addon.coverImage || "./assets/dragons.webp")}" alt="${esc(addon.name)}" loading="lazy" />
        <span class="category-badge badge-${esc(addon.category)}">${esc(catName(addon.category))}</span>
        ${addon.featured ? `<span class="featured-badge">FEATURED</span>` : ""}
      </a>
      <div class="card-content">
        <div class="card-title-row">
          <h3><a href="#/mod/${encodeURIComponent(addon.slug)}">${esc(addon.name)}</a></h3>
        </div>
        <p>${esc(addon.description || "")}</p>
        <div class="card-meta">
          ${addon.minecraftVersion ? `<span>MC ${esc(addon.minecraftVersion)}+</span>` : ""}
          <span>${esc(addon.fileType || ".mcpack")}</span>
          <span>${esc(addon.fileSize || "")}</span>
        </div>
        <div class="card-bottom">
          <button type="button" class="btn btn-icon ${saved ? "icon-btn-active" : ""}" data-save="${esc(addon.slug)}" aria-label="${saved ? "Remove from saved" : "Save mod"}" title="${saved ? "Saved" : "Save"}">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="${saved ? "currentColor" : "none"}" stroke="currentColor" stroke-width="2"><path d="M19 21l-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/></svg>
          </button>
          <button type="button" class="btn btn-icon" data-share="${esc(addon.slug)}" aria-label="Share ${esc(addon.name)}" title="Share link">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.6 13.5 6.8 4"/><path d="m15.4 6.5-6.8 4"/></svg>
          </button>
          <span class="spacer"></span>
          <a href="#/mod/${encodeURIComponent(addon.slug)}" class="btn btn-sm">Details</a>
          ${canDl ? `<a href="${esc(addon.downloadUrl)}" download="${esc(dlName)}" class="btn btn-primary btn-icon" title="Download ${esc(dlName)}" aria-label="Download ${esc(addon.name)}">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10 5 5 5-5"/><path d="M12 15V3"/></svg>
          </a>` : ""}
        </div>
      </div>
    </article>`;
}

function publishedItems() {
  return catalog.filter((a) => a.published !== false);
}

function setActiveNav(key) {
  document.querySelectorAll("[data-nav]").forEach((el) => {
    el.classList.toggle("active", el.getAttribute("data-nav") === key);
  });
}

function filterAndSort(items, state) {
  const q = (state.q || "").trim().toLowerCase();
  let list = items.filter((a) => {
    if (state.cat && state.cat !== "all" && a.category !== state.cat) return false;
    if (state.ver && state.ver !== "all" && !(a.minecraftVersion || "").startsWith(state.ver)) return false;
    if (!q) return true;
    const hay = [a.name, a.description, a.creator, a.category, ...(a.tags || [])].join(" ").toLowerCase();
    return hay.includes(q);
  });
  if (state.sort === "name") {
    list = [...list].sort((a, b) => (a.name || "").localeCompare(b.name || ""));
  } else if (state.sort === "featured") {
    list = [...list].sort((a, b) => Number(Boolean(b.featured)) - Number(Boolean(a.featured)));
  } else {
    list = [...list].sort((a, b) => (b.uploadedAt || "").localeCompare(a.uploadedAt || ""));
  }
  return list;
}

function renderCatalogSection(items, initialState, heading, subtitle) {
  const state = { q: "", cat: "all", ver: "all", sort: "newest", ...initialState };
  const versions = [...new Set(items.map((a) => (a.minecraftVersion || "").split(".").slice(0, 2).join(".")).filter(Boolean))].sort().reverse();
  const filtered = filterAndSort(items, state);
  return `
    <section class="section" id="catalog">
      <div class="container">
        <div class="section-header">
          <div>
            <div class="section-title"><h2>${esc(heading)}</h2></div>
            ${subtitle ? `<p class="section-subtitle">${esc(subtitle)}</p>` : ""}
          </div>
        </div>
        <div class="filter-bar">
          <input type="search" id="f-q" class="search-field" placeholder="Search mods, add-ons, creators..." value="${esc(state.q)}" aria-label="Search packs" />
          <select id="f-cat" aria-label="Filter by category">
            <option value="all" ${state.cat === "all" ? "selected" : ""}>All Categories</option>
            ${CATEGORIES.map((c) => `<option value="${esc(c.slug)}" ${state.cat === c.slug ? "selected" : ""}>${esc(c.name)}</option>`).join("")}
          </select>
          <select id="f-ver" aria-label="Filter by version">
            <option value="all" ${state.ver === "all" ? "selected" : ""}>All Versions</option>
            ${versions.map((v) => `<option value="${esc(v)}" ${state.ver === v ? "selected" : ""}>MC ${esc(v)}+</option>`).join("")}
          </select>
          <select id="f-sort" aria-label="Sort packs">
            <option value="newest" ${state.sort === "newest" ? "selected" : ""}>Newest</option>
            <option value="featured" ${state.sort === "featured" ? "selected" : ""}>Featured</option>
            <option value="name" ${state.sort === "name" ? "selected" : ""}>Name (A–Z)</option>
          </select>
          <span class="filter-count" id="f-count">${filtered.length} pack${filtered.length === 1 ? "" : "s"}</span>
        </div>
        <div id="catalog-grid">
          ${filtered.length
            ? `<div class="content-grid">${filtered.map(cardHtml).join("")}</div>`
            : `<div class="empty-state"><h3>No matching packs found</h3><p>Try a different search word or clear your filters.</p></div>`}
        </div>
      </div>
    </section>`;
}

function bindCatalogFilters(items, initialState) {
  const qEl = document.getElementById("f-q");
  const catEl = document.getElementById("f-cat");
  const verEl = document.getElementById("f-ver");
  const sortEl = document.getElementById("f-sort");
  const countEl = document.getElementById("f-count");
  const gridEl = document.getElementById("catalog-grid");
  if (!qEl || !gridEl) return;

  const rerender = () => {
    const filtered = filterAndSort(items, {
      q: qEl.value,
      cat: catEl.value,
      ver: verEl.value,
      sort: sortEl.value,
    });
    countEl.textContent = `${filtered.length} pack${filtered.length === 1 ? "" : "s"}`;
    gridEl.innerHTML = filtered.length
      ? `<div class="content-grid">${filtered.map(cardHtml).join("")}</div>`
      : `<div class="empty-state"><h3>No matching packs found</h3><p>Try a different search word or clear your filters.</p></div>`;
    bindCardActions();
  };

  [qEl, catEl, verEl, sortEl].forEach((el) => {
    el.addEventListener(el.tagName === "INPUT" ? "input" : "change", rerender);
  });
  if (initialState.cat && initialState.cat !== "all") catEl.value = initialState.cat;
}

function renderCategoriesSection() {
  return `
    <section class="section">
      <div class="container">
        <div class="section-header">
          <div>
            <div class="section-title"><h2>Browse by Category</h2></div>
            <p class="section-subtitle">Pick a category to explore curated Minecraft Bedrock packs.</p>
          </div>
        </div>
        <div class="category-grid">
          ${CATEGORIES.slice(0, 6).map((c) => `
            <a href="#/category/${esc(c.slug)}" class="category-card">
              <img src="${esc(c.image)}" alt="${esc(c.name)}" loading="lazy" />
              <h3>${esc(c.name)}</h3>
              <p>${esc(c.description)}</p>
            </a>`).join("")}
        </div>
      </div>
    </section>`;
}

function renderHome() {
  setActiveNav("home");
  const items = publishedItems();
  app.innerHTML = `
    <section class="hero">
      <img src="./assets/blockforge-world.jpg" alt="Minecraft Bedrock landscape" class="hero-image" />
      <div class="container hero-inner">
        <div class="hero-eyebrow">MINECRAFT BEDROCK HUB</div>
        <h1>Build bigger worlds with clean, fast downloads.</h1>
        <p class="hero-subtitle">Add-ons, texture packs, shaders, and resource packs ready for Minecraft Bedrock Edition — always downloaded with their real pack filenames.</p>
        <form class="hero-search" id="hero-search-form">
          <input type="search" id="hero-q" placeholder="Search add-ons, textures, shaders..." aria-label="Search mods" />
          <button type="submit" class="btn btn-primary">Search</button>
        </form>
        <div class="hero-tags">
          <a href="#/category/add-ons" class="hero-tag">Add-ons</a>
          <a href="#/category/texture-packs" class="hero-tag">Texture Packs</a>
          <a href="#/category/resource-packs" class="hero-tag">Resource Packs</a>
          <a href="#/category/shaders" class="hero-tag">Shaders</a>
          <a href="#/saved" class="hero-tag">Saved Mods</a>
        </div>
      </div>
    </section>
    ${renderCatalogSection(items, {}, "All Published Packs", `${items.length} Bedrock packs available — tap any card for details and install steps.`)}
    ${renderCategoriesSection()}`;

  document.getElementById("hero-search-form")?.addEventListener("submit", (e) => {
    e.preventDefault();
    const q = document.getElementById("hero-q").value.trim();
    location.hash = `#/browse${q ? `?q=${encodeURIComponent(q)}` : ""}`;
  });
  bindCatalogFilters(items, {});
  bindCardActions();
}

function renderBrowse(params, forcedCat = "all") {
  setActiveNav(forcedCat !== "all" ? forcedCat : "browse");
  const items = publishedItems();
  const q = params.get("q") || "";
  const title = forcedCat !== "all" ? catName(forcedCat) : "Browse All Packs";
  const sub = forcedCat !== "all" ? (CATEGORIES.find((c) => c.slug === forcedCat)?.description ?? "") : "Search, filter by version, and download straight to Minecraft.";
  app.innerHTML = renderCatalogSection(items, { q, cat: forcedCat }, title, sub);
  bindCatalogFilters(items, { q, cat: forcedCat });
  bindCardActions();
}

function renderSaved() {
  setActiveNav("saved");
  const savedSet = getSaved();
  const items = publishedItems().filter((a) => savedSet.has(a.slug));
  app.innerHTML = `
    <section class="section">
      <div class="container">
        <div class="section-header">
          <div>
            <div class="section-title"><h2>Saved Mods</h2></div>
            <p class="section-subtitle">Bookmarked on this device — no sign-in required.</p>
          </div>
        </div>
        ${items.length
          ? `<div class="content-grid">${items.map(cardHtml).join("")}</div>`
          : `<div class="empty-state"><h3>No saved mods yet</h3><p>Tap the bookmark icon on any pack card to keep it handy here.</p><br/><a href="#/browse" class="btn btn-primary">Browse Packs</a></div>`}
      </div>
    </section>`;
  bindCardActions(() => renderSaved());
}

function renderDetail(slug) {
  setActiveNav("");
  const addon = publishedItems().find((a) => a.slug === slug);
  if (!addon) {
    app.innerHTML = `<section class="section"><div class="container"><div class="empty-state"><h3>Pack not found</h3><p>This listing may have been removed or unpublished.</p><br/><a href="#/" class="btn btn-primary">Back Home</a></div></div></section>`;
    return;
  }
  const saved = getSaved().has(addon.slug);
  const canDl = validUrl(addon.downloadUrl);
  const dlName = filenameFor(addon);
  const shots = Array.isArray(addon.screenshots) ? addon.screenshots : [];
  const steps = Array.isArray(addon.installationInstructions) && addon.installationInstructions.length
    ? addon.installationInstructions
    : ["Download the pack file below.", "Open the downloaded file with Minecraft Bedrock Edition.", "Activate the pack in your world or global settings."];

  app.innerHTML = `
    <div class="container detail-page">
      <nav class="breadcrumbs" aria-label="Breadcrumb">
        <a href="#/">Home</a><span>›</span>
        <a href="#/category/${esc(addon.category)}">${esc(catName(addon.category))}</a><span>›</span>
        <span>${esc(addon.name)}</span>
      </nav>
      <div class="detail-layout">
        <div>
          <img class="detail-cover" src="${esc(addon.coverImage || "./assets/dragons.webp")}" alt="${esc(addon.name)}" />
          <div class="detail-heading">
            <span class="detail-category">${esc(catName(addon.category))} · UPLOADED PACK</span>
            <h1>${esc(addon.name)}</h1>
            <p class="detail-byline">By <strong>${esc(addon.creator || "Not specified")}</strong></p>
            <div class="detail-actions">
              <button type="button" class="btn btn-sm ${saved ? "icon-btn-active" : ""}" data-save="${esc(addon.slug)}">${saved ? "Saved" : "Save Mod"}</button>
              <button type="button" class="btn btn-sm" data-share="${esc(addon.slug)}">Share Link</button>
            </div>
          </div>
          <section class="detail-body-section">
            <h2>About this pack</h2>
            <p>${esc(addon.longDescription || addon.description || "")}</p>
          </section>
          ${shots.length ? `
          <section class="detail-body-section">
            <h2>Screenshots</h2>
            <div class="gallery">
              ${shots.map((s) => `<img src="${esc(s)}" alt="${esc(addon.name)} screenshot" data-zoom="${esc(s)}" loading="lazy" />`).join("")}
            </div>
          </section>` : ""}
          <section class="detail-body-section">
            <h2>Supported versions</h2>
            <div class="version-pills">
              ${(addon.supportedVersions?.length ? addon.supportedVersions : [addon.minecraftVersion ? `${addon.minecraftVersion}+` : "Bedrock Edition"]).map((v) => `<span>${esc(v)}</span>`).join("")}
            </div>
          </section>
          <section class="detail-body-section">
            <h2>Installation instructions</h2>
            <ol class="installation-list">
              ${steps.map((st) => `<li>${esc(st)}</li>`).join("")}
            </ol>
          </section>
          ${(addon.tags || []).length ? `
          <section class="detail-body-section">
            <h2>Tags</h2>
            <div class="tag-list">${addon.tags.map((t) => `<span>${esc(t)}</span>`).join("")}</div>
          </section>` : ""}
        </div>
        <aside class="detail-sidebar">
          <h2>Make it part of your world.</h2>
          ${!canDl ? `<div class="notice-box"><strong>Creator link required</strong>${esc(addon.downloadNotice || "Direct download is disabled for this pack.")}</div>` : ""}
          ${canDl
            ? `<a href="${esc(addon.downloadUrl)}" download="${esc(dlName)}" class="btn btn-primary btn-lg download-btn-full">Download ${esc(addon.fileType || ".mcpack")}</a>`
            : `<button class="btn btn-lg download-btn-full" disabled>Download Unavailable</button>`}
          <p class="download-caption">${canDl ? `File: ${esc(dlName)} · Open with Minecraft` : "Official creator URL needed"}</p>
          ${canDl && addon.downloadNotice ? `<p class="download-caption">${esc(addon.downloadNotice)}</p>` : ""}
          <dl class="file-details">
            <div><dt>Edition</dt><dd>Minecraft Bedrock</dd></div>
            <div><dt>Minecraft version</dt><dd>${esc(addon.minecraftVersion ? `${addon.minecraftVersion}+` : "Not specified")}</dd></div>
            <div><dt>File format</dt><dd>${esc(addon.fileType || ".mcpack")}</dd></div>
            <div><dt>File size</dt><dd>${esc(addon.fileSize || "Unknown")}</dd></div>
            <div><dt>Pack version</dt><dd>${esc(addon.version || "1.0.0")}</dd></div>
            <div><dt>Creator</dt><dd>${esc(addon.creator || "Not specified")}</dd></div>
          </dl>
        </aside>
      </div>
    </div>`;

  bindCardActions(() => renderDetail(slug));
  document.querySelectorAll("[data-zoom]").forEach((img) => {
    img.addEventListener("click", () => {
      const box = document.createElement("div");
      box.className = "lightbox";
      box.innerHTML = `<button class="btn close-btn">Close</button><img src="${esc(img.getAttribute("data-zoom"))}" alt="" />`;
      box.addEventListener("click", () => box.remove());
      document.body.appendChild(box);
    });
  });
}

function bindCardActions(afterSave) {
  document.querySelectorAll("[data-save]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const slug = btn.getAttribute("data-save");
      const nowSaved = toggleSaved(slug);
      if (afterSave) {
        afterSave();
      } else {
        btn.classList.toggle("icon-btn-active", nowSaved);
        const svg = btn.querySelector("svg");
        if (svg) svg.setAttribute("fill", nowSaved ? "currentColor" : "none");
      }
    });
  });
  document.querySelectorAll("[data-share]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const addon = catalog.find((a) => a.slug === btn.getAttribute("data-share"));
      if (addon) void shareMod(addon);
    });
  });
}

function route() {
  if (!loaded) {
    app.innerHTML = loadError
      ? `<section class="section"><div class="container"><div class="empty-state"><h3>Unable to load packs</h3><p>${esc(loadError)}</p><br/><button class="btn btn-primary" onclick="location.reload()">Retry</button></div></div></section>`
      : `<section class="section"><div class="container"><div class="empty-state"><h3>Loading BlockForge…</h3></div></div></section>`;
    return;
  }
  const rawHash = location.hash.replace(/^#/, "") || "/";
  const [pathPart, queryPart] = rawHash.split("?");
  const params = new URLSearchParams(queryPart || "");
  if (pathPart === "/" || pathPart === "") renderHome();
  else if (pathPart === "/browse") renderBrowse(params);
  else if (pathPart === "/saved") renderSaved();
  else if (pathPart.startsWith("/category/")) renderBrowse(params, decodeURIComponent(pathPart.slice(10)));
  else if (pathPart.startsWith("/mod/")) renderDetail(decodeURIComponent(pathPart.slice(5)));
  else renderHome();
  window.scrollTo({ top: 0, behavior: "instant" });
}

async function init() {
  window.addEventListener("hashchange", route);
  route();
  try {
    const res = await fetch(`./catalog.json?v=${Date.now()}`, { cache: "no-store" });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    catalog = Array.isArray(data) ? data : [];
    loaded = true;
  } catch (err) {
    loadError = err instanceof Error ? err.message : "Failed to load catalog.";
  }
  route();
}

void init();
