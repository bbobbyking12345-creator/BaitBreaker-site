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
let latestPresetResult = null;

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

function openShowcaseVideo(e) {
  if (e) e.preventDefault();
  window.open(["https://", "www.", "tiktok", ".com/@tiktokbaitbreaker/video/7715417503777967363"].join(""), "_blank", "noopener");
}

function loginWithDiscord() {
  if (window.location.hash.startsWith("#ticket=")) {
    sessionStorage.setItem("bb_pending_ticket", window.location.hash.slice(8));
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
    (isOwner ? '<button type="button" style="width:100%; text-align:left; background:rgba(88,101,242,0.15); border:1px solid rgba(88,101,242,0.35); color:#a5b4fc; padding:9px 11px; border-radius:8px; font-weight:750; font-size:0.85rem; cursor:pointer; margin-bottom:6px;" onclick="openReviewerTab(\'profiles\'); toggleOwnerAnnouncer(); toggleProfileMenu(false);">📢 Owner Embed Announcer</button>' : '') +
    '<button type="button" style="width:100%; text-align:left; background:transparent; border:none; color:#e2e8f0; padding:8px 11px; border-radius:8px; font-weight:650; font-size:0.85rem; cursor:pointer;" onclick="switchTab(\'mytickets\'); toggleProfileMenu(false);">🎫 My Tickets</button>' +
    '<button type="button" style="width:100%; text-align:left; background:transparent; border:none; color:#e2e8f0; padding:8px 11px; border-radius:8px; font-weight:650; font-size:0.85rem; cursor:pointer;" onclick="switchTab(\'dashboard\'); toggleProfileMenu(false);">⚙️ Server Dashboard</button>' +
    '<button type="button" style="width:100%; text-align:left; background:transparent; border:none; color:#f87171; padding:8px 11px; border-radius:8px; font-weight:650; font-size:0.85rem; cursor:pointer;" onclick="logoutDiscord()">🚪 Logout</button>';
  navAuth.appendChild(dd);
}

async function initAuth() {
  const rawHash = window.location.hash || "";
  const hashParams = new URLSearchParams(rawHash.slice(1));
  let token = hashParams.get("access_token") || localStorage.getItem("bb_token");

  let pendingTicket = sessionStorage.getItem("bb_pending_ticket") || "";
  if (rawHash.startsWith("#ticket=")) {
    pendingTicket = decodeURIComponent(rawHash.slice(8));
  }

  if (hashParams.get("access_token")) {
    localStorage.setItem("bb_token", token);
    history.replaceState(null, "", window.location.pathname + (pendingTicket ? "#ticket=" + encodeURIComponent(pendingTicket) : "#dashboard"));
    if (!pendingTicket) switchTab("dashboard");
  } else if (rawHash === "#dashboard") {
    switchTab("dashboard");
  } else if (rawHash === "#report") {
    switchTab("report");
  } else if (rawHash === "#mytickets") {
    switchTab("mytickets");
  }

  if (!token) {
    if (pendingTicket) {
      sessionStorage.setItem("bb_pending_ticket", pendingTicket);
      switchTab("mytickets");
    }
    return;
  }
  currentToken = token;

  try {
    const srvGrid = document.getElementById("servers-grid");
    if (srvGrid) {
      srvGrid.innerHTML = '<div style="grid-column:1/-1; text-align:center; padding:28px; color:var(--muted); font-weight:650;">⏳ Connecting to BaitBreaker API &amp; loading your servers...</div>';
    }

    const [uRes, gRes, meRes] = await Promise.all([
      fetch(DISCORD_BASE + "/api/v10/users/@me", { headers: { Authorization: "Bearer " + token } }),
      fetch(DISCORD_BASE + "/api/v10/users/@me/guilds", { headers: { Authorization: "Bearer " + token } }),
      fetch(API_BASE + "/api/me", { headers: { Authorization: "Bearer " + token } }).catch(() => null)
    ]);
    if (!uRes.ok || !gRes.ok) return logoutDiscord();

    const user = await uRes.json();
    const guilds = await gRes.json();
    currentUserMe = (meRes && meRes.ok) ? await meRes.json() : { id: user.id, is_owner: false, is_reviewer: false };

    let botIds = [];
    for (let attempt = 0; attempt < 4; attempt++) {
      const botRes = await fetch(API_BASE + "/api/bot-guilds", {
        headers: { Authorization: "Bearer " + token }
      }).catch(() => null);
      if (botRes && botRes.ok) {
        const botData = await botRes.json().catch(() => ({}));
        if (Array.isArray(botData.guild_ids) && botData.guild_ids.length > 0) {
          botIds = botData.guild_ids;
          break;
        }
      }
      await new Promise(r => setTimeout(r, 1500));
    }
    const botSet = new Set(botIds);

    const av = user.avatar
      ? DISCORD_CDN + "/avatars/" + user.id + "/" + user.avatar + ".png"
      : DISCORD_CDN + "/embed/avatars/0.png";
    document.getElementById("nav-auth").innerHTML =
      '<div class="user-chip"><img src="' + esc(av) + '" alt="" /><span>' + esc(user.global_name || user.username) + '</span></div>';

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

    if (typeof checkOwnerAccess === "function") await checkOwnerAccess();

    if (pendingTicket) {
      sessionStorage.removeItem("bb_pending_ticket");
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
    console.error(e);
  }
}

window.addEventListener("hashchange", function() {
  const h = window.location.hash || "";
  if (h.startsWith("#ticket=") && currentToken) {
    openTicketModal(decodeURIComponent(h.slice(8)));
  }
});

// SERVER DASHBOARD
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
}

function filterSidebar(q) {
  q = q.toLowerCase();
  document.querySelectorAll(".sb-item").forEach(function(i) {
    i.style.display = i.textContent.toLowerCase().includes(q) ? "flex" : "none";
  });
}

async function openWorkspace(gid, name, iconUrl) {
  activeGuild = gid;
  latestAuditData = null;
  document.getElementById("audit-results").style.display = "none";
  document.getElementById("audit-loading").style.display = "none";

  document.getElementById("sb-name").textContent = name;
  document.getElementById("sb-icon").innerHTML = iconUrl ? '<img src="' + esc(iconUrl) + '" alt="" />' : esc(name.slice(0, 2).toUpperCase());
  document.getElementById("view-servers").style.display = "none";
  document.getElementById("view-workspace").style.display = "block";
  document.getElementById("save-msg").textContent = "⏳ Loading server channels, roles & config...";
  openSection("overview", document.querySelector('.sb-item[data-sec="overview"]'));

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
    fillSelect("cfg-role-verify-chan", meta.channels || [], "#", cfg.role_verify_chan_id, "Use Staff Review Channel");
    fillSelect("cfg-quarantine-role", meta.roles || [], "@", cfg.quarantine_role_id);
    fillSelect("cfg-verified-role", meta.roles || [], "@", cfg.verified_role_id);
    fillSelect("cfg-reviewer-role", meta.roles || [], "@", cfg.reviewer_role_ids);

    document.getElementById("cfg-bait-enabled").checked = Boolean(cfg.bait_enabled);
    document.getElementById("cfg-bait-action").value = cfg.bait_action || "quarantine";
    document.getElementById("cfg-autolink").checked = cfg.auto_link !== false;
    document.getElementById("cfg-autonsfw").checked = cfg.auto_nsfw !== false;
    document.getElementById("cfg-welcomescreen").checked = cfg.welcome_screen !== false;
    document.getElementById("cfg-welcomemsg").checked = cfg.welcome_msg !== false;
    document.getElementById("cfg-role-verify-enabled").checked = cfg.role_verify_enabled !== false;
    document.getElementById("save-msg").textContent = metaRes.ok ? "" : "⚠️ Could not load server channels/roles.";
    refreshOverview();
  } catch (e) {
    document.getElementById("save-msg").textContent = "⚠️ Could not reach API.";
  }
}

