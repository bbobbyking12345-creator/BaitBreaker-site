const CLIENT_ID = "1576352151888855050";
const REDIRECT_URI = window.location.origin + "/";
const DISCORD_BASE = ["https://", "discord", ".com"].join("");
const DISCORD_CDN = ["https://", "cdn.", "discordapp", ".com"].join("");
const API_BASE = ["https://", "http--baitbreaker-api--hzp7bh2zslr9.", "code", ".run"].join("");

let currentToken = null;
let currentUserMe = null;
let currentIsOwner = false;
let currentIsRev = false;
let manageableGuildIds = new Set();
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

// The intro itself (hook, sign and Simba) lives in intro.js.
// This just shows the overlay, starts it, and makes sure it can never get stuck.
function hideIntroSplash(fast) {
  const splash = document.getElementById("bb-intro-splash");
  if (!splash) return;
  clearIntroTimers();
  window.__bbIntroPending = false;
  if (fast) {
    splash.classList.add("intro-fade-out");
    introHideTimer = setTimeout(function() {
      if (window.BBIntro) window.BBIntro.stop();
      splash.classList.remove("active", "intro-fade-out");
      splash.style.opacity = "";
    }, 360);
  } else {
    splash.classList.remove("active", "intro-fade-out");
    splash.style.opacity = "";
  }
}
window.__bbIntroDone = function() { hideIntroSplash(false); };

function startIntroAnimation() {
  window.__bbIntroPending = false;
  clearIntroTimers();
  if (!window.BBIntro.play()) return;
  // Safety net in case the tab is hidden and animation frames pause.
  introFadeTimer = setTimeout(function() { hideIntroSplash(true); }, (window.BBIntro.DURATION + 2) * 1000);
}
window.__bbIntroReady = function() {
  if (window.__bbIntroPending) startIntroAnimation();
};

function playIntroSplash() {
  const splash = document.getElementById("bb-intro-splash");
  if (!splash) return;
  const reduceMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (reduceMotion) return;
  clearIntroTimers();
  splash.style.opacity = "";
  splash.classList.remove("intro-fade-out");
  splash.classList.add("active");
  if (window.BBIntro) {
    startIntroAnimation();
  } else {
    // Wait for intro.js; if it can't load quickly, don't hold the site hostage.
    window.__bbIntroPending = true;
    introHideTimer = setTimeout(function() { hideIntroSplash(true); }, 2500);
  }
}

function skipIntroSplash() {
  hideIntroSplash(true);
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
    rawHash === "#reviewer" ||
    LEGAL_ROUTES.hasOwnProperty(rawHash.slice(1));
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
    antinuke: "☢️ Anti-Nuke Shield",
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
  openReviewerTab("owner");
}

// Fills an access gate card. Text is set with textContent; buttons get real listeners.
function renderAccessCard(el, opts) {
  if (!el) return;
  el.classList.toggle("is-denied", Boolean(opts.denied));
  el.textContent = "";
  const icon = document.createElement("div");
  icon.className = "access-card-icon";
  icon.textContent = opts.icon || "🔒";
  const h = document.createElement("h3");
  h.textContent = opts.title || "";
  const p = document.createElement("p");
  p.textContent = opts.text || "";
  el.append(icon, h, p);
  const actions = opts.actions || [];
  if (actions.length) {
    const row = document.createElement("div");
    row.className = "access-card-actions";
    actions.forEach(function(a) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "btn " + (a.primary ? "btn-primary" : "btn-ghost");
      b.textContent = a.label;
      b.addEventListener("click", a.onClick);
      row.appendChild(b);
    });
    el.appendChild(row);
  }
}

const ACCESS_LOGIN_ACTION = { label: "Login with Discord", primary: true, onClick: function() { loginWithDiscord(); } };

function switchTab(tabId) {
  document.querySelectorAll(".top-tab").forEach(function(b) {
    b.classList.toggle("active", b.dataset.tab === tabId);
  });
  document.querySelectorAll(".page-view").forEach(function(p) {
    p.classList.toggle("active", p.id === "tab-" + tabId);
  });
  // Leaving the policies page: drop its #terms / #privacy link from the address bar.
  if (tabId !== "legal" && LEGAL_ROUTES.hasOwnProperty((window.location.hash || "").slice(1))) {
    history.replaceState(null, "", window.location.pathname + window.location.search);
  }
  if (tabId === "mytickets" && currentToken) loadMyTickets();
}

// Shareable links into the Terms & Policies page: #terms, #privacy, #rules, #support.
// #support lands on the Contact section, which links to the support server
// (browsers block opening the Discord invite by itself when a page loads).
const LEGAL_ROUTES = {
  terms: "",
  privacy: "terms-privacy",
  rules: "terms-rules",
  support: "terms-contact"
};

function showLegalRoute(route) {
  if (!LEGAL_ROUTES.hasOwnProperty(route)) return false;
  switchTab("legal");
  if (route === "privacy") {
    document.querySelectorAll('.top-tab[data-tab="legal"]').forEach(function(b) { b.classList.remove("active"); });
    document.querySelectorAll('.top-tab[data-legal="privacy"]').forEach(function(b) { b.classList.add("active"); });
  }
  const sectionId = LEGAL_ROUTES[route];
  if (sectionId) {
    scrollToTerms(sectionId);
  } else {
    document.querySelectorAll(".terms-toc button").forEach(function(b) { b.classList.remove("active"); });
    window.scrollTo(0, 0);
  }
  return true;
}

function openLegal(e, route) {
  if (e) e.preventDefault();
  if (!showLegalRoute(route)) return;
  history.replaceState(null, "", window.location.pathname + window.location.search + "#" + route);
}

function scrollToTerms(id) {
  const el = document.getElementById(id);
  if (!el) return;
  setTimeout(function() { el.scrollIntoView({ behavior: "smooth", block: "start" }); }, 30);
  document.querySelectorAll(".terms-toc button").forEach(function(b) {
    b.classList.toggle("active", (b.getAttribute("onclick") || "").indexOf("'" + id + "'") !== -1);
  });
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
  // Random one-time value Discord echoes back, so a link from someone else
  // can't silently log this browser into *their* account.
  const stateBytes = new Uint8Array(16);
  crypto.getRandomValues(stateBytes);
  const oauthState = Array.from(stateBytes, function(b) { return b.toString(16).padStart(2, "0"); }).join("");
  sessionStorage.setItem("bb_oauth_state", oauthState);
  const url = DISCORD_BASE + "/oauth2/authorize?client_id=" + CLIENT_ID +
    "&redirect_uri=" + encodeURIComponent(REDIRECT_URI) +
    "&response_type=token&scope=" + encodeURIComponent("identify guilds") +
    "&state=" + oauthState;
  window.location.assign(url);
}

function logoutDiscord() {
  currentToken = null;
  currentIsOwner = false;
  currentIsRev = false;
  manageableGuildIds = new Set();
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
    (isReviewer ? '<button type="button" style="width:100%; text-align:left; background:rgba(239,68,68,0.14); border:1px solid rgba(239,68,68,0.35); color:#fca5a5; padding:9px 11px; border-radius:8px; font-weight:750; font-size:0.85rem; cursor:pointer; margin-bottom:6px;" onclick="openReviewerTab(\'analytics\'); toggleProfileMenu(false);">🛡️ Threat Team</button>' : '') +
    (isOwner ? '<button type="button" style="width:100%; text-align:left; background:rgba(88,101,242,0.15); border:1px solid rgba(88,101,242,0.35); color:#a5b4fc; padding:9px 11px; border-radius:8px; font-weight:750; font-size:0.85rem; cursor:pointer; margin-bottom:6px;" onclick="openReviewerTab(\'owner\'); toggleProfileMenu(false);">👑 Owner Controls</button>' : '') +
    (isOwner ? '<button type="button" style="width:100%; text-align:left; background:rgba(88,101,242,0.15); border:1px solid rgba(88,101,242,0.35); color:#a5b4fc; padding:9px 11px; border-radius:8px; font-weight:750; font-size:0.85rem; cursor:pointer; margin-bottom:6px;" onclick="openReviewerTab(\'giveaways\'); toggleProfileMenu(false);">🎁 Giveaways</button>' : '') +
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

function prettyPlatform(p) {
  const s = String(p || "").trim().toLowerCase();
  if (!s) return "Other";
  return s.replace(/\b\w/g, function(c) { return c.toUpperCase(); });
}

function renderPlatformBars(summary, total) {
  const el = document.getElementById("pub-platform-bars");
  if (!el) return;
  const rows = summary.filter(function(t) { return t && t.count > 0; }).sort(function(a, b) { return b.count - a.count; }).slice(0, 5);
  if (!rows.length) { el.innerHTML = '<div class="sc-empty">🛡️ No active threats right now.</div>'; return; }
  const sum = total || rows.reduce(function(n, t) { return n + t.count; }, 0);
  el.innerHTML = rows.map(function(t) {
    const pct = sum ? (t.count / sum) * 100 : 0;
    const w = Math.max(pct, 3);
    return '<div class="sc-bar-row"><div class="sc-bar-top"><span>' + esc(prettyPlatform(t.platform)) + '</span><strong>' + t.count.toLocaleString() + '</strong></div>' +
      '<div class="sc-bar"><i style="width:' + w.toFixed(1) + '%"></i></div></div>';
  }).join("");
}

function renderScamTypes(recent) {
  const el = document.getElementById("pub-activity");
  if (!el) return;
  const groups = {};
  recent.forEach(function(r) {
    const key = String(r.reason || "Unspecified").trim() || "Unspecified";
    if (!groups[key]) groups[key] = { reason: key, count: 0, max: 0 };
    groups[key].count++;
    groups[key].max = Math.max(groups[key].max, Number(r.score) || 0);
  });
  const list = Object.keys(groups).map(function(k) { return groups[k]; }).sort(function(a, b) { return b.count - a.count || b.max - a.max; }).slice(0, 4);
  if (!list.length) { el.innerHTML = '<div class="sc-empty">No reports in the last few days.</div>'; return; }
  el.innerHTML = list.map(function(g) {
    const lvl = g.max >= 80 ? "high" : (g.max >= 50 ? "med" : "low");
    const lvlTxt = lvl === "high" ? "High risk" : (lvl === "med" ? "Medium" : "Low");
    return '<div class="sc-act"><div class="sc-act-count">' + g.count + '×</div><div class="sc-act-name">' + esc(g.reason) + '</div><span class="sc-risk ' + lvl + '">' + lvlTxt + '</span></div>';
  }).join("");
}

async function loadPublicStats() {
  try {
    const res = await fetch(API_BASE + "/api/public-stats");
    if (!res.ok) return;
    const data = await res.json();
    bbCountUp(document.getElementById("pub-servers"), data.server_count || 0);
    bbCountUp(document.getElementById("pub-members"), data.total_members || 0);
    bbCountUp(document.getElementById("pub-blacklisted"), data.total_blacklisted || 0);

    if (data.servers && data.servers.length) {
      const pillsHtml = data.servers.map(function(s) {
        const initials = esc(s.name.slice(0, 2).toUpperCase());
        const img = s.icon ? '<img src="' + esc(s.icon) + '" alt="" onerror="this.replaceWith(Object.assign(document.createElement(\'div\'),{className:\'srv-pill-fb\',textContent:this.dataset.fb}))" data-fb="' + initials + '" />' : '<div class="srv-pill-fb">' + initials + '</div>';
        return '<div class="srv-pill">' + img + '<div><div style="font-weight:750;font-size:0.86rem;">' + esc(s.name) + '</div><div style="font-size:0.74rem;color:#34d399;">👥 ' + s.members.toLocaleString() + ' members</div></div></div>';
      }).join("");
      document.getElementById("pub-marquee-track").innerHTML = pillsHtml + pillsHtml;
      document.getElementById("pub-marquee-wrap").style.display = "block";
    }

    renderPlatformBars(data.threat_summary || [], data.total_blacklisted || 0);
    renderScamTypes(data.recent_threats || []);
  } catch (e) { console.error(e); }
}

async function loadPublicRadar() {
  try {
    const res = await fetch(API_BASE + "/api/public-radar");
    if (!res.ok) return;
    const d = await res.json();
    const gs = d.graph_stats || {};
    document.getElementById("pub-radar-stats").textContent =
      (gs.total_nodes || 0).toLocaleString() + " graph nodes · " + (gs.syndicate_rings || 0) + " scam rings tracked";
    const merged = {};
    (d.trends || []).forEach(function(t) {
      const name = String(t.category || "").replace(/\s*\(\d+\/100\)\s*$/, "").trim() || "Other";
      if (!merged[name]) merged[name] = { name: name, this_week: 0, last_week: 0 };
      merged[name].this_week += Number(t.this_week) || 0;
      merged[name].last_week += Number(t.last_week) || 0;
    });
    const trends = Object.keys(merged).map(function(k) {
      const t = merged[k];
      t.delta_pct = t.last_week ? Math.round(((t.this_week - t.last_week) / t.last_week) * 100) : (t.this_week ? 100 : 0);
      return t;
    }).sort(function(a, b) { return b.this_week - a.this_week; }).slice(0, 4);
    document.getElementById("pub-radar-trends").innerHTML = trends.length ? trends.map(function(t) {
      const name = t.name;
      const cls = t.delta_pct > 0 ? "up" : (t.delta_pct < 0 ? "down" : "flat");
      const lbl = t.delta_pct > 0 ? "▲ " + t.delta_pct + "%" : (t.delta_pct < 0 ? "▼ " + Math.abs(t.delta_pct) + "%" : "Steady");
      return '<div class="sc-trend"><div class="sc-trend-name">' + esc(name) + '<span>' + (t.this_week || 0) + ' this week</span></div><span class="sc-delta ' + cls + '">' + lbl + '</span></div>';
    }).join("") : '<div class="sc-empty">No recent reports logged yet.</div>';
    const doms = (d.top_domains || []).slice(0, 6);
    document.getElementById("pub-radar-domains").innerHTML = doms.length ? doms.map(function(dm) {
      const clean = String(dm.domain || "").replace(/^https?:\/\//i, "").replace(/\/+$/, "").replace(/\./g, "[.]");
      return '<span class="sc-domain">' + esc(clean) + '</span>';
    }).join("") : '<span class="sc-empty">No malicious domains indexed yet.</span>';
  } catch (e) { console.error(e); }
}

async function initAuth() {
  if (authRetryTimer) {
    clearTimeout(authRetryTimer);
    authRetryTimer = null;
  }

  const rawHash = window.location.hash || "";
  const hashParams = new URLSearchParams(rawHash.slice(1));
  if (hashParams.get("access_token")) {
    const expectedState = sessionStorage.getItem("bb_oauth_state");
    sessionStorage.removeItem("bb_oauth_state");
    if (!expectedState || hashParams.get("state") !== expectedState) {
      // Not a login this browser started: ignore the token in the link.
      hashParams.delete("access_token");
      history.replaceState(null, "", window.location.pathname);
    }
  }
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
    } else {
      showLegalRoute(rawHash.slice(1));
    }
  }

  if (!token) {
    if (rawHash === "#reviewer") {
      // baitnet.js (which defines openReviewerTab) loads after this file.
      const showReviewerGate = function() { openReviewerTab("analytics"); };
      if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", showReviewerGate);
      else showReviewerGate();
    }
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

    // These only decide what the site shows; the API checks every request again.
    const isOwner = Boolean(currentUserMe && currentUserMe.is_owner);
    const isRev = Boolean(isOwner || (currentUserMe && currentUserMe.is_reviewer));
    currentIsOwner = isOwner;
    currentIsRev = isRev;

    attachProfileDropdown(isRev, isOwner);
    if (isRev) {
      document.getElementById("nav-rev-btn").style.display = "inline-block";
      document.getElementById("mob-rev-btn").style.display = "block";
    }
    if (isRev && typeof renderTeamWelcome === "function") {
      renderTeamWelcome(user, isOwner);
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

    manageableGuildIds = new Set(adminGuilds.map(function(g) { return String(g.id); }));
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
    } else if ((window.location.hash || "") === "#reviewer") {
      openReviewerTab("analytics");
    } else if (document.getElementById("tab-mytickets").classList.contains("active")) {
      loadMyTickets();
    }
  } catch (e) {
    authRetryTimer = setTimeout(initAuth, 5000);
  }
}

