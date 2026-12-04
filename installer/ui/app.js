const $ = id => document.getElementById(id);
const params = new URLSearchParams(location.search);
const PLATFORM = params.get("platform") || "other";
if (params.get("glass") && params.get("glass") !== "none") document.documentElement.classList.add("glass");
document.documentElement.classList.add("os-" + PLATFORM);

const state = { installs: [], target: null, method: "install", busy: false, info: null };
const call = (name, body) => window.r9.call(name, body);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

function toast(kind, html) {
  const t = $("toast");
  t.className = "toast show " + kind;
  t.innerHTML = html;
}

/* ───── rain and snow on one canvas: 30fps, paused when the window is hidden or not focused ───── */
(function weather() {
  const cv = $("weather"), ctx = cv.getContext("2d");
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  let w = 0, h = 0, dpr = 1, drops = [], flakes = [], raf = 0, last = 0, running = false;
  const size = () => {
    dpr = Math.min(devicePixelRatio || 1, 1.5);
    w = innerWidth; h = innerHeight;
    cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };
  const seed = () => {
    drops = Array.from({ length: 42 }, () => ({ x: Math.random() * w * 1.3, y: Math.random() * h, v: 520 + Math.random() * 420, l: 26 + Math.random() * 20, a: .16 + Math.random() * .3 }));
    flakes = Array.from({ length: 34 }, () => ({ x: Math.random() * w, y: Math.random() * h, v: 18 + Math.random() * 26, r: .8 + Math.random() * 1.4, p: Math.random() * 6.28, a: .3 + Math.random() * .5 }));
  };
  const draw = t => {
    raf = requestAnimationFrame(draw);
    if (t - last < 33) return;
    const dt = Math.min(.1, (t - last) / 1000); last = t;
    ctx.clearRect(0, 0, w, h);
    ctx.lineWidth = 1;
    for (const d of drops) {
      d.y += d.v * dt; d.x -= d.v * dt * .25;
      if (d.y > h + 40) { d.y = -40; d.x = Math.random() * w * 1.3; }
      ctx.strokeStyle = `rgba(255,255,255,${d.a})`;
      ctx.beginPath(); ctx.moveTo(d.x, d.y); ctx.lineTo(d.x + d.l * .25, d.y - d.l); ctx.stroke();
    }
    for (const f of flakes) {
      f.y += f.v * dt; f.p += dt; f.x += Math.sin(f.p) * .3;
      if (f.y > h + 6) { f.y = -6; f.x = Math.random() * w; }
      ctx.fillStyle = `rgba(255,255,255,${f.a})`;
      ctx.beginPath(); ctx.arc(f.x, f.y, f.r, 0, 6.283); ctx.fill();
    }
  };
  const start = () => { if (!running) { running = true; last = performance.now(); raf = requestAnimationFrame(draw); } };
  const stop = () => { running = false; cancelAnimationFrame(raf); };
  size(); seed(); start();
  addEventListener("resize", () => { size(); seed(); });
  addEventListener("blur", stop); addEventListener("focus", start);
  document.addEventListener("visibilitychange", () => (document.hidden ? stop() : start()));
})();

/* ───── top bar tabs ───── */
function moveGlow() {
  const b = document.querySelector("#nav button.active"), g = $("tabGlow");
  if (!b) return;
  g.style.left = b.offsetLeft + "px"; g.style.width = b.offsetWidth + "px";
}
function showPage(p) {
  document.querySelectorAll(".page").forEach(x => x.classList.toggle("active", x.id === "page-" + p));
  document.querySelectorAll("#nav button").forEach(b => b.classList.toggle("active", b.dataset.page === p));
  $("content").scrollTop = 0;
  moveGlow();
}
document.querySelectorAll("#nav button").forEach(b => b.onclick = () => showPage(b.dataset.page));
document.querySelectorAll("[data-go]").forEach(b => b.onclick = () => showPage(b.dataset.go));
addEventListener("resize", moveGlow);
document.fonts && document.fonts.ready.then(moveGlow);

/* ───── actions ───── */
const goLabels = { install: "Install R9inycord", repair: "Repair R9inycord", uninstall: "Uninstall R9inycord", openasar: "Install OpenAsar" };
const goNotes = {
  install: "Discord will close for a moment and reopen by itself.",
  repair: "Puts R9inycord's files back. Your settings are kept.",
  uninstall: "Removes R9inycord from Discord. Your settings are kept in case you come back.",
  openasar: "Downloads OpenAsar from GitHub. It's a separate project that makes Discord start faster."
};
function setMethod(m) {
  state.method = m;
  document.querySelectorAll(".method").forEach(x => x.classList.toggle("sel", x.dataset.m === m));
  const update = m === "install" && state.info && state.info.local && state.info.local !== state.info.latest;
  $("goLabel").textContent = update ? "Update R9inycord" : goLabels[m];
  $("goNote").textContent = goNotes[m];
  $("go").classList.toggle("danger", m === "uninstall");
}
document.querySelectorAll(".method").forEach(m => m.onclick = () => setMethod(m.dataset.m));