function fillSelect(elId, items, prefix, selectedVal, defaultLabel) {
  const el = document.getElementById(elId);
  if (!el) return;
  el.innerHTML = '<option value="">' + esc(defaultLabel || "None selected") + '</option>' + items.map(function(i) {
    return '<option value="' + esc(i.id) + '"' + (String(selectedVal) === String(i.id) ? ' selected' : '') + '>' + esc(prefix + i.name) + '</option>';
  }).join("");
}

function refreshOverview() {
  const checks = [
    { ok: document.getElementById("cfg-autolink").checked, label: "Auto-Link Phishing Guard", sec: "guards" },
    { ok: document.getElementById("cfg-autonsfw").checked, label: "Auto-NSFW Media Guard", sec: "guards" },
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

  document.getElementById("dot-guards").className = (checks[0].ok && checks[1].ok) ? "dot-on" : "dot-off";
  document.getElementById("dot-welcome").className = checks[2].ok ? "dot-on" : "dot-off";
  document.getElementById("dot-channels").className = checks[4].ok ? "dot-on" : "dot-off";
  document.getElementById("dot-roles").className = (checks[3].ok && checks[5].ok) ? "dot-on" : "dot-off";
  const baitReady = document.getElementById("cfg-bait-enabled").checked && Boolean(document.getElementById("cfg-bait-chan").value);
  document.getElementById("dot-bait").className = baitReady ? "dot-on" : "dot-off";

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
  msg.textContent = "⏳ Saving to Neon database...";
  const payload = {
    auto_link: document.getElementById("cfg-autolink").checked,
    auto_nsfw: document.getElementById("cfg-autonsfw").checked,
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
    role_verify_chan_id: document.getElementById("cfg-role-verify-chan").value
  };
  const res = await fetch(API_BASE + "/api/config/" + activeGuild, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: "Bearer " + currentToken },
    body: JSON.stringify(payload)
  });
  msg.textContent = res.ok ? "✅ Saved live to BaitBreaker!" : "❌ Save failed.";
  refreshOverview();
}

// =============================================================================
// INTERACTIVE HARDENED SECURITY PRESET BUILDER
// =============================================================================
function switchPresetMode(mode) {
  document.getElementById("pm-btn-wizard").classList.toggle("active", mode === "wizard");
  document.getElementById("pm-btn-templates").classList.toggle("active", mode === "templates");
  document.getElementById("preset-wizard-box").style.display = mode === "wizard" ? "block" : "none";
  document.getElementById("preset-templates-box").style.display = mode === "templates" ? "block" : "none";
}

function generateCustomSecurityPreset() {
  const purpose = document.getElementById("pq-purpose").value;
  const size = document.getElementById("pq-size").value;
  const giveaways = document.getElementById("pq-giveaways").value === "yes";
  const media = document.getElementById("pq-media").value === "yes";
  const middlemen = document.getElementById("pq-middlemen").value === "yes";
  buildSecurityPresetPlan({ purpose, size, giveaways, media, middlemen, sourceName: "Personalised Guided Setup" });
}

function loadFixedPreset(tpl) {
  const map = {
    trading: { purpose: "trading", size: "medium", giveaways: true, media: false, middlemen: true, sourceName: "Trading Fortress Preset" },
    fivem: { purpose: "fivem", size: "medium", giveaways: false, media: true, middlemen: false, sourceName: "FiveM RP Shield Preset" },
    roblox: { purpose: "roblox", size: "large", giveaways: true, media: false, middlemen: true, sourceName: "Roblox Beam Guard Preset" },
    community: { purpose: "community", size: "medium", giveaways: true, media: true, middlemen: false, sourceName: "General Community Safe Preset" }
  };
  const cfg = map[tpl] || map.community;
  buildSecurityPresetPlan(cfg);
}