window.addEventListener("hashchange", function() {
  const h = window.location.hash || "";
  if (showLegalRoute(h.slice(1))) return;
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

function denyWorkspace(opts) {
  activeGuild = null;
  latestAuditData = null;
  latestPresetOpts = null;
  document.getElementById("view-workspace").style.display = "none";
  document.getElementById("view-servers").style.display = "none";
  const card = document.getElementById("dash-access");
  card.style.display = "block";
  renderAccessCard(card, Object.assign({
    denied: true,
    icon: "⛔",
    title: "Access Denied",
    text: "You need to own this server or have Manage Server / Administrator permission in it to view its settings.",
    actions: [{ label: "← Back to my servers", primary: true, onClick: backToServers }]
  }, opts || {}));
}

function backToServers() {
  const card = document.getElementById("dash-access");
  if (card) card.style.display = "none";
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
  if (secId === "overview" && activeGuild) {
    loadRollbackHistory();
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

// Loads a server's channels, roles and settings. Returns false, without filling the
// form, if the API refuses access or the settings didn't load (so Save can't write
// defaults over real settings). onAllowed runs once access is confirmed.
async function refreshWorkspaceMetaAndConfig(gid, onAllowed) {
  try {
    const [metaRes, cfgRes] = await Promise.all([
      fetch(API_BASE + "/api/guild-meta/" + gid, { headers: { Authorization: "Bearer " + currentToken } }),
      fetch(API_BASE + "/api/config/" + gid, { headers: { Authorization: "Bearer " + currentToken } })
    ]);
    if (activeGuild !== gid) return false;
    if (metaRes.status === 401 || cfgRes.status === 401) {
      denyWorkspace({ icon: "🔒", title: "Session expired", text: "Your Discord login has expired. Log in again to manage this server.", actions: [ACCESS_LOGIN_ACTION] });
      return false;
    }
    if (metaRes.status === 403 || cfgRes.status === 403) {
      denyWorkspace();
      return false;
    }
    if (!cfgRes.ok) {
      if (onAllowed) {
        denyWorkspace({ icon: "⚠️", title: "Couldn't load this server", text: "The server's settings didn't load, so nothing is shown to avoid saving over them. Try again in a moment.", denied: false });
      } else {
        document.getElementById("save-msg").textContent = "⚠️ Could not reload server settings.";
      }
      return false;
    }
    if (onAllowed && !onAllowed()) return false;
    const meta = metaRes.ok ? await metaRes.json() : { channels: [], roles: [] };
    const cfg = await cfgRes.json();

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
    fillSelect("cfg-newlock-alert-chan", meta.channels || [], "#", cfg.newlock_alert_chan_id, "Use Role Verification / Staff Review Channel");
    fillRoleChecklist("newlock-extra-roles", meta.roles || [], cfg.newlock_extra_role_ids);
    fillRoleChecklist("newlock-exempt-roles", meta.roles || [], cfg.newlock_exempt_role_ids);
    setNewlockDays(cfg.newlock_days || 7);
    document.getElementById("cfg-newlock-enabled").checked = Boolean(cfg.newlock_enabled);
    fillSelect("cfg-botwatch-alert-chan", meta.channels || [], "#", cfg.botwatch_alert_chan_id, "Use Bots Log / Staff Review Channel");
    document.getElementById("cfg-botwatch-enabled").checked = cfg.botwatch_enabled !== false;
    document.getElementById("cfg-botwatch-auto-hold").checked = cfg.botwatch_auto_hold !== false;
    document.getElementById("cfg-botwatch-flag-risky").checked = cfg.botwatch_flag_risky !== false;
    fillSelect("cfg-antinuke-alert-chan", meta.channels || [], "#", cfg.antinuke_alert_chan_id, "Use Permissions Log / Staff Review Channel");
    fillRoleChecklist("antinuke-trusted-roles", meta.roles || [], cfg.antinuke_trusted_role_ids);
    document.getElementById("cfg-antinuke-enabled").checked = Boolean(cfg.antinuke_enabled);
    document.getElementById("cfg-antinuke-action").value = ["strip", "ban", "alert"].indexOf(cfg.antinuke_action) !== -1 ? cfg.antinuke_action : "strip";
    setAntinukeLimit(cfg.antinuke_threshold || 5, cfg.antinuke_window || 30);
    fillSelect("cfg-raidshield-alert-chan", meta.channels || [], "#", cfg.raidshield_alert_chan_id, "Use Members Log / Staff Review Channel");
    document.getElementById("cfg-raidshield-enabled").checked = Boolean(cfg.raidshield_enabled);
    document.getElementById("cfg-raidshield-action").value = ["quarantine", "kick", "alert"].indexOf(cfg.raidshield_action) !== -1 ? cfg.raidshield_action : "quarantine";
    document.getElementById("cfg-raidshield-raise").checked = cfg.raidshield_raise_verification !== false;
    setSelectOrAdd("cfg-raidshield-minutes", cfg.raidshield_lock_minutes || 10, function(v) { return v + " minutes"; });
    setRaidLimit(cfg.raidshield_joins || 10, cfg.raidshield_window || 20);
    fillSelect("cfg-mod-log-chan", meta.channels || [], "#", cfg.mod_log_chan_id, "Use Members Log");
    fillRoleChecklist("mod-roles", meta.roles || [], cfg.mod_role_ids);
    document.getElementById("cfg-mod-enabled").checked = cfg.mod_enabled !== false;
    document.getElementById("cfg-mod-dm").checked = cfg.mod_dm_users !== false;
    document.getElementById("cfg-mod-timeout-at").value = cfg.mod_warn_timeout_at != null ? cfg.mod_warn_timeout_at : 3;
    document.getElementById("cfg-mod-kick-at").value = cfg.mod_warn_kick_at != null ? cfg.mod_warn_kick_at : 5;
    document.getElementById("cfg-mod-ban-at").value = cfg.mod_warn_ban_at != null ? cfg.mod_warn_ban_at : 0;
    setSelectOrAdd("cfg-mod-timeout-minutes", cfg.mod_warn_timeout_minutes || 60, function(v) { return v + " minutes"; });
    setSelectOrAdd("cfg-mod-expire-days", cfg.mod_warn_expire_days != null ? cfg.mod_warn_expire_days : 30, function(v) { return "after " + v + " days"; });
    loadModCases(gid);
    fillSelect("cfg-invites-log-chan", meta.channels || [], "#", cfg.invites_log_chan_id, "Use Members Log");
    document.getElementById("cfg-invites-enabled").checked = Boolean(cfg.invites_enabled);
    fillSelect("cfg-netban-alert-chan", meta.channels || [], "#", cfg.netban_alert_chan_id, "Use Members Log / Staff Review Channel");
    document.getElementById("cfg-netban-enabled").checked = Boolean(cfg.netban_enabled);
    document.getElementById("cfg-netban-action").value = ["alert", "quarantine", "ban"].includes(cfg.netban_action) ? cfg.netban_action : "quarantine";
    loadInvites(gid);
    fillSelect("cfg-antispam-alert-chan", meta.channels || [], "#", cfg.antispam_alert_chan_id, "Use Members Log / Staff Review Channel");
    fillRoleChecklist("antispam-exempt-roles", meta.roles || [], cfg.antispam_exempt_role_ids);
    document.getElementById("cfg-antispam-enabled").checked = Boolean(cfg.antispam_enabled);
    document.getElementById("cfg-antispam-msg-limit").value = cfg.antispam_msg_limit || 6;
    document.getElementById("cfg-antispam-msg-window").value = cfg.antispam_msg_window || 5;
    document.getElementById("cfg-antispam-dup-limit").value = cfg.antispam_dup_limit != null ? cfg.antispam_dup_limit : 3;
    document.getElementById("cfg-antispam-mention-limit").value = cfg.antispam_mention_limit != null ? cfg.antispam_mention_limit : 5;
    document.getElementById("cfg-antispam-action").value = ["delete", "timeout", "kick"].indexOf(cfg.antispam_action) !== -1 ? cfg.antispam_action : "timeout";
    setSelectOrAdd("cfg-antispam-timeout-minutes", cfg.antispam_timeout_minutes || 10, function(v) { return v + " minutes"; });
    fillSelect("cfg-banevade-alert-chan", meta.channels || [], "#", cfg.banevade_alert_chan_id, "Use Members Log / Staff Review Channel");
    document.getElementById("cfg-banevade-enabled").checked = Boolean(cfg.banevade_enabled);
    document.getElementById("cfg-banevade-action").value = ["alert", "quarantine", "ban"].indexOf(cfg.banevade_action) !== -1 ? cfg.banevade_action : "quarantine";
    document.getElementById("cfg-banevade-sensitivity").value = ["strict", "balanced", "relaxed"].indexOf(cfg.banevade_sensitivity) !== -1 ? cfg.banevade_sensitivity : "balanced";
    const nlStatus = document.getElementById("newlock-scan-status");
    if (nlStatus) nlStatus.textContent = "";
    const nlResults = document.getElementById("newlock-scan-results");
    if (nlResults) nlResults.innerHTML = "";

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
    await Promise.all([loadTicketSystem(gid, meta), loadAlertWords(gid, meta), loadRollbackHistory(gid)]);
    return true;
  } catch (e) {
    if (onAllowed && activeGuild === gid && document.getElementById("view-workspace").style.display === "none") {
      denyWorkspace({ icon: "⚠️", title: "Couldn't open this server", text: "Could not reach the BaitBreaker API. Try again in a moment.", denied: false });
    } else {
      document.getElementById("save-msg").textContent = "⚠️ Could not reach API.";
    }
    return false;
  }
}

async function openWorkspace(gid, name, iconUrl) {
  gid = String(gid || "");
  if (!currentToken) {
    switchTab("dashboard");
    return;
  }
  // Only servers from the user's own list can be opened. The API checks again on every call.
  if (!manageableGuildIds.has(gid) && !currentIsOwner) {
    denyWorkspace();
    return;
  }
  activeGuild = gid;
  latestAuditData = null;
  latestPresetOpts = null;
  document.getElementById("audit-results").style.display = "none";
  document.getElementById("audit-loading").style.display = "none";
  document.getElementById("preset-output-box").style.display = "none";
  document.getElementById("preset-exec-results").style.display = "none";
  resetPresetShareUi();
  rbSnapshots = [];
  const verStatusEl = document.getElementById("ver-send-status");
  if (verStatusEl) verStatusEl.textContent = "";
  const digestStatusEl = document.getElementById("digest-test-status");
  if (digestStatusEl) digestStatusEl.textContent = "";

  // Keep the workspace hidden until the API confirms this user may see this server.
  const card = document.getElementById("dash-access");
  document.getElementById("view-servers").style.display = "none";
  document.getElementById("view-workspace").style.display = "none";
  card.style.display = "block";
  renderAccessCard(card, { icon: "⏳", title: "Checking access…", text: "Confirming your permissions for " + name + "." });

  await refreshWorkspaceMetaAndConfig(gid, function() {
    if (activeGuild !== gid) return false;
    card.style.display = "none";
    document.getElementById("sb-name").textContent = name;
    document.getElementById("sb-icon").innerHTML = iconUrl ? '<img src="' + esc(iconUrl) + '" alt="" />' : esc(name.slice(0, 2).toUpperCase());
    document.getElementById("view-workspace").style.display = "grid";
    document.getElementById("save-msg").textContent = "⏳ Loading server channels, roles & config...";
    openSection("overview", document.querySelector('.sb-item[data-sec="overview"]'));
    return true;
  });
}

function fillSelect(elId, items, prefix, selectedVal, defaultLabel) {
  const el = document.getElementById(elId);
  if (!el) return;
  el.innerHTML = '<option value="">' + esc(defaultLabel || "None selected") + '</option>' + items.map(function(i) {
    return '<option value="' + esc(i.id) + '"' + (String(selectedVal) === String(i.id) ? ' selected' : '') + '>' + esc(prefix + i.name) + '</option>';
  }).join("");
}

function fillRoleChecklist(elId, roles, selectedCsv) {
  const el = document.getElementById(elId);
  if (!el) return;
  const selected = String(selectedCsv || "").split(",").map(function(x) { return x.trim(); }).filter(Boolean);
  if (!roles.length) {
    el.innerHTML = '<span class="nl-empty">No roles found.</span>';
    return;
  }
  el.innerHTML = roles.map(function(r) {
    return '<label><input type="checkbox" value="' + esc(r.id) + '"' + (selected.indexOf(String(r.id)) !== -1 ? ' checked' : '') + ' onchange="markSettingsDirty()" /> @' + esc(r.name) + '</label>';
  }).join("");
}

function readRoleChecklist(elId) {
  const el = document.getElementById(elId);
  if (!el) return "";
  return Array.prototype.map.call(el.querySelectorAll("input[type=checkbox]:checked"), function(i) { return i.value; }).join(",");
}

function setNewlockDays(days) {
  const sel = document.getElementById("cfg-newlock-days");
  const custom = document.getElementById("cfg-newlock-days-custom");
  const d = String(parseInt(days, 10) || 7);
  const preset = Array.prototype.some.call(sel.options, function(o) { return o.value === d; });
  sel.value = preset ? d : "custom";
  custom.value = d;
  toggleNewlockCustom();
}

function toggleNewlockCustom() {
  const wrap = document.getElementById("newlock-custom-wrap");
  if (wrap) wrap.style.display = document.getElementById("cfg-newlock-days").value === "custom" ? "flex" : "none";
}

function setAntinukeLimit(threshold, windowSecs) {
  const sel = document.getElementById("cfg-antinuke-preset");
  const t = Math.max(2, Math.min(25, parseInt(threshold, 10) || 5));
  const w = Math.max(5, Math.min(300, parseInt(windowSecs, 10) || 30));
  const key = t + ":" + w;
  const preset = Array.prototype.some.call(sel.options, function(o) { return o.value === key; });
  sel.value = preset ? key : "custom";
  document.getElementById("cfg-antinuke-threshold").value = t;
  document.getElementById("cfg-antinuke-window").value = w;
  applyAntinukePreset();
}

function applyAntinukePreset() {
  const sel = document.getElementById("cfg-antinuke-preset").value;
  document.getElementById("antinuke-custom-wrap").style.display = sel === "custom" ? "" : "none";
  if (sel !== "custom") {
    const parts = sel.split(":");
    document.getElementById("cfg-antinuke-threshold").value = parts[0];
    document.getElementById("cfg-antinuke-window").value = parts[1];
  }
}

function readAntinukeLimit() {
  return {
    threshold: Math.max(2, Math.min(25, parseInt(document.getElementById("cfg-antinuke-threshold").value, 10) || 5)),
    window: Math.max(5, Math.min(300, parseInt(document.getElementById("cfg-antinuke-window").value, 10) || 30))
  };
}

function inviteLabel(code) {
  if (code === "vanity") return "Vanity link";
  if (!code) return "Unknown invite";
  return "discord.gg/" + code;
}

async function loadInvites(gid) {
  const box = document.getElementById("invites-list");
  const recentBox = document.getElementById("invites-recent");
  if (!box || !gid) return;
  box.innerHTML = '<div style="color:var(--muted); font-size:0.84rem;">Loading invites...</div>';
  recentBox.innerHTML = "";
  try {
    const res = await fetch(API_BASE + "/api/invites/" + gid, { headers: { Authorization: "Bearer " + currentToken } });
    if (activeGuild !== gid) return;
    if (!res.ok) throw new Error("load failed");
    const data = await res.json();
    const invites = data.invites || [];
    let html = data.error ? '<div style="background:#1c1408; border:1px solid rgba(245,158,11,0.4); border-radius:10px; padding:10px 12px; color:#fbbf24; font-size:0.84rem;">⚠️ ' + esc(data.error) + '</div>' : "";
    if (!invites.length && !data.error) {
      html += '<div style="background:#0c1018; border:1px dashed var(--border); border-radius:10px; padding:14px; color:var(--muted); font-size:0.84rem;">This server has no invite links right now.</div>';
    }
    html += invites.map(function(i) {
      const bad = i.bad_joins > 0;
      const limit = i.max_uses ? "/" + i.max_uses : "";
      const exp = i.expires_at ? " · expires " + esc(fmtDate(i.expires_at)) : " · never expires";
      const badge = bad ? ' <span class="st-badge" style="background:rgba(239,68,68,0.15); color:#f87171; border:1px solid rgba(239,68,68,0.4); font-size:0.62rem;">⚠️ ' + i.bad_joins + ' later banned/kicked</span>' : "";
      const newAcc = i.new_accounts ? ' · 🐣 ' + i.new_accounts + ' new account' + (i.new_accounts === 1 ? "" : "s") : "";
      return '<div style="display:flex; gap:10px; align-items:center; background:' + (bad ? "#160b0e" : "#0c1018") + '; border:1px solid ' + (bad ? "rgba(239,68,68,0.45)" : "var(--border)") + '; border-radius:10px; padding:9px 12px; font-size:0.84rem;">' +
        '<div style="flex:1; min-width:0;"><div><code class="code-pill">' + esc(inviteLabel(i.code)) + '</code> <span style="color:var(--muted);">#' + esc(i.channel || "?") + '</span>' + badge + '</div>' +
        '<div style="color:var(--muted); font-size:0.78rem;">by ' + esc(i.inviter_name || "unknown") + ' · ' + i.uses + limit + ' uses · ' + i.joins_7d + ' tracked this week' + newAcc + exp + '</div></div>' +
        '<button class="btn btn-ghost btn-sm" style="color:#f87171; flex-shrink:0;" onclick="deleteInvite(\'' + esc(i.code) + '\')">🗑️ Delete</button></div>';
    }).join("");
    box.innerHTML = html;
    const recent = data.recent || [];
    recentBox.innerHTML = recent.length ? recent.slice(0, 12).map(function(j) {
      const ageDays = j.account_created_at && j.joined_at ? Math.floor((new Date(j.joined_at) - new Date(j.account_created_at)) / 86400000) : null;
      const young = ageDays !== null && ageDays < 7;
      return '<div style="display:flex; gap:10px; align-items:center; background:#0c1018; border:1px solid var(--border); border-radius:10px; padding:8px 12px; font-size:0.83rem;">' +
        '<div style="flex:1; min-width:0;"><strong>' + esc(j.user_name || j.user_id) + '</strong>' + (j.removed ? ' <span style="color:#f87171; font-size:0.75rem;">· later banned/kicked</span>' : "") +
        '<div style="color:var(--muted); font-size:0.76rem;">' + esc(inviteLabel(j.code)) + (j.inviter_name ? " from " + esc(j.inviter_name) : "") + ' · ' + esc(fmtDate(j.joined_at)) +
        (ageDays !== null ? ' · account ' + ageDays + ' day' + (ageDays === 1 ? "" : "s") + ' old' + (young ? " 🐣" : "") : "") + '</div></div></div>';
    }).join("") : '<div style="color:var(--muted); font-size:0.84rem;">No joins tracked yet. They appear here once the tracker is on.</div>';
  } catch (e) {
    box.innerHTML = '<div style="color:#f87171; font-size:0.84rem;">Couldn\'t load invites.</div>';
  }
}

async function deleteInvite(code) {
  if (!activeGuild || !code) return;
  if (!confirm("Delete discord.gg/" + code + "? Anyone with this link won't be able to join with it any more.")) return;
  const msg = document.getElementById("invites-msg");
  const res = await fetch(API_BASE + "/api/invites/" + activeGuild + "/" + encodeURIComponent(code), {
    method: "DELETE", headers: { Authorization: "Bearer " + currentToken }
  }).catch(function() { return null; });
  if (res && res.ok) {
    msg.style.color = "#34d399";
    msg.textContent = "✅ discord.gg/" + code + " deleted.";
  } else {
    let text = "Couldn't delete that invite.";
    try { text = (await res.json()).detail || text; } catch (e) {}
    msg.style.color = "#f87171";
    msg.textContent = "⚠️ " + text;
  }
  loadInvites(activeGuild);
}

function readNum(elId, fallback) {
  const v = parseInt(document.getElementById(elId).value, 10);
  return isNaN(v) ? fallback : v;
}

function readWarnStep(elId) {
  return Math.max(0, Math.min(50, parseInt(document.getElementById(elId).value, 10) || 0));
}

const MOD_ACTION_ICONS = { warn: "⚠️", timeout: "⏳", untimeout: "⌛", kick: "👢", ban: "🔨", unban: "🕊️" };

function fmtModLength(secs) {
  secs = parseInt(secs, 10) || 0;
  if (!secs) return "permanent";
  const parts = [];
  [["w", 604800], ["d", 86400], ["h", 3600], ["m", 60]].forEach(function(u) {
    if (secs >= u[1]) { parts.push(Math.floor(secs / u[1]) + u[0]); secs %= u[1]; }
  });
  return parts.join(" ") || secs + "s";
}

async function loadModCases(gid) {
  const box = document.getElementById("mod-cases");
  const stats = document.getElementById("mod-case-stats");
  if (!box) return;
  box.innerHTML = '<div style="color:var(--muted); font-size:0.84rem;">Loading cases...</div>';
  try {
    const res = await fetch(API_BASE + "/api/modcases/" + gid, { headers: { Authorization: "Bearer " + currentToken } });
    if (activeGuild !== gid) return;
    if (!res.ok) throw new Error("load failed");
    const data = await res.json();
    const last = data.last_30_days || {};
    stats.textContent = "Last 30 days: " + ["warn", "timeout", "kick", "ban"].map(function(a) { return (MOD_ACTION_ICONS[a] || "") + " " + (last[a] || 0); }).join("  ");
    const cases = data.cases || [];
    if (!cases.length) {
      box.innerHTML = '<div style="background:#0c1018; border:1px dashed var(--border); border-radius:10px; padding:14px; color:var(--muted); font-size:0.84rem;">No cases yet. Try <code class="code-pill">/warn</code> in your server.</div>';
      return;
    }
    box.innerHTML = cases.slice(0, 15).map(function(c) {
      const len = (c.action === "ban" || c.action === "timeout") ? ' <span style="color:var(--muted);">(' + esc(fmtModLength(c.duration_seconds)) + ')</span>' : "";
      const src = c.source === "discord" ? ' <span class="st-badge st-dismissed" style="font-size:0.62rem;">via Discord</span>' : (c.source === "baitbreaker-auto" ? ' <span class="st-badge st-dismissed" style="font-size:0.62rem;">auto</span>' : "");
      const cleared = c.active ? "" : ' <span style="color:var(--muted); text-decoration:line-through;">cleared</span>';
      return '<div style="display:flex; gap:10px; align-items:flex-start; background:#0c1018; border:1px solid var(--border); border-radius:10px; padding:9px 12px; font-size:0.84rem;">' +
        '<code class="code-pill" style="flex-shrink:0;">#' + esc(c.case_number) + '</code>' +
        '<div style="flex:1; min-width:0;"><div><strong>' + (MOD_ACTION_ICONS[c.action] || "•") + " " + esc(c.action) + '</strong>' + len + ' · ' + esc(c.user_name || c.user_id) + src + cleared + '</div>' +
        '<div style="color:var(--muted); font-size:0.78rem; overflow:hidden; text-overflow:ellipsis;">' + esc(c.reason || "No reason") + ' · by ' + esc(c.mod_name || "Discord") + ' · ' + esc(fmtDate(c.created_at)) + '</div></div></div>';
    }).join("");
  } catch (e) {
    box.innerHTML = '<div style="color:#f87171; font-size:0.84rem;">Couldn\'t load cases.</div>';
  }
}

function setSelectOrAdd(elId, value, labelFn) {
  const sel = document.getElementById(elId);
  const v = String(value);
  if (!Array.prototype.some.call(sel.options, function(o) { return o.value === v; })) {
    const opt = document.createElement("option");
    opt.value = v;
    opt.textContent = labelFn(v);
    sel.appendChild(opt);
  }
  sel.value = v;
}

function setRaidLimit(joins, windowSecs) {
  const sel = document.getElementById("cfg-raidshield-preset");
  const j = Math.max(3, Math.min(100, parseInt(joins, 10) || 10));
  const w = Math.max(5, Math.min(300, parseInt(windowSecs, 10) || 20));
  const key = j + ":" + w;
  sel.value = Array.prototype.some.call(sel.options, function(o) { return o.value === key; }) ? key : "custom";
  document.getElementById("cfg-raidshield-joins").value = j;
  document.getElementById("cfg-raidshield-window").value = w;
  applyRaidPreset();
}

function applyRaidPreset() {
  const sel = document.getElementById("cfg-raidshield-preset").value;
  document.getElementById("raidshield-custom-wrap").style.display = sel === "custom" ? "" : "none";
  if (sel !== "custom") {
    const parts = sel.split(":");
    document.getElementById("cfg-raidshield-joins").value = parts[0];
    document.getElementById("cfg-raidshield-window").value = parts[1];
  }
}

function readRaidLimit() {
  return {
    joins: Math.max(3, Math.min(100, parseInt(document.getElementById("cfg-raidshield-joins").value, 10) || 10)),
    window: Math.max(5, Math.min(300, parseInt(document.getElementById("cfg-raidshield-window").value, 10) || 20))
  };
}

function readNewlockDays() {
  const sel = document.getElementById("cfg-newlock-days").value;
  const raw = sel === "custom" ? document.getElementById("cfg-newlock-days-custom").value : sel;
  return Math.max(1, Math.min(365, parseInt(raw, 10) || 7));
}

async function runNewlockScanNow() {
  if (!activeGuild || !currentToken) return;
  const statusEl = document.getElementById("newlock-scan-status");
  const resultsEl = document.getElementById("newlock-scan-results");
  resultsEl.innerHTML = "";
  if (!document.getElementById("cfg-newlock-enabled").checked) {
    statusEl.style.color = "#fbbf24";
    statusEl.textContent = "Turn the lock on and save first.";
    return;
  }
  statusEl.style.color = "#94a3b8";
  statusEl.textContent = "⏳ Checking members...";
  try {
    const res = await fetch(API_BASE + "/api/newlock/scan/" + activeGuild, {
      method: "POST",
      headers: { Authorization: "Bearer " + currentToken }
    });
    const data = await res.json().catch(function() { return {}; });
    if (!res.ok || data.ok === false) {
      statusEl.style.color = "#f87171";
      statusEl.textContent = "❌ " + (data.detail || data.error || "Check failed.");
      return;
    }
    const actions = data.actions || [];
    statusEl.style.color = "#34d399";
    statusEl.textContent = "✅ Checked " + (data.scanned || 0) + " members. " + (actions.length ? actions.length + " needed action." : "No new member holds a locked role.");
    resultsEl.innerHTML = actions.map(function(a) {
      const removed = (a.removed || []).map(function(r) { return "@" + esc(r.name); }).join(", ");
      const failed = (a.failed || []).map(function(r) { return "@" + esc(r.name) + " (" + esc(r.error) + ")"; }).join(", ");
      return '<div class="matrix-tile"><strong>' + esc(a.username || a.user_id) + '</strong>' +
        (removed ? '<div style="color:#34d399;">Removed: ' + removed + '</div>' : '') +
        (failed ? '<div style="color:#fbbf24;">Could not remove: ' + failed + '</div>' : '') +
        '<div style="color:var(--muted);">Lock lifts ' + esc(new Date(a.unlock_at).toLocaleString()) + '</div></div>';
    }).join("");
  } catch (e) {
    statusEl.style.color = "#f87171";
    statusEl.textContent = "❌ Could not reach API.";
  }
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
    { ok: Boolean(document.getElementById("cfg-quarantine-role").value), label: "Quarantine Role", sec: "roles" },
    { ok: document.getElementById("cfg-newlock-enabled").checked, label: "New Member Permission Lock", sec: "newlock" },
    { ok: document.getElementById("cfg-botwatch-enabled").checked, label: "Bot Watchlist", sec: "botwatch" },
    { ok: document.getElementById("cfg-antinuke-enabled").checked, label: "Anti-Nuke Shield", sec: "antinuke" },
    { ok: document.getElementById("cfg-raidshield-enabled").checked, label: "Raid Shield", sec: "raidshield" },
    { ok: document.getElementById("cfg-banevade-enabled").checked, label: "Ban Evasion Detector", sec: "banevade" },
    { ok: document.getElementById("cfg-antispam-enabled").checked, label: "Anti-Spam Guard", sec: "antispam" },
    { ok: document.getElementById("cfg-invites-enabled").checked, label: "Invite Tracker", sec: "invites" },
    { ok: document.getElementById("cfg-netban-enabled").checked, label: "Shared Ban Network", sec: "netban" },
    { ok: document.getElementById("cfg-mod-enabled").checked, label: "Moderation Commands", sec: "moderation" }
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
  const newlockOn = document.getElementById("cfg-newlock-enabled").checked;
  document.getElementById("dot-newlock").className = newlockOn ? "dot-on" : "dot-off";
  const botwatchOn = document.getElementById("cfg-botwatch-enabled").checked;
  document.getElementById("dot-botwatch").className = botwatchOn ? "dot-on" : "dot-off";
  const bwPill = document.getElementById("botwatch-status-pill");
  if (bwPill) {
    bwPill.className = botwatchOn ? "st-badge st-approved" : "st-badge st-dismissed";
    bwPill.textContent = botwatchOn ? "● Watching" : "Disabled";
  }
  const antinukeOn = document.getElementById("cfg-antinuke-enabled").checked;
  document.getElementById("dot-antinuke").className = antinukeOn ? "dot-on" : "dot-off";
  const anPill = document.getElementById("antinuke-status-pill");
  if (anPill) {
    const lim = readAntinukeLimit();
    const mode = { strip: "strips roles", ban: "bans", alert: "alerts only" }[document.getElementById("cfg-antinuke-action").value] || "strips roles";
    anPill.className = antinukeOn ? "st-badge st-approved" : "st-badge st-dismissed";
    anPill.textContent = antinukeOn ? "● Armed · " + lim.threshold + " in " + lim.window + "s · " + mode : "Disabled";
  }
  const raidOn = document.getElementById("cfg-raidshield-enabled").checked;
  document.getElementById("dot-raidshield").className = raidOn ? "dot-on" : "dot-off";
  const rsPill = document.getElementById("raidshield-status-pill");
  if (rsPill) {
    const rl = readRaidLimit();
    rsPill.className = raidOn ? "st-badge st-approved" : "st-badge st-dismissed";
    rsPill.textContent = raidOn ? "● Watching · " + rl.joins + " joins / " + rl.window + "s" : "Disabled";
  }
  const netbanOn = document.getElementById("cfg-netban-enabled").checked;
  document.getElementById("dot-netban").className = netbanOn ? "dot-on" : "dot-off";
  const nbPill = document.getElementById("netban-status-pill");
  if (nbPill) {
    const nbAction = { quarantine: "Quarantining", ban: "Banning", alert: "Alerting on" }[document.getElementById("cfg-netban-action").value] || "Protecting";
    nbPill.className = netbanOn ? "st-badge st-approved" : "st-badge st-dismissed";
    nbPill.textContent = netbanOn ? "● " + nbAction + " verified users" : "Disabled";
  }
  const invitesOn = document.getElementById("cfg-invites-enabled").checked;
  document.getElementById("dot-invites").className = invitesOn ? "dot-on" : "dot-off";
  const invPill = document.getElementById("invites-status-pill");
  if (invPill) {
    invPill.className = invitesOn ? "st-badge st-approved" : "st-badge st-dismissed";
    invPill.textContent = invitesOn ? "● Tracking joins" : "Disabled";
  }
  const antispamOn = document.getElementById("cfg-antispam-enabled").checked;
  document.getElementById("dot-antispam").className = antispamOn ? "dot-on" : "dot-off";
  const asPill = document.getElementById("antispam-status-pill");
  if (asPill) {
    const asAct = document.getElementById("cfg-antispam-action").value;
    asPill.className = antispamOn ? "st-badge st-approved" : "st-badge st-dismissed";
    asPill.textContent = antispamOn ? "● On · " + readNum("cfg-antispam-msg-limit", 6) + " msgs / " + readNum("cfg-antispam-msg-window", 5) + "s · " + ({ timeout: "Timeout", kick: "Kick", delete: "Delete only" }[asAct] || "Timeout") : "Disabled";
    document.getElementById("antispam-timeout-row").style.display = asAct === "timeout" ? "" : "none";
  }
  const banevadeOn = document.getElementById("cfg-banevade-enabled").checked;
  document.getElementById("dot-banevade").className = banevadeOn ? "dot-on" : "dot-off";
  const bePill = document.getElementById("banevade-status-pill");
  if (bePill) {
    const sens = document.getElementById("cfg-banevade-sensitivity").value;
    bePill.className = banevadeOn ? "st-badge st-approved" : "st-badge st-dismissed";
    bePill.textContent = banevadeOn ? "● Watching · " + sens.charAt(0).toUpperCase() + sens.slice(1) : "Disabled";
  }
  const modOn = document.getElementById("cfg-mod-enabled").checked;
  document.getElementById("dot-moderation").className = modOn ? "dot-on" : "dot-off";
  const modPill = document.getElementById("moderation-status-pill");
  if (modPill) {
    const nRoles = readRoleChecklist("mod-roles").split(",").filter(Boolean).length;
    modPill.className = modOn ? "st-badge st-approved" : "st-badge st-dismissed";
    modPill.textContent = modOn ? "● On · " + (nRoles ? nRoles + " mod role(s)" : "admins only") : "Disabled";
  }
  const nlPill = document.getElementById("newlock-status-pill");
  if (nlPill) {
    nlPill.className = newlockOn ? "st-badge st-approved" : "st-badge st-dismissed";
    nlPill.textContent = newlockOn ? "● Lock Active · " + readNewlockDays() + " days" : "Disabled";
  }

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
    digest_chan_id: document.getElementById("cfg-digest-chan").value,
    newlock_enabled: document.getElementById("cfg-newlock-enabled").checked,
    newlock_days: readNewlockDays(),
    newlock_alert_chan_id: document.getElementById("cfg-newlock-alert-chan").value,
    newlock_extra_role_ids: readRoleChecklist("newlock-extra-roles"),
    newlock_exempt_role_ids: readRoleChecklist("newlock-exempt-roles"),
    botwatch_enabled: document.getElementById("cfg-botwatch-enabled").checked,
    botwatch_auto_hold: document.getElementById("cfg-botwatch-auto-hold").checked,
    botwatch_flag_risky: document.getElementById("cfg-botwatch-flag-risky").checked,
    botwatch_alert_chan_id: document.getElementById("cfg-botwatch-alert-chan").value,
    antinuke_enabled: document.getElementById("cfg-antinuke-enabled").checked,
    antinuke_action: document.getElementById("cfg-antinuke-action").value,
    antinuke_threshold: readAntinukeLimit().threshold,
    antinuke_window: readAntinukeLimit().window,
    antinuke_alert_chan_id: document.getElementById("cfg-antinuke-alert-chan").value,
    antinuke_trusted_role_ids: readRoleChecklist("antinuke-trusted-roles"),
    raidshield_enabled: document.getElementById("cfg-raidshield-enabled").checked,
    raidshield_joins: readRaidLimit().joins,
    raidshield_window: readRaidLimit().window,
    raidshield_action: document.getElementById("cfg-raidshield-action").value,
    raidshield_lock_minutes: parseInt(document.getElementById("cfg-raidshield-minutes").value, 10) || 10,
    raidshield_raise_verification: document.getElementById("cfg-raidshield-raise").checked,
    raidshield_alert_chan_id: document.getElementById("cfg-raidshield-alert-chan").value,
    invites_enabled: document.getElementById("cfg-invites-enabled").checked,
    invites_log_chan_id: document.getElementById("cfg-invites-log-chan").value,
    netban_enabled: document.getElementById("cfg-netban-enabled").checked,
    netban_action: document.getElementById("cfg-netban-action").value,
    netban_alert_chan_id: document.getElementById("cfg-netban-alert-chan").value,
    antispam_enabled: document.getElementById("cfg-antispam-enabled").checked,
    antispam_msg_limit: readNum("cfg-antispam-msg-limit", 6),
    antispam_msg_window: readNum("cfg-antispam-msg-window", 5),
    antispam_dup_limit: readNum("cfg-antispam-dup-limit", 3),
    antispam_mention_limit: readNum("cfg-antispam-mention-limit", 5),
    antispam_action: document.getElementById("cfg-antispam-action").value,
    antispam_timeout_minutes: parseInt(document.getElementById("cfg-antispam-timeout-minutes").value, 10) || 10,
    antispam_alert_chan_id: document.getElementById("cfg-antispam-alert-chan").value,
    antispam_exempt_role_ids: readRoleChecklist("antispam-exempt-roles"),
    banevade_enabled: document.getElementById("cfg-banevade-enabled").checked,
    banevade_action: document.getElementById("cfg-banevade-action").value,
    banevade_sensitivity: document.getElementById("cfg-banevade-sensitivity").value,
    banevade_alert_chan_id: document.getElementById("cfg-banevade-alert-chan").value,
    mod_enabled: document.getElementById("cfg-mod-enabled").checked,
    mod_role_ids: readRoleChecklist("mod-roles"),
    mod_log_chan_id: document.getElementById("cfg-mod-log-chan").value,
    mod_dm_users: document.getElementById("cfg-mod-dm").checked,
    mod_warn_timeout_at: readWarnStep("cfg-mod-timeout-at"),
    mod_warn_timeout_minutes: parseInt(document.getElementById("cfg-mod-timeout-minutes").value, 10) || 60,
    mod_warn_kick_at: readWarnStep("cfg-mod-kick-at"),
    mod_warn_ban_at: readWarnStep("cfg-mod-ban-at"),
    mod_warn_expire_days: parseInt(document.getElementById("cfg-mod-expire-days").value, 10) || 0
  };

  try {
    const res = await fetch(API_BASE + "/api/config/" + activeGuild, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: "Bearer " + currentToken },
      body: JSON.stringify(payload)
    });
    const ticketsOk = await saveTicketSettings();
    const wordsOk = await saveAlertWordSettings();
    if (res.ok && ticketsOk && wordsOk) {
      setSettingsSynced("✅ Saved live to BaitBreaker!");
    } else if (res.ok && !ticketsOk) {
      msg.style.color = "#f87171";
      msg.textContent = "❌ Ticket settings didn't save. Try again.";
    } else if (res.ok) {
      msg.style.color = "#f87171";
      msg.textContent = "❌ Alert words didn't save. Check the Custom Alert Words page.";
    } else {
      msg.style.color = "#f87171";
      msg.textContent = "❌ Save failed.";
    }
    refreshOverview();
    loadRollbackHistory();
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
      return '<div class="chat-msg role-' + esc(m.sender_role) + '"><div style="display:flex;justify-content:space-between;gap:8px;margin-bottom:3px;font-size:0.75rem;color:var(--muted);"><strong>' + esc(m.sender_name || m.sender_id) + ' (' + (m.sender_role === "internal" ? "🔒 INTERNAL NOTE" : esc(m.sender_role.toUpperCase())) + ')</strong><span>' + esc(fmtDate(m.created_at)) + '</span></div><div style="white-space:pre-wrap;">' + (m.sender_role === "internal" ? linkInvites(m.body) : esc(m.body)) + '</div></div>';
    }).join("") : '<div style="color:var(--muted);">No messages yet.</div>';
    chatBox.scrollTop = chatBox.scrollHeight;
  }
  
  const notifyWrap = document.getElementById("tm-notify-wrap");
  if (notifyWrap) notifyWrap.style.display = t.viewer_is_reviewer ? "inline-flex" : "none";
  const internalWrap = document.getElementById("tm-internal-wrap");
  if (internalWrap) internalWrap.style.display = t.viewer_is_reviewer ? "inline-flex" : "none";
  if (!t.viewer_is_reviewer) { document.getElementById("tm-reply-internal").checked = false; onInternalNoteToggle(); }
  
  if (t.viewer_is_reviewer && typeof renderReviewerTicketControls === "function") {
    renderReviewerTicketControls(t);
  } else {
    const rightCol = document.getElementById("tm-right-col");
    if (rightCol) rightCol.innerHTML = '<div style="background:#080b11;border:1px solid var(--border);border-radius:12px;padding:15px;"><h4 style="margin-bottom:8px;">📋 Ticket Summary</h4><div style="font-size:0.86rem;color:var(--muted);display:flex;flex-direction:column;gap:8px;"><div><strong>Ticket #:</strong> <code class="code-pill">' + esc(t.ticket_number) + '</code></div><div><strong>Status:</strong> ' + statusBadge(t.status) + '</div><div><strong>Assigned Reviewer:</strong> ' + esc(t.assigned_reviewer_name || "Awaiting assignment") + '</div></div></div>';
  }
}

