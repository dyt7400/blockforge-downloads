const OWNER = "dyt7400";
const REPO = "blockforge-downloads";
const BRANCH = "main";
const RELEASE_TAG = "mods-v1";
const TOKEN_KEY = "blockforge_gh_token_v1";

const el = (id) => document.getElementById(id);

let catalog = [];
let catalogSha = null;
let editingSlug = null;
let selectedPack = null;
let selectedCover = null;
let detectedIconFile = null;

function esc(v) {
  return String(v ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function slugify(s) {
  return String(s || "")
    .toLowerCase()
    .replace(/§./g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

function formatBytes(n) {
  return n >= 1024 * 1024
    ? `${(n / 1024 / 1024).toFixed(2)} MB`
    : `${Math.max(1, Math.round(n / 1024))} KB`;
}

function fileExt(name) {
  const m = /\.[a-z0-9]+$/i.exec(name || "");
  return m ? m[0].toLowerCase() : ".mcpack";
}

function getToken() {
  return (localStorage.getItem(TOKEN_KEY) || el("gh-token").value || "").trim();
}

function setStatus(msg, kind = "") {
  const box = el("admin-status");
  box.innerHTML = msg ? `<div class="status-msg ${kind}">${esc(msg)}</div>` : "";
}

function setProgress(label, pct, show = true) {
  el("upload-progress-wrap").style.display = show ? "block" : "none";
  el("upload-label").textContent = label;
  el("upload-pct").textContent = `${pct}%`;
  el("upload-bar").style.width = `${pct}%`;
}

function updateTokenUi() {
  const saved = localStorage.getItem(TOKEN_KEY) || "";
  el("token-status").textContent = saved
    ? `Token saved locally on this device (${saved.slice(0, 11)}…). Ready to publish.`
    : "No token saved yet. Create a fine-grained token restricted to dyt7400/blockforge-downloads (Contents: Read & write).";
}

function ghHeaders(extra = {}) {
  const token = getToken();
  return {
    Accept: "application/vnd.github+json",
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...extra,
  };
}

function bytesToBase64(bytes) {
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function base64ToUtf8(b64) {
  const bin = atob(b64.replace(/\s+/g, ""));
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

async function fetchCatalog() {
  const token = getToken();
  try {
    const r = await fetch(`https://api.github.com/repos/${OWNER}/${REPO}/contents/catalog.json?ref=${BRANCH}&_=${Date.now()}`, {
      headers: token ? ghHeaders() : { Accept: "application/vnd.github+json" },
    });
    if (r.ok) {
      const data = await r.json();
      catalogSha = data.sha;
      catalog = JSON.parse(base64ToUtf8(data.content));
      renderList();
      return;
    }
  } catch {}
  const r2 = await fetch(`./catalog.json?v=${Date.now()}`, { cache: "no-store" });
  catalog = r2.ok ? await r2.json() : [];
  renderList();
}

async function ensureRelease() {
  const r = await fetch(`https://api.github.com/repos/${OWNER}/${REPO}/releases/tags/${RELEASE_TAG}`, {
    headers: ghHeaders(),
  });
  if (r.ok) return r.json();
  if (r.status !== 404) throw new Error(`Release lookup failed [${r.status}]`);
  const create = await fetch(`https://api.github.com/repos/${OWNER}/${REPO}/releases`, {
    method: "POST",
    headers: ghHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify({
      tag_name: RELEASE_TAG,
      name: "BlockForge Mod Downloads (v1)",
      body: "Direct Minecraft Bedrock pack downloads for BlockForge.",
    }),
  });
  if (!create.ok) throw new Error(`Could not create release [${create.status}]`);
  return create.json();
}

async function uploadReleaseAsset(release, file) {
  const existing = (release.assets || []).find((a) => a.name.toLowerCase() === file.name.toLowerCase());
  if (existing) {
    // Delete old asset with same name before replacing
    await fetch(`https://api.github.com/repos/${OWNER}/${REPO}/releases/assets/${existing.id}`, {
      method: "DELETE",
      headers: ghHeaders(),
    });
  }
  const uploadBase = release.upload_url.replace(/\{[^}]*\}$/, "");
  const uploadUrl = `${uploadBase}?name=${encodeURIComponent(file.name)}`;
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", uploadUrl);
    xhr.setRequestHeader("Authorization", `Bearer ${getToken()}`);
    xhr.setRequestHeader("Accept", "application/vnd.github+json");
    xhr.setRequestHeader("Content-Type", file.type || "application/octet-stream");
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) setProgress(`Uploading ${file.name}…`, Math.round((e.loaded / e.total) * 100));
    };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        const asset = JSON.parse(xhr.responseText);
        setProgress(`Uploaded ${file.name}`, 100);
        resolve(asset);
        return;
      }
      reject(new Error(`GitHub upload failed [${xhr.status}]: ${xhr.responseText}`));
    };
    xhr.onerror = () => reject(new Error("Network error while uploading pack to GitHub."));
    xhr.send(file);
  });
}