function buildSecurityPresetPlan(opts) {
  const purposeLabels = {
    trading: "Trading & Marketplace",
    community: "General Community",
    fivem: "FiveM / Roleplay",
    roblox: "Roblox Community",
    other: "Gaming / Creator Server"
  };
  const sizeLabels = {
    small: "< 100 members",
    medium: "100 – 1,000 members",
    large: "1,000 – 10,000 members",
    massive: "10,000+ members"
  };

  const roles = [
    "<strong>@everyone:</strong> Disable <em>Administrator</em>, <em>Manage Server/Roles/Channels</em>, <em>Mention @everyone</em>, and <em>Create Invite</em>. Leave only basic read/send permissions.",
    "<strong>@Verified Member:</strong> Grant standard text/voice access after passing verification gate or BaitBreaker screening.",
    "<strong>@Quarantined:</strong> Deny <em>View Channel</em> on all public channels and allow read-only access to a single <code>#quarantine-review</code> channel."
  ];
  const channels = [
    "<strong>Staff &amp; Log Channels:</strong> Lock <em>View Channel</em> for @everyone. Only grant visibility to Staff &amp; BaitBreaker.",
    "<strong>Announcement / Rules Channels:</strong> Set <em>Send Messages</em>, <em>Add Reactions</em>, and <em>Create Threads</em> to Disabled for @everyone."
  ];
  const automod = [
    "<strong>BaitBreaker Auto-Link Phishing Guard:</strong> ON — Intercepts 36,000+ known scam/phishing domains in real time.",
    "<strong>Sensitive Role Change Verification:</strong> ON — Instantly blocks non-owner staff from assigning Administrator or Manage permissions without Owner/Admin ACCEPT.",
    "<strong>Join Risk Screening (&gt;30 pts):</strong> ON — Quarantines known scammers and BaitNet syndicate alts before they can DM members."
  ];
  const bots = [
    "<strong>Strip Administrator from Utility Bots:</strong> Music, leveling, reaction-role, and welcome bots should NEVER have <em>Administrator</em>. Give only channel-specific permissions.",
    "<strong>Lock Down Webhook Creation:</strong> Revoke <em>Manage Webhooks</em> from all non-essential bots and moderator roles to prevent webhook phishing blasts."
  ];
  const steps = [
    "Open <strong>Server Settings → Roles</strong> and drag the <strong>BaitBreaker</strong> role above your Verified, Member, Moderator, and Quarantine roles.",
    "In <strong>Server Settings → Roles → @everyone</strong>, turn OFF <em>Mention @everyone</em>, <em>Manage Webhooks</em>, and <em>Create Instant Invite</em>.",
    "Create or verify your <code>@Quarantined</code> role and ensure it is selected under <strong>Dashboard → Roles &amp; Role Guard</strong>.",
    "Set your <strong>Staff Review Channel</strong> and <strong>Role Verification Log Channel</strong> in <strong>Dashboard → Alert Channels</strong>."
  ];

  // Tailor by Purpose
  if (opts.purpose === "trading" || opts.middlemen) {
    roles.push("<strong>@Trusted Middleman:</strong> Give ONLY access to ticket/escrow channels. Never grant <em>Manage Roles</em>, <em>Manage Webhooks</em>, or <em>Ban Members</em> to middlemen.");
    channels.push("<strong>Trading &amp; Escrow Channels:</strong> Disable <em>Embed Links</em> and <em>Create Public Threads</em> for regular traders so fake vouch screenshots and spoofed links cannot be disguised.");
    steps.push("Enforce <strong>Server 2FA for Moderators</strong> and instruct all members to verify middlemen using <code>/checkuser</code> before any trade.");
  }
  if (opts.purpose === "fivem") {
    automod.push("<strong>FiveM / CFX License Screening:</strong> Use <code>/checkuser cfx:username</code> or <code>license:...</code> on staff and whitelist applicants.");
    bots.push("<strong>Restrict Server-Status / Whitelist Bots:</strong> Ensure ticket and FiveM status bots only have <em>Send Messages</em> and <em>Embed Links</em> inside designated log/ticket channels.");
  }
  if (opts.purpose === "roblox") {
    automod.push("<strong>Roblox Anti-Beam Protection:</strong> Keep Auto-Link Guard ON to block fake private-server links and Roblox cookie-stealing domains.");
    channels.push("<strong>Game / Link Channels:</strong> Restrict external URLs in public chat to prevent fake Roblox profile / group beam links.");
  }

  // Tailor by Giveaways
  if (opts.giveaways) {
    channels.push("<strong>Dedicated #giveaways Channel:</strong> Only allow your verified Giveaway Bot and Senior Admins to post. Disable <em>Send Messages</em> and <em>Add External Emojis</em> for @everyone to prevent fake winner DM scams.");
    steps.push("Pin a warning in <code>#giveaways</code> reminding members that staff NEVER ask for passwords, QR scans, or verification links to claim prizes.");
  }

  // Tailor by Media / Files
  if (opts.media) {
    automod.push("<strong>Auto-NSFW Media Guard:</strong> ON — Required because public members can post images/files in chat.");
    channels.push("<strong>Public Media Permissions:</strong> Restrict <em>Attach Files</em> to a dedicated <code>#media</code> channel or require <code>@Verified</code> role so fresh joiners cannot drop malicious <code>.exe</code> / <code>.scr</code> files in general chat.");
    steps.push("Use Discord's native <strong>AutoMod</strong> to block file extensions <code>.exe</code>, <code>.bat</code>, <code>.scr</code>, and <code>.zip</code> in public text channels.");
  } else {
    channels.push("<strong>Zero-Media Public Chat:</strong> Keep <em>Attach Files</em> and <em>Embed Links</em> DISABLED on @everyone across public text channels to eliminate malware drops and phishing embeds.");
  }

  // Tailor by Server Size
  if (opts.size === "large" || opts.size === "massive") {
    automod.push("<strong>Honeypot Bait Channel Trap:</strong> HIGHLY RECOMMENDED — Create a hidden-purpose <code>#free-nitro</code> trap channel set to Instant Ban for automated raid/spam bots.");
    steps.push("Set Discord <strong>Server Verification Level</strong> to <strong>High (10 min wait)</strong> or <strong>Highest (Verified Phone)</strong> under <em>Server Settings → Safety Setup</em>.");
  } else {
    steps.push("Set Discord <strong>Server Verification Level</strong> to at least <strong>Low (Verified Email)</strong> and enable <strong>Require 2FA for Moderator Actions</strong>.");
  }

  latestPresetResult = {
    title: opts.sourceName + " — " + (purposeLabels[opts.purpose] || "Server") + " (" + (sizeLabels[opts.size] || "") + ")",
    summary: "Generated tailored security architecture covering " + (opts.media ? "public media controls" : "locked-down text chat") +
      (opts.giveaways ? ", giveaway anti-scam isolation" : "") +
      (opts.middlemen ? ", and middleman escrow hardening." : "."),
    roles,
    channels,
    automod,
    bots,
    steps,
    recommendedToggles: {
      auto_link: true,
      auto_nsfw: true,
      welcome_screen: true,
      role_verify_enabled: true
    }
  };

  document.getElementById("po-title").textContent = latestPresetResult.title;
  document.getElementById("po-summary").textContent = latestPresetResult.summary;
  document.getElementById("po-roles").innerHTML = roles.map(function(x) { return "<li>" + x + "</li>"; }).join("");
  document.getElementById("po-channels").innerHTML = channels.map(function(x) { return "<li>" + x + "</li>"; }).join("");
  document.getElementById("po-automod").innerHTML = automod.map(function(x) { return "<li>" + x + "</li>"; }).join("");
  document.getElementById("po-bots").innerHTML = bots.map(function(x) { return "<li>" + x + "</li>"; }).join("");
  document.getElementById("po-steps").innerHTML = steps.map(function(x) { return "<li>" + x + "</li>"; }).join("");
  document.getElementById("po-apply-status").textContent = "";

  const outBox = document.getElementById("preset-output-box");
  outBox.style.display = "block";
  outBox.scrollIntoView({ behavior: "smooth", block: "start" });
}

