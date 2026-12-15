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

async function initAuth() {
  if (authRetryTimer) {
    clearTimeout(authRetryTimer);
    authRetryTimer = null;
  }

  const rawHash = window.location.hash || "";
  const hashParams = new URLSearchParams(rawHash.slice(1));
  let token = hashParams.get("access_token") || localStorage.getItem("bb_token");

  let pendingTicket = "";
  if (hashParams.get("access_token")) {
    pendingTicket = (sessionStorage.getItem("bb_pending_ticket") || "").trim();
    sessionStorage.removeItem("bb_pending_ticket");
    localStorage.setItem("bb_token", token);
    history.replaceState(null, "", window.location.pathname + (pendingTicket ? "#ticket=" + encodeURIComponent(pendingTicket) : "#dashboard"));
    if (!pendingTicket) switchTab("dashboard");
  } else {
    sessionStorage.removeItem("bb_pending_ticket");
    if (rawHash.startsWith("#ticket=")) {
      pendingTicket = decodeURIComponent(rawHash.slice(8)).trim();
    } else if (rawHash === "#dashboard") {
      switchTab("dashboard");
    } else if (rawHash === "#report") {
      switchTab("report");
    } else if (rawHash === "#mytickets") {
      switchTab("mytickets");
    }
  }

  if (!token) {
    if (pendingTicket) {
      sessionStorage.setItem("bb_pending_ticket", pendingTicket);
      switchTab("mytickets");
    }
    return;
  }
  currentToken = token;

  const srvGrid = document.getElementById("servers-grid");
  if (srvGrid) {
    srvGrid.innerHTML =
      '<div style="grid-column:1/-1; text-align:center; padding:32px 16px; color:var(--muted); font-weight:650;">' +
        '<div style="font-size:1.5rem; margin-bottom:8px;">⏳</div>' +
        '<div>Connecting to BaitBreaker API &amp; syncing servers...</div>' +
        '<div style="font-size:0.78rem; opacity:0.75; margin-top:4px;">(If Render is waking from sleep, this connects automatically)</div>' +
      '</div>';
  }

  try {
    const [uRes, gRes] = await Promise.all([
      fetch(DISCORD_BASE + "/api/v10/users/@me", { headers: { Authorization: "Bearer " + token } }),
      fetch(DISCORD_BASE + "/api/v10/users/@me/guilds", { headers: { Authorization: "Bearer " + token } })
    ]);

    if (uRes.status === 401 || gRes.status === 401) {
      return logoutDiscord();
    }

    const user = uRes.ok ? await uRes.json() : null;
    const guilds = gRes.ok ? await gRes.json() : [];

    if (!user) {
      authRetryTimer = setTimeout(initAuth, 3000);
      return;
    }

    const av = user.avatar
      ? DISCORD_CDN + "/avatars/" + user.id + "/" + user.avatar + ".png"
      : DISCORD_CDN + "/embed/avatars/0.png";
    document.getElementById("nav-auth").innerHTML =
      '<div class="user-chip"><img src="' + esc(av) + '" alt="" /><span>' + esc(user.global_name || user.username) + '</span></div>';

    let meRes = null;
    try {
      meRes = await fetch(API_BASE + "/api/me", { headers: { Authorization: "Bearer " + token } });
    } catch (e) {
      meRes = null;
    }

    if (!meRes || meRes.status === 503 || meRes.status === 502) {
      authRetryAttempts++;
      const waitSec = Math.min(8, 2 + authRetryAttempts * 2);
      if (srvGrid) {
        srvGrid.innerHTML =
          '<div style="grid-column:1/-1; text-align:center; padding:32px 16px; color:#fbbf24; font-weight:650;">' +
            '<div style="font-size:1.6rem; margin-bottom:8px;">⏳</div>' +
            '<div>BaitBreaker API is waking up on Render...</div>' +
            '<div style="font-size:0.8rem; color:var(--muted); margin-top:4px;">Retrying automatically in ' + waitSec + ' seconds (attempt ' + authRetryAttempts + ')</div>' +
          '</div>';
      }
      authRetryTimer = setTimeout(initAuth, waitSec * 1000);
      return;
    }

    authRetryAttempts = 0;
    currentUserMe = meRes.ok ? await meRes.json() : { id: user.id, is_owner: false, is_reviewer: false };

    let botIds = [];
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const botRes = await fetch(API_BASE + "/api/bot-guilds", {
          headers: { Authorization: "Bearer " + token }
        });
        if (botRes.ok) {
          const botData = await botRes.json().catch(() => ({}));
          if (Array.isArray(botData.guild_ids)) {
            botIds = botData.guild_ids;
            break;
          }
        } else if (botRes.status === 503) {
          await new Promise(r => setTimeout(r, 2000));
          continue;
        }
      } catch (err) {
        await new Promise(r => setTimeout(r, 1500));
      }
    }
    const botSet = new Set(botIds);

    const isOwner = Boolean(currentUserMe && (currentUserMe.is_owner || String(user.id) === "928841219730182184"));
    const isRev = Boolean(isOwner || (currentUserMe && currentUserMe.is_reviewer));

    attachProfileDropdown(isRev, isOwner);
    if (isRev) {
      document.getElementById("nav-rev-btn").style.display = "inline-block";
      document.getElementById("mob-rev-btn").style.display = "block";
    }
    if (isOwner) {
      const ownerBtn = document.getElementById("btn-owner-announcer-toggle");
      if (ownerBtn) ownerBtn.style.display = "inline-flex";
      const ownerBox = document.getElementById("rev-owner-embed-box");
      if (ownerBox) ownerBox.style.display = "block";
    }

    document.getElementById("report-locked").style.display = "none";
    document.getElementById("report-form-card").style.display = "block";
    document.getElementById("mytickets-locked").style.display = "none";
    document.getElementById("mytickets-unlocked").style.display = "block";

    const adminGuilds = guilds.filter(function(g) {
      return g.owner || (BigInt(g.permissions) & 0x20n) === 0x20n || (BigInt(g.permissions) & 0x8n) === 0x8n;
    }).sort(function(a, b) {
      return (botSet.has(b.id) ? 1 : 0) - (botSet.has(a.id) ? 1 : 0);
    });

    renderServersGrid(adminGuilds, botSet);
    document.getElementById("dash-locked").style.display = "none";
    document.getElementById("dash-unlocked").style.display = "block";

    if (typeof checkOwnerAccess === "function") {
      checkOwnerAccess().catch(() => {});
    }

    if (pendingTicket) {
      if (isRev && typeof openReviewerTab === "function") {
        openReviewerTab("inbox");
      } else {
        switchTab("mytickets");
      }
      openTicketModal(pendingTicket);
    } else if (document.getElementById("tab-mytickets").classList.contains("active")) {
      loadMyTickets();
    }
  } catch (e) {
    authRetryTimer = setTimeout(initAuth, 5000);
  }
}