const branchShort = n => ({ "Discord": "Stable", "Discord PTB": "PTB", "Discord Canary": "Canary", "Discord Development": "Development" }[n] || n);
const statusText = { clean: ["Not installed", "dim"], r9inycord: ["R9inycord installed", "ok"], other: ["Another mod installed", "warn"] };
const discordIcon = '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M19.6 5.3A17 17 0 0 0 15.4 4l-.5 1.1a15.7 15.7 0 0 0-5.8 0L8.6 4a17 17 0 0 0-4.2 1.3C1.7 9.3 1 13.2 1.3 17a17 17 0 0 0 5.2 2.6l1.1-1.8a11 11 0 0 1-1.7-.8l.4-.3a12.2 12.2 0 0 0 11.4 0l.4.3-1.7.8 1.1 1.8a17 17 0 0 0 5.2-2.6c.4-4.4-.7-8.3-3.1-11.7zM8.5 14.7c-1 0-1.9-1-1.9-2.1s.8-2.1 1.9-2.1 1.9 1 1.9 2.1-.8 2.1-1.9 2.1zm7 0c-1 0-1.9-1-1.9-2.1s.8-2.1 1.9-2.1 1.9 1 1.9 2.1-.8 2.1-1.9 2.1z"/></svg>';

function renderTargets() {
  const box = $("targets");
  if (!state.installs.length) {
    box.innerHTML = '<div class="glass empty">No Discord found. Install Discord from discord.com and open it once, then press Rescan.</div>';
  } else {
    box.innerHTML = "";
    for (const i of state.installs) {
      const el = document.createElement("button");
      const sel = state.target && state.target.path === i.path;
      const [txt, cls] = statusText[i.status] || ["", "dim"];
      el.className = "glass target" + (sel ? " sel" : "");
      el.innerHTML = '<span class="radio"></span><span class="tb"><span class="tn">' + esc(branchShort(i.name)) +
        (i.openasar ? '<span class="pill dim">OpenAsar</span>' : "") + '<span class="pill ' + cls + '">' + txt + "</span></span>" +
        '<span class="tp" title="' + esc(i.path) + '">' + esc(i.path) + "</span>" +
        (i.note ? '<span class="tnote">' + esc(i.note) + "</span>" : "") + "</span>";
      el.onclick = () => { state.target = i; renderTargets(); renderTargetNow(); showPage("install"); };
      box.appendChild(el);
    }
  }
}
function renderTargetNow() {
  const t = state.target;
  if (!t) { $("targetNow").innerHTML = '<span class="ic">' + discordIcon + '</span><span class="tx"><b>No Discord found</b><small>Install Discord, open it once, then Rescan</small></span>'; return; }
  const [txt, cls] = statusText[t.status] || ["", "dim"];
  $("targetNow").innerHTML = '<span class="ic">' + discordIcon + '</span><span class="tx"><b>Discord ' + esc(branchShort(t.name)) +
    ' <span class="pill ' + cls + '">' + txt + "</span></b><small title=\"" + esc(t.path) + '">' + esc(t.path) + "</small></span>";
}

function renderHero(s) {
  const installed = !!s.local, outdated = installed && s.local !== s.latest;
  $("kicker").textContent = installed ? (outdated ? "Update ready" : "All set") : "Welcome";
  $("heroTitle").textContent = installed ? (outdated ? "A new R9inycord is ready" : "R9inycord is installed") : "Install R9inycord";
  $("heroSub").textContent = installed
    ? (outdated ? "Press Update to get " + s.latest + ". Your settings and plugins stay the same." : "Use Repair if a Discord update removed it, or Help if something isn't working.")
    : "Plugins and a cleaner look for the Discord desktop app. It only takes a minute.";
  $("heroStatus").innerHTML = installed
    ? (outdated ? '<span class="chip warn"><i></i>Update available</span>' : '<span class="chip ok"><i></i>Up to date</span>')
    : '<span class="chip dim"><i></i>Not installed</span>';
}

