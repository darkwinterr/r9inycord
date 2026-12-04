// R9inycord install logic: find Discord, write R9inycord's files, swap in the loader.
// Uses original-fs so Electron doesn't treat Discord's .asar files as folders.
const fs = require("original-fs");
// R9inycord's own files live inside this app's archive, so read those with Electron's fs
const appFs = require("fs");
const path = require("path");
const os = require("os");
const { execFile, spawn } = require("child_process");

const PLATFORM = (process.env.R9INYCORD_TEST && process.env.R9INYCORD_TEST_PLATFORM) || process.platform;
const HOME = (process.env.R9INYCORD_TEST && process.env.R9INYCORD_TEST_HOME) || os.homedir();
const PAYLOAD_DIR = path.join(__dirname, "payload");
const PAYLOAD_FILES = ["patcher.js", "preload.js", "renderer.js", "renderer.css"];
const LOADER_MARK = "// R9inycord loader";
const OPENASAR_URL = "https://github.com/GooseMod/OpenAsar/releases/download/nightly/app.asar";

const BRANCHES = [
  { name: "Discord", data: "discord", win: "Discord", exe: "Discord.exe", mac: "Discord.app", proc: "Discord" },
  { name: "Discord PTB", data: "discordptb", win: "DiscordPTB", exe: "DiscordPTB.exe", mac: "Discord PTB.app", proc: "Discord PTB" },
  { name: "Discord Canary", data: "discordcanary", win: "DiscordCanary", exe: "DiscordCanary.exe", mac: "Discord Canary.app", proc: "Discord Canary" },
  { name: "Discord Development", data: "discorddevelopment", win: "DiscordDevelopment", exe: "DiscordDevelopment.exe", mac: "Discord Development.app", proc: "Discord Development" }
];

const sleep = ms => new Promise(r => setTimeout(r, ms));
const exists = p => { try { fs.statSync(p); return true; } catch { return false; } };
const run = (cmd, args) => new Promise(res => execFile(cmd, args, { windowsHide: true }, (err, stdout, stderr) => res({ err, stdout, stderr })));

function payloadVersion() {
  try { return JSON.parse(appFs.readFileSync(path.join(PAYLOAD_DIR, "update.json"), "utf8")).version; } catch { return "unknown"; }
}

function dataDir() {
  if (process.env.R9INYCORD_USER_DATA_DIR) return process.env.R9INYCORD_USER_DATA_DIR;
  if (PLATFORM === "win32") return path.join(process.env.APPDATA || path.join(os.homedir(), "AppData", "Roaming"), "R9inycord");
  if (PLATFORM === "darwin") return path.join(os.homedir(), "Library", "Application Support", "R9inycord");
  return path.join(process.env.XDG_CONFIG_HOME || path.join(os.homedir(), ".config"), "R9inycord");
}
const distDir = () => path.join(dataDir(), "dist");

function localVersion() {
  try { return fs.readFileSync(path.join(distDir(), "version.txt"), "utf8").trim() || null; } catch { return null; }
}

// ---------- asar (Electron archive) for the tiny loader ----------
function makeAsar(files) {
  const header = { files: {} };
  let offset = 0;
  const blobs = [];
  for (const [name, text] of Object.entries(files)) {
    const buf = Buffer.from(text, "utf8");
    const hash = require("crypto").createHash("sha256").update(buf).digest("hex");
    header.files[name] = { size: buf.length, offset: String(offset), integrity: { algorithm: "SHA256", hash, blockSize: 4194304, blocks: [hash] } };
    offset += buf.length; blobs.push(buf);
  }
  const json = Buffer.from(JSON.stringify(header), "utf8");
  const padded = Math.ceil(json.length / 4) * 4;
  const headerPickle = Buffer.alloc(8 + padded);
  headerPickle.writeUInt32LE(4 + padded, 0);
  headerPickle.writeUInt32LE(json.length, 4);
  json.copy(headerPickle, 8);
  const sizePickle = Buffer.alloc(8);
  sizePickle.writeUInt32LE(4, 0);
  sizePickle.writeUInt32LE(headerPickle.length, 4);
  return Buffer.concat([sizePickle, headerPickle, ...blobs]);
}
function loaderAsar() {
  const patcher = path.join(distDir(), "patcher.js");
  return makeAsar({
    "index.js": `${LOADER_MARK}\nrequire(${JSON.stringify(patcher)});\n`,
    "package.json": JSON.stringify({ name: "discord", main: "index.js" })
  });
}

