const $ = id => document.getElementById(id);
const params = new URLSearchParams(location.search);
if (params.get("glass") && params.get("glass") !== "none") document.documentElement.classList.add("glass");
document.documentElement.classList.add("os-" + (params.get("platform") || "other"));

const state = { installs: [], target: null, method: "install", busy: false, info: null };
const call = (name, body) => window.r9.call(name, body);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

function toast(kind, html) {
  const t = $("toast");
  t.className = "toast show " + kind;
  t.innerHTML = html;
}

/* rain and snow */
(function () {
  const r = $("rain"), s = $("snow");
  for (let i = 0; i < 60; i++) {
    const d = document.createElement("i");
    d.style.left = (Math.random() * 115) + "%";
    d.style.animationDuration = (0.9 + Math.random() * 1.1) + "s";
    d.style.animationDelay = (-Math.random() * 2) + "s";
    d.style.opacity = (0.25 + Math.random() * 0.55).toFixed(2);
    r.appendChild(d);
  }
  for (let i = 0; i < 45; i++) {
    const f = document.createElement("i");
    const size = 1.5 + Math.random() * 2.5;
    f.style.width = f.style.height = size + "px";
    f.style.left = (Math.random() * 100) + "%";
    f.style.animationDuration = (9 + Math.random() * 10) + "s";
    f.style.animationDelay = (-Math.random() * 19) + "s";
    f.style.opacity = (0.35 + Math.random() * 0.5).toFixed(2);
    s.appendChild(f);
  }
})();

/* navigation */
function showPage(p) {
  document.querySelectorAll(".page").forEach(x => x.classList.toggle("active", x.id === "page-" + p));
  document.querySelectorAll("#nav button").forEach(b => b.classList.toggle("active", b.dataset.page === p));
}
document.querySelectorAll("#nav button").forEach(b => b.onclick = () => showPage(b.dataset.page));

/* install methods */
const goLabels = { install: "Install R9inycord", repair: "Repair R9inycord", uninstall: "Uninstall R9inycord", openasar: "Install OpenAsar" };
document.querySelectorAll(".method").forEach(m => m.onclick = () => {
  state.method = m.dataset.m;
  document.querySelectorAll(".method").forEach(x => x.classList.toggle("sel", x === m));
  $("goLabel").textContent = goLabels[state.method];
  $("go").classList.toggle("danger", state.method === "uninstall");
});

const branchShort = n => ({ "Discord": "Stable", "Discord PTB": "PTB", "Discord Canary": "Canary", "Discord Development": "Development" }[n] || n);
const statusText = { clean: ["Not installed", "dim"], r9inycord: ["R9inycord installed", "ok"], other: ["Another mod installed", "warn"] };

function renderTargets() {
  const box = $("targets");
  if (!state.installs.length) {
    box.innerHTML = '<div class="card empty">No Discord found. Install Discord from discord.com and open it once, or set a custom location in Advanced.</div>';
    return;
  }
  box.innerHTML = "";
  for (const i of state.installs) {
    const el = document.createElement("div");
    const sel = state.target && state.target.path === i.path;
    const [txt, cls] = statusText[i.status] || ["", "dim"];
    el.className = "card target" + (sel ? " sel" : "");
    el.innerHTML = '<div class="radio"></div><div class="tb"><div class="tn">' + esc(branchShort(i.name)) +
      (i.openasar ? '<span class="pill dim">OpenAsar</span>' : "") + '<span class="pill ' + cls + '">' + txt + "</span></div>" +
      '<div class="tp" title="' + esc(i.path) + '">' + esc(i.path) + "</div>" +
      (i.note ? '<div class="tnote">' + esc(i.note) + "</div>" : "") + "</div>";
    el.onclick = () => { state.target = i; renderTargets(); renderBranch(); };
    box.appendChild(el);
  }
}
function renderBranch() {
  $("branchName").textContent = state.target ? branchShort(state.target.name) : "Stable";
}