window.addEventListener("hashchange", function() {
  const h = window.location.hash || "";
  if (h.startsWith("#ticket=") && h.slice(8).trim() && currentToken) {
    openTicketModal(decodeURIComponent(h.slice(8)).trim());
  }
});

function renderServersGrid(guilds, botSet) {
  const grid = document.getElementById("servers-grid");
  grid.innerHTML = guilds.map(function(g) {
    const inBot = botSet.has(g.id);
    const iconUrl = g.icon ? DISCORD_CDN + "/icons/" + g.id + "/" + g.icon + ".png" : "";
    const iconHtml = iconUrl ? '<img src="' + esc(iconUrl) + '" alt="" />' : esc(g.name.slice(0, 2).toUpperCase());
    const roleHtml = g.owner ? '<span class="role-tag role-owner">👑 Owner</span>' : '<span class="role-tag role-mgr">🛠️ Manager</span>';
    const safeName = g.name.replace(/'/g, "\\'").replace(/"/g, "&quot;");
    return '<div class="srv-card ' + (inBot ? 'active-bot' : '') + '">' +
      '<div class="srv-head"><div class="srv-icon">' + iconHtml + '</div><div style="min-width:0;">' +
      '<div class="srv-title" title="' + esc(g.name) + '">' + esc(g.name) + '</div>' + roleHtml + '</div></div>' +
      (inBot
        ? '<button class="btn btn-danger btn-sm" onclick="openWorkspace(\'' + esc(g.id) + '\', \'' + safeName + '\', \'' + esc(iconUrl) + '\')">Manage →</button>'
        : '<button class="btn btn-ghost btn-sm" onclick="inviteBot(\'' + esc(g.id) + '\')">+ Add BaitBreaker</button>') +
    '</div>';
  }).join("");
}

function backToServers() {
  activeGuild = null;
  latestAuditData = null;
  latestPresetOpts = null;
  document.getElementById("view-workspace").style.display = "none";
  document.getElementById("view-servers").style.display = "block";
}

function openSection(secId, btn) {
  document.querySelectorAll(".sb-item").forEach(function(i) { i.classList.remove("active"); });
  if (btn) btn.classList.add("active");
  document.querySelectorAll(".ws-sec").forEach(function(s) { s.style.display = s.id === "sec-" + secId ? "block" : "none"; });
  if (window.innerWidth <= 860) {
    document.getElementById("dash-sidebar-body").classList.remove("open");
    document.getElementById("sb-mob-arrow").textContent = "▼";
  }
  if (secId === "audit" && !latestAuditData && activeGuild) {
    triggerServerAuditScan();
  }
  if (secId === "verify") {
    updateVerifyPreview();
  }
  if (secId === "splitlogs" && activeGuild) {
    loadLiveServerLogs();
  }
}

function filterSidebar(q) {
  q = q.toLowerCase();
  document.querySelectorAll(".sb-item").forEach(function(i) {
    i.style.display = i.textContent.toLowerCase().includes(q) ? "flex" : "none";
  });
}

function markSettingsDirty() {
  const bar = document.querySelector(".dash-save-bar");
  const dot = document.getElementById("save-dot");
  const msg = document.getElementById("save-msg");
  if (bar) bar.classList.add("is-dirty");
  if (dot) dot.className = "save-dot dirty";
  if (msg) {
    msg.style.color = "#fbbf24";
    msg.textContent = "Unsaved changes — click Save All Changes";
  }
}