async function putRepoFile(path, bytes, message) {
  let sha;
  const check = await fetch(`https://api.github.com/repos/${OWNER}/${REPO}/contents/${path}?ref=${BRANCH}`, {
    headers: ghHeaders(),
  });
  if (check.ok) {
    const info = await check.json();
    sha = info.sha;
  }
  const r = await fetch(`https://api.github.com/repos/${OWNER}/${REPO}/contents/${path}`, {
    method: "PUT",
    headers: ghHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify({
      message,
      content: bytesToBase64(bytes),
      branch: BRANCH,
      ...(sha ? { sha } : {}),
    }),
  });
  if (!r.ok) {
    const txt = await r.text();
    throw new Error(`Failed to save ${path} [${r.status}]: ${txt}`);
  }
  return r.json();
}

async function saveCatalogToGitHub(message) {
  const bytes = new TextEncoder().encode(JSON.stringify(catalog, null, 2) + "\n");
  const res = await putRepoFile("catalog.json", bytes, message);
  catalogSha = res.content?.sha || catalogSha;
}

async function detectPackFile(file) {
  el("detect-status").textContent = "Inspecting pack manifest…";
  detectedIconFile = null;
  el("btn-use-icon").style.display = "none";
  try {
    const fflate = await import("https://esm.sh/fflate@0.8.2");
    const buf = new Uint8Array(await file.arrayBuffer());
    const entries = fflate.unzipSync(buf);
    const names = Object.keys(entries);
    const manifestKey = names.find((k) => /(^|\/)manifest\.json$/i.test(k));
    if (manifestKey) {
      const text = new TextDecoder().decode(entries[manifestKey]).replace(/^\uFEFF/, "").replace(/\/\*[\s\S]*?\*\//g, "");
      const manifest = JSON.parse(text);
      const header = manifest.header || {};
      const name = String(header.name || "").replace(/§./g, "").trim();
      const desc = String(header.description || "").replace(/§./g, "").trim();
      const ver = Array.isArray(header.version) ? header.version.join(".") : String(header.version || "");
      const mc = Array.isArray(header.min_engine_version) ? header.min_engine_version.join(".") : "";
      if (name && !el("f-name").value.trim()) {
        el("f-name").value = name;
        if (!editingSlug) el("f-slug").value = slugify(name);
      }
      if (desc && !el("f-desc").value.trim()) el("f-desc").value = desc.slice(0, 180);
      if (desc && !el("f-long").value.trim()) el("f-long").value = desc;
      if (ver && !el("f-ver").value.trim()) el("f-ver").value = ver;
      if (mc && !el("f-mc").value.trim()) el("f-mc").value = mc;
      el("detect-status").textContent = `Detected manifest: ${name || file.name}${ver ? ` v${ver}` : ""}`;
    } else {
      el("detect-status").textContent = "Pack selected (no manifest.json found — fill details manually).";
    }
    const iconKey = names.find((k) => /(^|\/)pack_icon\.(png|jpg|jpeg)$/i.test(k));
    if (iconKey) {
      const mime = iconKey.toLowerCase().endsWith(".png") ? "image/png" : "image/jpeg";
      detectedIconFile = new File([entries[iconKey]], "pack_icon" + fileExt(iconKey), { type: mime });
      el("btn-use-icon").style.display = "inline-flex";
      if (!selectedCover && !editingSlug) {
        selectedCover = detectedIconFile;
        const preview = el("cover-preview");
        preview.src = URL.createObjectURL(detectedIconFile);
        preview.style.display = "block";
      }
    }
  } catch {
    el("detect-status").textContent = `Selected ${file.name} (${formatBytes(file.size)}). Fill in the details below.`;
  }
}

function resetForm() {
  editingSlug = null;
  selectedPack = null;
  selectedCover = null;
  detectedIconFile = null;
  el("form-title").textContent = "2. Add New Pack";
  el("btn-cancel-edit").style.display = "none";
  el("btn-publish").textContent = "Publish to GitHub";
  ["pack-file", "cover-file", "f-name", "f-slug", "f-creator", "f-mc", "f-ver", "f-size", "f-desc", "f-long", "f-tags", "f-url", "f-notice"].forEach((id) => {
    el(id).value = "";
  });
  el("f-category").value = "add-ons";
  el("f-type").value = ".mcpack";
  el("f-published").checked = true;
  el("f-featured").checked = false;
  el("cover-preview").style.display = "none";
  el("btn-use-icon").style.display = "none";
  el("detect-status").textContent = "";
  setProgress("", 0, false);
}

function startEdit(addon) {
  resetForm();
  editingSlug = addon.slug;
  el("form-title").textContent = `Edit: ${addon.name}`;
  el("btn-cancel-edit").style.display = "inline-flex";
  el("btn-publish").textContent = "Save Changes to GitHub";
  el("f-name").value = addon.name || "";
  el("f-slug").value = addon.slug || "";
  el("f-category").value = addon.category || "add-ons";
  el("f-creator").value = addon.creator || "";
  el("f-mc").value = addon.minecraftVersion || "";
  el("f-ver").value = addon.version || "";
  el("f-type").value = addon.fileType || ".mcpack";
  el("f-size").value = addon.fileSize || "";
  el("f-desc").value = addon.description || "";
  el("f-long").value = addon.longDescription || "";
  el("f-tags").value = (addon.tags || []).join(", ");
  el("f-url").value = addon.downloadUrl || "";
  el("f-notice").value = addon.downloadNotice || "";
  el("f-published").checked = addon.published !== false;
  el("f-featured").checked = Boolean(addon.featured);
  if (addon.coverImage) {
    el("cover-preview").src = addon.coverImage;
    el("cover-preview").style.display = "block";
  }
  el("form-panel").scrollIntoView({ behavior: "smooth" });
}

function renderList() {
  el("pack-count").textContent = String(catalog.length);
  const box = el("pack-list");
  if (!catalog.length) {
    box.innerHTML = `<p style="color:var(--muted-foreground)">No packs in catalog.json yet.</p>`;
    return;
  }
  box.innerHTML = catalog
    .map(
      (a) => `
      <article class="admin-list-item">
        <img src="${esc(a.coverImage || "./assets/dragons.webp")}" alt="" />
        <div class="admin-list-meta">
          <h3>${esc(a.name)}</h3>
          <p>${esc(a.category)} · ${esc(a.fileType || ".mcpack")} · ${esc(a.fileSize || "")}</p>
          <div style="margin-top:4px">
            <span class="pill ${a.published !== false ? "live" : ""}">${a.published !== false ? "Published" : "Draft"}</span>
            ${a.featured ? `<span class="pill">Featured</span>` : ""}
          </div>
        </div>
        <div style="display:flex; gap:6px; flex-wrap:wrap">
          <button type="button" class="btn btn-sm" data-edit="${esc(a.slug)}">Edit</button>
          <button type="button" class="btn btn-sm btn-danger" data-del="${esc(a.slug)}">Delete</button>
        </div>
      </article>`,
    )
    .join("");

  box.querySelectorAll("[data-edit]").forEach((b) => {
    b.addEventListener("click", () => {
      const a = catalog.find((x) => x.slug === b.getAttribute("data-edit"));
      if (a) startEdit(a);
    });
  });
  box.querySelectorAll("[data-del]").forEach((b) => {
    b.addEventListener("click", async () => {
      const slug = b.getAttribute("data-del");
      const a = catalog.find((x) => x.slug === slug);
      if (!a || !getToken()) {
        setStatus("Save your GitHub token first before deleting.", "err");
        return;
      }
      if (!confirm(`Remove "${a.name}" from the website?`)) return;
      try {
        catalog = catalog.filter((x) => x.slug !== slug);
        await saveCatalogToGitHub(`Remove ${a.name} from catalog`);
        renderList();
        setStatus(`Removed "${a.name}". Website updates in ~30–60 seconds.`, "ok");
      } catch (err) {
        setStatus(err.message, "err");
      }
    });
  });
}

async function publish() {
  if (!getToken()) {
    setStatus("Please enter and save your GitHub token first.", "err");
    return;
  }
  const name = el("f-name").value.trim();
  const slug = slugify(el("f-slug").value || name);
  const desc = el("f-desc").value.trim();
  if (!name || !slug || !desc) {
    setStatus("Name, Slug, and Short Description are required.", "err");
    return;
  }
  const existing = editingSlug ? catalog.find((a) => a.slug === editingSlug) : null;
  let downloadUrl = el("f-url").value.trim() || existing?.downloadUrl || null;
  let fileName = existing?.fileName || "";
  if (!selectedPack && !downloadUrl && !existing) {
    setStatus("Choose a Minecraft pack file OR paste a direct download URL.", "err");
    return;
  }

  const btn = el("btn-publish");
  btn.disabled = true;
  setStatus("Publishing to GitHub…");

  try {
    await fetchCatalog();

    if (selectedPack) {
      setProgress("Preparing GitHub Release…", 5);
      const release = await ensureRelease();
      const asset = await uploadReleaseAsset(release, selectedPack);
      downloadUrl = asset.browser_download_url;
      fileName = selectedPack.name;
    } else if (downloadUrl) {
      try {
        const last = decodeURIComponent(new URL(downloadUrl).pathname.split("/").pop() || "");
        if (/\.(mcpack|mcaddon|mcworld|zip)$/i.test(last)) fileName = last;
      } catch {}
    }

    let coverImage = existing?.coverImage || "./assets/dragons.webp";
    if (selectedCover) {
      setProgress("Uploading cover image…", 85);
      const ext = fileExt(selectedCover.name);
      const iconPath = `icons/${slug}${ext}`;
      const bytes = new Uint8Array(await selectedCover.arrayBuffer());
      await putRepoFile(iconPath, bytes, `Add icon for ${name}`);
      coverImage = `./${iconPath}`;
    }

    const record = {
      slug,
      name,
      description: desc,
      longDescription: el("f-long").value.trim() || desc,
      category: el("f-category").value,
      coverImage,
      screenshots: existing?.screenshots || [],
      minecraftVersion: el("f-mc").value.trim(),
      supportedVersions: el("f-mc").value.trim() ? [`${el("f-mc").value.trim()}+`] : [],
      fileType: selectedPack ? fileExt(selectedPack.name) : el("f-type").value,
      fileSize: selectedPack ? formatBytes(selectedPack.size) : el("f-size").value.trim() || "Unknown",
      version: el("f-ver").value.trim() || "1.0.0",
      creator: el("f-creator").value.trim() || "Not specified",
      downloadUrl,
      ...(fileName ? { fileName } : {}),
      installationInstructions: existing?.installationInstructions || [
        "Download the original pack file.",
        "Open the downloaded file with Minecraft Bedrock Edition.",
        "Activate the pack in your world or global settings.",
      ],
      tags: el("f-tags").value
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean),
      uploadedAt: existing?.uploadedAt || new Date().toISOString().slice(0, 10),
      featured: el("f-featured").checked,
      published: el("f-published").checked,
      ...(el("f-notice").value.trim() ? { downloadNotice: el("f-notice").value.trim() } : {}),
    };

    const idx = catalog.findIndex((a) => a.slug === (editingSlug || slug));
    if (idx >= 0) catalog[idx] = record;
    else catalog.unshift(record);

    setProgress("Updating catalog.json…", 95);
    await saveCatalogToGitHub(`${editingSlug ? "Update" : "Add"} pack: ${name}`);
    setProgress("Done!", 100);
    renderList();
    setStatus(`Published "${name}"! Your website will update live in about 30–60 seconds.`, "ok");
    resetForm();
  } catch (err) {
    setStatus(err instanceof Error ? err.message : String(err), "err");
  } finally {
    btn.disabled = false;
  }
}