async function applyPresetBaitBreakerSettings() {
  if (!latestPresetResult || !activeGuild) return;
  const t = latestPresetResult.recommendedToggles;
  document.getElementById("cfg-autolink").checked = t.auto_link;
  document.getElementById("cfg-autonsfw").checked = t.auto_nsfw;
  document.getElementById("cfg-welcomescreen").checked = t.welcome_screen;
  document.getElementById("cfg-role-verify-enabled").checked = t.role_verify_enabled;
  refreshOverview();
  await saveServerConfig();
  const st = document.getElementById("po-apply-status");
  st.style.color = "#34d399";
  st.textContent = "✅ Applied & saved Auto-Link, Auto-NSFW, Join Risk Screening, and Sensitive Role Change Verification!";
}

function copyPresetGuide() {
  if (!latestPresetResult) return;
  const stripHtml = function(s) {
    const tmp = document.createElement("div");
    tmp.innerHTML = s;
    return tmp.textContent || tmp.innerText || "";
  };
  const lines = [
    "=== " + latestPresetResult.title + " ===",
    latestPresetResult.summary,
    "",
    "[RECOMMENDED ROLE PERMISSIONS]",
    ...latestPresetResult.roles.map(function(r) { return "- " + stripHtml(r); }),
    "",
    "[RECOMMENDED CHANNEL PERMISSIONS]",
    ...latestPresetResult.channels.map(function(c) { return "- " + stripHtml(c); }),
    "",
    "[RECOMMENDED AUTOMOD & BAITBREAKER RULES]",
    ...latestPresetResult.automod.map(function(a) { return "- " + stripHtml(a); }),
    "",
    "[RECOMMENDED BOT RESTRICTIONS]",
    ...latestPresetResult.bots.map(function(b) { return "- " + stripHtml(b); }),
    "",
    "[STEP-BY-STEP ADMIN CHECKLIST]",
    ...latestPresetResult.steps.map(function(s, i) { return (i + 1) + ". " + stripHtml(s); })
  ];
  navigator.clipboard.writeText(lines.join("\n")).then(function() {
    const st = document.getElementById("po-apply-status");
    st.style.color = "#93c5fd";
    st.textContent = "📋 Full setup guide copied to clipboard!";
  });
}