function setSettingsSynced(text) {
  const bar = document.querySelector(".dash-save-bar");
  const dot = document.getElementById("save-dot");
  const msg = document.getElementById("save-msg");
  if (bar) bar.classList.remove("is-dirty");
  if (dot) dot.className = "save-dot synced";
  if (msg) {
    msg.style.color = "#6ee7b7";
    msg.textContent = text || "All server settings synced";
  }
}

function syncVerifiedRoleFromVerify(val) {
  const mainSel = document.getElementById("cfg-verified-role");
  if (mainSel) mainSel.value = val;
  markSettingsDirty();
  refreshOverview();
}

function syncVerifyRoleFromSettings(val) {
  const verSel = document.getElementById("cfg-verify-role-sync");
  if (verSel) verSel.value = val;
}

function updateVerifyPreview() {
  const srvName = (document.getElementById("sb-name") ? document.getElementById("sb-name").textContent : "this server").trim() || "this server";
  const titleEl = document.getElementById("ver-emb-title");
  const btnEl = document.getElementById("ver-emb-btn");
  const colorEl = document.getElementById("ver-emb-color");
  const descEl = document.getElementById("ver-emb-desc");

  const title = (titleEl ? titleEl.value.trim() : "") || "🛡️ BaitBreaker Security Checkpoint";
  const btnTxt = (btnEl ? btnEl.value.trim() : "") || "Verify Identity";
  const color = colorEl ? colorEl.value : "#2b2d31";
  const customDesc = descEl ? descEl.value.trim() : "";

  const defaultDesc =
    "Welcome to " + srvName + "! To keep our community safe from automated raid bots, token grabbers, and scammers, please complete a quick verification check.\n\n" +
    "Active Security Layers:\n" +
    "• 🔍 Global Threat Database Check\n" +
    "• ⏳ Account & Quarantine Screening\n" +
    "• 🔐 4-Digit Anti-Bot Challenge\n\n" +
    "Click 🛡️ " + btnTxt + " below to unlock full server access.";

  const vpTitle = document.getElementById("vp-title");
  const vpDesc = document.getElementById("vp-desc");
  const vpBtn = document.getElementById("vp-btn-lbl");
  const vpCard = document.getElementById("vp-card");

  if (vpTitle) vpTitle.textContent = title;
  if (vpDesc) vpDesc.textContent = customDesc || defaultDesc;
  if (vpBtn) vpBtn.textContent = btnTxt;
  if (vpCard) vpCard.style.borderLeftColor = color;
}

async function sendVerificationMessage() {
  if (!activeGuild || !currentToken) return;
  const chanId = document.getElementById("cfg-verify-chan").value;
  const vRoleId = document.getElementById("cfg-verify-role-sync").value;
  const statusEl = document.getElementById("ver-send-status");
  const btn = document.getElementById("btn-send-verify");

  if (!chanId) {
    statusEl.style.color = "#fbbf24";
    statusEl.textContent = "⚠️ Select a Target Channel first.";
    return;
  }
  if (!vRoleId) {
    statusEl.style.color = "#fbbf24";
    statusEl.textContent = "⚠️ Select a Verified Role to grant when users pass the check.";
    return;
  }

  btn.disabled = true;
  statusEl.style.color = "#94a3b8";
  statusEl.textContent = "⏳ Sending interactive verification embed to Discord...";

  const body = {
    channel_id: chanId,
    verified_role_id: vRoleId,
    title: document.getElementById("ver-emb-title").value.trim() || "🛡️ BaitBreaker Security Checkpoint",
    description: document.getElementById("ver-emb-desc").value.trim(),
    color: document.getElementById("ver-emb-color").value,
    button_label: document.getElementById("ver-emb-btn").value.trim() || "Verify Identity",
    lock_channel: document.getElementById("ver-lock-chan").checked
  };

  try {
    const res = await fetch(API_BASE + "/api/verify/send/" + activeGuild, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: "Bearer " + currentToken },
      body: JSON.stringify(body)
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      statusEl.style.color = "#f87171";
      statusEl.textContent = "❌ " + (data.detail || "Failed to send verification message.");
      return;
    }

    document.getElementById("cfg-verify-enabled").checked = true;
    document.getElementById("cfg-verified-role").value = vRoleId;
    const lockNote = data.channel_locked ? " (Channel locked read-only for @everyone)" : "";
    statusEl.style.color = "#34d399";
    statusEl.textContent = "✅ Verification panel sent to channel and saved!" + lockNote;
    setSettingsSynced("Verification module deployed & synced");
    refreshOverview();
  } catch (e) {
    statusEl.style.color = "#f87171";
    statusEl.textContent = "❌ Network error sending verification message.";
  } finally {
    btn.disabled = false;
  }
}

function toggleDigestChannelPicker() {
  const target = document.getElementById("cfg-digest-target").value;
  const wrap = document.getElementById("digest-chan-wrap");
  if (wrap) wrap.style.display = target === "channel" ? "block" : "none";
}