el("btn-save-token").addEventListener("click", () => {
  const t = el("gh-token").value.trim();
  if (!t) return setStatus("Paste a GitHub token first.", "err");
  localStorage.setItem(TOKEN_KEY, t);
  el("gh-token").value = "";
  updateTokenUi();
  setStatus("Token saved on this device.", "ok");
  void fetchCatalog();
});

el("btn-clear-token").addEventListener("click", () => {
  localStorage.removeItem(TOKEN_KEY);
  el("gh-token").value = "";
  updateTokenUi();
  setStatus("Token removed from this device.");
});

el("f-name").addEventListener("input", () => {
  if (!editingSlug) el("f-slug").value = slugify(el("f-name").value);
});

el("pack-file").addEventListener("change", (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  selectedPack = file;
  el("f-type").value = fileExt(file.name);
  el("f-size").value = formatBytes(file.size);
  void detectPackFile(file);
});

el("cover-file").addEventListener("change", (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  selectedCover = file;
  el("cover-preview").src = URL.createObjectURL(file);
  el("cover-preview").style.display = "block";
});

el("btn-use-icon").addEventListener("click", () => {
  if (!detectedIconFile) return;
  selectedCover = detectedIconFile;
  el("cover-preview").src = URL.createObjectURL(detectedIconFile);
  el("cover-preview").style.display = "block";
});

el("btn-publish").addEventListener("click", () => void publish());
el("btn-reset").addEventListener("click", resetForm);
el("btn-cancel-edit").addEventListener("click", resetForm);
el("btn-refresh").addEventListener("click", () => void fetchCatalog());

updateTokenUi();
void fetchCatalog();
