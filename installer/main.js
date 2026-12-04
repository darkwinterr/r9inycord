const { app, BrowserWindow, ipcMain, dialog, shell, net } = require("electron");
const path = require("path");
const os = require("os");
const inst = require("./installer");

// Real see-through glass: Mica/Acrylic on Windows 11 (build 22621+), vibrancy on macOS.
function glassSupport() {
  if (process.platform === "darwin") return "vibrancy";
  if (process.platform === "win32") {
    const build = Number(os.release().split(".")[2] || 0);
    return build >= 22621 ? "acrylic" : "none";
  }
  return "none";
}
const GLASS = glassSupport();

let win;
function createWindow() {
  const opts = {
    width: 1080, height: 720, minWidth: 880, minHeight: 600,
    title: "R9inycord Installer",
    show: false,
    backgroundColor: GLASS === "none" ? "#0b0b0c" : "#00000000",
    icon: path.join(__dirname, "ui", "icon.png"),
    webPreferences: { preload: path.join(__dirname, "preload.js"), contextIsolation: true, sandbox: true, nodeIntegration: false }
  };
  if (process.platform === "darwin") {
    Object.assign(opts, { titleBarStyle: "hiddenInset", trafficLightPosition: { x: 18, y: 18 }, vibrancy: "hud", visualEffectState: "active" });
  } else {
    Object.assign(opts, { titleBarStyle: "hidden", titleBarOverlay: { color: "#00000000", symbolColor: "#e4e4e7", height: 56 } });
    if (GLASS === "acrylic") opts.backgroundMaterial = "acrylic";
  }
  win = new BrowserWindow(opts);
  win.setMenuBarVisibility(false);
  win.loadFile(path.join(__dirname, "ui", "index.html"), { query: { platform: process.platform, glass: GLASS } });
  win.once("ready-to-show", () => win.show());
  // links open in the real browser, never inside the installer
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https:\/\//.test(url)) shell.openExternal(url); return { action: "deny" }; });
  win.webContents.on("will-navigate", e => e.preventDefault());
}

let lastCustom = null;
function state(custom) {
  if (custom !== undefined) lastCustom = custom || null;
  const { installs, customError } = inst.findInstalls(lastCustom);
  return {
    version: app.getVersion(), os: process.platform, glass: GLASS,
    local: inst.localVersion(), latest: inst.payloadVersion(),
    dataDir: inst.dataDir(), distDir: inst.distDir(),
    installs: installs.map(({ resources, ...rest }) => rest),
    customError
  };
}
function target(p) {
  const { installs } = inst.findInstalls(lastCustom);
  const t = installs.find(i => i.path === p);
  if (!t) throw new Error("That Discord install wasn't found anymore. Click Rescan in Advanced.");
  if (t.note) throw new Error(t.note);
  return t;
}

const api = {
  state: (b) => state(b && b.custom),
  ping: () => ({ ok: true }),
  install: async (b) => { await inst.install(target(b.path)); return { ok: true }; },
  uninstall: async (b) => { await inst.uninstall(target(b.path)); return { ok: true }; },
  openasar: async (b) => { await inst.installOpenAsar(target(b.path), (u) => net.fetch(u)); return { ok: true }; },
  opendir: async () => { require("original-fs").mkdirSync(inst.dataDir(), { recursive: true }); await shell.openPath(inst.dataDir()); return { ok: true }; },
  browse: async () => {
    const r = await dialog.showOpenDialog(win, {
      title: "Choose where Discord is installed",
      defaultPath: process.platform === "darwin" ? "/Applications" : (process.env.LOCALAPPDATA || os.homedir()),
      properties: process.platform === "darwin" ? ["openFile", "openDirectory", "treatPackageAsDirectory"] : ["openDirectory"]
    });
    return { path: r.canceled ? null : r.filePaths[0] };
  },
  license: () => { shell.openExternal("https://github.com/darkwinterr/r9inycord/blob/main/LICENSE"); return { ok: true }; },
  openurl: (b) => {
    const urls = { issues: "https://github.com/darkwinterr/r9inycord/issues", releases: "https://github.com/darkwinterr/r9inycord/releases" };
    const u = urls[b && b.url];
    if (!u) return { ok: false, error: "Unknown link." };
    shell.openExternal(u); return { ok: true };
  },
  quit: () => { setTimeout(() => app.quit(), 50); return { ok: true }; }
};

ipcMain.handle("api", async (_e, name, body) => {
  const fn = api[name];
  if (!fn) return { ok: false, error: "Unknown action." };
  try { return await fn(body || {}); }
  catch (e) { return { ok: false, error: String(e && e.message || e) }; }
});

// test-only: photograph the screen under the window (shows the real glass), then quit
async function snapshot(dir) {
  const { desktopCapturer, screen } = require("electron");
  const fs = require("fs");
  const shots = [["1-install", ""], ["2-discord", "document.getElementById('tourSkip').click();document.querySelector('[data-page=discord]').click()"],
    ["3-help", "document.querySelector('[data-page=help]').click()"],
    ["4-repair", "document.querySelector('[data-page=install]').click();document.querySelector('[data-m=repair]').click()"]];
  win.setAlwaysOnTop(true); win.focus();
  for (const [name, js] of shots) {
    if (js) await win.webContents.executeJavaScript(js);
    await new Promise(r => setTimeout(r, 2500));
    const d = screen.getDisplayMatching(win.getBounds()), sf = d.scaleFactor;
    const src = (await desktopCapturer.getSources({ types: ["screen"], thumbnailSize: { width: d.size.width * sf, height: d.size.height * sf } }))[0];
    const b = win.getBounds(), pad = 40;
    const img = src.thumbnail.crop({ x: Math.max(0, (b.x - d.bounds.x - pad) * sf), y: Math.max(0, (b.y - d.bounds.y - pad) * sf), width: (b.width + pad * 2) * sf, height: (b.height + pad * 2) * sf });
    fs.writeFileSync(require("path").join(dir, name + ".png"), img.toPNG());
  }
  app.quit();
}
app.whenReady().then(() => {
  createWindow();
  if (process.env.R9INYCORD_TEST && process.env.R9INYCORD_SNAPSHOT) win.once("ready-to-show", () => setTimeout(() => snapshot(process.env.R9INYCORD_SNAPSHOT).catch(e => { console.error(e); app.quit(); }), 1500));
});
app.on("window-all-closed", () => app.quit());