async function sendTestDigestNow() {
  if (!activeGuild || !currentToken) return;
  const statusEl = document.getElementById("digest-test-status");
  statusEl.style.color = "#94a3b8";
  statusEl.textContent = "⏳ Generating & sending test Weekly Safety Digest...";

  const target = document.getElementById("cfg-digest-target").value;
  const chanId = document.getElementById("cfg-digest-chan").value;

  try {
    const res = await fetch(API_BASE + "/api/digest/test/" + activeGuild, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: "Bearer " + currentToken },
      body: JSON.stringify({ digest_target: target, digest_chan_id: chanId })
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok) {
      statusEl.style.color = "#34d399";
      statusEl.textContent = "✅ Test digest successfully delivered to " + (data.destination || "destination") + "!";
    } else {
      statusEl.style.color = "#f87171";
      statusEl.textContent = "❌ " + (data.detail || "Failed to send test digest.");
    }
  } catch (e) {
    statusEl.style.color = "#f87171";
    statusEl.textContent = "❌ Network error sending test digest.";
  }
}

async function loadLiveServerLogs() {
  if (!activeGuild || !currentToken) return;
  const listEl = document.getElementById("live-server-logs-list");
  if (!listEl) return;
  const filterCat = document.getElementById("splitlog-filter-cat") ? document.getElementById("splitlog-filter-cat").value : "";
  listEl.innerHTML = '<div style="color:var(--muted);font-size:0.84rem;">⏳ Fetching live server events...</div>';

  try {
    const url = API_BASE + "/api/logs/" + activeGuild + (filterCat ? "?category=" + encodeURIComponent(filterCat) : "");
    const res = await fetch(url, { headers: { Authorization: "Bearer " + currentToken } });
    if (!res.ok) {
      listEl.innerHTML = '<div style="color:#f87171;font-size:0.84rem;">Could not load logs. Verify bot permissions.</div>';
      return;
    }
    const data = await res.json();
    const logs = data.logs || [];
    if (!logs.length) {
      listEl.innerHTML = '<div style="color:var(--muted);font-size:0.84rem;">No server events logged yet in this category. Events appear in real-time as changes occur.</div>';
      return;
    }

    const catBadges = {
      perms: '<span class="plat-pill" style="color:#fca5a5;">🛡️ PERMS</span>',
      channels: '<span class="plat-pill" style="color:#93c5fd;">📁 CHANNELS</span>',
      messages: '<span class="plat-pill" style="color:#f87171;">🗑️ MESSAGES</span>',
      members: '<span class="plat-pill" style="color:#fde047;">👋 MEMBERS</span>',
      bots: '<span class="plat-pill" style="color:#c084fc;">🤖 BOTS</span>',
      internal: '<span class="plat-pill" style="color:#34d399;">⚡ BAITBREAKER</span>'
    };

    listEl.innerHTML = logs.map(function(ev) {
      const badge = catBadges[ev.category] || '<span class="plat-pill">' + esc(ev.category.toUpperCase()) + '</span>';
      const actorTxt = ev.actor_name ? '<strong>' + esc(ev.actor_name) + '</strong> (' + esc(ev.actor_id) + ')' : 'Discord / System';
      const detailsTxt = JSON.stringify(ev.details || {});
      return '<div class="live-log-item">' +
        '<div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:4px;">' +
          '<div style="display:flex;align-items:center;gap:6px;">' + badge + '<strong style="font-size:0.86rem;color:#f1f5f9;">' + esc(ev.event_type) + '</strong></div>' +
          '<span style="font-size:0.75rem;color:var(--muted);">' + esc(fmtDate(ev.created_at)) + '</span>' +
        '</div>' +
        '<div style="font-size:0.8rem;color:var(--muted);margin-bottom:3px;">Actor: ' + actorTxt + (ev.target_name ? ' • Target: <strong>' + esc(ev.target_name) + '</strong>' : '') + '</div>' +
        '<div class="live-log-details">' + esc(detailsTxt) + '</div>' +
      '</div>';
    }).join("");
  } catch (e) {
    listEl.innerHTML = '<div style="color:#f87171;font-size:0.84rem;">Network error fetching live server logs.</div>';
  }
}

async function exportServerLogs(format) {
  if (!activeGuild || !currentToken) return;
  const ext = format === "json" ? "json" : "txt";
  const url = API_BASE + "/api/logs/" + activeGuild + "/export?format=" + ext;
  try {
    const res = await fetch(url, { headers: { Authorization: "Bearer " + currentToken } });
    if (!res.ok) {
      alert("Failed to export logs. Verify permissions.");
      return;
    }
    const blob = await res.blob();
    const downloadUrl = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = downloadUrl;
    a.download = "baitbreaker-audit-logs-" + activeGuild + "." + ext;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function() { URL.revokeObjectURL(downloadUrl); }, 1500);
  } catch (e) {
    alert("Network error exporting logs.");
  }
}