// ---------- finding Discord ----------
function versionCmp(a, b) {
  const pa = a.split(".").map(Number), pb = b.split(".").map(Number);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) { const d = (pa[i] || 0) - (pb[i] || 0); if (d) return d; }
  return 0;
}
function latestAppDir(base) {
  let dirs = [];
  try { dirs = fs.readdirSync(base).filter(d => /^app-\d+(\.\d+)*$/.test(d)); } catch {}
  dirs.sort((a, b) => versionCmp(b.slice(4), a.slice(4)));
  return dirs[0] ? path.join(base, dirs[0]) : null;
}
const hasAsar = r => exists(path.join(r, "app.asar")) || exists(path.join(r, "_app.asar"));
// Discord's newer Mac launcher keeps the real app in ~/Library/Application Support/discord/app-x.y.z/Discord.app
function macAppIn(dir) {
  const app = latestAppDir(dir);
  if (!app) return null;
  let bundles = [];
  try { bundles = fs.readdirSync(app).filter(n => n.endsWith(".app")); } catch {}
  return bundles[0] ? path.join(app, bundles[0], "Contents", "Resources") : null;
}
function resourcesFor(p, branch) {
  if (PLATFORM === "darwin" || p.endsWith(".app")) {
    if (p.endsWith(".app")) {
      const own = path.join(p, "Contents", "Resources");
      if (hasAsar(own) || PLATFORM !== "darwin") return own;
      // the bundle in /Applications is only a launcher: look where it put the real app
      const launched = branch && macAppIn(path.join(HOME, "Library", "Application Support", branch.data));
      return launched && hasAsar(launched) ? launched : (launched || own);
    }
    return macAppIn(p) || path.join(p, "Contents", "Resources");
  }
  if (exists(path.join(p, "resources", "app.asar")) || exists(path.join(p, "resources", "_app.asar"))) return path.join(p, "resources");
  const app = latestAppDir(p);
  return app ? path.join(app, "resources") : null;
}
function readSmall(p) {
  try { const st = fs.statSync(p); if (st.size > 2_000_000) return null; return fs.readFileSync(p).toString("latin1"); } catch { return null; }
}
function statErr(p) { try { fs.statSync(p); return null; } catch (e) { return e.code || "ERR"; } }
// say exactly what went wrong, so a missing Discord isn't confused with macOS blocking access
function whyMissing(res) {
  if (!res) return "Discord's files weren't found here. Open Discord once, then rescan.";
  const codes = [statErr(res), statErr(path.join(res, "app.asar"))];
  if (PLATFORM === "darwin" && statErr(path.join(HOME, "Library", "Application Support", "discord")) === null) {
    try { fs.readdirSync(path.join(HOME, "Library", "Application Support", "discord")); }
    catch (e) { if (e.code === "EPERM" || e.code === "EACCES") codes.push(e.code); }
  }
  if (PLATFORM === "darwin" && codes.some(c => c === "EPERM" || c === "EACCES"))
    return "macOS blocked access to Discord. Open System Settings > Privacy & Security > Full Disk Access, turn on R9inycord Installer, then quit and reopen it.";
  if (codes[0] === "ENOENT") return "Discord looks broken or unfinished here (no Resources folder). Reinstall Discord from discord.com, open it once, then rescan.";
  if (exists(path.join(res, "app")))
    return "Another mod changed Discord in an old way. Reinstall Discord from discord.com, open it once, then rescan.";
  return "Discord's files weren't found here (" + (codes[1] || "missing") + "). Reinstall Discord from discord.com, open it once, then rescan.";
}
function describe(branch, p, custom) {
  const res = resourcesFor(p, branch);
  const entry = { name: branch ? branch.name : "Custom", path: p, custom: !!custom, status: "clean", resources: res };
  if (!res || (!exists(path.join(res, "app.asar")) && !exists(path.join(res, "_app.asar")))) {
    entry.note = whyMissing(res);
    return entry;
  }
  const asar = readSmall(path.join(res, "app.asar"));
  if (asar && asar.includes(LOADER_MARK)) entry.status = "r9inycord";
  else if (exists(path.join(res, "_app.asar"))) entry.status = "other";
  const real = readSmall(path.join(res, entry.status === "clean" ? "app.asar" : "_app.asar"));
  if (real && /openasar/i.test(real)) entry.openasar = true;
  return entry;
}
function branchFromPath(p) {
  const base = path.basename(p).replace(/\.app$/, "");
  return BRANCHES.find(b => b.win === base || b.name === base) || null;
}
function findInstalls(customPath) {
  const out = [];
  if (PLATFORM === "win32") {
    const local = process.env.LOCALAPPDATA || path.join(os.homedir(), "AppData", "Local");
    for (const b of BRANCHES) { const p = path.join(local, b.win); if (exists(p)) out.push(describe(b, p)); }
  } else if (PLATFORM === "darwin") {
    for (const root of ["/Applications", path.join(HOME, "Applications")])
      for (const b of BRANCHES) { const p = path.join(root, b.mac); if (exists(p)) out.push(describe(b, p)); }
  } else {
    for (const p of ["/usr/share/discord", "/opt/discord", "/usr/lib/discord", path.join(os.homedir(), ".local/share/discord")])
      if (exists(p)) out.push(describe(BRANCHES[0], p));
  }
  let customError;
  if (customPath) {
    const p = customPath.replace(/[\\/]+$/, "");
    if (!exists(p)) customError = "That folder doesn't exist.";
    else {
      const e = describe(branchFromPath(p), p, true);
      if (e.note) customError = "No Discord files (app.asar) were found there.";
      else if (!out.some(i => i.path === e.path)) out.unshift(e);
      else out.find(i => i.path === e.path).custom = true;
    }
  }
  return { installs: out, customError };
}