async function load(customPath) {
  const s = await call("state", customPath !== undefined ? { custom: customPath } : {});
  state.info = s;
  state.installs = s.installs || [];
  if (customPath && s.customError) toast("err", "<b>That location didn't work.</b> " + esc(s.customError));
  const keep = state.target && state.installs.find(i => i.path === state.target.path);
  state.target = keep || state.installs.find(i => i.custom) || state.installs.find(i => i.name === "Discord") || state.installs[0] || null;

  $("dataDir").textContent = s.dataDir;
  $("instVer").textContent = s.version;
  $("latestVer").textContent = s.latest;
  $("localVer").textContent = s.local || "Not yet";
  $("aboutVer").textContent = s.latest;
  $("topVer").textContent = "v" + s.latest;
  $("customHint").textContent = s.os === "darwin"
    ? "Paste the path to Discord.app, for example /Applications/Discord.app."
    : "Paste the folder Discord is installed in, for example C:\\Users\\you\\AppData\\Local\\Discord.";
  $("macnote").hidden = s.os !== "darwin";
  renderHero(s); renderTargets(); renderTargetNow(); setMethod(state.method);
  return s;
}

function setBusy(b) {
  state.busy = b;
  document.querySelectorAll("#page-install button, #page-discord button").forEach(x => x.disabled = b);
}

$("go").onclick = async () => {
  if (state.busy) return;
  const t = state.target, m = state.method;
  if (!t) { toast("err", "<b>No Discord found.</b> Install Discord from discord.com, open it once, then press Rescan in Your Discord."); return; }
  if (t.note && m !== "uninstall") { toast("err", "<b>Can't install here yet.</b> " + esc(t.note)); return; }
  if (m === "uninstall" && !confirm("Remove R9inycord from Discord " + branchShort(t.name) + " and put Discord back to normal?")) return;
  if (m === "openasar" && !confirm("OpenAsar is a separate open-source project that replaces part of Discord to make it faster. It will be downloaded from GitHub. Continue?")) return;

  setBusy(true);
  const verb = { install: "Installing R9inycord into", repair: "Repairing R9inycord in", uninstall: "Removing R9inycord from", openasar: "Installing OpenAsar into" }[m];
  toast("busy", '<span class="spinner"></span>' + verb + " Discord " + esc(branchShort(t.name)) + "… Discord will close for a moment.");
  try {
    const r = await call(m === "repair" ? "install" : m, { path: t.path });
    if (r.ok) {
      toast("ok", {
        install: "<b>Done.</b> Discord is restarting. Open <b>User Settings</b> (the gear next to your name) and look for <b>R9inycord</b> on the left." + (state.info && state.info.os === "darwin" ? " If a Discord update removes it, come back and press Repair." : ""),
        repair: "<b>Done.</b> R9inycord was put back and Discord is restarting.",
        uninstall: "<b>Done.</b> Discord is back to normal. Your R9inycord settings are kept in case you reinstall.",
        openasar: "<b>Done.</b> OpenAsar is installed and Discord is restarting."
      }[m]);
    } else toast("err", "<b>That didn't work.</b> " + esc(r.error) + ' <button class="link" data-help>See how to fix it</button>');
  } catch (e) { toast("err", esc(e.message) + ' <button class="link" data-help>See how to fix it</button>'); }
  setBusy(false);
  const h = document.querySelector("[data-help]"); if (h) h.onclick = () => showPage("help");
  load().catch(() => {});
};

$("changeTarget").onclick = () => showPage("discord");
$("openDir").onclick = () => call("opendir").catch(() => {});
const rescan = () => load().then(() => toast("ok", "Rescanned for Discord.")).catch(e => toast("err", esc(e.message)));
$("refresh").onclick = () => { showPage("install"); rescan(); };
$("rescan2").onclick = () => load().catch(() => {});
$("browse").onclick = async () => {
  const r = await call("browse");
  if (r && r.path) { $("customPath").value = r.path; $("useCustom").click(); }
};
$("useCustom").onclick = () => {
  const p = $("customPath").value.trim();
  if (!p) return;
  load(p).then(() => { if (!state.info.customError) { showPage("install"); toast("ok", "Custom location added and selected."); } }).catch(e => toast("err", esc(e.message)));
};
$("licenseLink").onclick = () => call("license");
$("quit").onclick = () => call("quit");
$("issues").onclick = () => call("openurl", { url: "issues" });