async function refreshWorkspaceMetaAndConfig(gid) {
  try {
    const [metaRes, cfgRes] = await Promise.all([
      fetch(API_BASE + "/api/guild-meta/" + gid, { headers: { Authorization: "Bearer " + currentToken } }),
      fetch(API_BASE + "/api/config/" + gid, { headers: { Authorization: "Bearer " + currentToken } })
    ]);
    const meta = metaRes.ok ? await metaRes.json() : { channels: [], roles: [] };
    const cfg = cfgRes.ok ? await cfgRes.json() : {};

    fillSelect("cfg-review-chan", meta.channels || [], "#", cfg.review_chan_id);
    fillSelect("cfg-welcome-chan", meta.channels || [], "#", cfg.welcome_chan_id);
    fillSelect("cfg-bait-chan", meta.channels || [], "#", cfg.bait_chan_id);
    fillSelect("cfg-verify-chan", meta.channels || [], "#", cfg.verify_chan_id, "Select verification channel...");
    fillSelect("cfg-digest-chan", meta.channels || [], "#", cfg.digest_chan_id, "Select digest channel...");
    fillSelect("cfg-role-verify-chan", meta.channels || [], "#", cfg.role_verify_chan_id, "Use Staff Review Channel");
    fillSelect("cfg-quarantine-role", meta.roles || [], "@", cfg.quarantine_role_id);
    fillSelect("cfg-verified-role", meta.roles || [], "@", cfg.verified_role_id);
    fillSelect("cfg-verify-role-sync", meta.roles || [], "@", cfg.verified_role_id, "Select Verified role...");
    fillSelect("cfg-reviewer-role", meta.roles || [], "@", cfg.reviewer_role_ids);

    fillSelect("cfg-log-perms", meta.channels || [], "#", cfg.log_perms_chan_id, "Disable category");
    fillSelect("cfg-log-channels", meta.channels || [], "#", cfg.log_channels_chan_id, "Disable category");
    fillSelect("cfg-log-messages", meta.channels || [], "#", cfg.log_messages_chan_id, "Disable category");
    fillSelect("cfg-log-members", meta.channels || [], "#", cfg.log_members_chan_id, "Disable category");
    fillSelect("cfg-log-bots", meta.channels || [], "#", cfg.log_bots_chan_id, "Disable category");
    fillSelect("cfg-log-internal", meta.channels || [], "#", cfg.log_internal_chan_id, "Use Staff Review Channel");

    document.getElementById("cfg-bait-enabled").checked = Boolean(cfg.bait_enabled);
    document.getElementById("cfg-bait-action").value = cfg.bait_action || "quarantine";
    document.getElementById("cfg-verify-enabled").checked = Boolean(cfg.verify_enabled);
    document.getElementById("cfg-digest-enabled").checked = cfg.digest_enabled !== false;
    document.getElementById("cfg-digest-target").value = cfg.digest_target || "owner_dm";
    toggleDigestChannelPicker();

    document.getElementById("cfg-autolink").checked = cfg.auto_link !== false;
    document.getElementById("cfg-autonsfw").checked = cfg.auto_nsfw !== false;
    document.getElementById("cfg-impersonator").checked = cfg.impersonator_guard !== false;
    document.getElementById("cfg-welcomescreen").checked = cfg.welcome_screen !== false;
    document.getElementById("cfg-welcomemsg").checked = cfg.welcome_msg !== false;
    document.getElementById("cfg-role-verify-enabled").checked = cfg.role_verify_enabled !== false;

    if (metaRes.ok) {
      setSettingsSynced("All server settings synced");
    } else {
      document.getElementById("save-msg").textContent = "⚠️ Could not load server channels/roles.";
    }
    updateVerifyPreview();
    refreshOverview();
  } catch (e) {
    document.getElementById("save-msg").textContent = "⚠️ Could not reach API.";
  }
}

async function openWorkspace(gid, name, iconUrl) {
  activeGuild = gid;
  latestAuditData = null;
  latestPresetOpts = null;
  document.getElementById("audit-results").style.display = "none";
  document.getElementById("audit-loading").style.display = "none";
  document.getElementById("preset-output-box").style.display = "none";
  document.getElementById("preset-exec-results").style.display = "none";
  const verStatusEl = document.getElementById("ver-send-status");
  if (verStatusEl) verStatusEl.textContent = "";
  const digestStatusEl = document.getElementById("digest-test-status");
  if (digestStatusEl) digestStatusEl.textContent = "";

  document.getElementById("sb-name").textContent = name;
  document.getElementById("sb-icon").innerHTML = iconUrl ? '<img src="' + esc(iconUrl) + '" alt="" />' : esc(name.slice(0, 2).toUpperCase());
  document.getElementById("view-servers").style.display = "none";
  document.getElementById("view-workspace").style.display = "block";
  document.getElementById("save-msg").textContent = "⏳ Loading server channels, roles & config...";
  openSection("overview", document.querySelector('.sb-item[data-sec="overview"]'));

  await refreshWorkspaceMetaAndConfig(gid);
}

function fillSelect(elId, items, prefix, selectedVal, defaultLabel) {
  const el = document.getElementById(elId);
  if (!el) return;
  el.innerHTML = '<option value="">' + esc(defaultLabel || "None selected") + '</option>' + items.map(function(i) {
    return '<option value="' + esc(i.id) + '"' + (String(selectedVal) === String(i.id) ? ' selected' : '') + '>' + esc(prefix + i.name) + '</option>';
  }).join("");
}

