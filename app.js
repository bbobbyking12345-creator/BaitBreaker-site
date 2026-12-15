const CLIENT_ID = "1576352151888855050";
const REDIRECT_URI = window.location.origin + "/";
const DISCORD_BASE = ["https://", "discord", ".com"].join("");
const DISCORD_CDN = ["https://", "cdn.", "discordapp", ".com"].join("");
const API_BASE = ["https://", "baitbreaker-api.", "onrender", ".com"].join("");

let currentToken = null;
let currentUserMe = null;
let activeGuild = null;
let reviewerTeam = [];
let activeTicketRef = null;
let activeTicketData = null;
let activeProfileId = null;
let reportSelectedFiles = [];
let replySelectedFiles = [];
let activeBlobUrls = [];
let latestAuditData = null;
let latestPresetOpts = null;
let introFadeTimer = null;
let introHideTimer = null;
let authRetryTimer = null;
let authRetryAttempts = 0;
let snowParticles = [];

document.addEventListener("DOMContentLoaded", function() {
    initSplashIntro();
    initChristmasSnow();
    loadPublicStats();
    loadPublicRadar();
    loadLatestUpdate();
    initAuth();
});

function esc(s) {
  return String(s ?? "").replace(/[&<>"']/g, function(c) {
    return { "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" }[c];
  });
}

function safeUrl(u) {
  const s = String(u || "").trim();
  return /^https?:\/\//i.test(s) ? s : "";
}

function fmtDate(iso) {
  if (!iso) return "—";
  try { return new Date(iso).toLocaleString(); } catch (e) { return iso; }
}