/* ───── help: a guide and fixes for Windows and Mac ───── */
const GUIDE = {
  win32: [
    ["Install Discord and open it once", "Get it from discord.com, sign in, then you can close it."],
    ["Open R9inycord Installer", "If Windows says <b>Windows protected your PC</b>, press <b>More info</b>, then <b>Run anyway</b>. That shows for apps that aren't from the Microsoft Store."],
    ["Check where it's installing", "On the Install tab, <b>Installing into</b> should say <b>Discord Stable</b>. Press <b>Change</b> if you use PTB or Canary."],
    ["Press Install R9inycord", "Discord closes for a moment and reopens by itself."],
    ["Open R9inycord in Discord", "Press the gear next to your name. <b>R9inycord</b> is in the list on the left. Turn plugins on under <b>Plugins</b>."],
    ["Reload when a plugin asks", "Press <kbd>Ctrl</kbd> + <kbd>R</kbd> in Discord to reload it."]
  ],
  darwin: [
    ["Install Discord and open it once", "Drag Discord into <b>Applications</b>, open it and sign in, then quit it."],
    ["Open R9inycord Installer", "Unzip it, then <b>right-click</b> the app and choose <b>Open</b>, then <b>Open</b> again. You only need to do this the first time."],
    ["Allow it to change Discord", "If your Mac asks, enter your password. If it says it can't modify Discord, open <b>System Settings → Privacy &amp; Security → App Management</b> and turn on R9inycord Installer."],
    ["Press Install R9inycord", "Discord closes for a moment and reopens by itself."],
    ["Open R9inycord in Discord", "Press the gear next to your name. <b>R9inycord</b> is in the list on the left. Turn plugins on under <b>Plugins</b>."],
    ["After Discord updates", "Mac Discord updates remove R9inycord. Open this installer and press <b>Repair</b> to put it back."]
  ]
};
const FAQ = [
  ["I don't see R9inycord in Discord's settings", {
    win32: "<ol><li>Quit Discord completely: right-click the Discord icon by the clock and choose <b>Quit Discord</b>.</li><li>Open Discord again.</li><li>Still missing? In this installer, check <b>Your Discord</b> is the one you use (Stable, PTB or Canary) and press <b>Repair</b>.</li></ol>",
    darwin: "<ol><li>Quit Discord completely with <kbd>⌘</kbd> + <kbd>Q</kbd>.</li><li>Open Discord again.</li><li>Still missing? In this installer, check <b>Your Discord</b> is the one you use and press <b>Repair</b>.</li></ol>"
  }],
  ["It disappeared after Discord updated", {
    win32: "Big Discord updates can replace the files R9inycord uses. Open this installer and press <b>Repair</b>. Your settings and plugins come back as they were.",
    darwin: "This happens on Mac every time Discord updates itself. Open this installer and press <b>Repair</b>. Your settings and plugins come back as they were."
  }],
  ["Installing failed or said access was denied", {
    win32: "<ol><li>Make sure Discord is fully closed, including the icon by the clock.</li><li>Run the installer again.</li><li>If your antivirus blocked it, allow R9inycord Installer and try again. Some antivirus apps flag anything that changes another app's files.</li></ol>",
    darwin: "<ol><li>Open <b>System Settings → Privacy &amp; Security → App Management</b> and turn on <b>R9inycord Installer</b>.</li><li>Enter your password if your Mac asks.</li><li>Make sure Discord is in <b>Applications</b>, not in Downloads, then try again.</li></ol>"
  }],
  ["The installer won't open", {
    win32: "If you see <b>Windows protected your PC</b>, press <b>More info</b> then <b>Run anyway</b>. If nothing happens at all, your antivirus may have quarantined it: restore it there, or download it again from the R9inycord GitHub page.",
    darwin: "If your Mac says the app is <b>damaged</b> or <b>can't be opened</b>: open <b>Terminal</b>, type <code>xattr -cr </code> with a space at the end, drag the R9inycord Installer app into the Terminal window, press <kbd>Return</kbd>, then open the app again."
  }],
  ["Discord won't start, or shows a blank screen", {
    win32: "<ol><li>Open this installer, choose <b>Uninstall</b> and press the button. Discord goes back to normal.</li><li>Open Discord to check it works, then install R9inycord again.</li><li>If it breaks again, a plugin is probably the cause: see the next question.</li></ol>",
    darwin: "<ol><li>Open this installer, choose <b>Uninstall</b> and press the button. Discord goes back to normal.</li><li>Open Discord to check it works, then install R9inycord again.</li><li>If it breaks again, a plugin is probably the cause: see the next question.</li></ol>"
  }],
  ["A plugin broke something", {
    win32: "Open <b>User Settings → R9inycord → Plugins</b> and turn off the plugin you turned on last, then press <kbd>Ctrl</kbd> + <kbd>R</kbd>. If Discord won't open at all, go to <b>Advanced → Open folder</b>, open the <code>settings</code> folder and rename <code>settings.json</code> to <code>settings.old.json</code>. That turns every plugin back to its default.",
    darwin: "Open <b>User Settings → R9inycord → Plugins</b> and turn off the plugin you turned on last, then press <kbd>⌘</kbd> + <kbd>R</kbd>. If Discord won't open at all, go to <b>Advanced → Open folder</b>, open the <code>settings</code> folder and rename <code>settings.json</code> to <code>settings.old.json</code>. That turns every plugin back to its default."
  }],
  ["How do I update R9inycord?", {
    win32: "R9inycord checks for updates inside Discord and asks you to restart when one is ready. You can also download the newest installer from GitHub and press <b>Install</b>.",
    darwin: "R9inycord checks for updates inside Discord and asks you to restart when one is ready. You can also download the newest installer from GitHub and press <b>Install</b>."
  }],
  ["How do I remove it completely?", {
    win32: "Choose <b>Uninstall</b> on the Install tab and press the button. To also delete your settings, go to <b>Advanced → Open folder</b> and delete that folder.",
    darwin: "Choose <b>Uninstall</b> on the Install tab and press the button. To also delete your settings, go to <b>Advanced → Open folder</b> and delete that folder."
  }]
];
let helpOs = PLATFORM === "darwin" ? "darwin" : "win32";
function renderHelp() {
  document.querySelectorAll("#osSeg button").forEach(b => b.classList.toggle("on", b.dataset.os === helpOs));
  $("guide").innerHTML = GUIDE[helpOs].map(([t, d]) => "<li><div><b>" + t + "</b><span>" + d + "</span></div></li>").join("");
  const open = new Set([...document.querySelectorAll("#faq details[open]")].map(d => d.dataset.i));
  $("faq").innerHTML = FAQ.map(([q, a], i) => '<details data-i="' + i + '"' + (open.has(String(i)) ? " open" : "") + "><summary>" + q + '</summary><div class="ans">' + a[helpOs] + "</div></details>").join("");
}
document.querySelectorAll("#osSeg button").forEach(b => b.onclick = () => { helpOs = b.dataset.os; renderHelp(); });
renderHelp();