function refreshOverview() {
  const verifyReady = document.getElementById("cfg-verify-enabled").checked &&
    Boolean(document.getElementById("cfg-verify-chan").value) &&
    Boolean(document.getElementById("cfg-verified-role").value);

  const splitLogsReady = Boolean(
    document.getElementById("cfg-log-perms").value ||
    document.getElementById("cfg-log-channels").value ||
    document.getElementById("cfg-log-messages").value ||
    document.getElementById("cfg-log-members").value ||
    document.getElementById("cfg-log-bots").value ||
    document.getElementById("cfg-log-internal").value
  );

  const digestReady = document.getElementById("cfg-digest-enabled").checked;

  const checks = [
    { ok: document.getElementById("cfg-autolink").checked, label: "Auto-Link Phishing Guard", sec: "guards" },
    { ok: document.getElementById("cfg-autonsfw").checked, label: "Auto-NSFW Media Guard", sec: "guards" },
    { ok: document.getElementById("cfg-impersonator").checked, label: "Fake Staff / Impersonator Detector", sec: "guards" },
    { ok: verifyReady, label: "Verification Gate Channel", sec: "verify" },
    { ok: splitLogsReady, label: "Split Logging Channels", sec: "splitlogs" },
    { ok: digestReady, label: "Weekly Safety Digest", sec: "digest" },
    { ok: document.getElementById("cfg-welcomescreen").checked, label: "Join Risk Screening (>30 pts)", sec: "welcome" },
    { ok: document.getElementById("cfg-role-verify-enabled").checked, label: "Sensitive Role Change Verification", sec: "roles" },
    { ok: Boolean(document.getElementById("cfg-review-chan").value), label: "Staff Review Channel", sec: "channels" },
    { ok: Boolean(document.getElementById("cfg-quarantine-role").value), label: "Quarantine Role", sec: "roles" }
  ];
  const active = checks.filter(function(c) { return c.ok; }).length;
  const pct = Math.round((active / checks.length) * 100);

  document.getElementById("ov-bar").style.width = pct + "%";
  document.getElementById("ov-pct").textContent = pct + "%";
  document.getElementById("ov-count").textContent = active + " of " + checks.length + " defense layers configured";
  document.getElementById("ov-banner-title").textContent = active === checks.length ? "All Core Defenses Active" : (checks.length - active) + " Defense Layer(s) Need Setup";

  document.getElementById("dot-guards").className = (checks[0].ok && checks[1].ok && checks[2].ok) ? "dot-on" : "dot-off";
  document.getElementById("dot-verify").className = verifyReady ? "dot-on" : "dot-off";
  document.getElementById("dot-splitlogs").className = splitLogsReady ? "dot-on" : "dot-off";
  document.getElementById("dot-digest").className = digestReady ? "dot-on" : "dot-off";
  document.getElementById("dot-welcome").className = checks[5].ok ? "dot-on" : "dot-off";
  document.getElementById("dot-channels").className = checks[7].ok ? "dot-on" : "dot-off";
  document.getElementById("dot-roles").className = (checks[6].ok && checks[8].ok) ? "dot-on" : "dot-off";
  const baitReady = document.getElementById("cfg-bait-enabled").checked && Boolean(document.getElementById("cfg-bait-chan").value);
  document.getElementById("dot-bait").className = baitReady ? "dot-on" : "dot-off";

  const verPill = document.getElementById("ver-status-pill");
  if (verPill) {
    if (verifyReady) {
      verPill.className = "st-badge st-approved";
      verPill.textContent = "● Verification Active";
    } else {
      verPill.className = "st-badge st-dismissed";
      verPill.textContent = "Not Deployed";
    }
  }

  const digestPill = document.getElementById("digest-status-pill");
  if (digestPill) {
    if (digestReady) {
      digestPill.className = "st-badge st-approved";
      digestPill.textContent = "● Active By Default";
    } else {
      digestPill.className = "st-badge st-dismissed";
      digestPill.textContent = "Disabled";
    }
  }

  document.getElementById("ov-matrix").innerHTML = checks.map(function(c) {
    return '<div class="matrix-tile">' +
      '<div style="display:flex;justify-content:space-between;align-items:center;"><span style="font-size:0.78rem;font-weight:700;color:' + (c.ok ? '#34d399' : '#fbbf24') + ';">' + (c.ok ? '● ACTIVE' : '○ NEEDS SETUP') + '</span></div>' +
      '<div style="font-weight:700;font-size:0.92rem;">' + esc(c.label) + '</div>' +
      '<button class="btn btn-ghost btn-sm" onclick="openSection(\'' + c.sec + '\', document.querySelector(\'.sb-item[data-sec=' + c.sec + ']\'))">' + (c.ok ? 'Configure' : 'Set Up →') + '</button>' +
    '</div>';
  }).join("");
}