// Only Discord invites become links, so a note can't send reviewers anywhere else.
function linkInvites(text) {
  return esc(text).replace(/https:\/\/discord\.gg\/[A-Za-z0-9-]+/g, function(u) {
    return '<a href="' + u + '" target="_blank" rel="noopener noreferrer">' + u + '</a>';
  });
}

function onInternalNoteToggle() {
  const on = document.getElementById("tm-reply-internal").checked;
  document.getElementById("tm-reply-notify").disabled = on;
  document.getElementById("tm-reply-btn").textContent = on ? "Save Note" : "Send Reply";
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
  const internalEl = document.getElementById("tm-reply-internal");
  const isNote = Boolean(internalEl && internalEl.checked);
  if (isNote) fd.append("internal_note", "true");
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

  const auditBtn = document.querySelector('.sb-item[data-sec="audit"]');
  if (document.getElementById("sec-audit").style.display === "none") {
    document.querySelectorAll(".sb-item").forEach(function(i) { i.classList.remove("active"); });
    if (auditBtn) auditBtn.classList.add("active");
    document.querySelectorAll(".ws-sec").forEach(function(s) { s.style.display = s.id === "sec-audit" ? "block" : "none"; });
  }

  const loadEl = document.getElementById("audit-loading");
  const resEl = document.getElementById("audit-results");
  const scanBtn = document.getElementById("btn-run-audit");
  if (!loadEl.dataset.defaultHtml) loadEl.dataset.defaultHtml = loadEl.innerHTML;
  loadEl.innerHTML = loadEl.dataset.defaultHtml;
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

initSplashIntro();
initChristmasSnow();
function _roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function buildSecurityPresetPlan(opts) {
  latestPresetOpts = opts;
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

  document.getElementById("po-title").textContent = opts.sourceName + " — " + (purposeLabels[opts.purpose] || "Server") + " (" + (sizeLabels[opts.size] || "") + ")";
  document.getElementById("po-summary").textContent = "Review the preview image and actions below. When ready, click Build & Apply on Server and BaitBreaker will set everything up automatically.";

  const stripExtra = (!opts.media || opts.purpose === "trading") ? " + Attach Files & Embed Links" : "";
  document.getElementById("pb-desc-everyone").textContent = "Strips Administrator, Manage Server/Roles/Channels, Webhooks, @everyone pings, and Invites" + stripExtra + ".";
  document.getElementById("pb-desc-roles").textContent = "Creates @Server Admin, @Threat Moderator, @Verified Member, @Quarantined" + ((opts.middlemen || opts.purpose === "trading") ? ", and @Trusted Middleman" : "") + " if missing.";
  document.getElementById("pb-desc-channels").textContent = "Creates categories '🛡️ BAITBREAKER SECURITY' & '💬 COMMUNITY & VERIFICATION', puts #bb-staff-review, #bb-role-verification, #quarantine-review, #welcome-joins (Join Embeds), and #verify-here (Verify Identity button) inside them" + (opts.giveaways ? ", plus hardened #giveaways" : "") + ".";
  document.getElementById("pb-desc-automod").textContent = "Creates native Discord AutoMod keyword rule blocking .exe, .scr, .bat files & common phishing lures.";
  document.getElementById("pb-desc-honeypot").textContent = "Creates #free-nitro inside Community category, posts a warning embed ('Do NOT post here') with a live count of kicked/quarantined threats.";
  document.getElementById("pb-desc-bbmodules").textContent = "Hooks up #welcome-joins, #verify-here, Staff Review, Role Guard, Fake Staff / Impersonator Detector, and Honeypot into BaitBreaker DB and enables Auto-Guards.";

  document.getElementById("pb-chk-everyone").checked = true;
  document.getElementById("pb-chk-roles").checked = true;
  document.getElementById("pb-chk-channels").checked = true;
  document.getElementById("pb-chk-automod").checked = true;
  document.getElementById("pb-chk-honeypot").checked = true;
  document.getElementById("pb-chk-bbmodules").checked = true;

  ["pb-chk-everyone", "pb-chk-roles", "pb-chk-channels", "pb-chk-automod", "pb-chk-honeypot", "pb-chk-bbmodules"].forEach(function(id) {
    document.getElementById(id).onchange = function() {
      renderPresetServerPreviewImage(latestPresetOpts);
    };
  });

  document.getElementById("preset-exec-results").style.display = "none";
  renderPresetServerPreviewImage(opts);

  const outBox = document.getElementById("preset-output-box");
  outBox.style.display = "block";
  outBox.scrollIntoView({ behavior: "smooth", block: "start" });
}

function closeLightbox() {
  document.getElementById("img-lightbox").classList.remove("open");
  document.getElementById("lightbox-img").src = "";
}

function closeTicketModal() {
  const modal = document.getElementById("ticket-modal");
  if (modal) modal.classList.remove("open");
  revokeBlobUrls();
  activeTicketRef = null;
  document.getElementById("tm-reply-internal").checked = false;
  onInternalNoteToggle();
  activeTicketData = null;
  replySelectedFiles = [];
  renderReplyChips();
  sessionStorage.removeItem("bb_pending_ticket");
  if ((window.location.hash || "").startsWith("#ticket=")) {
    history.replaceState(null, "", window.location.pathname + window.location.search);
  }
}

function downloadPresetPreviewImage() {
  const img = document.getElementById("preset-preview-img");
  if (!img || !img.src) return;
  const a = document.createElement("a");
  a.href = img.src;
  a.download = "baitbreaker-server-preview.png";
  a.click();
}

async function executeSecurityPresetBuild() {
  if (!activeGuild || !currentToken || !latestPresetOpts) return;

  const btn = document.getElementById("btn-exec-preset");
  const resBox = document.getElementById("preset-exec-results");
  btn.disabled = true;
  resBox.style.display = "block";
  resBox.innerHTML = '<div style="color:#94a3b8;font-weight:700;">⏳ BaitBreaker is creating categories, channels, verify button, roles, AutoMod &amp; hooking up your server...</div>';

  const body = {
    purpose: latestPresetOpts.purpose,
    size: latestPresetOpts.size,
    giveaways: Boolean(latestPresetOpts.giveaways),
    media: Boolean(latestPresetOpts.media),
    middlemen: Boolean(latestPresetOpts.middlemen),
    harden_everyone: document.getElementById("pb-chk-everyone").checked,
    setup_roles: document.getElementById("pb-chk-roles").checked,
    setup_channels: document.getElementById("pb-chk-channels").checked,
    setup_automod: document.getElementById("pb-chk-automod").checked,
    setup_honeypot: document.getElementById("pb-chk-honeypot").checked,
    apply_bb_modules: document.getElementById("pb-chk-bbmodules").checked
  };

  try {
    const resp = await fetch(API_BASE + "/api/presets/apply/" + activeGuild, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: "Bearer " + currentToken },
      body: JSON.stringify(body)
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok) {
      resBox.innerHTML = '<div style="color:#f87171;font-weight:700;">❌ ' + esc(data.detail || "Could not apply security setup.") + '</div>';
      return;
    }

    const doneHtml = (data.actions_done || []).map(function(a) {
      return '<div style="padding:6px 10px;background:rgba(16,185,129,0.1);border:1px solid rgba(16,185,129,0.3);border-radius:8px;font-size:0.84rem;color:#e2e8f0;">✅ ' + esc(a) + '</div>';
    }).join("");
    const warnHtml = (data.warnings || []).map(function(w) {
      return '<div style="padding:6px 10px;background:rgba(245,158,11,0.12);border:1px solid rgba(245,158,11,0.35);border-radius:8px;font-size:0.84rem;color:#fbbf24;">⚠️ ' + esc(w) + '</div>';
    }).join("");

    resBox.innerHTML =
      '<h4 style="color:#34d399;margin-bottom:10px;">🎉 BaitBreaker Security Setup Built on Your Server!</h4>' +
      '<div style="display:flex;flex-direction:column;gap:7px;">' + doneHtml + warnHtml + '</div>';

    latestAuditData = null;
    await refreshWorkspaceMetaAndConfig(activeGuild);
  } catch (e) {
    resBox.innerHTML = '<div style="color:#f87171;font-weight:700;">❌ Network error applying preset setup.</div>';
  } finally {
    btn.disabled = false;
  }
}

