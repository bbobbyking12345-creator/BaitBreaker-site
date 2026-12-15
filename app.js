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
let snowAnimFrame = null;

// Initialization after DOM Load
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

  introFadeTimer = setTimeout(function() {
    splash.classList.add("intro-fade-out");
  }, 2550);

  introHideTimer = setTimeout(function() {
    splash.classList.remove("active", "is-playing", "intro-fade-out");
  }, 3020);
}

function skipIntroSplash() {
  const splash = document.getElementById("bb-intro-splash");
  if (!splash) return;
  clearIntroTimers();
  splash.classList.add("intro-fade-out");
  introHideTimer = setTimeout(function() {
    splash.classList.remove("active", "is-playing", "intro-fade-out");
  }, 350);
}

function replayIntroSplash() {
  playIntroSplash();
}

function initSplashIntro() {
  const rawHash = window.location.hash || "";
  const isDeepLink = rawHash.includes("access_token") ||
    rawHash.startsWith("#ticket=") ||
    rawHash === "#dashboard" ||
    rawHash === "#report" ||
    rawHash === "#mytickets" ||
    rawHash === "#reviewer";
  if (!isDeepLink) {
    playIntroSplash();
  }
}

function initChristmasSnow() {
  const canvas = document.getElementById("xmas-snow-canvas");
  if (!canvas) return;
  const ctx = canvas.getContext("2d");

  function resizeCanvas() {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
  }
  window.addEventListener("resize", resizeCanvas);
  resizeCanvas();

  const particleCount = Math.min(55, Math.floor(window.innerWidth / 24));
  snowParticles = [];
  for (let i = 0; i < particleCount; i++) {
    snowParticles.push({
      x: Math.random() * canvas.width,
      y: Math.random() * canvas.height,
      radius: Math.random() * 2.2 + 0.8,
      density: Math.random() * particleCount,
      speedY: Math.random() * 0.9 + 0.4,
      speedX: Math.random() * 0.6 - 0.3,
      alpha: Math.random() * 0.6 + 0.25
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

      p.y += p.speedY;
      p.x += Math.sin(p.y * 0.015) * 0.5 + p.speedX;

      if (p.y > canvas.height + 5) {
        p.y = -5;
        p.x = Math.random() * canvas.width;
      }
      if (p.x > canvas.width + 5) p.x = -5;
      else if (p.x < -5) p.x = canvas.width + 5;
    }
    snowAnimFrame = requestAnimationFrame(renderSnow);
  }
  renderSnow();
}

function statusBadge(st) {
  const labels = {
    queued: "🟡 Queued",
    seen: "🔵 Seen",
    awaiting_evidence: "🟠 Awaiting Proof",
    approved: "🟢 Approved",
    dismissed: "⚫ Dismissed"
  };
  return '<span class="st-badge ' + esc("st-" + (st || "queued")) + '">' + (labels[st] || esc(st)) + '</span>';
}

function sourceLabel(src) {
  const m = {
    website: "🌐 Website",
    discord_report: "📩 /report",
    autoscan: "🤖 AutoScan",
    scam_check_ctx: "🔍 Scam Check",
    github_import: "📦 GitHub Import"
  };
  return m[src] || src || "website";
}

function revokeBlobUrls() {
  activeBlobUrls.forEach(function(u) { try { URL.revokeObjectURL(u); } catch (e) {} });
  activeBlobUrls = [];
}

function toggleMobileNav() {
  document.getElementById("mobile-nav-drawer").classList.toggle("open");
}

function closeMobileNav() {
  document.getElementById("mobile-nav-drawer").classList.remove("open");
}

function toggleMobileSidebar() {
  const body = document.getElementById("dash-sidebar-body");
  const open = body.classList.toggle("open");
  document.getElementById("sb-mob-arrow").textContent = open ? "▲" : "▼";
}

function toggleOwnerAnnouncer() {
  const box = document.getElementById("rev-owner-embed-box");
  if (!box) return;
  box.style.display = box.style.display === "none" ? "block" : "none";
  if (box.style.display === "block") {
    box.scrollIntoView({ behavior: "smooth", block: "start" });
  }
}

function switchTab(tabId) {
  document.querySelectorAll(".top-tab").forEach(function(b) {
    b.classList.toggle("active", b.dataset.tab === tabId);
  });
  document.querySelectorAll(".page-view").forEach(function(p) {
    p.classList.toggle("active", p.id === "tab-" + tabId);
  });
  if (tabId === "mytickets" && currentToken) loadMyTickets();
}

function inviteBot(guildId) {
  let url = DISCORD_BASE + "/oauth2/authorize?client_id=" + CLIENT_ID + "&permissions=8&scope=bot%20applications.commands";
  if (guildId) url += "&guild_id=" + guildId;
  window.open(url, "_blank", "noopener");
}

function installUserApp() {
  window.open(DISCORD_BASE + "/oauth2/authorize?client_id=" + CLIENT_ID + "&integration_type=1&scope=applications.commands", "_blank", "noopener");
}

function openSupport(e) {
  if (e) e.preventDefault();
  window.open(["https://", "discord", ".gg/QJd9zjSY7U"].join(""), "_blank", "noopener");
}

function loginWithDiscord() {
  if (window.location.hash.startsWith("#ticket=")) {
    sessionStorage.setItem("bb_pending_ticket", window.location.hash.slice(8));
  } else {
    sessionStorage.removeItem("bb_pending_ticket");
  }
  const url = DISCORD_BASE + "/oauth2/authorize?client_id=" + CLIENT_ID +
    "&redirect_uri=" + encodeURIComponent(REDIRECT_URI) +
    "&response_type=token&scope=" + encodeURIComponent("identify guilds");
  window.location.assign(url);
}

function logoutDiscord() {
  localStorage.removeItem("bb_token");
  sessionStorage.removeItem("bb_pending_ticket");
  window.location.hash = "";
  window.location.reload();
}

function toggleProfileMenu(forceState) {
  const dd = document.getElementById("profile-dropdown");
  if (!dd) return;
  dd.style.display = (typeof forceState === "boolean")
    ? (forceState ? "block" : "none")
    : (dd.style.display === "block" ? "none" : "block");
}

document.addEventListener("click", function(e) {
  const navAuth = document.getElementById("nav-auth");
  if (navAuth && !navAuth.contains(e.target)) toggleProfileMenu(false);
});

function attachProfileDropdown(isReviewer, isOwner) {
  const navAuth = document.getElementById("nav-auth");
  if (!navAuth || document.getElementById("profile-dropdown")) return;
  navAuth.style.cursor = "pointer";
  navAuth.onclick = function(e) {
    if (!e.target.closest("#profile-dropdown")) toggleProfileMenu();
  };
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

function renderLatestUpdateCard(u) {
  if (!u) return;
  const card = document.getElementById("latest-update-card");
  if (!card) return;
  const titleEl = document.getElementById("lu-title");
  const descEl = document.getElementById("lu-desc");
  const dateEl = document.getElementById("lu-date");
  const footerEl = document.getElementById("lu-footer");
  const imgEl = document.getElementById("lu-img");

  const col = /^#[0-9a-f]{6}$/i.test(String(u.color || "")) ? u.color : "#ef4444";
  card.style.borderLeftColor = col;

  if (titleEl) titleEl.textContent = u.title || "📢 Latest Update";
  if (descEl) descEl.innerHTML = formatUpdateMarkdown(u.description || "");
  if (dateEl) dateEl.textContent = u.updated_at ? fmtDate(u.updated_at) : "Live";
  if (footerEl) footerEl.textContent = u.footer || "BaitBreaker Official Update";

  const imgHref = safeUrl(u.image_url);
  if (imgEl) {
    if (imgHref) {
      imgEl.src = imgHref;
      imgEl.style.display = "block";
    } else {
      imgEl.style.display = "none";
      imgEl.src = "";
    }
  }
}

async function loadLatestUpdate() {
  try {
    const res = await fetch(API_BASE + "/api/latest-update");
    if (!res.ok) return;
    const u = await res.json();
    renderLatestUpdateCard(u);

    const chanInput = document.getElementById("emb-chan");
    const titleInput = document.getElementById("emb-title");
    const descInput = document.getElementById("emb-desc");
    const footerInput = document.getElementById("emb-footer");
    const imgInput = document.getElementById("emb-img");
    if (chanInput && !chanInput.value && u.auto_sync_channel_id) chanInput.value = u.auto_sync_channel_id;
    if (titleInput && !titleInput.value && u.title) titleInput.value = u.title;
    if (descInput && !descInput.value && u.description) descInput.value = u.description;
    if (footerInput && u.footer) footerInput.value = u.footer;
    if (imgInput && !imgInput.value && u.image_url) imgInput.value = u.image_url;
  } catch (e) {}
}

async function loadPublicStats() {
  try {
    const res = await fetch(API_BASE + "/api/public-stats");
    if (!res.ok) return;
    const data = await res.json();
    document.getElementById("pub-servers").textContent = (data.server_count || 0).toLocaleString();
    document.getElementById("pub-members").textContent = (data.total_members || 0).toLocaleString();
    document.getElementById("pub-blacklisted").textContent = (data.total_blacklisted || 0).toLocaleString();

    if (data.servers && data.servers.length) {
      const pillsHtml = data.servers.map(function(s) {
        const initials = esc(s.name.slice(0, 2).toUpperCase());
        const img = s.icon ? '<img src="' + esc(s.icon) + '" alt="" onerror="this.outerHTML=\'<div class=srv-pill-fb>' + initials + '</div>\'" />' : '<div class="srv-pill-fb">' + initials + '</div>';
        return '<div class="srv-pill">' + img + '<div><div style="font-weight:750;font-size:0.86rem;">' + esc(s.name) + '</div><div style="font-size:0.74rem;color:#34d399;">👥 ' + s.members.toLocaleString() + ' members</div></div></div>';
      }).join("");
      document.getElementById("pub-marquee-track").innerHTML = pillsHtml + pillsHtml;
      document.getElementById("pub-marquee-wrap").style.display = "block";
    }

    const badgesEl = document.getElementById("pub-threat-badges");
    badgesEl.innerHTML = (data.threat_summary && data.threat_summary.length)
      ? data.threat_summary.map(function(t) { return '<span class="threat-badge">🚨 ' + t.count.toLocaleString() + ' ' + esc(t.platform) + '</span>'; }).join("")
      : '<span class="threat-badge">🛡️ 0 ACTIVE THREATS</span>';

    const listEl = document.getElementById("pub-threat-list");
    if (data.recent_threats && data.recent_threats.length) {
      listEl.innerHTML = data.recent_threats.map(function(r) {
        return '<div class="threat-item"><div style="display:flex;justify-content:space-between;margin-bottom:4px;"><strong style="color:#fca5a5;">[' + esc(r.platform) + ']</strong><span style="color:#f87171;font-weight:800;">Risk ' + r.score + '/100</span></div><div style="color:var(--muted);">' + esc(r.reason) + '</div></div>';
      }).join("");
    }
  } catch (e) { console.error(e); }
}

async function loadPublicRadar() {
  try {
    const res = await fetch(API_BASE + "/api/public-radar");
    if (!res.ok) return;
    const d = await res.json();
    const gs = d.graph_stats || {};
    document.getElementById("pub-radar-stats").textContent =
      "🕸️ " + (gs.total_nodes || 0).toLocaleString() + " Graph Nodes • " + (gs.syndicate_rings || 0) + " Syndicate Rings • " + (gs.domains || 0).toLocaleString() + " Domains";
    document.getElementById("pub-radar-trends").innerHTML = (d.trends && d.trends.length) ? d.trends.map(function(t) {
      const badge = t.delta_pct > 0 ? '<span style="color:#f87171;font-weight:800;">▲ +' + t.delta_pct + '%</span>' : (t.delta_pct < 0 ? '<span style="color:#34d399;font-weight:800;">▼ ' + t.delta_pct + '%</span>' : '<span style="color:var(--muted);">● Steady</span>');
      return '<div style="display:flex;justify-content:space-between;gap:8px;align-items:center;"><span>' + esc(t.category) + ' <span style="color:var(--muted);">(' + t.this_week + ')</span></span>' + badge + '</div>';
    }).join("") : '<div style="color:var(--muted);">No recent reports logged yet.</div>';
    document.getElementById("pub-radar-domains").innerHTML = (d.top_domains && d.top_domains.length) ? d.top_domains.map(function(dm) {
      return '<div style="display:flex;justify-content:space-between;gap:8px;"><code class="code-pill">' + esc(dm.domain) + '</code><span style="color:#fca5a5;font-weight:700;">' + dm.linked_profiles + ' hit(s)</span></div>';
    }).join("") : '<div style="color:var(--muted);">No malicious domains indexed yet.</div>';
  } catch (e) { console.error(e); }
}