async function load(customPath) {
  const s = await call("state", customPath !== undefined ? { custom: customPath } : {});
  state.info = s;
  state.installs = s.installs || [];
  if (customPath && s.customError) toast("err", "<b>That location didn't work.</b> " + esc(s.customError));
  const keep = state.target && state.installs.find(i => i.path === state.target.path);
  state.target = keep || state.installs.find(i => i.custom) || state.installs.find(i => i.name === "Discord") || state.installs[0] || null;

  $("dataDir").textContent = s.distDir; $("dataDir2").textContent = s.dataDir;
  $("instVer").textContent = "v" + s.version;
  $("latestVer").textContent = s.latest;
  $("localVer").innerHTML = s.local
    ? esc(s.local) + (s.local === s.latest ? '<span class="pill ok">Up to date</span>' : '<span class="pill warn">Outdated</span>')
    : 'Not installed<span class="pill dim">New</span>';
  $("aboutVer").textContent = s.latest;
  $("customHint").textContent = s.os === "darwin"
    ? "Paste the path to Discord.app, for example /Applications/Discord.app."
    : "Paste the folder Discord is installed in, for example C:\\Users\\you\\AppData\\Local\\Discord.";
  $("macnote").hidden = s.os !== "darwin";
  renderTargets(); renderBranch();
}

function setBusy(b) {
  state.busy = b;
  document.querySelectorAll("button").forEach(x => x.disabled = b);
}

$("go").onclick = async () => {
  if (state.busy) return;
  const t = state.target;
  const m = state.method;
  if (!t) { toast("err", "<b>No Discord selected.</b> Choose one in Install Options, or set a custom location in Advanced."); return; }
  if (t.note && m !== "uninstall") { toast("err", "<b>Can't install here yet.</b> " + esc(t.note)); return; }
  if (m === "uninstall" && !confirm("Remove R9inycord from " + branchShort(t.name) + " and put Discord back to normal?")) return;
  if (m === "openasar" && !confirm("OpenAsar is a separate open-source project that replaces part of Discord to make it faster. It will be downloaded from GitHub. Continue?")) return;

  setBusy(true);
  const verb = { install: "Installing R9inycord into", repair: "Repairing R9inycord in", uninstall: "Removing R9inycord from", openasar: "Installing OpenAsar into" }[m];
  toast("busy", '<span class="spinner"></span>' + verb + " " + esc(branchShort(t.name)) + "… Discord will close for a moment.");
  try {
    const r = await call(m === "repair" ? "install" : m, { path: t.path });
    if (r.ok) {
      toast("ok", {
        install: "<b>Done.</b> R9inycord is installed and Discord is restarting. Look for <b>R9inycord</b> in Discord's settings." + (state.info && state.info.os === "darwin" ? " If a Discord update removes it, open this installer and click Repair." : ""),
        repair: "<b>Done.</b> R9inycord was reinstalled and Discord is restarting.",
        uninstall: "<b>Done.</b> Discord is back to normal. Your R9inycord settings are kept in case you reinstall.",
        openasar: "<b>Done.</b> OpenAsar is installed and Discord is restarting."
      }[m]);
    } else toast("err", "<b>Couldn't finish.</b> " + esc(r.error));
  } catch (e) { toast("err", esc(e.message)); }
  setBusy(false);
  load().catch(() => {});
};

$("openDir").onclick = $("openDir2").onclick = () => call("opendir").catch(() => {});
$("refresh").onclick = () => load().then(() => { showPage("welcome"); toast("ok", "Rescanned for Discord."); }).catch(e => toast("err", esc(e.message)));
$("browse").onclick = async () => {
  const r = await call("browse");
  if (r && r.path) { $("customPath").value = r.path; $("useCustom").click(); }
};
$("useCustom").onclick = () => {
  const p = $("customPath").value.trim();
  if (!p) return;
  load(p).then(() => { if (!state.info.customError) { showPage("welcome"); toast("ok", "Custom location added and selected."); } }).catch(e => toast("err", esc(e.message)));
};
$("licenseLink").onclick = e => { e.preventDefault(); call("license"); };
$("quit").onclick = () => call("quit");

load().catch(e => toast("err", esc(e.message)));