function filterAuditFindings(filterType, btn) {
  document.querySelectorAll(".audit-filter-btn").forEach(function(b) { b.classList.remove("active"); });
  if (btn) btn.classList.add("active");
  renderAuditFindingsList(filterType);
}

function generateCustomSecurityPreset() {
  const purpose = document.getElementById("pq-purpose").value;
  const size = document.getElementById("pq-size").value;
  const giveaways = document.getElementById("pq-giveaways").value === "yes";
  const media = document.getElementById("pq-media").value === "yes";
  const middlemen = document.getElementById("pq-middlemen").value === "yes";
  buildSecurityPresetPlan({ purpose, size, giveaways, media, middlemen, sourceName: "Custom Guided Build" });
}

function loadFixedPreset(tpl) {
  const map = {
    trading: { purpose: "trading", size: "medium", giveaways: true, media: false, middlemen: true, sourceName: "Trading Fortress Preset" },
    fivem: { purpose: "fivem", size: "medium", giveaways: false, media: true, middlemen: false, sourceName: "FiveM RP Shield Preset" },
    roblox: { purpose: "roblox", size: "large", giveaways: true, media: false, middlemen: true, sourceName: "Roblox Beam Guard Preset" },
    community: { purpose: "community", size: "medium", giveaways: true, media: true, middlemen: false, sourceName: "General Community Safe Preset" }
  };
  buildSecurityPresetPlan(map[tpl] || map.community);
}

async function loadMySupportTickets() {
  const box = document.getElementById("mytickets-support");
  if (!box) return;
  box.innerHTML = '<div style="color:var(--muted); font-size:0.88rem;">⏳ Loading...</div>';
  try {
    const res = await fetch(API_BASE + "/api/my-support-tickets", { headers: { Authorization: "Bearer " + currentToken } });
    if (!res.ok) throw new Error("load");
    const rows = (await res.json()).tickets || [];
    if (!rows.length) {
      box.innerHTML = '<div class="panel-card" style="color:var(--muted); font-size:0.88rem; margin:0;">You haven\'t opened any support tickets in servers that use BaitBreaker.</div>';
      return;
    }
    const labels = { open: ["Open", "st-approved", "Waiting for a staff member"], in_review: ["In review", "st-queued", "A staff member is handling it"], closed: ["Closed", "st-dismissed", ""] };
    box.innerHTML = rows.map(function(t) {
      const l = labels[t.status] || labels.closed;
      const link = t.status !== "closed" && t.channel_id ? ' <a href="https://discord.com/channels/' + esc(t.guild_id) + '/' + esc(t.channel_id) + '" target="_blank" rel="noopener" style="font-size:0.8rem;">Open in Discord ↗</a>' : '';
      return '<div class="tk-recent-row"><div style="min-width:0;"><strong>#' + String(t.ticket_no).padStart(4, "0") + '</strong> · ' + esc(t.category_name) +
        ' <span style="color:var(--muted);">· ' + esc(t.guild_name || "Server") + ' · ' + esc(fmtDate(t.created_at)) + (l[2] ? ' · ' + l[2] : '') + '</span>' + link + '</div>' +
        '<span class="st-badge ' + l[1] + '">' + l[0] + '</span></div>';
    }).join("");
  } catch (e) {
    box.innerHTML = '<div style="color:#f87171; font-size:0.88rem;">❌ Could not load your support tickets.</div>';
  }
}