/* ───── first-run tutorial ───── */
const TOUR = [
  ["#tourTarget", "This is your Discord", "R9inycord found the Discord on this computer. Stable is the normal one. Press Change if you use PTB or Canary."],
  ["#methods", "Pick what to do", "Install the first time. Use Repair if a Discord update removed R9inycord, and Uninstall to put Discord back to normal."],
  ["#go", "Press the button", "Discord closes for a moment and reopens with R9inycord. Then open User Settings and look for R9inycord on the left."],
  ['#nav [data-page="help"]', "Help is always here", "Step-by-step guides for Windows and Mac, and fixes for when something doesn't work."]
];
let tourAt = -1;
function placeTour() {
  const [sel, title, text] = TOUR[tourAt];
  const el = document.querySelector(sel);
  if (!el) return endTour();
  el.scrollIntoView({ block: "nearest" });
  const r = el.getBoundingClientRect(), pad = 6;
  Object.assign($("tourHole").style, { left: r.left - pad + "px", top: r.top - pad + "px", width: r.width + pad * 2 + "px", height: r.height + pad * 2 + "px" });
  $("tourStep").textContent = (tourAt + 1) + " of " + TOUR.length;
  $("tourTitle").textContent = title; $("tourText").textContent = text;
  $("tourNext").textContent = tourAt === TOUR.length - 1 ? "Got it" : "Next";
  const card = $("tourCard"), cw = 320, ch = card.offsetHeight || 170;
  let top = r.bottom + 16; if (top + ch > innerHeight - 12) top = Math.max(12, r.top - ch - 16);
  const left = Math.min(Math.max(12, r.left + r.width / 2 - cw / 2), innerWidth - cw - 12);
  card.style.top = top + "px"; card.style.left = left + "px";
}
function startTour() { showPage("install"); tourAt = 0; $("tour").hidden = false; requestAnimationFrame(placeTour); $("tourNext").focus(); }
function endTour() { $("tour").hidden = true; tourAt = -1; try { localStorage.setItem("r9-tour-done", "1"); } catch {} }
$("tourNext").onclick = () => { if (++tourAt >= TOUR.length) endTour(); else placeTour(); };
$("tourSkip").onclick = endTour;
$("replayTour").onclick = startTour;
addEventListener("resize", () => { if (tourAt >= 0) placeTour(); });
addEventListener("keydown", e => { if (e.key === "Escape" && tourAt >= 0) endTour(); });

load()
  .then(() => { let done = false; try { done = localStorage.getItem("r9-tour-done") === "1"; } catch {} if (!done) setTimeout(startTour, 600); })
  .catch(e => toast("err", esc(e.message)));
moveGlow();
