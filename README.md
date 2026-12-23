# BlockForge — Free GitHub Pages Edition

Public Minecraft Bedrock Edition hub & direct download host for **BlockForge**.

- **Live Website:** https://dyt7400.github.io/blockforge-downloads/
- **Mobile Admin Panel:** https://dyt7400.github.io/blockforge-downloads/admin.html
- **Mod Files:** Hosted in the [`mods-v1` GitHub Release](https://github.com/dyt7400/blockforge-downloads/releases/tag/mods-v1) with original filenames preserved.
- **Catalog Data:** `catalog.json` (zero Supabase quota required).

## Publishing new mods from mobile
Open `admin.html`, paste a fine-grained GitHub token limited to `dyt7400/blockforge-downloads` (**Contents: Read and write**), choose a `.mcpack`, `.mcaddon`, or `.mcworld` file, and tap **Publish to GitHub**. Your token stays strictly inside your own device's browser `localStorage` and is never stored in this repository.