async function loadMyTickets() {
  loadMySupportTickets();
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

async function loadProtectedEvidenceImages(containerEl, endpointPrefix, items) {
  for (const item of items) {
    if (!item.has_file) continue;
    const imgEl = containerEl.querySelector('[data-ev-img="' + item.id + '"]');
    if (!imgEl) continue;
    try {
      const res = await fetch(API_BASE + endpointPrefix + item.id, { headers: { Authorization: "Bearer " + currentToken } });
      if (res.ok) {
        const objUrl = URL.createObjectURL(await res.blob());
        activeBlobUrls.push(objUrl);
        imgEl.src = objUrl;
        imgEl.onclick = function() { openLightbox(objUrl); };
      } else {
        imgEl.alt = "Access denied";
      }
    } catch (e) {
      imgEl.alt = "Failed to load";
    }
  }
}

function onReplyFilesSelected(input) {
  replySelectedFiles = replySelectedFiles.concat(Array.from(input.files || [])).slice(0, 5);
  input.value = "";
  renderReplyChips();
}

function onReportFilesSelected(input) {
  reportSelectedFiles = reportSelectedFiles.concat(Array.from(input.files || [])).slice(0, 5);
  input.value = "";
  renderReportChips();
}

function openLightbox(url) {
  document.getElementById("lightbox-img").src = url;
  document.getElementById("img-lightbox").classList.add("open");
}

function removeReplyFile(idx) {
  replySelectedFiles.splice(idx, 1);
  renderReplyChips();
}

function removeReportFile(idx) {
  reportSelectedFiles.splice(idx, 1);
  renderReportChips();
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

function renderAuditReport(data) {
  const score = Number(data.score ?? 0);
  const gauge = document.querySelector(".audit-score-gauge");
  const numEl = document.getElementById("audit-score-num");
  const titleEl = document.getElementById("audit-rating-title");
  const descEl = document.getElementById("audit-rating-desc");

  numEl.innerHTML = score + '<span class="gauge-out">/100</span>';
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

function renderEvidenceCards(items) {
  if (!items || !items.length) return '<div style="color:var(--muted); font-size:0.84rem;">No evidence attached yet.</div>';
  return items.map(function(e) {
    if (e.evidence_type === "image") return '<div class="ev-item"><img class="ev-thumb" data-ev-img="' + e.id + '" alt="Loading..." /><div style="color:var(--muted);">' + esc(e.filename || "screenshot.png") + '</div></div>';
    if (e.evidence_type === "link") { const href = safeUrl(e.url); return '<div class="ev-item"><div style="font-weight:700;color:#93c5fd;margin-bottom:3px;">🔗 Link</div>' + (href ? '<a href="' + esc(href) + '" target="_blank" rel="noopener" style="color:#60a5fa;text-decoration:underline;">' + esc(e.url) + '</a>' : esc(e.url)) + '</div>'; }
    return '<div class="ev-item"><div style="font-weight:700;color:#fbbf24;margin-bottom:3px;">📝 ' + esc(e.evidence_type.toUpperCase()) + '</div><div style="white-space:pre-wrap;">' + esc(e.content) + '</div></div>';
  }).join("");
}

function renderPresetServerPreviewImage(opts) {
  const imgEl = document.getElementById("preset-preview-img");
  if (!imgEl || !opts) return;

  const chkEveryone = document.getElementById("pb-chk-everyone").checked;
  const chkRoles = document.getElementById("pb-chk-roles").checked;
  const chkChannels = document.getElementById("pb-chk-channels").checked;
  const chkAutomod = document.getElementById("pb-chk-automod").checked;
  const chkHoneypot = document.getElementById("pb-chk-honeypot").checked;
  const chkModules = document.getElementById("pb-chk-bbmodules").checked;

  const W = 980, H = 560;
  const dpr = 2;
  const canvas = document.createElement("canvas");
  canvas.width = W * dpr;
  canvas.height = H * dpr;
  const ctx = canvas.getContext("2d");
  ctx.scale(dpr, dpr);

  ctx.fillStyle = "#111319";
  ctx.fillRect(0, 0, W, H);

  ctx.fillStyle = "#1e1f22";
  ctx.fillRect(0, 0, 68, H);
  ctx.fillStyle = "#5865f2";
  _roundRect(ctx, 14, 16, 40, 40, 14);
  ctx.fill();
  const srvName = (document.getElementById("sb-name").textContent || "Server").trim();
  ctx.fillStyle = "#ffffff";
  ctx.font = "800 15px -apple-system, BlinkMacSystemFont, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(srvName.slice(0, 2).toUpperCase(), 34, 41);

  ctx.fillStyle = "#ef4444";
  _roundRect(ctx, 16, 70, 36, 36, 18);
  ctx.fill();
  ctx.fillStyle = "#ffffff";
  ctx.font = "700 16px sans-serif";
  ctx.fillText("🛡️", 34, 94);
  ctx.textAlign = "left";

  ctx.fillStyle = "#2b2d31";
  ctx.fillRect(68, 0, 275, H);

  ctx.fillStyle = "#232428";
  ctx.fillRect(68, 0, 275, 48);
  ctx.fillStyle = "#f2f3f5";
  ctx.font = "800 14px -apple-system, BlinkMacSystemFont, sans-serif";
  ctx.fillText(srvName.slice(0, 22), 82, 29);

  let cy = 70;
  function drawCat(title) {
    ctx.fillStyle = "#949ba4";
    ctx.font = "800 10px -apple-system, BlinkMacSystemFont, sans-serif";
    ctx.fillText("▾ " + title, 78, cy);
    cy += 18;
  }
  function drawChan(icon, name, badge, badgeBg, badgeColor) {
    ctx.fillStyle = "#35373c";
    _roundRect(ctx, 78, cy - 14, 255, 26, 6);
    ctx.fill();
    ctx.fillStyle = "#dbdee1";
    ctx.font = "600 12px -apple-system, BlinkMacSystemFont, sans-serif";
    ctx.fillText(icon + " " + name, 86, cy + 3);
    if (badge) {
      ctx.font = "700 9px sans-serif";
      const bw = ctx.measureText(badge).width + 10;
      ctx.fillStyle = badgeBg;
      _roundRect(ctx, 327 - bw, cy - 10, bw, 17, 4);
      ctx.fill();
      ctx.fillStyle = badgeColor;
      ctx.fillText(badge, 332 - bw, cy + 2);
    }
    cy += 31;
  }

  if (chkChannels) {
    drawCat("🛡️ BAITBREAKER SECURITY");
    drawChan("🔒", "bb-staff-review", "STAFF ONLY", "rgba(239,68,68,0.22)", "#fca5a5");
    drawChan("🔒", "bb-role-verification", "ROLE GUARD", "rgba(88,101,242,0.25)", "#a5b4fc");
    if (chkRoles) {
      drawChan("🛡️", "quarantine-review", "ISOLATED", "rgba(245,158,11,0.22)", "#fbbf24");
    }
    cy += 8;
  }

  drawCat("💬 COMMUNITY & VERIFICATION");
  if (chkChannels) {
    drawChan("👋", "welcome-joins", "JOIN EMBED", "rgba(16,185,129,0.2)", "#34d399");
    drawChan("🛡️", "verify-here", "VERIFY BTN", "rgba(16,185,129,0.25)", "#34d399");
  }
  if (opts.giveaways && chkChannels) {
    drawChan("🎉", "giveaways", "READ-ONLY", "rgba(59,130,246,0.22)", "#93c5fd");
  }
  if (chkHoneypot) {
    drawChan("🪤", "free-nitro", "0 CAUGHT", "rgba(239,68,68,0.26)", "#fca5a5");
  }

  ctx.fillStyle = "#313338";
  ctx.fillRect(343, 0, W - 343, H);

  ctx.fillStyle = "#2b2d31";
  ctx.fillRect(343, 0, W - 343, 48);
  ctx.fillStyle = "#f2f3f5";
  ctx.font = "800 14px -apple-system, BlinkMacSystemFont, sans-serif";
  ctx.fillText("🛡️ BaitBreaker Security Architecture Preview", 360, 29);

  const vLvl = (opts.size === "large" || opts.size === "massive" || opts.purpose === "trading") ? "MEDIUM VERIFICATION" : "LOW VERIFICATION";
  ctx.fillStyle = "rgba(16,185,129,0.2)";
  _roundRect(ctx, W - 175, 13, 155, 22, 6);
  ctx.fill();
  ctx.fillStyle = "#34d399";
  ctx.font = "800 10px sans-serif";
  ctx.fillText("● " + vLvl, W - 166, 28);

  ctx.fillStyle = "#232428";
  _roundRect(ctx, 360, 64, 600, 268, 12);
  ctx.fill();
  ctx.strokeStyle = "#3f4147";
  ctx.lineWidth = 1;
  ctx.stroke();

  ctx.fillStyle = "#949ba4";
  ctx.font = "800 11px sans-serif";
  ctx.fillText("STAFF & MEMBER ROLE HIERARCHY", 378, 86);

  let ry = 98;
  function drawRoleRow(dotColor, roleName, permSummary, tagText, tagBg, tagCol) {
    ctx.fillStyle = "#2b2d31";
    _roundRect(ctx, 378, ry, 564, 31, 7);
    ctx.fill();
    ctx.fillStyle = dotColor;
    ctx.beginPath(); ctx.arc(393, ry + 15.5, 5.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#f2f3f5";
    ctx.font = "700 12px sans-serif";
    ctx.fillText(roleName, 406, ry + 19.5);
    ctx.fillStyle = "#949ba4";
    ctx.font = "500 11px sans-serif";
    ctx.fillText(permSummary, 550, ry + 19.5);
    ctx.fillStyle = tagBg;
    _roundRect(ctx, 842, ry + 6, 92, 19, 5);
    ctx.fill();
    ctx.fillStyle = tagCol;
    ctx.font = "800 9px sans-serif";
    ctx.fillText(tagText, 850, ry + 18.5);
    ry += 36;
  }

  drawRoleRow("#fbbf24", "👑 Server Owner", "Full Authority (Exempt from Role Guard)", "OWNER", "rgba(245,158,11,0.2)", "#fbbf24");

  if (chkRoles) {
    drawRoleRow("#ef4444", "@Server Admin", "Administrator Staff Rank", "ADMIN", "rgba(239,68,68,0.2)", "#fca5a5");
    drawRoleRow("#5865f2", "@Threat Moderator", "Kick / Ban / Audit + Reviewer Alerts", "MOD / REV", "rgba(88,101,242,0.22)", "#a5b4fc");
    if (opts.middlemen || opts.purpose === "trading") {
      drawRoleRow("#f59e0b", "@Trusted Middleman", "Zero Admin / Zero Manage Perms", "ISOLATED", "rgba(245,158,11,0.2)", "#fbbf24");
    }
    drawRoleRow("#10b981", "@Verified Member", opts.media ? "Safe Chat + Media Access" : "Text Chat Only (No Files)", "VERIFIED", "rgba(16,185,129,0.2)", "#34d399");
    drawRoleRow("#dc2626", "@Quarantined", "Denied View/Send in Public Channels", "LOCKED OUT", "rgba(239,68,68,0.2)", "#fca5a5");
  }

  if (chkEveryone) {
    drawRoleRow("#94a3b8", "@everyone", "Admin, Manage, Webhooks, @everyone STRIPPED", "HARDENED", "rgba(88,101,242,0.24)", "#a5b4fc");
  } else {
    drawRoleRow("#64748b", "@everyone", "Existing permissions kept unchanged", "UNCHANGED", "rgba(100,116,139,0.2)", "#94a3b8");
  }

  ctx.fillStyle = "#232428";
  _roundRect(ctx, 360, 346, 600, 198, 12);
  ctx.fill();
  ctx.strokeStyle = "#3f4147";
  ctx.stroke();

  ctx.fillStyle = "#949ba4";
  ctx.font = "800 11px sans-serif";
  ctx.fillText("AUTOMOD, VERIFY BUTTON & HONEYPOT TRAP", 378, 370);

  const shields = [
    { on: chkAutomod, title: "🤖 Discord AutoMod Rule", sub: "Blocks .exe, .scr, .bat & scam phrases" },
    { on: chkModules, title: "🔐 Role & Impersonator Guard", sub: "Blocks rogue Admin grants & staff clones" },
    { on: chkChannels, title: "🛡️ Verify Gate + #welcome-joins", sub: "Verify Identity button & Join Embeds" },
    { on: chkHoneypot, title: "🪤 Honeypot #free-nitro", sub: "Posts trap notice + live catch counter" }
  ];

  shields.forEach(function(sh, idx) {
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    const sx = 378 + col * 286;
    const sy = 386 + row * 72;
    ctx.fillStyle = "#2b2d31";
    _roundRect(ctx, sx, sy, 274, 60, 9);
    ctx.fill();
    ctx.strokeStyle = sh.on ? "rgba(16,185,129,0.45)" : "rgba(148,163,184,0.2)";
    ctx.stroke();

    ctx.fillStyle = sh.on ? "#34d399" : "#949ba4";
    ctx.font = "800 12px sans-serif";
    ctx.fillText((sh.on ? "● " : "○ ") + sh.title, sx + 12, sy + 23);
    ctx.fillStyle = "#b5bac1";
    ctx.font = "500 11px sans-serif";
    ctx.fillText(sh.sub, sx + 12, sy + 43);
  });

  imgEl.src = canvas.toDataURL("image/png");
}

function renderReplyChips() {
  const el = document.getElementById("tm-reply-chips");
  if (!el) return;
  el.innerHTML = replySelectedFiles.map(function(f, idx) {
    return '<div class="file-chip"><span>🖼️ ' + esc(f.name) + '</span><button type="button" style="background:none;border:none;color:#f87171;cursor:pointer;font-weight:800;" onclick="removeReplyFile(' + idx + ')">✕</button></div>';
  }).join("");
}

function renderReportChips() {
  document.getElementById("rep-file-chips").innerHTML = reportSelectedFiles.map(function(f, idx) {
    return '<div class="file-chip"><span>🖼️ ' + esc(f.name) + ' (' + Math.round(f.size / 1024) + ' KB)</span><button type="button" style="background:none;border:none;color:#f87171;cursor:pointer;font-weight:800;" onclick="removeReportFile(' + idx + ')">✕</button></div>';
  }).join("");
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

function switchPresetMode(mode) {
  document.getElementById("pm-btn-wizard").classList.toggle("active", mode === "wizard");
  document.getElementById("pm-btn-templates").classList.toggle("active", mode === "templates");
  document.getElementById("pm-btn-share").classList.toggle("active", mode === "share");
  document.getElementById("preset-wizard-box").style.display = mode === "wizard" ? "block" : "none";
  document.getElementById("preset-templates-box").style.display = mode === "templates" ? "block" : "none";
  document.getElementById("preset-share-box").style.display = mode === "share" ? "block" : "none";
  document.getElementById("preset-disclaimer").style.display = mode === "share" ? "none" : "block";
  if (mode === "share") {
    document.getElementById("preset-output-box").style.display = "none";
    loadMyPresets();
  }
}

function toggleCustomCategory(val) {
  document.getElementById("rep-custom-cat-wrap").style.display = val === "__custom__" ? "block" : "none";
}

loadPublicStats();
loadPublicRadar();
loadLatestUpdate();
initAuth();

/* ---------- Custom Ticket System ---------- */
let tkState = { settings: {}, categories: [], recent: [], open_count: 0 };
let tkRoles = [];
let tkEditingId = null;
let ticketsDirty = false;

const TICKET_TEMPLATES = {
  report: { name: "Report a user", emoji: "🚨", description: "Report someone breaking the rules", message: "Hi {user}, thanks for reporting.\n\nPlease tell us:\n• Who you're reporting (their username and ID)\n• What happened\n• Screenshots or message links as proof\n\nOur moderation team will look into it as soon as possible." },
  appeal: { name: "Ban appeal", emoji: "⚖️", description: "Appeal a ban, mute or warning", message: "Hi {user}, you've opened a ban appeal.\n\nPlease tell us:\n• What you were punished for\n• When it happened\n• Why you think it should be lifted\n\nBe honest and respectful. A staff member will review your appeal." },
  partner: { name: "Partnership enquiry", emoji: "🤝", description: "Ask about partnering with {server}", message: "Hi {user}, thanks for your interest in partnering with {server}!\n\nPlease share:\n• Your server name and invite link\n• Your member count\n• What kind of partnership you have in mind\n\nOur management team will get back to you." },
  support: { name: "General support", emoji: "💬", description: "Questions or help with anything else", message: "Hi {user}, thanks for reaching out!\n\nTell us what you need help with and a staff member will be with you shortly." }
};

function markTicketsDirty() {
  ticketsDirty = true;
  markSettingsDirty();
  refreshTicketStatus();
}

function tkHeaders(json) {
  const h = { Authorization: "Bearer " + currentToken };
  if (json) h["Content-Type"] = "application/json";
  return h;
}

async function loadTicketSystem(gid, meta) {
  tkRoles = meta.roles || [];
  fillSelect("tk-parent", meta.categories || [], "📂 ", "", "No category (top of the list)");
  fillSelect("tk-log", meta.channels || [], "#", "", "Don't post transcripts");
  fillSelect("tk-panel-chan", meta.channels || [], "#", "", "Select a channel...");
  closeTicketEditor();
  const panelStatus = document.getElementById("tk-panel-status");
  if (panelStatus) panelStatus.textContent = "";
  ticketsDirty = false;
  try {
    const res = await fetch(API_BASE + "/api/support-tickets/" + gid, { headers: tkHeaders() });
    if (!res.ok) throw new Error("load");
    const data = await res.json();
    if (activeGuild !== gid) return;
    tkState = data;
  } catch (e) {
    tkState = { settings: {}, categories: [], recent: [], open_count: 0 };
    document.getElementById("tk-cat-list").innerHTML = '<div class="tk-empty">⚠️ Could not load ticket settings. Refresh the page to try again.</div>';
    refreshTicketStatus();
    return;
  }
  const s = tkState.settings || {};
  document.getElementById("tk-enabled").checked = Boolean(s.enabled);
  document.getElementById("tk-parent").value = s.parent_category_id || "";
  document.getElementById("tk-log").value = s.log_chan_id || "";
  document.getElementById("tk-panel-chan").value = s.panel_chan_id || "";
  document.getElementById("tk-max").value = String(s.max_open_per_user || 1);
  if (!document.getElementById("tk-max").value) document.getElementById("tk-max").value = "1";
  document.getElementById("tk-panel-title").value = s.panel_title || "";
  document.getElementById("tk-panel-desc").value = s.panel_description || "";
  document.getElementById("tk-panel-btn").value = s.panel_button_label || "";
  document.getElementById("tk-panel-color").value = s.panel_color || "#5865f2";
  document.getElementById("tk-reminder").value = String(s.reminder_hours === undefined ? 24 : s.reminder_hours);
  if (!document.getElementById("tk-reminder").value) document.getElementById("tk-reminder").value = "24";
  document.getElementById("tk-feedback").checked = s.feedback_enabled !== false;
  if (!document.getElementById("tk-panel-color").value) document.getElementById("tk-panel-color").value = "#5865f2";
  renderTicketCategories();
  renderTicketRecent();
  updateTicketPanelPreview();
  refreshTicketStatus();
}

function readTicketSettings() {
  return {
    enabled: document.getElementById("tk-enabled").checked,
    parent_category_id: document.getElementById("tk-parent").value,
    log_chan_id: document.getElementById("tk-log").value,
    panel_chan_id: document.getElementById("tk-panel-chan").value,
    panel_title: document.getElementById("tk-panel-title").value.trim(),
    panel_description: document.getElementById("tk-panel-desc").value.trim(),
    panel_button_label: document.getElementById("tk-panel-btn").value.trim(),
    panel_color: document.getElementById("tk-panel-color").value,
    max_open_per_user: parseInt(document.getElementById("tk-max").value, 10) || 1,
    reminder_hours: parseInt(document.getElementById("tk-reminder").value, 10) || 0,
    feedback_enabled: document.getElementById("tk-feedback").checked
  };
}

async function saveTicketSettings() {
  if (!activeGuild || !ticketsDirty) return true;
  try {
    const res = await fetch(API_BASE + "/api/support-tickets/" + activeGuild + "/settings", {
      method: "POST", headers: tkHeaders(true), body: JSON.stringify(readTicketSettings())
    });
    if (res.ok) {
      ticketsDirty = false;
      tkState.settings = Object.assign({}, tkState.settings, readTicketSettings());
      return true;
    }
  } catch (e) { /* fall through */ }
  return false;
}

function refreshTicketStatus() {
  const on = document.getElementById("tk-enabled").checked;
  const live = (tkState.categories || []).filter(function(c) { return c.enabled; }).length;
  const dot = document.getElementById("dot-tickets");
  if (dot) dot.className = on && live ? "dot-on" : "dot-off";
  const pill = document.getElementById("tk-status-pill");
  if (!pill) return;
  if (on && live) {
    pill.className = "st-badge st-approved";
    pill.textContent = "● Open · " + live + " type" + (live === 1 ? "" : "s");
  } else if (on) {
    pill.className = "st-badge st-queued";
    pill.textContent = "Add a category";
  } else {
    pill.className = "st-badge st-dismissed";
    pill.textContent = "Disabled";
  }
}

function tkRoleName(id) {
  const r = tkRoles.find(function(x) { return String(x.id) === String(id); });
  return r ? r.name : "deleted role";
}

function renderTicketCategories() {
  const list = document.getElementById("tk-cat-list");
  const cats = tkState.categories || [];
  document.getElementById("tk-cat-count").textContent = cats.length + " / 25";
  if (!cats.length) {
    list.innerHTML = '<div class="tk-empty">No ticket categories yet. Click <strong>+ Add category</strong> and start from one of the examples, or write your own.</div>';
  } else {
    list.innerHTML = cats.map(function(c, i) {
      const roles = (c.staff_role_ids || []).map(function(id) { return '<span class="tk-role-pill">@' + esc(tkRoleName(id)) + '</span>'; }).join("") ||
        '<span class="tk-role-pill is-none">No staff role pinged</span>';
      return '<div class="tk-cat' + (c.enabled ? '' : ' is-off') + '">' +
        '<div class="tk-cat-emoji">' + esc(c.emoji && c.emoji.indexOf("<") !== 0 ? c.emoji : "🎟️") + '</div>' +
        '<div class="tk-cat-main"><div class="tk-cat-name">' + esc(c.name) + (c.enabled ? '' : ' <span style="color:var(--muted); font-size:0.75rem; font-weight:700;">· HIDDEN</span>') + '</div>' +
        '<div class="tk-cat-sub">' + esc(c.description || c.opening_message.split("\n")[0]) + '</div>' +
        '<div class="tk-role-pills">' + roles + (c.ask_evidence ? '<span class="tk-role-pill is-evidence">📸 Asks for evidence</span>' : '') + '</div></div>' +
        '<div class="tk-cat-actions">' +
          '<button class="tk-icon-btn" title="Move up" onclick="moveTicketCategory(' + i + ', -1)"' + (i === 0 ? ' disabled' : '') + '>↑</button>' +
          '<button class="tk-icon-btn" title="Move down" onclick="moveTicketCategory(' + i + ', 1)"' + (i === cats.length - 1 ? ' disabled' : '') + '>↓</button>' +
          '<button class="tk-icon-btn" onclick="openTicketEditor(' + c.id + ')">✏️ Edit</button>' +
          '<button class="tk-icon-btn danger" title="Delete" onclick="deleteTicketCategory(' + c.id + ')">🗑️</button>' +
          '<label class="switch" title="Show in drop-down"><input type="checkbox"' + (c.enabled ? ' checked' : '') + ' onchange="toggleTicketCategory(' + c.id + ', this)" /><span class="slider"></span></label>' +
        '</div></div>';
    }).join("");
  }
  updateTicketPanelPreview();
  refreshTicketStatus();
}

function renderTicketRecent() {
  const el = document.getElementById("tk-recent");
  const recent = tkState.recent || [];
  const bits = [];
  if (tkState.open_count) bits.push(tkState.open_count + " open now");
  if (tkState.rating_count) bits.push("⭐ " + tkState.rating_avg + " average from " + tkState.rating_count + " rating" + (tkState.rating_count === 1 ? "" : "s"));
  document.getElementById("tk-open-count").textContent = bits.length ? "· " + bits.join(" · ") : "";
  if (!recent.length) {
    el.innerHTML = '<div style="color:var(--muted);">No tickets yet. They will show here once members start opening them.</div>';
    return;
  }
  el.innerHTML = recent.map(function(t) {
    const open = t.status === "open";
    const badge = !open ? '<span class="st-badge st-dismissed">Closed</span>' : (t.claimed ? '<span class="st-badge st-queued">In review</span>' : '<span class="st-badge st-approved">Open</span>');
    const stars = t.rating ? ' <span title="Member rating" style="color:#fde047;">' + "★".repeat(t.rating) + '<span style="color:#475569;">' + "★".repeat(5 - t.rating) + '</span></span>' : '';
    return '<div class="tk-recent-row"><div style="min-width:0;"><strong>#' + String(t.ticket_no).padStart(4, "0") + '</strong> · ' + esc(t.category_name) +
      ' <span style="color:var(--muted);">by ' + esc(t.opener_name || t.opener_id) + ' · ' + esc(fmtDate(t.created_at)) + '</span>' + stars + '</div>' + badge + '</div>';
  }).join("");
}

function openTicketEditor(catId) {
  const cat = catId ? (tkState.categories || []).find(function(c) { return c.id === catId; }) : null;
  if (!cat && (tkState.categories || []).length >= 25) {
    alert("Discord drop-downs hold at most 25 options. Delete a category first.");
    return;
  }
  tkEditingId = cat ? cat.id : null;
  document.getElementById("tk-ed-heading").textContent = cat ? "Edit " + cat.name : "New ticket category";
  document.getElementById("tk-templates").style.display = cat ? "none" : "flex";
  document.getElementById("tk-ed-name").value = cat ? cat.name : "";
  document.getElementById("tk-ed-emoji").value = cat ? cat.emoji : "";
  document.getElementById("tk-ed-desc").value = cat ? cat.description : "";
  document.getElementById("tk-ed-msg").value = cat ? cat.opening_message : "";
  document.getElementById("tk-ed-enabled").checked = cat ? cat.enabled : true;
  document.getElementById("tk-ed-evidence").checked = cat ? Boolean(cat.ask_evidence) : false;
  document.getElementById("tk-ed-status").textContent = "";
  const roleBox = document.getElementById("tk-ed-roles");
  const selected = cat ? (cat.staff_role_ids || []).map(String) : [];
  roleBox.innerHTML = tkRoles.length ? tkRoles.map(function(r) {
    return '<label><input type="checkbox" value="' + esc(r.id) + '"' + (selected.indexOf(String(r.id)) !== -1 ? ' checked' : '') + ' /> @' + esc(r.name) + '</label>';
  }).join("") : '<span class="nl-empty">No roles found.</span>';
  const ed = document.getElementById("tk-editor");
  ed.style.display = "block";
  ed.scrollIntoView({ behavior: "smooth", block: "center" });
  document.getElementById("tk-ed-name").focus({ preventScroll: true });
}

function closeTicketEditor() {
  tkEditingId = null;
  const ed = document.getElementById("tk-editor");
  if (ed) ed.style.display = "none";
}

function applyTicketTemplate(key) {
  const t = TICKET_TEMPLATES[key];
  if (!t) return;
  document.getElementById("tk-ed-name").value = t.name;
  document.getElementById("tk-ed-emoji").value = t.emoji;
  document.getElementById("tk-ed-desc").value = t.description.replace("{server}", document.getElementById("sb-name").textContent || "us").slice(0, 100);
  document.getElementById("tk-ed-msg").value = t.message;
  document.getElementById("tk-ed-evidence").checked = key === "report";
}

async function saveTicketCategory() {
  if (!activeGuild) return;
  const statusEl = document.getElementById("tk-ed-status");
  const btn = document.getElementById("tk-ed-save");
  const body = {
    name: document.getElementById("tk-ed-name").value.trim(),
    emoji: document.getElementById("tk-ed-emoji").value.trim(),
    description: document.getElementById("tk-ed-desc").value.trim(),
    opening_message: document.getElementById("tk-ed-msg").value.trim(),
    staff_role_ids: Array.prototype.map.call(document.querySelectorAll("#tk-ed-roles input:checked"), function(i) { return i.value; }),
    enabled: document.getElementById("tk-ed-enabled").checked,
    ask_evidence: document.getElementById("tk-ed-evidence").checked
  };
  if (!body.name) { statusEl.style.color = "#fbbf24"; statusEl.textContent = "Give the category a name."; return; }
  if (!body.opening_message) { statusEl.style.color = "#fbbf24"; statusEl.textContent = "Write an opening message."; return; }
  btn.disabled = true;
  statusEl.style.color = "#94a3b8";
  statusEl.textContent = "⏳ Saving...";
  try {
    const url = API_BASE + "/api/support-tickets/" + activeGuild + "/categories" + (tkEditingId ? "/" + tkEditingId : "");
    const res = await fetch(url, { method: tkEditingId ? "PUT" : "POST", headers: tkHeaders(true), body: JSON.stringify(body) });
    const data = await res.json().catch(function() { return {}; });
    if (!res.ok) {
      statusEl.style.color = "#f87171";
      statusEl.textContent = "❌ " + (data.detail || "Could not save the category.");
      return;
    }
    if (tkEditingId) {
      tkState.categories = tkState.categories.map(function(c) { return c.id === tkEditingId ? data.category : c; });
    } else {
      tkState.categories.push(data.category);
    }
    closeTicketEditor();
    renderTicketCategories();
  } catch (e) {
    statusEl.style.color = "#f87171";
    statusEl.textContent = "❌ Could not reach API.";
  } finally {
    btn.disabled = false;
  }
}

async function toggleTicketCategory(catId, input) {
  const enabled = input.checked;
  try {
    const res = await fetch(API_BASE + "/api/support-tickets/" + activeGuild + "/categories/" + catId + "/toggle", {
      method: "POST", headers: tkHeaders(true), body: JSON.stringify({ enabled: enabled })
    });
    if (!res.ok) throw new Error("toggle");
    tkState.categories.forEach(function(c) { if (c.id === catId) c.enabled = enabled; });
  } catch (e) {
    alert("Could not update that category. Please try again.");
  }
  renderTicketCategories();
}

async function deleteTicketCategory(catId) {
  const cat = tkState.categories.find(function(c) { return c.id === catId; });
  if (!cat || !confirm('Delete the "' + cat.name + '" ticket category? Tickets already open stay open.')) return;
  try {
    const res = await fetch(API_BASE + "/api/support-tickets/" + activeGuild + "/categories/" + catId, { method: "DELETE", headers: tkHeaders() });
    if (!res.ok && res.status !== 404) throw new Error("delete");
    tkState.categories = tkState.categories.filter(function(c) { return c.id !== catId; });
    if (tkEditingId === catId) closeTicketEditor();
    renderTicketCategories();
  } catch (e) {
    alert("Could not delete that category. Please try again.");
  }
}

async function moveTicketCategory(index, dir) {
  const cats = tkState.categories;
  const j = index + dir;
  if (j < 0 || j >= cats.length) return;
  const tmp = cats[index]; cats[index] = cats[j]; cats[j] = tmp;
  renderTicketCategories();
  try {
    await fetch(API_BASE + "/api/support-tickets/" + activeGuild + "/categories/reorder", {
      method: "POST", headers: tkHeaders(true), body: JSON.stringify({ ids: cats.map(function(c) { return c.id; }) })
    });
  } catch (e) { /* order is cosmetic; next load shows the saved order */ }
}

function updateTicketPanelPreview() {
  const title = document.getElementById("tk-panel-title");
  if (!title) return;
  const defaults = { title: "🎟️ Need help? Open a ticket", desc: "Click the button below and pick the option that fits. A private channel will open where only you and the right staff team can see it.", btn: "Open a Ticket" };
  title.placeholder = defaults.title;
  document.getElementById("tk-panel-desc").placeholder = defaults.desc;
  document.getElementById("tk-panel-btn").placeholder = defaults.btn;
  document.getElementById("tkp-title").textContent = title.value.trim() || defaults.title;
  document.getElementById("tkp-desc").textContent = document.getElementById("tk-panel-desc").value.trim() || defaults.desc;
  document.getElementById("tkp-btn").textContent = document.getElementById("tk-panel-btn").value.trim() || defaults.btn;
  document.getElementById("tkp-card").style.borderLeftColor = document.getElementById("tk-panel-color").value;
  const live = (tkState.categories || []).filter(function(c) { return c.enabled; });
  document.getElementById("tkp-dropdown").innerHTML = '<div class="tk-dd-head"><span>Choose what you need help with…</span><span>▾</span></div>' +
    (live.length ? live.slice(0, 6).map(function(c) {
      return '<div class="tk-dd-opt"><span>' + esc(c.emoji && c.emoji.indexOf("<") !== 0 ? c.emoji : "🎟️") + '</span><div>' + esc(c.name) + (c.description ? '<small>' + esc(c.description) + '</small>' : '') + '</div></div>';
    }).join("") + (live.length > 6 ? '<div class="tk-dd-opt" style="color:#949ba4;">+' + (live.length - 6) + ' more</div>' : '')
    : '<div class="tk-dd-opt" style="color:#949ba4;">Enabled categories appear here</div>');
}

async function sendTicketPanel() {
  if (!activeGuild) return;
  const statusEl = document.getElementById("tk-panel-status");
  const btn = document.getElementById("tk-send-panel");
  const body = readTicketSettings();
  if (!body.panel_chan_id) { statusEl.style.color = "#fbbf24"; statusEl.textContent = "Pick a channel for the panel."; return; }
  if (!(tkState.categories || []).some(function(c) { return c.enabled; })) { statusEl.style.color = "#fbbf24"; statusEl.textContent = "Add at least one category first."; return; }
  btn.disabled = true;
  statusEl.style.color = "#94a3b8";
  statusEl.textContent = "⏳ Sending the ticket panel to Discord...";
  try {
    const res = await fetch(API_BASE + "/api/support-tickets/" + activeGuild + "/panel", { method: "POST", headers: tkHeaders(true), body: JSON.stringify(body) });
    const data = await res.json().catch(function() { return {}; });
    if (!res.ok) {
      statusEl.style.color = "#f87171";
      statusEl.textContent = "❌ " + (data.detail || "Could not send the panel.");
      return;
    }
    document.getElementById("tk-enabled").checked = true;
    ticketsDirty = false;
    tkState.settings = Object.assign({}, tkState.settings, body, { enabled: true });
    statusEl.style.color = "#34d399";
    statusEl.textContent = "✅ Ticket panel sent and ticket system switched on.";
    refreshTicketStatus();
  } catch (e) {
    statusEl.style.color = "#f87171";
    statusEl.textContent = "❌ Could not reach API.";
  } finally {
    btn.disabled = false;
  }
}

/* ---------- Shared confirm dialog ---------- */
let bbConfirmResolve = null;

function bbConfirm(title, bodyHtml, okLabel) {
  document.getElementById("bb-confirm-title").textContent = title;
  document.getElementById("bb-confirm-body").innerHTML = bodyHtml;
  document.getElementById("bb-confirm-ok").textContent = okLabel || "Confirm";
  document.getElementById("bb-confirm").classList.add("open");
  return new Promise(function(resolve) { bbConfirmResolve = resolve; });
}

function closeBBConfirm(ok) {
  document.getElementById("bb-confirm").classList.remove("open");
  if (bbConfirmResolve) bbConfirmResolve(Boolean(ok));
  bbConfirmResolve = null;
}

function timeAgo(iso) {
  if (!iso) return "";
  const secs = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 1000));
  if (secs < 60) return "just now";
  const mins = Math.round(secs / 60);
  if (mins < 60) return mins + (mins === 1 ? " min ago" : " mins ago");
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return hrs + (hrs === 1 ? " hour ago" : " hours ago");
  const days = Math.round(hrs / 24);
  return days + (days === 1 ? " day ago" : " days ago");
}

function hasUnsavedChanges() {
  const bar = document.querySelector(".dash-save-bar");
  return Boolean(bar && bar.classList.contains("is-dirty"));
}

/* ---------- Custom Alert Words ---------- */
let awState = { enabled: false, alert_chan_id: "", ignore_staff: true, words: [], hits: [], flags: [] };
let awDirty = false;
let awLastError = "";
const AW_MATCH_LABELS = { word: "Whole word", phrase: "Anywhere in message", pattern: "Pattern (* wildcard)" };
const AW_ACTION_LABELS = { alert: "Alert only", flag: "Flag user", delete: "Delete message" };
const AW_ACTION_RANK = { alert: 0, flag: 1, delete: 2 };

let awSaveTimer = null;

// Alert Words save on their own, straight away, so a change can't be lost by
// leaving the page (or a phone reloading the tab) before Save All Changes.
function markAlertWordsDirty() {
  awDirty = true;
  refreshAlertWordsStatus();
  setAlertWordsSaveState("pending");
  if (awSaveTimer) clearTimeout(awSaveTimer);
  const gid = activeGuild;
  awSaveTimer = setTimeout(function() { if (activeGuild === gid) autoSaveAlertWords(); }, 700);
}

function setAlertWordsSaveState(state, detail) {
  const el = document.getElementById("aw-save-state");
  if (!el) return;
  if (state === "pending") { el.style.color = "#94a3b8"; el.textContent = "⏳ Saving..."; }
  else if (state === "saved") { el.style.color = "#34d399"; el.textContent = "✅ Saved"; }
  else if (state === "error") { el.style.color = "#f87171"; el.textContent = "❌ " + (detail || "Couldn't save. Check your connection and try again."); }
  else el.textContent = "";
}

async function autoSaveAlertWords() {
  awSaveTimer = null;
  const gid = activeGuild;
  const ok = await saveAlertWordSettings();
  if (activeGuild !== gid) return;
  if (ok) {
    setAlertWordsSaveState("saved");
    if (typeof loadRollbackHistory === "function") loadRollbackHistory();
  } else {
    setAlertWordsSaveState("error", awLastError);
  }
}

async function loadAlertWords(gid, meta) {
  fillSelect("aw-alert-chan", meta.channels || [], "#", "", "Use BaitBreaker Log / Staff Review Channel");
  awDirty = false;
  if (awSaveTimer) { clearTimeout(awSaveTimer); awSaveTimer = null; }
  setAlertWordsSaveState("");
  document.getElementById("aw-add-status").textContent = "";
  document.getElementById("aw-test-input").value = "";
  document.getElementById("aw-test-result").textContent = "";
  try {
    const res = await fetch(API_BASE + "/api/alert-words/" + gid, { headers: tkHeaders() });
    if (!res.ok) throw new Error("load");
    const data = await res.json();
    if (activeGuild !== gid) return;
    awState = data;
  } catch (e) {
    awState = { enabled: false, alert_chan_id: "", ignore_staff: true, words: [], hits: [], flags: [] };
    document.getElementById("aw-list").innerHTML = '<div class="tk-empty">⚠️ Could not load your alert words. Refresh the page to try again.</div>';
    refreshAlertWordsStatus();
    return;
  }
  document.getElementById("aw-enabled").checked = Boolean(awState.enabled);
  document.getElementById("aw-ignore-staff").checked = awState.ignore_staff !== false;
  document.getElementById("aw-alert-chan").value = awState.alert_chan_id || "";
  renderAlertWords();
  renderAlertWordFeed();
  refreshAlertWordsStatus();
}

function refreshAlertWordsStatus() {
  const on = document.getElementById("aw-enabled").checked;
  const live = (awState.words || []).filter(function(w) { return w.enabled !== false; }).length;
  const pill = document.getElementById("aw-status-pill");
  if (pill) {
    pill.className = on && live ? "st-badge st-approved" : "st-badge st-dismissed";
    pill.textContent = on ? (live ? "● Watching " + live + " word" + (live === 1 ? "" : "s") : "On · no words yet") : "Disabled";
  }
  const dot = document.getElementById("dot-alertwords");
  if (dot) dot.className = on && live ? "dot-on" : "dot-off";
}

function addAlertWords() {
  const input = document.getElementById("aw-new-pattern");
  const statusEl = document.getElementById("aw-add-status");
  const match = document.getElementById("aw-new-match").value;
  const action = document.getElementById("aw-new-action").value;
  const parts = input.value.split(",").map(function(p) { return p.trim().replace(/\s+/g, " "); }).filter(Boolean);
  if (!parts.length) { statusEl.style.color = "#fbbf24"; statusEl.textContent = "Type a word or phrase first."; return; }
  let added = 0, skipped = [];
  parts.forEach(function(p) {
    p = p.slice(0, 100);
    if (match === "pattern" && (p.split("*").length - 1) > 3) { skipped.push(p + " (more than 3 *)"); return; }
    if (match === "pattern" && !p.replace(/\*/g, "").trim()) { skipped.push(p + " (needs letters)"); return; }
    const dup = awState.words.some(function(w) { return w.pattern.toLowerCase() === p.toLowerCase() && w.match === match; });
    if (dup) { skipped.push(p + " (already added)"); return; }
    if (awState.words.length >= 200) { skipped.push(p + " (200 word limit)"); return; }
    awState.words.unshift({ pattern: p, match: match, action: action, enabled: true });
    added++;
  });
  input.value = "";
  statusEl.style.color = skipped.length ? "#fbbf24" : "#34d399";
  statusEl.textContent = (added ? "Added " + added + ". " : "") + (skipped.length ? "Skipped: " + skipped.join(", ") + "." : "");
  if (added) markAlertWordsDirty();
  renderAlertWords();
  testAlertWords();
}

function awOptions(map, current) {
  return Object.keys(map).map(function(k) {
    return '<option value="' + k + '"' + (k === current ? " selected" : "") + ">" + esc(map[k]) + "</option>";
  }).join("");
}

function renderAlertWords() {
  const listEl = document.getElementById("aw-list");
  const q = (document.getElementById("aw-filter").value || "").toLowerCase();
  const words = awState.words || [];
  document.getElementById("aw-count").textContent = words.length ? "(" + words.length + ")" : "";
  if (!words.length) {
    listEl.innerHTML = '<div class="tk-empty">No words yet. Add the words, phrases or patterns your community wants watched.</div>';
    return;
  }
  const rows = words.map(function(w, i) { return { w: w, i: i }; }).filter(function(x) { return !q || x.w.pattern.toLowerCase().includes(q); });
  if (!rows.length) { listEl.innerHTML = '<div class="tk-empty">No words match your search.</div>'; return; }
  listEl.innerHTML = rows.map(function(x) {
    const w = x.w, i = x.i;
    return '<div class="aw-row' + (w.enabled === false ? " is-off" : "") + ' aw-act-' + esc(w.action) + '">' +
      '<div class="aw-word" title="' + esc(w.pattern) + '">' + esc(w.pattern) + '</div>' +
      '<select class="mod-select aw-mini" onchange="updateAlertWord(' + i + ', \'match\', this.value)">' + awOptions(AW_MATCH_LABELS, w.match) + '</select>' +
      '<select class="mod-select aw-mini" onchange="updateAlertWord(' + i + ', \'action\', this.value)">' + awOptions(AW_ACTION_LABELS, w.action) + '</select>' +
      '<label class="switch" title="On / off"><input type="checkbox"' + (w.enabled === false ? "" : " checked") + ' onchange="updateAlertWord(' + i + ', \'enabled\', this.checked)" /><span class="slider"></span></label>' +
      '<button class="btn btn-ghost btn-sm" title="Remove" onclick="removeAlertWord(' + i + ')">🗑️</button>' +
    '</div>';
  }).join("");
}

function updateAlertWord(i, key, val) {
  if (!awState.words[i]) return;
  awState.words[i][key] = val;
  markAlertWordsDirty();
  renderAlertWords();
  testAlertWords();
}

function removeAlertWord(i) {
  awState.words.splice(i, 1);
  markAlertWordsDirty();
  renderAlertWords();
  testAlertWords();
}

function awRegex(pattern, match) {
  const text = String(pattern || "").toLowerCase().trim().split(/\s+/).filter(Boolean);
  if (!text.length) return null;
  const escRe = function(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); };
  const nb = "(?<![\\p{L}\\p{N}_])", na = "(?![\\p{L}\\p{N}_])";
  let body;
  if (match === "pattern") {
    body = text.map(function(tok) { return tok.split("*").map(escRe).join("\\S*"); }).join("\\s+");
    return new RegExp(nb + body + na, "u");
  }
  body = text.map(escRe).join("\\s+");
  return new RegExp(match === "phrase" ? body : nb + body + na, "u");
}

function testAlertWords() {
  const input = document.getElementById("aw-test-input");
  const out = document.getElementById("aw-test-result");
  const text = (input.value || "").replace(/[\u200b\u200c\u200d\u2060\ufeff]/g, "").toLowerCase().slice(0, 2000);
  if (!text.trim()) { out.textContent = ""; return; }
  const hits = (awState.words || []).filter(function(w) {
    if (w.enabled === false) return false;
    try { const rx = awRegex(w.pattern, w.match); return rx && rx.test(text); } catch (e) { return false; }
  });
  if (!hits.length) { out.style.color = "#34d399"; out.textContent = "✅ No alert words in this message."; return; }
  const action = hits.reduce(function(a, h) { return AW_ACTION_RANK[h.action] > AW_ACTION_RANK[a] ? h.action : a; }, "alert");
  out.style.color = "#fbbf24";
  out.innerHTML = "⚠️ Triggers " + hits.map(function(h) { return '<code class="code-pill">' + esc(h.pattern) + "</code>"; }).join(" ") +
    " → <strong>" + esc(AW_ACTION_LABELS[action]) + "</strong>" + (document.getElementById("aw-enabled").checked ? "" : " (once the module is switched on)");
}

function renderAlertWordFeed() {
  const hitsEl = document.getElementById("aw-hits");
  const flagsEl = document.getElementById("aw-flags");
  const hits = awState.hits || [];
  const flags = awState.flags || [];
  hitsEl.innerHTML = hits.length ? hits.map(function(h) {
    return '<div class="aw-feed-item">' +
      '<div style="display:flex; justify-content:space-between; gap:8px; flex-wrap:wrap;"><strong>' + esc(h.user_name || h.user_id) + '</strong><span style="color:var(--muted); font-size:0.75rem;">' + esc(timeAgo(h.created_at)) + '</span></div>' +
      '<div style="font-size:0.8rem; margin:3px 0;">Triggered by ' + (h.words || []).map(function(w) { return '<code class="code-pill">' + esc(w) + '</code>'; }).join(" ") + (h.channel_name ? ' in #' + esc(h.channel_name) : '') + '</div>' +
      '<div style="font-size:0.76rem; color:' + (h.action === "delete" ? "#f87171" : "#fbbf24") + ';">' + esc(AW_ACTION_LABELS[h.action] || h.action) + (h.action === "delete" && !h.deleted ? " (couldn't delete)" : "") + '</div>' +
      (h.excerpt ? '<div class="aw-excerpt">' + esc(h.excerpt) + '</div>' : '') +
    '</div>';
  }).join("") : '<div class="tk-empty">No alerts yet.</div>';
  flagsEl.innerHTML = flags.length ? flags.map(function(f) {
    return '<div class="aw-feed-item" style="display:flex; justify-content:space-between; align-items:center; gap:8px;">' +
      '<div style="min-width:0;"><strong>' + esc(f.user_name || f.user_id) + '</strong> <span class="st-badge st-queued">' + f.count + ' flag' + (f.count === 1 ? '' : 's') + '</span>' +
      '<div style="font-size:0.76rem; color:var(--muted); margin-top:3px;">Last: <code class="code-pill">' + esc(f.last_word) + '</code> · ' + esc(timeAgo(f.last_at)) + ' · ID ' + esc(f.user_id) + '</div></div>' +
      '<button class="btn btn-ghost btn-sm" onclick="clearAlertWordFlag(\'' + esc(f.user_id) + '\')">Clear</button>' +
    '</div>';
  }).join("") : '<div class="tk-empty">No flagged members.</div>';
}

async function clearAlertWordFlag(userId) {
  if (!activeGuild) return;
  try {
    const res = await fetch(API_BASE + "/api/alert-words/" + activeGuild + "/flags/" + encodeURIComponent(userId), { method: "DELETE", headers: tkHeaders() });
    if (res.ok) {
      awState.flags = (awState.flags || []).filter(function(f) { return f.user_id !== userId; });
      renderAlertWordFeed();
    }
  } catch (e) { /* ignore */ }
}

function readAlertWordSettings() {
  return {
    enabled: document.getElementById("aw-enabled").checked,
    ignore_staff: document.getElementById("aw-ignore-staff").checked,
    alert_chan_id: document.getElementById("aw-alert-chan").value,
    words: awState.words || []
  };
}

async function saveAlertWordSettings() {
  if (!activeGuild || !awDirty) return true;
  try {
    const res = await fetch(API_BASE + "/api/alert-words/" + activeGuild, {
      method: "POST", headers: tkHeaders(true), body: JSON.stringify(readAlertWordSettings())
    });
    const data = await res.json().catch(function() { return {}; });
    if (res.ok) {
      awDirty = false;
      awState = Object.assign({}, awState, readAlertWordSettings(), { words: data.words || awState.words });
      renderAlertWords();
      refreshAlertWordsStatus();
      return true;
    }
    awLastError = data.detail || "";
  } catch (e) { awLastError = ""; }
  return false;
}

/* ---------- One-Click Rollback ---------- */
let rbSnapshots = [];

async function loadRollbackHistory(gid) {
  gid = gid || activeGuild;
  if (!gid) return;
  try {
    const res = await fetch(API_BASE + "/api/snapshots/" + gid, { headers: tkHeaders() });
    if (!res.ok) throw new Error("load");
    const data = await res.json();
    if (activeGuild !== gid) return;
    rbSnapshots = data.snapshots || [];
  } catch (e) {
    rbSnapshots = [];
    document.getElementById("rb-last").textContent = "Couldn't load settings history.";
    document.getElementById("rb-last-changes").textContent = "";
    document.getElementById("rb-undo-btn").disabled = true;
    return;
  }
  renderRollback();
}

function snapshotWho(s) {
  return s.actor_id === "system" ? "BaitBreaker" : (s.actor_name || s.actor_id || "Unknown");
}

function renderRollback() {
  const lastEl = document.getElementById("rb-last");
  const chEl = document.getElementById("rb-last-changes");
  const undoBtn = document.getElementById("rb-undo-btn");
  const latest = rbSnapshots[0];
  if (!latest || latest.reason === "Starting point") {
    lastEl.textContent = "No changes yet";
    chEl.textContent = "BaitBreaker saves a restore point every time settings change, so you can undo any change in one click.";
    undoBtn.disabled = true;
  } else {
    lastEl.textContent = "Last changed " + timeAgo(latest.created_at) + " — by " + snapshotWho(latest);
    const ch = latest.changes || [];
    chEl.textContent = (latest.reason && latest.reason !== "Saved settings" ? latest.reason + (ch.length ? ": " : "") : "") +
      (ch.length ? ch.slice(0, 4).join(", ") + (ch.length > 4 ? " and " + (ch.length - 4) + " more" : "") : "");
    undoBtn.disabled = rbSnapshots.length < 2;
  }
  const hist = document.getElementById("rb-history");
  if (hist.style.display !== "none") renderRollbackHistory();
}

function toggleRollbackHistory() {
  const hist = document.getElementById("rb-history");
  const show = hist.style.display === "none";
  hist.style.display = show ? "block" : "none";
  document.getElementById("rb-history-btn").textContent = show ? "✕ Hide History" : "🕒 Settings History";
  if (show) renderRollbackHistory();
}

function renderRollbackHistory() {
  const hist = document.getElementById("rb-history");
  if (!rbSnapshots.length) { hist.innerHTML = '<div class="tk-empty">No save points yet.</div>'; return; }
  hist.innerHTML = '<div style="font-size:0.8rem; color:var(--muted); margin-bottom:10px;">Each save point is a full copy of this server\'s BaitBreaker settings right after that change. Restoring one puts everything back exactly as it was then. The last ' + rbSnapshots.length + ' save point' + (rbSnapshots.length === 1 ? ' is' : 's are') + ' kept.</div>' +
    rbSnapshots.map(function(s, idx) {
      const ch = s.changes || [];
      const title = s.reason === "Starting point" ? "Starting point (before any dashboard change)" : (s.reason === "Saved settings" ? "Settings saved" : s.reason);
      return '<div class="rb-item' + (idx === 0 ? ' is-current' : '') + '">' +
        '<div style="min-width:0;">' +
          '<div style="display:flex; gap:8px; align-items:center; flex-wrap:wrap;"><strong>' + esc(title) + '</strong>' + (idx === 0 ? '<span class="st-badge st-approved">Current</span>' : '') + '</div>' +
          '<div style="font-size:0.78rem; color:var(--muted); margin-top:2px;">' + esc(fmtDate(s.created_at)) + ' · ' + esc(timeAgo(s.created_at)) + ' · by ' + esc(snapshotWho(s)) + '</div>' +
          (ch.length ? '<div style="font-size:0.78rem; margin-top:4px;">' + ch.slice(0, 6).map(esc).join(" · ") + (ch.length > 6 ? " · +" + (ch.length - 6) + " more" : "") + '</div>' : '') +
        '</div>' +
        (idx === 0 ? '' : '<button class="btn btn-ghost btn-sm" onclick="rollbackTo(' + s.id + ')">⏪ Restore</button>') +
      '</div>';
    }).join("");
}

function rollbackLastChange() {
  if (rbSnapshots.length < 2) return;
  rollbackTo(rbSnapshots[1].id, rbSnapshots[0]);
}

async function rollbackTo(snapshotId, undoing) {
  if (!activeGuild) return;
  const snap = rbSnapshots.find(function(s) { return s.id === snapshotId; });
  if (!snap) return;
  const when = fmtDate(snap.created_at);
  let body = undoing
    ? "This undoes the last change (" + esc(timeAgo(undoing.created_at)) + " by <strong>" + esc(snapshotWho(undoing)) + "</strong>) and restores every BaitBreaker setting to exactly how it was at <strong>" + esc(when) + "</strong>."
    : "This restores every BaitBreaker setting (modules, channels, roles, ticket categories and alert words) to exactly how it was at <strong>" + esc(when) + "</strong>.";
  body += "<br><br>Your current settings are kept as a save point too, so you can switch back afterwards.";
  if (hasUnsavedChanges()) body += '<br><br><span style="color:#fbbf24;">⚠️ You have unsaved changes on the dashboard. They will be discarded.</span>';
  const ok = await bbConfirm("⏪ Roll back settings?", body, "Roll Back");
  if (!ok) return;
  const btn = document.getElementById("rb-undo-btn");
  btn.disabled = true;
  document.getElementById("rb-last").textContent = "⏳ Rolling back...";
  try {
    const res = await fetch(API_BASE + "/api/snapshots/" + activeGuild + "/rollback", {
      method: "POST", headers: tkHeaders(true), body: JSON.stringify({ snapshot_id: snapshotId })
    });
    const data = await res.json().catch(function() { return {}; });
    if (!res.ok) {
      document.getElementById("rb-last").textContent = "❌ " + (data.detail || "Rollback failed.");
      btn.disabled = false;
      return;
    }
    const gid = activeGuild;
    await refreshWorkspaceMetaAndConfig(gid);
    setSettingsSynced("✅ Settings rolled back to " + when);
  } catch (e) {
    document.getElementById("rb-last").textContent = "❌ Could not reach API.";
    btn.disabled = false;
  }
}

/* ---------- Setup Preset Share & Import ---------- */
let psPreview = null;

function resetPresetShareUi() {
  psPreview = null;
  ["ps-save-status", "ps-import-status"].forEach(function(id) { const el = document.getElementById(id); if (el) el.textContent = ""; });
  const box = document.getElementById("ps-new-code"); if (box) { box.style.display = "none"; box.innerHTML = ""; }
  const pv = document.getElementById("ps-preview"); if (pv) { pv.style.display = "none"; pv.innerHTML = ""; }
  const code = document.getElementById("ps-code"); if (code) code.value = "";
  const name = document.getElementById("ps-name"); if (name) name.value = "";
}

function presetSummaryChips(sum) {
  const chips = [];
  chips.push("🛡️ " + (sum.modules_on || []).length + " modules on");
  chips.push("⚠️ " + sum.alert_words + " alert word" + (sum.alert_words === 1 ? "" : "s"));
  chips.push("🎟️ " + sum.ticket_categories + " ticket categor" + (sum.ticket_categories === 1 ? "y" : "ies"));
  chips.push("📢 " + sum.channels_set + " channel" + (sum.channels_set === 1 ? "" : "s"));
  chips.push("🧑‍⚖️ " + sum.roles_set + " role" + (sum.roles_set === 1 ? "" : "s"));
  return chips.map(function(c) { return '<span class="ps-chip">' + esc(c) + "</span>"; }).join("");
}

function copyShareCode(code, btn) {
  const done = function() { if (btn) { const t = btn.textContent; btn.textContent = "✅ Copied"; setTimeout(function() { btn.textContent = t; }, 1500); } };
  if (navigator.clipboard) navigator.clipboard.writeText(code).then(done).catch(function() {});
  else done();
}

async function loadMyPresets(gid) {
  gid = gid || activeGuild;
  const el = document.getElementById("ps-mine");
  if (!gid || !el) return;
  try {
    const res = await fetch(API_BASE + "/api/presets/mine/" + gid, { headers: tkHeaders() });
    if (!res.ok) throw new Error("load");
    const data = await res.json();
    if (activeGuild !== gid) return;
    const list = data.presets || [];
    el.innerHTML = list.length ? list.map(function(p) {
      return '<div class="aw-feed-item">' +
        '<div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap;">' +
          '<div style="min-width:0;"><code class="code-pill" style="font-size:0.9rem;">' + esc(p.code) + '</code> <strong>' + esc(p.name) + '</strong>' +
          '<div style="font-size:0.76rem; color:var(--muted); margin-top:3px;">Saved ' + esc(timeAgo(p.created_at)) + ' by ' + esc(p.created_by_name) + ' · used ' + p.uses + ' time' + (p.uses === 1 ? '' : 's') + '</div></div>' +
          '<div style="display:flex; gap:6px;"><button class="btn btn-ghost btn-sm" onclick="copyShareCode(\'' + esc(p.code) + '\', this)">📋 Copy</button><button class="btn btn-ghost btn-sm" title="Delete this code" onclick="deletePresetShare(\'' + esc(p.code) + '\')">🗑️</button></div>' +
        '</div></div>';
    }).join("") : '<div class="tk-empty">No share codes yet.</div>';
  } catch (e) {
    el.innerHTML = '<div class="tk-empty">Couldn\'t load your share codes.</div>';
  }
}

async function savePresetShare() {
  if (!activeGuild) return;
  const statusEl = document.getElementById("ps-save-status");
  const box = document.getElementById("ps-new-code");
  if (hasUnsavedChanges()) {
    statusEl.style.color = "#fbbf24";
    statusEl.textContent = "⚠️ Click Save All Changes first, so the preset includes your latest changes.";
    return;
  }
  const btn = document.getElementById("ps-save-btn");
  btn.disabled = true;
  statusEl.style.color = "#94a3b8";
  statusEl.textContent = "⏳ Saving preset...";
  try {
    const res = await fetch(API_BASE + "/api/presets/share/" + activeGuild, {
      method: "POST", headers: tkHeaders(true), body: JSON.stringify({ name: document.getElementById("ps-name").value.trim() })
    });
    const data = await res.json().catch(function() { return {}; });
    if (!res.ok) { statusEl.style.color = "#f87171"; statusEl.textContent = "❌ " + (data.detail || "Could not save preset."); return; }
    const p = data.preset;
    statusEl.textContent = "";
    box.style.display = "block";
    box.innerHTML = '<div style="font-size:0.78rem; color:var(--muted); margin-bottom:4px;">Share code for <strong>' + esc(p.name) + '</strong></div>' +
      '<div style="display:flex; align-items:center; gap:10px; flex-wrap:wrap;"><span class="ps-code">' + esc(p.code) + '</span>' +
      '<button class="btn btn-primary btn-sm" onclick="copyShareCode(\'' + esc(p.code) + '\', this)">📋 Copy Code</button></div>' +
      '<div style="margin-top:8px;">' + presetSummaryChips(p.summary) + '</div>' +
      '<div style="font-size:0.78rem; color:var(--muted); margin-top:8px;">Give this code to another server owner. They paste it under Save &amp; Share → Import. Later changes here aren\'t included; save a new preset to share them.</div>';
    document.getElementById("ps-name").value = "";
    loadMyPresets();
  } catch (e) {
    statusEl.style.color = "#f87171";
    statusEl.textContent = "❌ Could not reach API.";
  } finally {
    btn.disabled = false;
  }
}

async function deletePresetShare(code) {
  const ok = await bbConfirm("Delete share code?", "<strong>" + esc(code) + "</strong> will stop working for anyone you gave it to. Servers that already imported it keep their settings.", "Delete Code");
  if (!ok || !activeGuild) return;
  try {
    await fetch(API_BASE + "/api/presets/mine/" + activeGuild + "/" + encodeURIComponent(code), { method: "DELETE", headers: tkHeaders() });
  } catch (e) { /* ignore */ }
  loadMyPresets();
}

const PS_PARTS = [
  { key: "modules", label: "🛡️ Protection modules on/off", hint: function(s) { return (s.modules_on || []).length + " on: " + ((s.modules_on || []).join(", ") || "none"); } },
  { key: "words", label: "⚠️ Custom Alert Words", hint: function(s) { return s.alert_words + " word" + (s.alert_words === 1 ? "" : "s") + (s.alert_words_enabled ? ", switched on" : ", switched off") + ". Replaces your current list."; } },
  { key: "tickets", label: "🎟️ Ticket system", hint: function(s) { return s.ticket_categories + " categor" + (s.ticket_categories === 1 ? "y" : "ies") + " and panel text. Replaces your current categories."; } },
  { key: "channels", label: "📢 Alert & log channels", hint: function(s) { return s.channels_set + " channel" + (s.channels_set === 1 ? "" : "s") + ", matched to yours by name. Untick to keep your current channels."; } },
  { key: "roles", label: "🧑‍⚖️ Roles", hint: function(s) { return s.roles_set + " role" + (s.roles_set === 1 ? "" : "s") + " (quarantine, verified, reviewers, lock), matched to yours by name."; } }
];

async function previewPresetCode() {
  const code = document.getElementById("ps-code").value.trim();
  const pv = document.getElementById("ps-preview");
  const statusEl = document.getElementById("ps-import-status");
  statusEl.textContent = "";
  pv.style.display = "none";
  psPreview = null;
  if (!code) { statusEl.style.color = "#fbbf24"; statusEl.textContent = "Paste a share code first."; return; }
  statusEl.style.color = "#94a3b8";
  statusEl.textContent = "⏳ Looking up code...";
  try {
    const res = await fetch(API_BASE + "/api/presets/code/" + encodeURIComponent(code), { headers: tkHeaders() });
    const data = await res.json().catch(function() { return {}; });
    if (!res.ok) { statusEl.style.color = "#f87171"; statusEl.textContent = "❌ " + (data.detail || "Code not found."); return; }
    psPreview = data;
    statusEl.textContent = "";
    pv.style.display = "block";
    pv.innerHTML = '<div class="ps-preview-head"><div><div style="font-weight:800; font-size:1.02rem;">' + esc(data.name) + '</div>' +
        '<div style="font-size:0.78rem; color:var(--muted);">' + esc(data.code) + ' · from ' + esc(data.source_guild_name || "another server") + ' · by ' + esc(data.created_by_name) + ' · ' + esc(timeAgo(data.created_at)) + '</div></div></div>' +
      '<div style="font-weight:700; font-size:0.86rem; margin:12px 0 6px;">Choose what to copy</div>' +
      PS_PARTS.map(function(p) {
        return '<label class="ps-part"><input type="checkbox" class="ps-part-cb" value="' + p.key + '" checked /><div><strong>' + esc(p.label) + '</strong><div style="font-size:0.76rem; color:var(--muted);">' + esc(p.hint(data.summary)) + '</div></div></label>';
      }).join("") +
      '<label class="ps-part" style="margin-top:10px; border-style:dashed;"><input type="checkbox" id="ps-create-missing" checked /><div><strong>🧱 Create missing channels &amp; roles</strong><div style="font-size:0.76rem; color:var(--muted);">If this server has no channel or role with the same name, BaitBreaker creates it. New channels are hidden from @everyone; new roles have no permissions.</div></div></label>' +
      '<button id="ps-import-btn" class="btn btn-danger" style="margin-top:10px;" onclick="importPresetCode()">📥 Import Into This Server</button>' +
      '<div style="font-size:0.76rem; color:var(--muted); margin-top:6px;">A save point is made first, so you can undo the import from Overview &amp; Readiness.</div>';
  } catch (e) {
    statusEl.style.color = "#f87171";
    statusEl.textContent = "❌ Could not reach API.";
  }
}

async function importPresetCode() {
  if (!activeGuild || !psPreview) return;
  const statusEl = document.getElementById("ps-import-status");
  const parts = Array.prototype.map.call(document.querySelectorAll(".ps-part-cb:checked"), function(i) { return i.value; });
  if (!parts.length) { statusEl.style.color = "#fbbf24"; statusEl.textContent = "Tick at least one thing to copy."; return; }
  const labels = PS_PARTS.filter(function(p) { return parts.indexOf(p.key) !== -1; }).map(function(p) { return p.label; });
  const keep = PS_PARTS.filter(function(p) { return parts.indexOf(p.key) === -1; }).map(function(p) { return p.label; });
  let body = "Import <strong>" + esc(psPreview.name) + "</strong> into this server?<br><br>Copies: " + labels.map(esc).join(", ") + "." +
    (keep.length ? "<br>Keeps your current: " + keep.map(esc).join(", ") + "." : "") +
    "<br><br>You can undo this with One-Click Rollback.";
  if (hasUnsavedChanges()) body += '<br><br><span style="color:#fbbf24;">⚠️ You have unsaved changes on the dashboard. They will be discarded.</span>';
  const ok = await bbConfirm("📥 Import preset?", body, "Import");
  if (!ok) return;
  const btn = document.getElementById("ps-import-btn");
  if (btn) btn.disabled = true;
  statusEl.style.color = "#94a3b8";
  statusEl.textContent = "⏳ Importing settings...";
  try {
    const res = await fetch(API_BASE + "/api/presets/import/" + activeGuild, {
      method: "POST", headers: tkHeaders(true), body: JSON.stringify({ code: psPreview.code, parts: parts, create_missing: Boolean(document.getElementById("ps-create-missing") && document.getElementById("ps-create-missing").checked) })
    });
    const data = await res.json().catch(function() { return {}; });
    if (!res.ok) { statusEl.style.color = "#f87171"; statusEl.textContent = "❌ " + (data.detail || "Import failed."); if (btn) btn.disabled = false; return; }
    const gid = activeGuild;
    await refreshWorkspaceMetaAndConfig(gid);
    document.getElementById("ps-preview").style.display = "none";
    const unmatched = data.unmatched || [];
    const changes = data.changes || [];
    const created = data.created || [];
    const failed = data.create_failed || [];
    const list = function(items) { return '<ul class="ps-unmatched">' + items.map(function(u) { return "<li>" + esc(u) + "</li>"; }).join("") + "</ul>"; };
    statusEl.style.color = "#34d399";
    statusEl.innerHTML = "✅ Imported <strong>" + esc(data.name) + "</strong>." +
      (changes.length
        ? '<div style="color:#e2e8f0; margin-top:6px;">What changed on this server:</div>' + list(changes)
        : '<div style="color:#fbbf24; margin-top:6px;">Nothing changed: this server already had the same settings for the parts you picked.</div>') +
      (created.length ? '<div style="color:#e2e8f0; margin-top:6px;">Created in Discord:</div>' + list(created) : '') +
      (failed.length ? '<div style="color:#f87171; margin-top:6px;">Couldn\'t create these (BaitBreaker needs Manage Channels and Manage Roles):</div>' + list(failed) : '') +
      (unmatched.length ? '<div style="color:#fbbf24; margin-top:6px;">Left empty, set these on their pages:</div>' + list(unmatched) : '');
    setSettingsSynced("✅ Preset imported");
  } catch (e) {
    statusEl.style.color = "#f87171";
    statusEl.textContent = "❌ Could not reach API.";
    if (btn) btn.disabled = false;
  }
}