async function saveServerConfig() {
  if (!activeGuild) return;
  const msg = document.getElementById("save-msg");
  const btn = document.getElementById("btn-save-cfg");
  msg.style.color = "#94a3b8";
  msg.textContent = "⏳ Saving to Neon database...";
  if (btn) btn.disabled = true;

  const payload = {
    auto_link: document.getElementById("cfg-autolink").checked,
    auto_nsfw: document.getElementById("cfg-autonsfw").checked,
    impersonator_guard: document.getElementById("cfg-impersonator").checked,
    welcome_screen: document.getElementById("cfg-welcomescreen").checked,
    welcome_msg: document.getElementById("cfg-welcomemsg").checked,
    review_chan_id: document.getElementById("cfg-review-chan").value,
    welcome_chan_id: document.getElementById("cfg-welcome-chan").value,
    quarantine_role_id: document.getElementById("cfg-quarantine-role").value,
    verified_role_id: document.getElementById("cfg-verified-role").value,
    reviewer_role_ids: document.getElementById("cfg-reviewer-role").value,
    bait_enabled: document.getElementById("cfg-bait-enabled").checked,
    bait_chan_id: document.getElementById("cfg-bait-chan").value,
    bait_action: document.getElementById("cfg-bait-action").value,
    role_verify_enabled: document.getElementById("cfg-role-verify-enabled").checked,
    role_verify_chan_id: document.getElementById("cfg-role-verify-chan").value,
    verify_enabled: document.getElementById("cfg-verify-enabled").checked,
    verify_chan_id: document.getElementById("cfg-verify-chan").value,
    log_perms_chan_id: document.getElementById("cfg-log-perms").value,
    log_channels_chan_id: document.getElementById("cfg-log-channels").value,
    log_messages_chan_id: document.getElementById("cfg-log-messages").value,
    log_members_chan_id: document.getElementById("cfg-log-members").value,
    log_bots_chan_id: document.getElementById("cfg-log-bots").value,
    log_internal_chan_id: document.getElementById("cfg-log-internal").value,
    digest_enabled: document.getElementById("cfg-digest-enabled").checked,
    digest_target: document.getElementById("cfg-digest-target").value,
    digest_chan_id: document.getElementById("cfg-digest-chan").value
  };

  try {
    const res = await fetch(API_BASE + "/api/config/" + activeGuild, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: "Bearer " + currentToken },
      body: JSON.stringify(payload)
    });
    if (res.ok) {
      setSettingsSynced("✅ Saved live to BaitBreaker!");
    } else {
      msg.style.color = "#f87171";
      msg.textContent = "❌ Save failed.";
    }
    refreshOverview();
  } finally {
    if (btn) btn.disabled = false;
  }
}