// =============================================================================
// FLAGSHIP FULL SERVER SECURITY AUDIT SCANNER
// =============================================================================
async function triggerServerAuditScan() {
  if (!activeGuild || !currentToken) return;

  const auditBtn = document.querySelector('.sb-item[data-sec="audit"]');
  if (document.getElementById("sec-audit").style.display === "none") {
    document.querySelectorAll(".sb-item").forEach(function(i) { i.classList.remove("active"); });
    if (auditBtn) auditBtn.classList.add("active");
    document.querySelectorAll(".ws-sec").forEach(function(s) { s.style.display = s.id === "sec-audit" ? "block" : "none"; });
  }

  const loadEl = document.getElementById("audit-loading");
  const resEl = document.getElementById("audit-results");
  const scanBtn = document.getElementById("btn-run-audit");
  loadEl.style.display = "block";
  resEl.style.display = "none";
  if (scanBtn) scanBtn.disabled = true;

  try {
    const resp = await fetch(API_BASE + "/api/audit/" + activeGuild, {
      headers: { Authorization: "Bearer " + currentToken }
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok) {
      loadEl.innerHTML = '<div style="color:#f87171;font-weight:700;">❌ ' + esc(data.detail || "Could not complete server security audit.") + '</div>';
      return;
    }
    latestAuditData = data;
    loadEl.style.display = "none";
    resEl.style.display = "block";
    renderAuditReport(data);
  } catch (e) {
    loadEl.innerHTML = '<div style="color:#f87171;font-weight:700;">❌ Network error contacting BaitBreaker Audit API.</div>';
  } finally {
    if (scanBtn) scanBtn.disabled = false;
  }
}

function renderAuditReport(data) {
  const score = Number(data.score ?? 0);
  const gauge = document.querySelector(".audit-score-gauge");
  const numEl = document.getElementById("audit-score-num");
  const titleEl = document.getElementById("audit-rating-title");
  const descEl = document.getElementById("audit-rating-desc");

  numEl.textContent = score + "/100";
  gauge.classList.remove("score-high", "score-mid", "score-low");
  if (score >= 80) {
    gauge.classList.add("score-high");
    numEl.style.color = "#34d399";
    titleEl.textContent = "🟢 Strong Security Posture";
    descEl.textContent = "Your server is well protected against common scams, privilege escalation, and raid traps.";
  } else if (score >= 50) {
    gauge.classList.add("score-mid");
    numEl.style.color = "#fbbf24";
    titleEl.textContent = "🟡 Moderate Vulnerabilities Detected";
    descEl.textContent = "Several permissions or BaitBreaker modules need hardening to protect against server raids.";
  } else {
    gauge.classList.add("score-low");
    numEl.style.color = "#ef4444";
    titleEl.textContent = "🔴 Critical Exposure — Immediate Action Required";
    descEl.textContent = "High-risk permission misconfigurations leave this server exposed to takeovers or spam attacks.";
  }

  const critCount = (data.critical_findings || []).length;
  const warnCount = (data.warning_findings || []).length;
  const safeCount = (data.safe_findings || []).length;

  document.getElementById("stat-badge-crit").textContent = critCount + " Critical";
  document.getElementById("stat-badge-warn").textContent = warnCount + " Warnings";
  document.getElementById("stat-badge-safe").textContent = safeCount + " Hardened";
  document.getElementById("stat-badge-bots").textContent = (data.bot_count || 0) + " Bots (" + (data.admin_bot_count || 0) + " Admin)";

  document.getElementById("cnt-f-crit").textContent = critCount;
  document.getElementById("cnt-f-warn").textContent = warnCount;
  document.getElementById("cnt-f-safe").textContent = safeCount;

  const dotAudit = document.getElementById("dot-audit");
  if (dotAudit) {
    dotAudit.className = critCount === 0 ? "dot-on" : "dot-off";
  }

  const allBtn = document.querySelector('.audit-filter-btn[data-audit-filter="all"]');
  filterAuditFindings("all", allBtn);
}

function filterAuditFindings(filterType, btn) {
  document.querySelectorAll(".audit-filter-btn").forEach(function(b) { b.classList.remove("active"); });
  if (btn) btn.classList.add("active");
  renderAuditFindingsList(filterType);
}

function renderAuditFindingsList(filterType) {
  if (!latestAuditData) return;
  const listEl = document.getElementById("audit-findings-list");
  let html = "";

  const crits = latestAuditData.critical_findings || [];
  const warns = latestAuditData.warning_findings || [];
  const safes = latestAuditData.safe_findings || [];

  if (filterType === "all" || filterType === "critical") {
    html += crits.map(function(c) {
      return '<div class="audit-finding-card finding-critical">' +
        '<div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-bottom:6px;">' +
          '<strong style="color:#fca5a5; font-size:0.96rem;">🚨 ' + esc(c.title) + '</strong>' +
          '<span class="aud-stat-badge stat-crit">CRITICAL</span>' +
        '</div>' +
        '<div style="font-size:0.86rem; color:var(--muted);">' + esc(c.desc) + '</div>' +
        '<div class="finding-fix-box"><strong style="color:#34d399;">🛠️ How to Fix:</strong> ' + esc(c.fix) + '</div>' +
      '</div>';
    }).join("");
  }

  if (filterType === "all" || filterType === "warning") {
    html += warns.map(function(w) {
      return '<div class="audit-finding-card finding-warning">' +
        '<div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-bottom:6px;">' +
          '<strong style="color:#fbbf24; font-size:0.95rem;">⚠️ ' + esc(w.title) + '</strong>' +
          '<span class="aud-stat-badge stat-warn">WARNING</span>' +
        '</div>' +
        '<div style="font-size:0.86rem; color:var(--muted);">' + esc(w.desc) + '</div>' +
        '<div class="finding-fix-box"><strong style="color:#34d399;">🛠️ Recommended Step:</strong> ' + esc(w.fix) + '</div>' +
      '</div>';
    }).join("");
  }

  if (filterType === "all" || filterType === "safe") {
    html += safes.map(function(s) {
      return '<div class="audit-finding-card finding-safe">' +
        '<div style="display:flex; justify-content:space-between; align-items:center; gap:8px;">' +
          '<span style="font-size:0.88rem; font-weight:650; color:#e2e8f0;">✅ ' + esc(s) + '</span>' +
          '<span class="aud-stat-badge stat-safe">HARDENED</span>' +
        '</div>' +
      '</div>';
    }).join("");
  }

  if (!html) {
    html = '<div style="text-align:center; padding:24px; color:var(--muted); font-size:0.88rem;">No findings in this category!</div>';
  }
  listEl.innerHTML = html;
}

// PUBLIC STATS, RADAR & CHECKER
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

async function runPublicCheck() {
  const out = document.getElementById("pub-check-result");
  const id = document.getElementById("pub-check-input").value.trim();
  if (!id) {
    out.innerHTML = '<div style="color:#fbbf24;font-size:0.86rem;font-weight:700;">⚠️ Please enter an ID or URL first.</div>';
    return;
  }
  out.innerHTML = '<div style="color:#94a3b8;font-size:0.86rem;">⏳ Searching BaitBreaker Global Threat Database...</div>';
  try {
    const res = await fetch(API_BASE + "/api/check/" + encodeURIComponent(id));
    if (!res.ok) throw new Error("Lookup failed");
    const data = await res.json();
    if (data.flagged) {
      const linkedBadges = (data.linked_accounts || []).map(function(a) { return '<span class="plat-pill">' + esc(a.platform) + ': ' + esc(a.account_name || a.account_id) + '</span>'; }).join(" ");
      out.innerHTML =
        '<div style="background:rgba(239,68,68,0.14);border:1px solid rgba(239,68,68,0.45);border-radius:12px;padding:14px;">' +
          '<div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:6px;"><strong style="color:#f87171;font-size:0.96rem;">🚨 HIGH RISK — BLACKLISTED (' + esc(data.platform) + ')</strong><span style="background:#ef4444;color:#fff;font-weight:800;font-size:0.78rem;padding:3px 9px;border-radius:6px;">Threat Score: ' + data.score + '/100</span></div>' +
          '<div style="font-size:0.85rem;color:#fecaca;margin-bottom:4px;"><strong>Target:</strong> <code class="code-pill">' + esc(data.target_id) + '</code>' + (data.ticket_number ? ' • Report <code class="code-pill">' + esc(data.ticket_number) + '</code>' : '') + '</div>' +
          '<div style="font-size:0.85rem;color:#fff;margin-bottom:6px;"><strong>Reason:</strong> ' + esc(data.reason) + '</div>' +
          (linkedBadges ? '<div style="display:flex;flex-wrap:wrap;gap:5px;">' + linkedBadges + '</div>' : '') +
        '</div>';
    } else {
      out.innerHTML = '<div style="background:rgba(16,185,129,0.12);border:1px solid rgba(16,185,129,0.4);border-radius:12px;padding:13px;"><strong style="color:#34d399;font-size:0.95rem;">✅ NO THREATS FOUND</strong><div style="font-size:0.84rem;color:var(--muted);margin-top:3px;"><code class="code-pill">' + esc(data.target_id) + '</code> is not currently listed in BaitBreaker\'s global blacklist.</div></div>';
    }
  } catch (e) {
    out.innerHTML = '<div style="color:#f87171;font-size:0.86rem;">❌ Could not reach lookup API right now.</div>';
  }
}

// REPORT FORM & MY TICKETS
function toggleCustomCategory(val) {
  document.getElementById("rep-custom-cat-wrap").style.display = val === "__custom__" ? "block" : "none";
}

function onReportFilesSelected(input) {
  reportSelectedFiles = reportSelectedFiles.concat(Array.from(input.files || [])).slice(0, 5);
  input.value = "";
  renderReportChips();
}

function removeReportFile(idx) {
  reportSelectedFiles.splice(idx, 1);
  renderReportChips();
}

function renderReportChips() {
  document.getElementById("rep-file-chips").innerHTML = reportSelectedFiles.map(function(f, idx) {
    return '<div class="file-chip"><span>🖼️ ' + esc(f.name) + ' (' + Math.round(f.size / 1024) + ' KB)</span><button type="button" style="background:none;border:none;color:#f87171;cursor:pointer;font-weight:800;" onclick="removeReportFile(' + idx + ')">✕</button></div>';
  }).join("");
}

async function submitWebsiteReport(e) {
  e.preventDefault();
  if (!currentToken) return loginWithDiscord();
  const btn = document.getElementById("rep-submit-btn");
  const statusEl = document.getElementById("rep-submit-status");
  const catSel = document.getElementById("rep-category").value;
  const category = catSel === "__custom__" ? document.getElementById("rep-custom-cat").value.trim() : catSel;
  if (!category) { statusEl.style.color = "#fbbf24"; statusEl.textContent = "⚠️ Please specify your custom category."; return; }

  const fd = new FormData();
  fd.append("platform", document.getElementById("rep-platform").value);
  fd.append("target_id", document.getElementById("rep-target-id").value.trim());
  fd.append("target_name", document.getElementById("rep-target-name").value.trim());
  fd.append("category", category);
  fd.append("explanation", document.getElementById("rep-explanation").value.trim());
  fd.append("evidence_links", document.getElementById("rep-links").value.trim());
  reportSelectedFiles.forEach(function(f) { fd.append("files", f); });

  btn.disabled = true;
  statusEl.style.color = "#94a3b8";
  statusEl.textContent = "⏳ Submitting protected report ticket...";
  try {
    const res = await fetch(API_BASE + "/api/tickets", { method: "POST", headers: { Authorization: "Bearer " + currentToken }, body: fd });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) { statusEl.style.color = "#f87171"; statusEl.textContent = "❌ " + (data.detail || "Failed to submit report."); }
    else {
      statusEl.style.color = "#34d399";
      statusEl.innerHTML = '✅ Ticket <strong>' + esc(data.ticket_number) + '</strong> submitted &amp; queued! <button type="button" class="btn btn-primary btn-sm" style="margin-left:8px;" onclick="openTicketModal(\'' + esc(data.ticket_number) + '\')">Open Ticket Chat →</button>';
      document.getElementById("rep-target-id").value = ""; document.getElementById("rep-target-name").value = ""; document.getElementById("rep-custom-cat").value = ""; document.getElementById("rep-explanation").value = ""; document.getElementById("rep-links").value = "";
      reportSelectedFiles = []; renderReportChips();
    }
  } catch (err) { statusEl.style.color = "#f87171"; statusEl.textContent = "❌ Network error submitting report."; }
  finally { btn.disabled = false; }
}