function formatUpdateMarkdown(raw) {
  let html = esc(raw || "");
  html = html.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  html = html.replace(/`([^`]+)`/g, '<code class="code-pill">$1</code>');
  return html;
}

function clearIntroTimers() {
  if (introFadeTimer) { clearTimeout(introFadeTimer); introFadeTimer = null; }
  if (introHideTimer) { clearTimeout(introHideTimer); introHideTimer = null; }
}

function playIntroSplash() {
  const splash = document.getElementById("bb-intro-splash");
  if (!splash) return;
  clearIntroTimers();
  splash.classList.remove("intro-fade-out", "is-playing", "active");
  void splash.offsetWidth;
  splash.classList.add("active", "is-playing");
  introFadeTimer = setTimeout(function() { splash.classList.add("intro-fade-out"); }, 2550);
  introHideTimer = setTimeout(function() { splash.classList.remove("active", "is-playing", "intro-fade-out"); }, 3020);
}

function skipIntroSplash() {
  const splash = document.getElementById("bb-intro-splash");
  if (!splash) return;
  clearIntroTimers();
  splash.classList.add("intro-fade-out");
  introHideTimer = setTimeout(function() { splash.classList.remove("active", "is-playing", "intro-fade-out"); }, 350);
}

function replayIntroSplash() { playIntroSplash(); }

function initSplashIntro() {
  const rawHash = window.location.hash || "";
  const isDeepLink = rawHash.includes("access_token") || rawHash.startsWith("#ticket=") || rawHash === "#dashboard" || rawHash === "#report" || rawHash === "#mytickets" || rawHash === "#reviewer";
  if (!isDeepLink) playIntroSplash();
}

function initChristmasSnow() {
  const canvas = document.getElementById("xmas-snow-canvas");
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  function resizeCanvas() { canvas.width = window.innerWidth; canvas.height = window.innerHeight; }
  window.addEventListener("resize", resizeCanvas);
  resizeCanvas();
  const particleCount = Math.min(55, Math.floor(window.innerWidth / 24));
  snowParticles = [];
  for (let i = 0; i < particleCount; i++) {
    snowParticles.push({
      x: Math.random() * canvas.width, y: Math.random() * canvas.height,
      radius: Math.random() * 2.2 + 0.8, density: Math.random() * particleCount,
      speedY: Math.random() * 0.9 + 0.4, speedX: Math.random() * 0.6 - 0.3, alpha: Math.random() * 0.6 + 0.25
    });
  }
  function renderSnow() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    for (let i = 0; i < snowParticles.length; i++) {
      const p = snowParticles[i];
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2, false);
      ctx.fillStyle = "rgba(255, 255, 255, " + p.alpha + ")";
      ctx.fill();
      p.y += p.speedY; p.x += Math.sin(p.y * 0.015) * 0.5 + p.speedX;
      if (p.y > canvas.height + 5) { p.y = -5; p.x = Math.random() * canvas.width; }
      if (p.x > canvas.width + 5) p.x = -5; else if (p.x < -5) p.x = canvas.width + 5;
    }
    requestAnimationFrame(renderSnow);
  }
  renderSnow();
}

function statusBadge(st) {
  const labels = { queued: "🟡 Queued", seen: "🔵 Seen", awaiting_evidence: "🟠 Awaiting Proof", approved: "🟢 Approved", dismissed: "⚫ Dismissed" };
  return '<span class="st-badge ' + esc("st-" + (st || "queued")) + '">' + (labels[st] || esc(st)) + '</span>';
}

function sourceLabel(src) {
  const m = { website: "🌐 Website", discord_report: "📩 /report", autoscan: "🤖 AutoScan", scam_check_ctx: "🔍 Scam Check", github_import: "📦 GitHub Import" };
  return m[src] || src || "website";
}

function revokeBlobUrls() {
  activeBlobUrls.forEach(function(u) { try { URL.revokeObjectURL(u); } catch (e) {} });
  activeBlobUrls = [];
}

function toggleMobileNav() { document.getElementById("mobile-nav-drawer").classList.toggle("open"); }
function closeMobileNav() { document.getElementById("mobile-nav-drawer").classList.remove("open"); }
function toggleMobileSidebar() {
  const body = document.getElementById("dash-sidebar-body");
  const open = body.classList.toggle("open");
  document.getElementById("sb-mob-arrow").textContent = open ? "▲" : "▼";
}

function toggleOwnerAnnouncer() {
  const box = document.getElementById("rev-owner-embed-box");
  if (box) {
    box.style.display = box.style.display === "none" ? "block" : "none";
    if (box.style.display === "block") box.scrollIntoView({ behavior: "smooth", block: "start" });
  }
}

function switchTab(tabId) {
  document.querySelectorAll(".top-tab").forEach(function(b) { b.classList.toggle("active", b.dataset.tab === tabId); });
  document.querySelectorAll(".page-view").forEach(function(p) { p.classList.toggle("active", p.id === "tab-" + tabId); });
  if (tabId === "mytickets" && currentToken) loadMyTickets();
  if (tabId === "leaderboard") loadCommunityLeaderboard();
  if (tabId === "wiki") renderWikiArticle("setup");
  if (tabId === "embedbuilder") updateEmbedPreview();
}

function inviteBot(guildId) {
  let url = DISCORD_BASE + "/oauth2/authorize?client_id=" + CLIENT_ID + "&permissions=8&scope=bot%20applications.commands";
  if (guildId) url += "&guild_id=" + guildId;
  window.open(url, "_blank", "noopener");
}

function installUserApp() { window.open(DISCORD_BASE + "/oauth2/authorize?client_id=" + CLIENT_ID + "&integration_type=1&scope=applications.commands", "_blank", "noopener"); }
function openSupport(e) { if (e) e.preventDefault(); window.open(["https://", "discord", ".gg/QJd9zjSY7U"].join(""), "_blank", "noopener"); }
function loginWithDiscord() {
  if (window.location.hash.startsWith("#ticket=")) sessionStorage.setItem("bb_pending_ticket", window.location.hash.slice(8));
  else sessionStorage.removeItem("bb_pending_ticket");
  window.location.assign(DISCORD_BASE + "/oauth2/authorize?client_id=" + CLIENT_ID + "&redirect_uri=" + encodeURIComponent(REDIRECT_URI) + "&response_type=token&scope=" + encodeURIComponent("identify guilds"));
}
function logoutDiscord() { localStorage.removeItem("bb_token"); sessionStorage.removeItem("bb_pending_ticket"); window.location.hash = ""; window.location.reload(); }

function toggleProfileMenu(forceState) {
  const dd = document.getElementById("profile-dropdown");
  if (!dd) return;
  dd.style.display = (typeof forceState === "boolean") ? (forceState ? "block" : "none") : (dd.style.display === "block" ? "none" : "block");
}

document.addEventListener("click", function(e) {
  const navAuth = document.getElementById("nav-auth");
  if (navAuth && !navAuth.contains(e.target)) toggleProfileMenu(false);
});

function attachProfileDropdown(isReviewer, isOwner) {
  const navAuth = document.getElementById("nav-auth");
  if (!navAuth || document.getElementById("profile-dropdown")) return;
  navAuth.style.cursor = "pointer";
  navAuth.onclick = function(e) { if (!e.target.closest("#profile-dropdown")) toggleProfileMenu(); };
  const dd = document.createElement("div");
  dd.id = "profile-dropdown";
  dd.style.cssText = "display:none; position:absolute; right:0; top:46px; min-width:225px; background:#0d121d; border:1px solid var(--border); border-radius:12px; padding:8px; box-shadow:0 12px 32px rgba(0,0,0,0.75); z-index:999;";
  dd.innerHTML = 
    (isReviewer ? '<button type="button" style="width:100%; text-align:left; background:rgba(239,68,68,0.14); border:1px solid rgba(239,68,68,0.35); color:#fca5a5; padding:9px 11px; border-radius:8px; font-weight:750; font-size:0.85rem; cursor:pointer; margin-bottom:6px;" onclick="openReviewerTab(\'analytics\'); toggleProfileMenu(false);">🛡️ Threat Team Panel</button>' : '') +
    (isOwner ? '<button type="button" style="width:100%; text-align:left; background:rgba(88,101,242,0.15); border:1px solid rgba(88,101,242,0.35); color:#a5b4fc; padding:9px 11px; border-radius:8px; font-weight:750; font-size:0.85rem; cursor:pointer; margin-bottom:6px;" onclick="openReviewerTab(\'profiles\'); toggleOwnerAnnouncer(); toggleProfileMenu(false);">📢 Owner Update Announcer</button>' : '') +
    '<button type="button" style="width:100%; text-align:left; background:transparent; border:none; color:#e2e8f0; padding:8px 11px; border-radius:8px; font-weight:650; font-size:0.85rem; cursor:pointer;" onclick="switchTab(\'mytickets\'); toggleProfileMenu(false);">🎫 My Tickets</button>' +
    '<button type="button" style="width:100%; text-align:left; background:transparent; border:none; color:#e2e8f0; padding:8px 11px; border-radius:8px; font-weight:650; font-size:0.85rem; cursor:pointer;" onclick="switchTab(\'dashboard\'); toggleProfileMenu(false);">⚙️ Server Dashboard</button>' +
    '<button type="button" style="width:100%; text-align:left; background:transparent; border:none; color:#f87171; padding:8px 11px; border-radius:8px; font-weight:650; font-size:0.85rem; cursor:pointer;" onclick="logoutDiscord()">🚪 Logout</button>';
  navAuth.appendChild(dd);
}

async function initAuth() {
  const rawHash = window.location.hash || "";
  let token = new URLSearchParams(rawHash.slice(1)).get("access_token") || localStorage.getItem("bb_token");
  if (!token) return;
  currentToken = token;
  try {
    const uRes = await fetch(DISCORD_BASE + "/api/v10/users/@me", { headers: { Authorization: "Bearer " + token } });
    if (!uRes.ok) return logoutDiscord();
    const user = await uRes.json();
    const av = user.avatar ? DISCORD_CDN + "/avatars/" + user.id + "/" + user.avatar + ".png" : DISCORD_CDN + "/embed/avatars/0.png";
    document.getElementById("nav-auth").innerHTML = '<div class="user-chip"><img src="' + esc(av) + '" alt="" /><span>' + esc(user.global_name || user.username) + '</span></div>';
    
    const meRes = await fetch(API_BASE + "/api/me", { headers: { Authorization: "Bearer " + token } });
    currentUserMe = meRes.ok ? await meRes.json() : { id: user.id };
    
    const isOwner = Boolean(currentUserMe.is_owner);
    const isRev = Boolean(currentUserMe.is_reviewer);
    attachProfileDropdown(isRev, isOwner);
    if (isRev) {
      document.getElementById("nav-rev-btn").style.display = "inline-block";
      document.getElementById("mob-rev-btn").style.display = "block";
    }
  } catch(e) {}
}

async function loadPublicStats() { /* ... implementation as before ... */ }
async function loadPublicRadar() { /* ... implementation as before ... */ }
async function runPublicCheck() { /* ... implementation as before ... */ }
async function submitWebsiteReport(e) { /* ... implementation as before ... */ }
async function loadMyTickets() { /* ... implementation as before ... */ }
async function openTicketModal(ticketRef) { /* ... implementation as before ... */ }
async function renderTicketModal(t) { /* ... implementation as before ... */ }
async function sendTicketReply(e) { /* ... implementation as before ... */ }
async function loadLatestUpdate() { /* ... implementation as before ... */ }
function renderLatestUpdateCard(u) { /* ... implementation as before ... */ }