async function openTicketModal(ticketRef) {
  if (!ticketRef || !String(ticketRef).trim()) return;
  if (!currentToken) return loginWithDiscord();
  sessionStorage.removeItem("bb_pending_ticket");
  revokeBlobUrls();
  activeTicketRef = ticketRef;
  const modalEl = document.getElementById("ticket-modal");
  if (modalEl) modalEl.classList.add("open");
  const cleanRef = String(ticketRef).replace(/^#/, "").trim();
  const numEl = document.getElementById("tm-number");
  if (numEl) numEl.textContent = ticketRef.startsWith("#") ? ticketRef : ("#" + cleanRef);
  const titleEl = document.getElementById("tm-title");
  if (titleEl) titleEl.textContent = "Loading ticket details...";
  const chatEl = document.getElementById("tm-chat");
  if (chatEl) chatEl.innerHTML = '<div style="color:var(--muted);">⏳ Loading chat...</div>';
  try {
    const res = await fetch(API_BASE + "/api/tickets/" + encodeURIComponent(cleanRef), { headers: { Authorization: "Bearer " + currentToken } });
    const t = await res.json().catch(() => ({}));
    if (!res.ok) {
      if (titleEl) titleEl.textContent = "❌ " + (t.detail || "Could not load ticket.");
      return;
    }
    activeTicketData = t;
    renderTicketModal(t);
    if (t.viewer_is_reviewer && document.getElementById("tab-reviewer") && document.getElementById("tab-reviewer").classList.contains("active") && typeof loadReviewerInbox === "function") {
      loadReviewerInbox();
    }
  } catch (e) {
    if (titleEl) titleEl.textContent = "❌ Network error loading ticket.";
  }
}

function renderTicketModal(t) {
  const numEl = document.getElementById("tm-number");
  if (numEl) numEl.textContent = t.ticket_number;
  const stEl = document.getElementById("tm-status");
  if (stEl) stEl.outerHTML = '<span id="tm-status">' + statusBadge(t.status) + '</span>';
  const srcEl = document.getElementById("tm-source");
  if (srcEl) srcEl.textContent = sourceLabel(t.source);
  const titleEl = document.getElementById("tm-title");
  if (titleEl) titleEl.textContent = t.category + " — " + (t.target_name || t.target_id);
  const metaEl = document.getElementById("tm-meta");
  if (metaEl) metaEl.innerHTML = 'Platform: <code class="code-pill">' + esc(t.platform.toUpperCase()) + '</code> • Target: <code class="code-pill">' + esc(t.target_id) + '</code> • Reporter: <strong>' + esc(t.reporter_name || t.reporter_id) + '</strong> • Created: ' + esc(fmtDate(t.created_at));
  
  let detailsHtml = '<div><strong>Explanation:</strong></div><div style="white-space:pre-wrap;color:#cbd5e1;margin-top:4px;">' + esc(t.explanation || "No explanation provided.") + '</div>';
  if (t.origin_guild_name) detailsHtml += '<div style="margin-top:8px;font-size:0.82rem;color:var(--muted);">Origin Server: <strong>' + esc(t.origin_guild_name) + '</strong> (' + esc(t.origin_guild_id) + ')</div>';
  if (t.auto_risk_score > 0) detailsHtml += '<div style="margin-top:6px;"><span class="threat-badge">AutoScan Risk: ' + t.auto_risk_score + '/100</span></div>';
  
  const detEl = document.getElementById("tm-details");
  if (detEl) detEl.innerHTML = detailsHtml;
  
  const flagsEl = document.getElementById("tm-scan-flags");
  if (flagsEl) {
    flagsEl.innerHTML = (t.scan_flags && t.scan_flags.length) ? '<div style="font-size:0.78rem;color:#fca5a5;margin-top:6px;"><strong>AutoScan Flags:</strong><ul style="padding-left:18px;margin-top:3px;">' + t.scan_flags.map(function(f) { return '<li>' + esc(f) + '</li>'; }).join("") + '</ul></div>' : "";
  }
  
  const evBox = document.getElementById("tm-evidence");
  if (evBox) {
    evBox.innerHTML = renderEvidenceCards(t.evidence);
    loadProtectedEvidenceImages(evBox, "/api/evidence/", t.evidence);
  }
  
  const chatBox = document.getElementById("tm-chat");
  if (chatBox) {
    chatBox.innerHTML = (t.messages && t.messages.length) ? t.messages.map(function(m) {
      return '<div class="chat-msg role-' + esc(m.sender_role) + '"><div style="display:flex;justify-content:space-between;gap:8px;margin-bottom:3px;font-size:0.75rem;color:var(--muted);"><strong>' + esc(m.sender_name || m.sender_id) + ' (' + esc(m.sender_role.toUpperCase()) + ')</strong><span>' + esc(fmtDate(m.created_at)) + '</span></div><div style="white-space:pre-wrap;">' + esc(m.body) + '</div></div>';
    }).join("") : '<div style="color:var(--muted);">No messages yet.</div>';
    chatBox.scrollTop = chatBox.scrollHeight;
  }
  
  const notifyWrap = document.getElementById("tm-notify-wrap");
  if (notifyWrap) notifyWrap.style.display = t.viewer_is_reviewer ? "inline-flex" : "none";
  
  if (t.viewer_is_reviewer && typeof renderReviewerTicketControls === "function") {
    renderReviewerTicketControls(t);
  } else {
    const rightCol = document.getElementById("tm-right-col");
    if (rightCol) rightCol.innerHTML = '<div style="background:#080b11;border:1px solid var(--border);border-radius:12px;padding:15px;"><h4 style="margin-bottom:8px;">📋 Ticket Summary</h4><div style="font-size:0.86rem;color:var(--muted);display:flex;flex-direction:column;gap:8px;"><div><strong>Ticket #:</strong> <code class="code-pill">' + esc(t.ticket_number) + '</code></div><div><strong>Status:</strong> ' + statusBadge(t.status) + '</div><div><strong>Assigned Reviewer:</strong> ' + esc(t.assigned_reviewer_name || "Awaiting assignment") + '</div></div></div>';
  }
}

async function sendTicketReply(e) {
  e.preventDefault();
  if (!activeTicketRef) return;
  const bodyEl = document.getElementById("tm-reply-body");
  const linksEl = document.getElementById("tm-reply-links");
  const body = bodyEl ? bodyEl.value.trim() : "";
  const links = linksEl ? linksEl.value.trim() : "";
  if (!body && !links && !replySelectedFiles.length) return;
  
  const btn = document.getElementById("tm-reply-btn");
  if (btn) btn.disabled = true;
  
  const fd = new FormData();
  fd.append("body", body);
  fd.append("evidence_links", links);
  const notifyEl = document.getElementById("tm-reply-notify");
  fd.append("notify_reporter", notifyEl && notifyEl.checked ? "true" : "false");
  replySelectedFiles.forEach(function(f) { fd.append("files", f); });
  
  try {
    const cleanRef = String(activeTicketRef).replace(/^#/, "").trim();
    const res = await fetch(API_BASE + "/api/tickets/" + encodeURIComponent(cleanRef) + "/messages", {
      method: "POST",
      headers: { Authorization: "Bearer " + currentToken },
      body: fd
    });
    if (res.ok) {
      if (bodyEl) bodyEl.value = "";
      if (linksEl) linksEl.value = "";
      replySelectedFiles = [];
      renderReplyChips();
      await openTicketModal(activeTicketRef);
    } else {
      alert(((await res.json().catch(() => ({}))).detail) || "Failed to send reply");
    }
  } finally {
    if (btn) btn.disabled = false;
  }
}

async function triggerServerAuditScan() {
  if (!activeGuild || !currentToken) return;

  const btn = document.querySelector('button[onclick*="triggerServerAuditScan"]');
  if (btn) {
    btn.disabled = true;
    btn.innerHTML = '⏳ Scanning Server...';
  }

  try {
    const res = await fetch(API_BASE + "/api/audit/scan/" + activeGuild, {
      method: "POST",
      headers: { 
        "Content-Type": "application/json", 
        "Authorization": "Bearer " + currentToken 
      }
    });
    
    if (res.ok) {
      latestAuditData = await res.json();
      // Call your existing render function if it exists
      if (typeof renderAuditResults === 'function') {
        renderAuditResults(latestAuditData);
      }
    } else {
      console.error("Audit scan failed:", await res.text());
    }
  } catch (e) {
    console.error("Network error during audit scan:", e);
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.innerHTML = '🔍 Run Full Security Audit';
    }
  }
}

initSplashIntro();
initChristmasSnow();
loadPublicStats();
loadPublicRadar();
loadLatestUpdate();
initAuth();