// ---------- closing and reopening Discord ----------
const TEST = !!process.env.R9INYCORD_TEST; // tests never touch a running Discord
async function closeDiscord(entry) {
  if (TEST) return;
  const b = branchFromPath(entry.path) || BRANCHES[0];
  if (PLATFORM === "win32") await run("taskkill", ["/F", "/T", "/IM", b.exe]);
  else if (PLATFORM === "darwin") await run("pkill", ["-x", b.proc]);
  else await run("pkill", ["-x", "Discord"]);
  await sleep(1500);
}
function openDiscord(entry) {
  if (TEST) return;
  try {
    const b = branchFromPath(entry.path) || BRANCHES[0];
    if (PLATFORM === "win32") {
      const upd = path.join(entry.path, "Update.exe");
      if (exists(upd)) spawn(upd, ["--processStart", b.exe], { detached: true, stdio: "ignore" }).unref();
    } else if (PLATFORM === "darwin") {
      spawn("open", ["-a", entry.path], { detached: true, stdio: "ignore" }).unref();
    }
  } catch {}
}

// ---------- file changes, with a Mac admin-password fallback ----------
function shq(s) { return "'" + String(s).replace(/'/g, "'\\''") + "'"; }
async function asAdmin(script) {
  const osa = `do shell script ${JSON.stringify(script)} with administrator privileges`;
  const r = await run("osascript", ["-e", osa]);
  if (r.err) {
    const msg = (r.stderr || r.err.message || "").trim();
    if (/cancel/i.test(msg)) throw new Error("The password prompt was cancelled.");
    if (/not permitted/i.test(msg)) throw new Error("macOS blocked changes to Discord. Open System Settings > Privacy & Security > Full Disk Access and App Management, turn on R9inycord Installer, then reopen it and try again.");
    throw new Error(msg);
  }
}
async function withFallback(fn, adminScript) {
  try { fn(); }
  catch (e) {
    if (PLATFORM === "darwin" && (e.code === "EACCES" || e.code === "EPERM")) await asAdmin(adminScript());
    else throw e;
  }
}

function writeDist() {
  const d = distDir();
  fs.mkdirSync(d, { recursive: true });
  for (const f of PAYLOAD_FILES) {
    const data = appFs.readFileSync(path.join(PAYLOAD_DIR, f));
    fs.writeFileSync(path.join(d, f + ".new"), data);
    fs.renameSync(path.join(d, f + ".new"), path.join(d, f));
  }
  fs.writeFileSync(path.join(d, "version.txt"), payloadVersion());
}

async function install(entry) {
  const res = entry.resources;
  writeDist();
  await closeDiscord(entry);
  const app = path.join(res, "app.asar"), real = path.join(res, "_app.asar");
  const loader = loaderAsar();
  const tmp = path.join(os.tmpdir(), "r9inycord-loader.asar");
  await withFallback(() => {
    const cur = readSmall(app);
    if (!(cur && cur.includes(LOADER_MARK)) && !exists(real)) fs.renameSync(app, real);
    fs.writeFileSync(app, loader);
  }, () => {
    fs.writeFileSync(tmp, loader);
    return `cd ${shq(res)} && if [ ! -e _app.asar ]; then mv app.asar _app.asar; fi && cp ${shq(tmp)} app.asar`;
  });
  openDiscord(entry);
}

async function uninstall(entry) {
  const res = entry.resources;
  const app = path.join(res, "app.asar"), real = path.join(res, "_app.asar");
  if (!exists(real)) throw new Error("R9inycord isn't installed in this Discord.");
  await closeDiscord(entry);
  await withFallback(() => {
    fs.rmSync(app, { force: true });
    fs.renameSync(real, app);
  }, () => `cd ${shq(res)} && rm -f app.asar && mv _app.asar app.asar`);
  openDiscord(entry);
}

async function installOpenAsar(entry, fetchImpl) {
  const res = entry.resources;
  const r = await fetchImpl(OPENASAR_URL);
  if (!r.ok) throw new Error(`Couldn't download OpenAsar (HTTP ${r.status}).`);
  const buf = Buffer.from(await r.arrayBuffer());
  if (buf.length < 10_000) throw new Error("The OpenAsar download looks incomplete.");
  const target = path.join(res, exists(path.join(res, "_app.asar")) ? "_app.asar" : "app.asar");
  const backup = target + ".backup";
  const tmp = path.join(os.tmpdir(), "r9inycord-openasar.asar");
  await closeDiscord(entry);
  await withFallback(() => {
    if (!exists(backup)) fs.copyFileSync(target, backup);
    fs.writeFileSync(target, buf);
  }, () => {
    fs.writeFileSync(tmp, buf);
    return `cd ${shq(res)} && if [ ! -e ${shq(path.basename(backup))} ]; then cp ${shq(path.basename(target))} ${shq(path.basename(backup))}; fi && cp ${shq(tmp)} ${shq(path.basename(target))}`;
  });
  openDiscord(entry);
}

module.exports = { PLATFORM, dataDir, distDir, localVersion, payloadVersion, findInstalls, install, uninstall, installOpenAsar, makeAsar, LOADER_MARK };