async function loadMyTickets() {
  const box = document.getElementById("mytickets-list");
  box.innerHTML = '<div class="panel-card" style="color:var(--muted);">⏳ Loading your tickets...</div>';
  try {
    const res = await fetch(API_BASE + "/api/tickets/mine", { headers: { Authorization: "Bearer " + currentToken } });
    if (!res.ok) { box.innerHTML = '<div class="panel-card" style="color:#f87171;">❌ Could not load your tickets.</div>'; return; }
    const rows = await res.json();
    if (!rows.length) { box.innerHTML = '<div class="panel-card" style="text-align:center; color:var(--muted);">You have not submitted any report tickets yet.</div>'; return; }
    box.innerHTML = rows.map(function(t) {
      return '<div class="ticket-card" onclick="openTicketModal(\'' + esc(t.ticket_number) + '\')">' +
        '<div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px;"><div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;"><strong style="color:#fca5a5;">' + esc(t.ticket_number) + '</strong>' + statusBadge(t.status) + '<span class="plat-pill">' + esc(t.platform.toUpperCase()) + '</span></div><span style="font-size:0.78rem; color:var(--muted);">' + esc(fmtDate(t.created_at)) + '</span></div>' +
        '<div style="font-weight:750; font-size:0.95rem;">' + esc(t.category) + ' — <span style="color:#cbd5e1;">' + esc(t.target_name || t.target_id) + '</span> <code class="code-pill">' + esc(t.target_id) + '</code></div>' +
        '<div style="display:flex; gap:12px; flex-wrap:wrap; font-size:0.8rem; color:var(--muted);"><span>📸 Evidence: ' + t.evidence_count + '</span><span>💬 Messages: ' + t.message_count + '</span><span>🧑‍⚖️ Reviewer: ' + esc(t.assigned_reviewer_name || "Unassigned") + '</span></div>' +
      '</div>';
    }).join("");
  } catch (e) { box.innerHTML = '<div class="panel-card" style="color:#f87171;">❌ Network error loading tickets.</div>'; }
}

// TICKET MODAL & PROTECTED EVIDENCE
function onReplyFilesSelected(input) { replySelectedFiles = replySelectedFiles.concat(Array.from(input.files || [])).slice(0, 5); input.value = ""; renderReplyChips(); }
function removeReplyFile(idx) { replySelectedFiles.splice(idx, 1); renderReplyChips(); }
function renderReplyChips() {
  document.getElementById("tm-reply-chips").innerHTML = replySelectedFiles.map(function(f, idx) {
    return '<div class="file-chip"><span>🖼️ ' + esc(f.name) + '</span><button type="button" style="background:none;border:none;color:#f87171;cursor:pointer;font-weight:800;" onclick="removeReplyFile(' + idx + ')">✕</button></div>';
  }).join("");
}

async function loadProtectedEvidenceImages(containerEl, endpointPrefix, items) {
  for (const item of items) {
    if (!item.has_file) continue;
    const imgEl = containerEl.querySelector('[data-ev-img="' + item.id + '"]');
    if (!imgEl) continue;
    try {
      const res = await fetch(API_BASE + endpointPrefix + item.id, { headers: { Authorization: "Bearer " + currentToken } });
      if (res.ok) {
        const objUrl = URL.createObjectURL(await res.blob());
        activeBlobUrls.push(objUrl); imgEl.src = objUrl; imgEl.onclick = function() { openLightbox(objUrl); };
      } else imgEl.alt = "Access denied";
    } catch (e) { imgEl.alt = "Failed to load"; }
  }
}

function renderEvidenceCards(items) {
  if (!items || !items.length) return '<div style="color:var(--muted); font-size:0.84rem;">No evidence attached yet.</div>';
  return items.map(function(e) {
    if (e.evidence_type === "image") return '<div class="ev-item"><img class="ev-thumb" data-ev-img="' + e.id + '" alt="Loading..." /><div style="color:var(--muted);">' + esc(e.filename || "screenshot.png") + '</div></div>';
    if (e.evidence_type === "link") { const href = safeUrl(e.url); return '<div class="ev-item"><div style="font-weight:700;color:#93c5fd;margin-bottom:3px;">🔗 Link</div>' + (href ? '<a href="' + esc(href) + '" target="_blank" rel="noopener" style="color:#60a5fa;text-decoration:underline;">' + esc(e.url) + '</a>' : esc(e.url)) + '</div>'; }
    return '<div class="ev-item"><div style="font-weight:700;color:#fbbf24;margin-bottom:3px;">📝 ' + esc(e.evidence_type.toUpperCase()) + '</div><div style="white-space:pre-wrap;">' + esc(e.content) + '</div></div>';
  }).join("");
}

function openLightbox(url) { document.getElementById("lightbox-img").src = url; document.getElementById("img-lightbox").classList.add("open"); }
function closeLightbox() { document.getElementById("img-lightbox").classList.remove("open"); document.getElementById("lightbox-img").src = ""; }
function closeTicketModal() { document.getElementById("ticket-modal").classList.remove("open"); revokeBlobUrls(); activeTicketRef = null; activeTicketData = null; replySelectedFiles = []; renderReplyChips(); }

async function openTicketModal(ticketRef) {
  if (!currentToken) return loginWithDiscord();
  revokeBlobUrls();
  activeTicketRef = ticketRef;
  document.getElementById("ticket-modal").classList.add("open");
  document.getElementById("tm-number").textContent = ticketRef.startsWith("#") ? ticketRef : ("#" + ticketRef);
  document.getElementById("tm-title").textContent = "Loading ticket details...";
  document.getElementById("tm-chat").innerHTML = '<div style="color:var(--muted);">⏳ Loading chat...</div>';
  try {
    const res = await fetch(API_BASE + "/api/tickets/" + encodeURIComponent(String(ticketRef).replace(/^#/, "")), { headers: { Authorization: "Bearer " + currentToken } });
    const t = await res.json().catch(() => ({}));
    if (!res.ok) { document.getElementById("tm-title").textContent = "❌ " + (t.detail || "Could not load ticket."); return; }
    activeTicketData = t;
    renderTicketModal(t);
    if (t.viewer_is_reviewer && document.getElementById("tab-reviewer").classList.contains("active") && typeof loadReviewerInbox === "function") loadReviewerInbox();
  } catch (e) { document.getElementById("tm-title").textContent = "❌ Network error loading ticket."; }
}

function renderTicketModal(t) {
  document.getElementById("tm-number").textContent = t.ticket_number;
  document.getElementById("tm-status").outerHTML = '<span id="tm-status">' + statusBadge(t.status) + '</span>';
  document.getElementById("tm-source").textContent = sourceLabel(t.source);
  document.getElementById("tm-title").textContent = t.category + " — " + (t.target_name || t.target_id);
  document.getElementById("tm-meta").innerHTML = 'Platform: <code class="code-pill">' + esc(t.platform.toUpperCase()) + '</code> • Target: <code class="code-pill">' + esc(t.target_id) + '</code> • Reporter: <strong>' + esc(t.reporter_name || t.reporter_id) + '</strong> • Created: ' + esc(fmtDate(t.created_at));
  let detailsHtml = '<div><strong>Explanation:</strong></div><div style="white-space:pre-wrap;color:#cbd5e1;margin-top:4px;">' + esc(t.explanation || "No explanation provided.") + '</div>';
  if (t.origin_guild_name) detailsHtml += '<div style="margin-top:8px;font-size:0.82rem;color:var(--muted);">Origin Server: <strong>' + esc(t.origin_guild_name) + '</strong> (' + esc(t.origin_guild_id) + ')</div>';
  if (t.auto_risk_score > 0) detailsHtml += '<div style="margin-top:6px;"><span class="threat-badge">AutoScan Risk: ' + t.auto_risk_score + '/100</span></div>';
  document.getElementById("tm-details").innerHTML = detailsHtml;
  document.getElementById("tm-scan-flags").innerHTML = (t.scan_flags && t.scan_flags.length) ? '<div style="font-size:0.78rem;color:#fca5a5;margin-top:6px;"><strong>AutoScan Flags:</strong><ul style="padding-left:18px;margin-top:3px;">' + t.scan_flags.map(function(f) { return '<li>' + esc(f) + '</li>'; }).join("") + '</ul></div>' : "";
  const evBox = document.getElementById("tm-evidence");
  evBox.innerHTML = renderEvidenceCards(t.evidence);
  loadProtectedEvidenceImages(evBox, "/api/evidence/", t.evidence);
  const chatBox = document.getElementById("tm-chat");
  chatBox.innerHTML = (t.messages && t.messages.length) ? t.messages.map(function(m) {
    return '<div class="chat-msg role-' + esc(m.sender_role) + '"><div style="display:flex;justify-content:space-between;gap:8px;margin-bottom:3px;font-size:0.75rem;color:var(--muted);"><strong>' + esc(m.sender_name || m.sender_id) + ' (' + esc(m.sender_role.toUpperCase()) + ')</strong><span>' + esc(fmtDate(m.created_at)) + '</span></div><div style="white-space:pre-wrap;">' + esc(m.body) + '</div></div>';
  }).join("") : '<div style="color:var(--muted);">No messages yet.</div>';
  chatBox.scrollTop = chatBox.scrollHeight;
  document.getElementById("tm-notify-wrap").style.display = t.viewer_is_reviewer ? "inline-flex" : "none";
  if (t.viewer_is_reviewer && typeof renderReviewerTicketControls === "function") renderReviewerTicketControls(t);
  else document.getElementById("tm-right-col").innerHTML = '<div style="background:#080b11;border:1px solid var(--border);border-radius:12px;padding:15px;"><h4 style="margin-bottom:8px;">📋 Ticket Summary</h4><div style="font-size:0.86rem;color:var(--muted);display:flex;flex-direction:column;gap:8px;"><div><strong>Ticket #:</strong> <code class="code-pill">' + esc(t.ticket_number) + '</code></div><div><strong>Status:</strong> ' + statusBadge(t.status) + '</div><div><strong>Assigned Reviewer:</strong> ' + esc(t.assigned_reviewer_name || "Awaiting assignment") + '</div></div></div>';
}

async function sendTicketReply(e) {
  e.preventDefault();
  if (!activeTicketRef) return;
  const body = document.getElementById("tm-reply-body").value.trim();
  const links = document.getElementById("tm-reply-links").value.trim();
  if (!body && !links && !replySelectedFiles.length) return;
  const btn = document.getElementById("tm-reply-btn");
  btn.disabled = true;
  const fd = new FormData();
  fd.append("body", body); fd.append("evidence_links", links); fd.append("notify_reporter", document.getElementById("tm-reply-notify").checked ? "true" : "false");
  replySelectedFiles.forEach(function(f) { fd.append("files", f); });
  try {
    const res = await fetch(API_BASE + "/api/tickets/" + encodeURIComponent(String(activeTicketRef).replace(/^#/, "")) + "/messages", { method: "POST", headers: { Authorization: "Bearer " + currentToken }, body: fd });
    if (res.ok) { document.getElementById("tm-reply-body").value = ""; document.getElementById("tm-reply-links").value = ""; replySelectedFiles = []; renderReplyChips(); await openTicketModal(activeTicketRef); }
    else { alert(((await res.json().catch(() => ({}))).detail) || "Failed to send reply"); }
  } finally { btn.disabled = false; }
}

loadPublicStats();
loadPublicRadar();
initAuth();
