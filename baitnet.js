let inboxTimer = null;
let profilesTimer = null;
let domainsTimer = null;
let profilesPage = 1;
let profilesTotal = 0;
let domainsPage = 1;
let domainsTotal = 0;
let selectedTicketIds = new Set();

let graphNodes = [];
let graphEdges = [];
let graphNodeMap = {};
let graphClusters = [];
let graphSelectedKey = null;
let graphHighlightSet = null;
let graphCam = { x: 0, y: 0, zoom: 1 };
let graphDragNode = null;
let graphPanning = false;
let graphLastPtr = { x: 0, y: 0 };
let graphMoved = false;
let graphSimRunning = false;
let graphBound = false;

const NODE_COLORS = {
  profile: "#ef4444",
  account: "#3b82f6",
  domain: "#f59e0b",
  guild: "#a855f7",
  avatar: "#ec4899",
  tactic: "#64748b"
};

function renderReviewerTicketControls(t) {
  const right = document.getElementById("tm-right-col");
  const teamOpts = '<option value="">Unassigned</option>' + reviewerTeam.map(function(m) {
    return '<option value="' + esc(m.id) + '" data-name="' + esc(m.name) + '"' + (String(t.assigned_reviewer_id) === String(m.id) ? ' selected' : '') + '>' + esc(m.name) + (m.is_owner ? ' 👑' : '') + '</option>';
  }).join("");

  let dupesHtml = "";
  if (t.duplicates && ((t.duplicates.matching_tickets && t.duplicates.matching_tickets.length) || (t.duplicates.matching_profiles && t.duplicates.matching_profiles.length))) {
    const mt = t.duplicates.matching_tickets || [];
    const mp = t.duplicates.matching_profiles || [];
    dupesHtml = '<div style="background:rgba(245,158,11,0.1);border:1px solid rgba(245,158,11,0.4);border-radius:12px;padding:13px;margin-bottom:12px;"><div style="font-weight:800;color:#fbbf24;font-size:0.86rem;margin-bottom:6px;">⚠️ Duplicate Detection Alert</div>' +
      mp.map(function(p) { return '<div style="font-size:0.82rem;margin-bottom:5px;">Existing Profile <strong>#' + p.profile_id + '</strong> (' + esc(p.display_name) + ') <button type="button" class="btn btn-ghost btn-sm" style="padding:2px 8px;min-height:24px;font-size:0.74rem;" onclick="openScammerProfile(' + p.profile_id + ')">View</button></div>'; }).join("") +
      mt.map(function(dt) { return '<div style="display:flex;justify-content:space-between;align-items:center;gap:6px;font-size:0.8rem;margin-top:5px;"><span>' + esc(dt.ticket_number) + ' (' + esc(dt.status) + ')</span><button type="button" class="btn btn-warn btn-sm" style="padding:2px 8px;min-height:24px;font-size:0.74rem;" onclick="mergeDuplicateTicket(\'' + esc(dt.ticket_number) + '\')">Merge</button></div>'; }).join("") +
    '</div>';
  }
  const existingAttachId = (t.duplicates && t.duplicates.matching_profiles && t.duplicates.matching_profiles.length) ? t.duplicates.matching_profiles[0].profile_id : "";

  right.innerHTML = dupesHtml +
    '<div style="background:#080b11;border:1px solid var(--border);border-radius:12px;padding:14px;margin-bottom:12px;"><div style="font-size:0.78rem;font-weight:800;color:var(--muted);text-transform:uppercase;margin-bottom:8px;">👤 Reviewer Assignment</div><div style="display:flex;gap:8px;flex-wrap:wrap;"><select id="tm-assign-sel" class="mod-select" style="flex:1;">' + teamOpts + '</select><button type="button" class="btn btn-primary btn-sm" onclick="assignTicketFromDetail()">Assign</button></div></div>' +
    '<div style="background:#080b11;border:1px solid var(--border);border-radius:12px;padding:14px;margin-bottom:12px;"><div style="font-size:0.78rem;font-weight:800;color:var(--muted);text-transform:uppercase;margin-bottom:8px;">📌 Status Update</div><select id="tm-status-sel" class="mod-select" style="width:100%;margin-bottom:8px;"><option value="seen"' + (t.status === 'seen' ? ' selected' : '') + '>🔵 Seen / Investigating</option><option value="awaiting_evidence"' + (t.status === 'awaiting_evidence' ? ' selected' : '') + '>🟠 Awaiting Evidence</option><option value="dismissed"' + (t.status === 'dismissed' ? ' selected' : '') + '>⚫ Dismiss Report</option></select><input type="text" id="tm-status-note" class="mod-input" style="width:100%;margin-bottom:8px;" placeholder="Optional note sent to reporter..." /><div style="display:flex;justify-content:space-between;align-items:center;gap:8px;"><label style="display:inline-flex;align-items:center;gap:5px;font-size:0.8rem;color:var(--muted);"><input type="checkbox" id="tm-status-dm" checked /> DM Reporter</label><button type="button" class="btn btn-ghost btn-sm" onclick="updateTicketStatusFromDetail()">Update</button></div></div>' +
    '<div style="background:rgba(16,185,129,0.06);border:1px solid rgba(16,185,129,0.35);border-radius:12px;padding:14px;margin-bottom:12px;"><div style="font-size:0.78rem;font-weight:800;color:#34d399;text-transform:uppercase;margin-bottom:8px;">✅ Approve &amp; Blacklist</div>' +
      (t.linked_profile_id ? '<div style="margin-bottom:8px;"><button type="button" class="btn btn-success btn-sm" style="width:100%;" onclick="openScammerProfile(' + t.linked_profile_id + ')">Open Profile #' + t.linked_profile_id + ' →</button></div>' : '') +
      '<div style="display:flex;gap:8px;margin-bottom:8px;"><div style="flex:1;"><label class="field-lbl" style="font-size:0.7rem;">Score (1-100)</label><input type="number" id="tm-app-score" class="mod-input" style="width:100%;min-width:0;" value="' + (t.auto_risk_score >= 50 ? t.auto_risk_score : 95) + '" min="1" max="100" /></div><div style="flex:1;"><label class="field-lbl" style="font-size:0.7rem;">Attach Profile ID</label><input type="number" id="tm-app-profile" class="mod-input" style="width:100%;min-width:0;" value="' + esc(existingAttachId) + '" placeholder="New" /></div></div>' +
      '<input type="text" id="tm-app-reason" class="mod-input" style="width:100%;margin-bottom:8px;" value="' + esc(t.category) + '" placeholder="Final blacklist reason..." />' +
      '<div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;"><div style="display:flex;gap:10px;font-size:0.78rem;color:var(--muted);"><label style="display:inline-flex;align-items:center;gap:4px;"><input type="checkbox" id="tm-app-low" /> Low BL</label><label style="display:inline-flex;align-items:center;gap:4px;"><input type="checkbox" id="tm-app-dm" checked /> DM</label></div><button type="button" class="btn btn-success btn-sm" onclick="approveTicketFromDetail()">🔨 Approve</button></div></div>' +
    '<div style="background:#080b11;border:1px solid var(--border);border-radius:12px;padding:12px;"><div style="font-size:0.76rem;font-weight:800;color:var(--muted);text-transform:uppercase;margin-bottom:6px;">📜 Audit Trail</div><div style="max-height:160px;overflow-y:auto;display:flex;flex-direction:column;gap:5px;font-size:0.76rem;">' +
      ((t.audit_history && t.audit_history.length) ? t.audit_history.map(function(a) { return '<div style="padding:5px 7px;background:#0d121d;border-radius:6px;"><strong>' + esc(a.action) + '</strong> by ' + esc(a.actor_name) + '</div>'; }).join("") : '<div style="color:var(--muted);">No audit entries yet.</div>') +
    '</div></div>';
}

async function assignTicketFromDetail() {
  const sel = document.getElementById("tm-assign-sel");
  const opt = sel.options[sel.selectedIndex];
  const res = await fetch(API_BASE + "/api/reviewer/tickets/" + encodeURIComponent(String(activeTicketRef).replace(/^#/, "")) + "/assign", {
    method: "PATCH", headers: { "Content-Type": "application/json", Authorization: "Bearer " + currentToken },
    body: JSON.stringify({ reviewer_id: sel.value, reviewer_name: opt ? (opt.dataset.name || "") : "" })
  });
  if (res.ok) await openTicketModal(activeTicketRef);
}

async function updateTicketStatusFromDetail() {
  const res = await fetch(API_BASE + "/api/reviewer/tickets/" + encodeURIComponent(String(activeTicketRef).replace(/^#/, "")) + "/status", {
    method: "PATCH", headers: { "Content-Type": "application/json", Authorization: "Bearer " + currentToken },
    body: JSON.stringify({ status: document.getElementById("tm-status-sel").value, note: document.getElementById("tm-status-note").value.trim(), notify_reporter: document.getElementById("tm-status-dm").checked })
  });
  if (res.ok) await openTicketModal(activeTicketRef);
}

async function mergeDuplicateTicket(dupTicketNumber) {
  if (!confirm("Merge " + dupTicketNumber + " into " + activeTicketData.ticket_number + "?")) return;
  const res = await fetch(API_BASE + "/api/reviewer/tickets/" + encodeURIComponent(String(activeTicketRef).replace(/^#/, "")) + "/merge", {
    method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + currentToken },
    body: JSON.stringify({ duplicate_ticket_ref: dupTicketNumber })
  });
  if (res.ok) { await openTicketModal(activeTicketRef); loadReviewerInbox(); }
}

async function approveTicketFromDetail() {
  const attachVal = document.getElementById("tm-app-profile").value.trim();
  const res = await fetch(API_BASE + "/api/reviewer/tickets/" + encodeURIComponent(String(activeTicketRef).replace(/^#/, "")) + "/approve", {
    method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + currentToken },
    body: JSON.stringify({ threat_score: parseInt(document.getElementById("tm-app-score").value, 10) || 95, reason: document.getElementById("tm-app-reason").value.trim(), low_blacklist: document.getElementById("tm-app-low").checked, attach_to_profile_id: attachVal ? parseInt(attachVal, 10) : null, notify_reporter: document.getElementById("tm-app-dm").checked })
  });
  if (res.ok) { await openTicketModal(activeTicketRef); loadReviewerInbox(); loadReviewerProfiles(); loadPublicStats(); loadPublicRadar(); }
  else { alert(((await res.json().catch(() => ({}))).detail) || "Failed to approve ticket."); }
}

function toggleSelectAllTickets(master) {
  selectedTicketIds.clear();
  document.querySelectorAll(".ticket-checkbox").forEach(function(cb) {
    cb.checked = master.checked;
    if (master.checked) selectedTicketIds.add(cb.dataset.ticketId);
  });
  updateSelectedTicketCount();
}

function onTicketCheckboxChange(cb) {
  if (cb.checked) selectedTicketIds.add(cb.dataset.ticketId);
  else { selectedTicketIds.delete(cb.dataset.ticketId); document.getElementById("inb-select-all").checked = false; }
  updateSelectedTicketCount();
}

function updateSelectedTicketCount() {
  const el = document.getElementById("inb-selected-count");
  if (el) el.textContent = selectedTicketIds.size > 0 ? (selectedTicketIds.size + " selected") : "";
}

async function bulkDeleteSelectedTickets() {
  if (selectedTicketIds.size === 0) return alert("Select at least one ticket first.");
  if (!confirm("Permanently DELETE " + selectedTicketIds.size + " selected ticket(s)?")) return;
  const res = await fetch(API_BASE + "/api/reviewer/tickets/bulk-delete", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: "Bearer " + currentToken },
    body: JSON.stringify({ ticket_numbers: Array.from(selectedTicketIds) })
  }).catch(() => null);
  if (res && res.ok) {
    const d = await res.json();
    selectedTicketIds.clear();
    document.getElementById("inb-select-all").checked = false;
    updateSelectedTicketCount();
    await loadReviewerInbox();
    alert("Deleted " + d.deleted_count + " ticket(s).");
  } else alert("Bulk delete failed.");
}

async function purgeTicketsByMode() {
  const mode = document.getElementById("inb-purge-mode").value;
  if (!mode) return alert("Choose a purge option from the Bulk Purge dropdown first.");
  if (!confirm("Permanently DELETE all matching '" + mode + "' tickets from the database?")) return;
  const res = await fetch(API_BASE + "/api/reviewer/tickets/bulk-delete", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: "Bearer " + currentToken },
    body: JSON.stringify({ purge_mode: mode })
  }).catch(() => null);
  if (res && res.ok) {
    const d = await res.json();
    document.getElementById("inb-purge-mode").value = "";
    selectedTicketIds.clear();
    updateSelectedTicketCount();
    await loadReviewerInbox();
    alert("Purged " + d.deleted_count + " ticket(s).");
  } else alert("Purge failed.");
}

function denyReviewerTab(opts) {
  document.getElementById("tab-reviewer").classList.remove("access-ok");
  renderAccessCard(document.getElementById("rev-access"), opts);
}

// The Threat Team workspace stays hidden until the API confirms the user is on the team.
async function openReviewerTab(sub) {
  document.querySelectorAll(".page-view").forEach(function(v) { v.classList.remove("active"); });
  document.querySelectorAll(".top-tab").forEach(function(t) { t.classList.toggle("active", t.dataset.tab === "reviewer"); });
  const tab = document.getElementById("tab-reviewer");
  tab.classList.add("active");

  if (!currentToken) {
    denyReviewerTab({ icon: "🔒", title: "Discord Login Required", text: "Sign in with Discord to open the Threat Team workspace.", actions: [ACCESS_LOGIN_ACTION] });
    return;
  }
  if (!currentIsRev) {
    denyReviewerTab({ denied: true, icon: "⛔", title: "Access Denied", text: "The Threat Team workspace is only for BaitBreaker Threat Reviewers and the owner.", actions: [{ label: "Go to my dashboard", primary: true, onClick: function() { switchTab("dashboard"); } }] });
    return;
  }
  if ((sub === "owner" || sub === "giveaways") && !currentIsOwner) sub = "analytics";

  if (!tab.classList.contains("access-ok")) {
    renderAccessCard(document.getElementById("rev-access"), { icon: "⏳", title: "Checking access…", text: "Confirming your Threat Team role." });
    const res = await fetch(API_BASE + "/api/reviewer/team", { headers: { Authorization: "Bearer " + currentToken } }).catch(() => null);
    if (!tab.classList.contains("active")) return;
    if (res && res.status === 401) {
      denyReviewerTab({ icon: "🔒", title: "Session expired", text: "Your Discord login has expired. Log in again to open the Threat Team workspace.", actions: [ACCESS_LOGIN_ACTION] });
      return;
    }
    if (res && res.status === 403) {
      currentIsRev = false;
      denyReviewerTab({ denied: true, icon: "⛔", title: "Access Denied", text: "Your account doesn't have the Threat Reviewer role any more.", actions: [{ label: "Go to my dashboard", primary: true, onClick: function() { switchTab("dashboard"); } }] });
      return;
    }
    if (!res || !res.ok) {
      denyReviewerTab({ icon: "⚠️", title: "Couldn't reach BaitBreaker", text: "The API didn't answer. Try again in a moment.", actions: [{ label: "Try again", primary: true, onClick: function() { openReviewerTab(sub); } }] });
      return;
    }
    tab.classList.add("access-ok");
  }

  loadReviewerTeam().then(function() { renderTeamRoster(twLastWorkload); });
  switchRevSub(sub || "analytics");
  if (sub && sub !== "analytics") loadReviewerAnalytics();
}

let twIsOwner = false;
let twLastWorkload = [];

const TW_ROLES = {
  owner: { badge: "👑 Owner", cls: "tw-role-owner", desc: "Full access, including Owner Controls for announcements and bulk clean-up." },
  reviewer: { badge: "🛡️ Threat Reviewer", cls: "tw-role-rev", desc: "You can review reports, manage the blacklist and the bot watchlist." }
};

function renderTeamWelcome(user, isOwner) {
  twIsOwner = Boolean(isOwner);
  const me = currentUserMe || {};
  const name = me.global_name || (user && (user.global_name || user.username)) || "reviewer";
  const role = twIsOwner ? TW_ROLES.owner : TW_ROLES.reviewer;
  document.getElementById("tw-name").textContent = name;
  const av = document.getElementById("tw-avatar");
  if (me.avatar_url) av.src = me.avatar_url;
  const badge = document.getElementById("tw-role-badge");
  badge.textContent = role.badge;
  badge.className = "tw-role " + role.cls;
  document.getElementById("tw-role-desc").textContent = role.desc;
  document.getElementById("tw-welcome").classList.toggle("is-owner", twIsOwner);
  document.getElementById("tw-nav-owner").style.display = twIsOwner ? "" : "none";
  refreshHandbookReminder();
  loadMyHandbookAck();
  loadHandbookTeamAcks();
}

function twMyId() { return currentUserMe ? String(currentUserMe.id) : ""; }

async function refreshTeamQueueCounts() {
  if (!currentToken) return;
  const res = await fetch(API_BASE + "/api/reviewer/tickets?assigned_to=unassigned", { headers: { Authorization: "Bearer " + currentToken } }).catch(() => null);
  if (!res || !res.ok) return;
  const rows = await res.json();
  const open = rows.filter(function(t) { return t.status === "queued" || t.status === "seen" || t.status === "awaiting_evidence"; }).length;
  document.getElementById("tw-unassigned").textContent = open;
  document.getElementById("tw-nav-queue").textContent = open > 0 ? String(open) : "";
}

function hbRosterBadge(id) {
  if (!twIsOwner || !hbTeamAcks) return "";
  const d = hbTeamAcks[String(id)];
  return d
    ? '<span class="hb-read-badge is-read" title="Confirmed the rules on ' + esc(new Date(d).toLocaleDateString()) + '">✅ Read rules</span>'
    : '<span class="hb-read-badge">⏳ Not read yet</span>';
}

function renderTeamRoster(workload) {
  twLastWorkload = workload || [];
  const box = document.getElementById("tw-team-roster");
  if (!box) return;
  const byId = {};
  (workload || []).forEach(function(w) { byId[String(w.reviewer_id)] = w; });
  if (!reviewerTeam.length) { box.innerHTML = '<div style="color:var(--muted); font-size:0.85rem;">No team members found.</div>'; return; }
  let countText = reviewerTeam.length + (reviewerTeam.length === 1 ? " member" : " members");
  if (twIsOwner && hbTeamAcks) {
    const readCount = reviewerTeam.filter(function(m) { return hbTeamAcks[String(m.id)]; }).length;
    countText += " · " + readCount + " of " + reviewerTeam.length + " have read the rules";
  }
  document.getElementById("tw-team-count").textContent = countText;
  box.innerHTML = reviewerTeam.map(function(m) {
    const w = byId[String(m.id)] || { open_assigned: 0, approved: 0, dismissed: 0, messages_sent: 0 };
    const role = m.is_owner ? TW_ROLES.owner : TW_ROLES.reviewer;
    const isMe = String(m.id) === twMyId();
    return '<div class="tw-member' + (isMe ? ' is-me' : '') + '"><img src="' + esc(m.avatar || "logo.png") + '" alt="" />' +
      '<div style="min-width:0;"><div class="tw-member-name">' + esc(m.name) + (isMe ? ' <span style="color:var(--muted); font-weight:650;">(you)</span>' : '') + '</div>' +
      '<div class="tw-member-meta"><span class="tw-role ' + role.cls + '">' + role.badge + '</span>' + hbRosterBadge(m.id) + '</div>' +
      '<div class="tw-member-stats"><span><strong>' + w.open_assigned + '</strong> open</span><span style="color:#34d399;"><strong>' + (w.approved || 0) + '</strong> approved</span><span><strong>' + (w.dismissed || 0) + '</strong> dismissed</span><span style="color:#a5b4fc;"><strong>' + (w.messages_sent || 0) + '</strong> msgs</span></div></div></div>';
  }).join("");
}

function openMyQueue() {
  const sel = document.getElementById("inb-assigned");
  const id = twMyId();
  if (sel && id) {
    if (!sel.querySelector('option[value="' + id + '"]')) sel.insertAdjacentHTML("beforeend", '<option value="' + esc(id) + '">Me</option>');
    sel.value = id;
  }
  switchRevSub("inbox");
}

function openUnassignedQueue() {
  const sel = document.getElementById("inb-assigned");
  if (sel) sel.value = "unassigned";
  switchRevSub("inbox");
}

function switchRevSub(sub) {
  if ((sub === "owner" || sub === "giveaways") && !twIsOwner) sub = "analytics";
  document.querySelectorAll(".rev-subtab").forEach(function(b) { b.classList.toggle("active", b.dataset.revsub === sub); });
  document.querySelectorAll(".rev-subsec").forEach(function(s) { s.style.display = s.id === "rev-sub-" + sub ? "block" : "none"; });
  if (sub === "analytics") loadReviewerAnalytics();
  if (sub === "inbox") loadReviewerInbox();
  if (sub === "graph") requestAnimationFrame(function() { loadScamGraph(); });
  if (sub === "profiles") { loadReviewerProfiles(); loadBlacklistedDomainsSidebar(); }
  if (sub === "audit") loadAuditLogs();
  if (sub === "botwatch") loadBotWatchlist();
  if (sub === "netban") loadNetworkFlags(nbStatus);
  if (sub === "giveaways") loadGiveaways();
  if (sub === "handbook") renderHandbookAck();
  else refreshHandbookReminder();
}

const HANDBOOK_VERSION = "v1";
let hbMyAck = null;
let hbAckLoaded = false;
let hbTeamAcks = null;

function hbAckDate() { return hbMyAck; }

async function loadMyHandbookAck() {
  if (!currentToken) return;
  const res = await fetch(API_BASE + "/api/reviewer/handbook", { headers: { Authorization: "Bearer " + currentToken } }).catch(() => null);
  if (res && res.ok) {
    const d = await res.json().catch(() => ({}));
    hbMyAck = (d.acked_at && d.version === HANDBOOK_VERSION) ? d.acked_at : null;
    hbAckLoaded = true;
  }
  renderHandbookAck();
}

async function loadHandbookTeamAcks() {
  if (!currentToken || !twIsOwner) return;
  const res = await fetch(API_BASE + "/api/reviewer/handbook/acks", { headers: { Authorization: "Bearer " + currentToken } }).catch(() => null);
  if (!res || !res.ok) return;
  const rows = await res.json().catch(() => []);
  hbTeamAcks = {};
  rows.forEach(function(r) { if (r.version === HANDBOOK_VERSION) hbTeamAcks[String(r.user_id)] = r.acked_at; });
  renderTeamRoster(twLastWorkload);
}

function refreshHandbookReminder() {
  const acked = Boolean(hbAckDate()) || !hbAckLoaded;
  const rem = document.getElementById("hb-reminder");
  const onHandbook = document.getElementById("rev-sub-handbook").style.display !== "none";
  if (rem) rem.style.display = (acked || onHandbook) ? "none" : "flex";
  const tag = document.getElementById("tw-nav-hb-new");
  if (tag) tag.style.display = acked ? "none" : "";
}

function renderHandbookAck(errorText) {
  const box = document.getElementById("hb-ack-box");
  if (!box) return;
  const d = hbAckDate();
  box.innerHTML = d
    ? '<span class="hb-ack-done">✅ You confirmed these rules on ' + esc(new Date(d).toLocaleDateString()) + '</span>'
    : '<button type="button" class="btn btn-success btn-sm" onclick="acknowledgeHandbook(this)">✍️ I\'ve read and agree to the rules</button>' +
      (errorText ? '<div style="color:#f87171; font-size:0.8rem; margin-top:6px;">' + esc(errorText) + '</div>' : '');
  refreshHandbookReminder();
}

async function acknowledgeHandbook(btn) {
  if (btn) { btn.disabled = true; btn.textContent = "Saving..."; }
  const res = await fetch(API_BASE + "/api/reviewer/handbook/ack", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: "Bearer " + currentToken },
    body: JSON.stringify({ version: HANDBOOK_VERSION })
  }).catch(() => null);
  if (res && res.ok) {
    const d = await res.json().catch(() => ({}));
    hbMyAck = d.acked_at || new Date().toISOString();
    hbAckLoaded = true;
    renderHandbookAck();
    loadHandbookTeamAcks();
  } else {
    renderHandbookAck("Couldn't save that. Please try again.");
  }
}

function switchHandbookTab(tab) {
  document.querySelectorAll(".hb-tab").forEach(function(b) { b.classList.toggle("active", b.dataset.hb === tab); });
  document.querySelectorAll(".hb-pane").forEach(function(p) { p.style.display = p.id === "hb-pane-" + tab ? "block" : "none"; });
}

function copyHandbookReply(btn) {
  const text = btn.parentElement.querySelector("p").textContent;
  const done = function() { btn.textContent = "✅ Copied"; setTimeout(function() { btn.textContent = "📋 Copy"; }, 1600); };
  if (navigator.clipboard) navigator.clipboard.writeText(text).then(done).catch(function() {});
}

const BOT_RISK_LABELS = { dangerous: "☠️ Known dangerous", abandoned: "🏚️ Abandoned", high_risk: "⚠️ High risk" };

async function loadBotWatchlist() {
  const box = document.getElementById("bw-list");
  if (!box || !currentToken) return;
  const q = (document.getElementById("bw-search").value || "").trim();
  const res = await fetch(API_BASE + "/api/reviewer/bot-watchlist?q=" + encodeURIComponent(q), { headers: { Authorization: "Bearer " + currentToken } }).catch(() => null);
  if (!res || !res.ok) { box.innerHTML = '<div style="color:#f87171;">Could not load the bot watchlist.</div>'; return; }
  const data = await res.json();
  const items = data.items || [];
  if (!items.length) { box.innerHTML = '<div style="color:var(--muted);">No bots on the watchlist yet.</div>'; return; }
  box.innerHTML = items.map(function(b) {
    return '<div style="display:flex; justify-content:space-between; align-items:flex-start; gap:10px; padding:10px 12px; background:#0d121d; border:1px solid var(--border); border-radius:8px;">' +
      '<div style="min-width:0;"><div><strong>' + esc(b.bot_name || "Unnamed bot") + '</strong> <code class="code-pill" style="font-size:0.75rem;">' + esc(b.bot_id) + '</code> · ' + esc(BOT_RISK_LABELS[b.risk_level] || b.risk_level) + '</div>' +
      '<div style="color:var(--muted); font-size:0.8rem; margin-top:3px;">' + esc(b.reason || "No reason given") + '</div></div>' +
      '<button type="button" class="btn btn-ghost btn-sm" style="color:#f87171;" onclick="removeBotWatchEntry(\'' + esc(b.bot_id) + '\')">✕ Remove</button></div>';
  }).join("");
}

async function addBotWatchEntry() {
  const status = document.getElementById("bw-status");
  const payload = {
    bot_id: document.getElementById("bw-bot-id").value.trim(),
    bot_name: document.getElementById("bw-bot-name").value.trim(),
    risk_level: document.getElementById("bw-risk").value,
    reason: document.getElementById("bw-reason").value.trim()
  };
  if (!/^\d{15,21}$/.test(payload.bot_id)) { status.style.color = "#f87171"; status.textContent = "Enter the bot's Discord user ID."; return; }
  if (!payload.reason) { status.style.color = "#f87171"; status.textContent = "Add a reason. Server owners see it in the warning."; return; }
  const res = await fetch(API_BASE + "/api/reviewer/bot-watchlist", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: "Bearer " + currentToken },
    body: JSON.stringify(payload)
  }).catch(() => null);
  if (res && res.ok) {
    status.style.color = "#4ade80"; status.textContent = "✅ Saved. Servers are warned from the next time this bot is added.";
    ["bw-bot-id", "bw-bot-name", "bw-reason"].forEach(function(id) { document.getElementById(id).value = ""; });
    loadBotWatchlist();
  } else {
    const err = res ? await res.json().catch(() => ({})) : {};
    status.style.color = "#f87171"; status.textContent = "❌ " + (err.detail || "Could not save.");
  }
}

async function removeBotWatchEntry(botId) {
  if (!confirm("Remove this bot from the global watchlist?")) return;
  const res = await fetch(API_BASE + "/api/reviewer/bot-watchlist/" + encodeURIComponent(botId), { method: "DELETE", headers: { Authorization: "Bearer " + currentToken } }).catch(() => null);
  if (res && res.ok) loadBotWatchlist();
}

// ---- Shared Ban Network: the Threat Team verifies before any server acts.
let nbStatus = "pending";

function nbSetStatus(text, ok) {
  const el = document.getElementById("nb-status");
  if (!el) return;
  el.style.color = ok ? "#4ade80" : "#f87171";
  el.textContent = text || "";
}

async function loadNetworkFlags(status) {
  nbStatus = status || nbStatus;
  document.querySelectorAll(".nb-tab").forEach(function(b) { b.classList.toggle("active", b.dataset.nbstatus === nbStatus); });
  const box = document.getElementById("nb-list");
  if (!box || !currentToken) return;
  box.innerHTML = '<div style="color:var(--muted);">Loading…</div>';
  const res = await fetch(API_BASE + "/api/reviewer/network-flags?status=" + nbStatus, { headers: { Authorization: "Bearer " + currentToken } }).catch(() => null);
  if (!res || !res.ok) { box.innerHTML = '<div style="color:#f87171;">Could not load the review queue.</div>'; return; }
  const d = await res.json();
  ["pending", "verified", "rejected"].forEach(function(k) { document.getElementById("nb-c-" + k).textContent = (d.counts || {})[k] || 0; });
  document.getElementById("nb-optin").textContent = d.servers_opted_in || 0;
  document.getElementById("nb-min").textContent = d.min_bans || 3;
  const nav = document.getElementById("tw-nav-netban");
  if (nav) nav.textContent = (d.counts || {}).pending ? d.counts.pending : "";
  const flags = d.flags || [];
  if (!flags.length) {
    box.innerHTML = '<div class="nb-empty">' + ({ pending: "🎉 Nothing waiting for review.", verified: "No one is verified yet.", rejected: "Nothing rejected." })[nbStatus] + '</div>';
    return;
  }
  box.innerHTML = flags.map(renderNetworkFlag).join("");
}

function renderNetworkFlag(f) {
  const bans = (f.bans || []).map(function(b) {
    return '<li><strong>' + esc(b.guild_name) + '</strong> <span class="nb-when">' + esc(fmtDate(b.created_at)) + (b.mod_name ? ' · by ' + esc(b.mod_name) : '') + '</span>' +
      '<div class="nb-reason">' + esc(b.reason || "No reason given") + '</div></li>';
  }).join("") || '<li class="nb-when">No active bans right now (they may have been unbanned).</li>';
  const id = esc(f.user_id);
  let actions = "";
  if (f.status !== "verified") actions += '<button type="button" class="btn btn-danger btn-sm" onclick="decideNetworkFlag(\'' + id + '\', \'verify\')">✅ Verify network ban</button>';
  if (f.status !== "rejected") actions += '<button type="button" class="btn btn-ghost btn-sm" onclick="decideNetworkFlag(\'' + id + '\', \'reject\')">' + (f.status === "verified" ? "↩ Remove from network" : "✕ Reject") + '</button>';
  const reviewed = f.reviewed_by_name ? '<div class="nb-reviewed">' + (f.status === "verified" ? "✅ Verified" : "✕ Rejected") + ' by ' + esc(f.reviewed_by_name) + ' · ' + esc(fmtDate(f.reviewed_at)) + (f.note ? ' · “' + esc(f.note) + '”' : '') + '</div>' : '';
  return '<div class="nb-card nb-' + esc(f.status) + '">' +
    '<div class="nb-head"><div><div class="nb-name">' + esc(f.user_name || "Unknown user") + '</div><code class="code-pill">' + id + '</code></div>' +
    '<div class="nb-count"><span>' + (f.ban_count || 0) + '</span>servers banned</div></div>' +
    '<div class="nb-lbl">🔒 Bans (Threat Team only)</div><ul class="nb-bans">' + bans + '</ul>' + reviewed +
    '<div class="nb-actions"><input type="text" class="mod-input nb-note" id="nb-note-' + id + '" placeholder="Note (required to verify)" value="' + esc(f.status === "pending" ? "" : f.note || "") + '" />' + actions + '</div>' +
  '</div>';
}

async function decideNetworkFlag(userId, decision, noteText) {
  const noteEl = document.getElementById("nb-note-" + userId);
  const note = (noteText !== undefined ? noteText : (noteEl ? noteEl.value : "")).trim();
  if (decision === "verify" && !note) { nbSetStatus("Add a short note saying why before verifying."); if (noteEl) noteEl.focus(); return false; }
  if (decision === "verify" && !confirm("Verify this user? Every server that opted in to the Shared Ban Network will act on them when they join.")) return false;
  const res = await fetch(API_BASE + "/api/reviewer/network-flags/" + encodeURIComponent(userId), {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: "Bearer " + currentToken },
    body: JSON.stringify({ decision: decision, note: note })
  }).catch(() => null);
  if (res && res.ok) {
    nbSetStatus(decision === "verify" ? "✅ Verified. Opted-in servers act on them from their next join." : "Done. Servers won't act on them.", true);
    loadNetworkFlags();
    return true;
  }
  const err = res ? await res.json().catch(() => ({})) : {};
  nbSetStatus("❌ " + (err.detail || "Could not save."));
  return false;
}

async function addNetworkFlag() {
  const id = document.getElementById("nb-add-id").value.trim();
  if (!/^\d{15,21}$/.test(id)) { nbSetStatus("Enter a Discord user ID."); return; }
  if (await decideNetworkFlag(id, "verify", document.getElementById("nb-add-note").value)) {
    document.getElementById("nb-add-id").value = "";
    document.getElementById("nb-add-note").value = "";
  }
}

async function loadReviewerTeam() {
  if (!currentToken) return;
  const res = await fetch(API_BASE + "/api/reviewer/team", { headers: { Authorization: "Bearer " + currentToken } }).catch(() => null);
  if (!res || !res.ok) return;
  reviewerTeam = await res.json();
  const sel = document.getElementById("inb-assigned");
  if (sel) {
    const cur = sel.value;
    sel.innerHTML = '<option value="">All Assignees</option><option value="unassigned">Unassigned Only</option>' +
      reviewerTeam.map(function(m) { return '<option value="' + esc(m.id) + '">' + esc(m.name) + '</option>'; }).join("");
    sel.value = cur;
  }
}

function setWeekPreset(mode) {
  const now = new Date();
  const monday = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - ((now.getUTCDay() + 6) % 7)));
  if (mode === "last") monday.setUTCDate(monday.getUTCDate() - 7);
  const sunday = new Date(monday); sunday.setUTCDate(sunday.getUTCDate() + 6);
  document.getElementById("an-start").value = monday.toISOString().slice(0, 10);
  document.getElementById("an-end").value = sunday.toISOString().slice(0, 10);
  loadReviewerAnalytics();
}

async function loadReviewerAnalytics() {
  const s = document.getElementById("an-start").value, e = document.getElementById("an-end").value;
  const res = await fetch(API_BASE + "/api/reviewer/analytics" + (s && e ? "?start_date=" + encodeURIComponent(s) + "&end_date=" + encodeURIComponent(e) : ""), {
    headers: { Authorization: "Bearer " + currentToken }
  }).catch(() => null);
  if (!res || !res.ok) return;
  const d = await res.json();
  document.getElementById("an-start").value = d.period_start; document.getElementById("an-end").value = d.period_end;
  document.getElementById("an-period-lbl").textContent = "Showing unique reports from " + d.period_start + " to " + d.period_end + " (each report counted once)";
  const c = d.counts || {};
  document.getElementById("kpi-total").textContent = c.total ?? 0; document.getElementById("kpi-queued").textContent = c.queued ?? 0;
  document.getElementById("kpi-seen").textContent = c.seen ?? 0; document.getElementById("kpi-awaiting").textContent = c.awaiting_evidence ?? 0;
  document.getElementById("kpi-approved").textContent = c.approved ?? 0; document.getElementById("kpi-dismissed").textContent = c.dismissed ?? 0;
  document.getElementById("an-merged-note").textContent = c.merged_duplicates ? ("Merged duplicate tickets excluded: " + c.merged_duplicates) : "";
  document.getElementById("an-top-reasons").innerHTML = (d.top_reasons && d.top_reasons.length) ? d.top_reasons.map(function(r) {
    const pct = c.total ? Math.round((r.count / c.total) * 100) : 0;
    return '<div><div style="display:flex;justify-content:space-between;font-size:0.84rem;margin-bottom:3px;"><span>' + esc(r.reason) + '</span><strong>' + r.count + ' (' + pct + '%)</strong></div><div style="height:6px;background:#141c2c;border-radius:999px;overflow:hidden;"><div style="height:100%;width:' + pct + '%;background:#ef4444;"></div></div></div>';
  }).join("") : '<div style="color:var(--muted);font-size:0.84rem;">No reports in this period.</div>';
  document.getElementById("an-sources").innerHTML = (d.source_breakdown && d.source_breakdown.length) ? d.source_breakdown.map(function(sItem) {
    return '<div style="display:flex;justify-content:space-between;padding:7px 10px;background:#0d121d;border-radius:8px;font-size:0.85rem;"><span>' + esc(sourceLabel(sItem.source)) + '</span><strong>' + sItem.count + '</strong></div>';
  }).join("") : '<div style="color:var(--muted);font-size:0.84rem;">No sources logged.</div>';
  const mine = (d.reviewer_workload || []).find(function(w) { return String(w.reviewer_id) === twMyId(); }) || { open_assigned: 0, approved: 0, dismissed: 0 };
  document.getElementById("tw-my-open").textContent = mine.open_assigned;
  document.getElementById("tw-my-closed").textContent = mine.approved + mine.dismissed;
  renderTeamRoster(d.reviewer_workload);
  refreshTeamQueueCounts();
}

function debouncedInbox() { clearTimeout(inboxTimer); inboxTimer = setTimeout(loadReviewerInbox, 250); }

async function loadReviewerInbox() {
  const box = document.getElementById("inb-list");
  const params = new URLSearchParams();
  if (document.getElementById("inb-q").value.trim()) params.set("q", document.getElementById("inb-q").value.trim());
  if (document.getElementById("inb-status").value) params.set("status", document.getElementById("inb-status").value);
  if (document.getElementById("inb-source").value) params.set("source", document.getElementById("inb-source").value);
  if (document.getElementById("inb-assigned").value) params.set("assigned_to", document.getElementById("inb-assigned").value);

  const res = await fetch(API_BASE + "/api/reviewer/tickets?" + params.toString(), { headers: { Authorization: "Bearer " + currentToken } }).catch(() => null);
  if (!res || !res.ok) { box.innerHTML = '<div style="color:#f87171;">❌ Failed to load ticket inbox.</div>'; return; }
  const rows = await res.json();
  if (!rows.length) { box.innerHTML = '<div style="color:var(--muted);">No tickets match your current filters.</div>'; return; }
  box.innerHTML = rows.map(function(t) {
    const isChecked = selectedTicketIds.has(t.ticket_number);
    return '<div class="ticket-card ' + (t.status === 'queued' ? 'is-queued' : '') + '" style="flex-direction:row; align-items:center; gap:12px;">' +
      '<input type="checkbox" class="ticket-checkbox" data-ticket-id="' + esc(t.ticket_number) + '" ' + (isChecked ? 'checked' : '') + ' onchange="onTicketCheckboxChange(this)" onclick="event.stopPropagation()" style="width:17px;height:17px;cursor:pointer;flex-shrink:0;" />' +
      '<div style="flex:1; min-width:0; display:flex; flex-direction:column; gap:6px;" onclick="openTicketModal(\'' + esc(t.ticket_number) + '\')">' +
        '<div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;"><div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;"><strong style="color:#fca5a5;">' + esc(t.ticket_number) + '</strong>' + statusBadge(t.status) + '<span class="plat-pill">' + esc(sourceLabel(t.source)) + '</span><span class="plat-pill">' + esc(t.platform.toUpperCase()) + '</span>' + (t.duplicate_count > 0 ? '<span class="st-badge st-awaiting_evidence">⚠️ ' + t.duplicate_count + ' Dupe</span>' : '') + '</div><span style="font-size:0.78rem;color:var(--muted);">' + esc(fmtDate(t.created_at)) + '</span></div>' +
        '<div style="font-weight:750;font-size:0.94rem;overflow-wrap:anywhere;">' + esc(t.category) + ' — ' + esc(t.target_name || t.target_id) + ' <code class="code-pill">' + esc(t.target_id) + '</code></div>' +
        '<div style="display:flex;gap:14px;flex-wrap:wrap;font-size:0.8rem;color:var(--muted);"><span>Reporter: <strong>' + esc(t.reporter_name || t.reporter_id) + '</strong></span><span>Assigned: <strong>' + esc(t.assigned_reviewer_name || "Unassigned") + '</strong></span><span>📸 ' + t.evidence_count + '</span><span>💬 ' + t.message_count + '</span></div>' +
      '</div></div>';
  }).join("");
}

function resizeBaitNetCanvas() {
  const canvas = document.getElementById("baitnet-canvas");
  if (!canvas || !canvas.parentElement) return;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = (canvas.parentElement.clientWidth || 600) * dpr;
  canvas.height = (canvas.parentElement.clientHeight || 460) * dpr;
  drawBaitNetGraph();
}

window.addEventListener("resize", function() {
  const sec = document.getElementById("rev-sub-graph");
  if (sec && sec.style.display !== "none") resizeBaitNetCanvas();
});

function zoomGraph(factor) {
  graphCam.zoom = Math.max(0.35, Math.min(2.8, graphCam.zoom * factor));
  drawBaitNetGraph();
}

async function loadScamGraph(centerProfileId) {
  if (!currentToken) return;
  const params = new URLSearchParams();
  if (centerProfileId) params.set("center_profile_id", String(centerProfileId));
  if (document.getElementById("graph-search").value.trim()) params.set("q", document.getElementById("graph-search").value.trim());
  if (document.getElementById("graph-tactics").checked) params.set("include_tactics", "true");

  document.getElementById("graph-meta-lbl").textContent = "⏳ Loading BaitNet graph...";
  const res = await fetch(API_BASE + "/api/reviewer/graph?" + params.toString(), { headers: { Authorization: "Bearer " + currentToken } }).catch(() => null);
  if (!res || !res.ok) { document.getElementById("graph-meta-lbl").textContent = "❌ Could not load BaitNet graph."; return; }
  const data = await res.json();
  graphClusters = data.clusters || [];
  graphHighlightSet = null;
  graphSelectedKey = centerProfileId ? ("profile:" + centerProfileId) : null;
  graphCam = { x: 0, y: 0, zoom: 1 };

  const count = (data.nodes || []).length;
  graphNodeMap = {};
  graphNodes = (data.nodes || []).map(function(n, idx) {
    const angle = (idx / Math.max(1, count)) * Math.PI * 2;
    const rad = 110 + (idx % 4) * 35;
    const obj = { key: n.key, type: n.type, label: n.label, risk_score: n.risk_score, meta: n.meta || {}, x: Math.cos(angle) * rad, y: Math.sin(angle) * rad, vx: 0, vy: 0, r: n.type === "profile" ? 13 : (n.type === "domain" ? 10 : 8) };
    graphNodeMap[n.key] = obj;
    return obj;
  });
  graphEdges = (data.edges || []).filter(function(e) { return graphNodeMap[e.source] && graphNodeMap[e.target]; });
  document.getElementById("graph-meta-lbl").textContent = "Showing " + graphNodes.length + " nodes (of " + data.total_nodes.toLocaleString() + " indexed) • " + graphEdges.length + " links • " + graphClusters.length + " Syndicate Ring(s)";

  renderGraphClusters();
  bindBaitNetEvents();
  resizeBaitNetCanvas();
  runGraphLayoutSteps(120);
  if (graphSelectedKey && graphNodeMap[graphSelectedKey]) inspectGraphNode(graphNodeMap[graphSelectedKey]);
}

function resetGraphFilter() { document.getElementById("graph-search").value = ""; graphHighlightSet = null; loadScamGraph(); }
async function rebuildScamGraph() {
  document.getElementById("graph-meta-lbl").textContent = "⏳ Rebuilding BaitNet index...";
  const res = await fetch(API_BASE + "/api/reviewer/graph/rebuild", { method: "POST", headers: { Authorization: "Bearer " + currentToken } }).catch(() => null);
  if (res && res.ok) { await loadScamGraph(); loadPublicRadar(); }
}
function focusGraphProfile(profileId) { closeProfileModal(); openReviewerTab("graph"); setTimeout(function() { loadScamGraph(profileId); }, 60); }
function focusGraphCluster(idx) { const c = graphClusters[idx]; if (!c) return; graphHighlightSet = new Set(c.node_keys); drawBaitNetGraph(); }

function renderGraphClusters() {
  const el = document.getElementById("graph-clusters-list");
  if (!graphClusters.length) { el.innerHTML = '<div style="color:var(--muted);font-size:0.8rem;">No multi-profile syndicate rings detected yet.</div>'; return; }
  el.innerHTML = graphClusters.map(function(c, idx) {
    return '<div style="background:#0d121d;border:1px solid var(--border);border-radius:9px;padding:9px;cursor:pointer;" onclick="focusGraphCluster(' + idx + ')"><div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;"><strong style="color:#fca5a5;font-size:0.83rem;">' + esc(c.cluster_id) + '</strong><span class="plat-pill">' + c.profile_count + ' profile(s)</span></div><div style="font-size:0.75rem;color:var(--muted);">Accounts: ' + c.account_count + ' • Domains: ' + c.domain_count + ' • Avatars: ' + c.shared_avatar_count + '</div>' + (c.profiles.length ? '<div style="font-size:0.75rem;color:#cbd5e1;margin-top:3px;">' + esc(c.profiles.join(", ")) + '</div>' : '') + '</div>';
  }).join("");
}

function runGraphLayoutSteps(steps) {
  if (graphSimRunning) return;
  graphSimRunning = true;
  let tick = 0;
  function step() {
    for (let i = 0; i < graphNodes.length; i++) {
      const a = graphNodes[i]; a.vx += -a.x * 0.008; a.vy += -a.y * 0.008;
      for (let j = i + 1; j < graphNodes.length; j++) {
        const b = graphNodes[j], dx = b.x - a.x, dy = b.y - a.y, dist2 = dx * dx + dy * dy + 0.01;
        if (dist2 < 28000) { const dist = Math.sqrt(dist2), force = 420 / dist2, fx = (dx / dist) * force, fy = (dy / dist) * force; a.vx -= fx; a.vy -= fy; b.vx += fx; b.vy += fy; }
      }
    }
    for (let k = 0; k < graphEdges.length; k++) {
      const e = graphEdges[k], s = graphNodeMap[e.source], t = graphNodeMap[e.target];
      if (!s || !t) continue;
      const dx = t.x - s.x, dy = t.y - s.y, dist = Math.sqrt(dx * dx + dy * dy) || 1, pull = (dist - 78) * 0.045, fx = (dx / dist) * pull, fy = (dy / dist) * pull;
      s.vx += fx; s.vy += fy; t.vx -= fx; t.vy -= fy;
    }
    for (let i = 0; i < graphNodes.length; i++) {
      const n = graphNodes[i]; if (n === graphDragNode) continue;
      n.vx *= 0.82; n.vy *= 0.82; n.x += n.vx; n.y += n.vy;
    }
    drawBaitNetGraph();
    if (++tick < steps) requestAnimationFrame(step); else graphSimRunning = false;
  }
  requestAnimationFrame(step);
}

function getActiveGraphFilters() {
  const f = {};
  document.querySelectorAll(".g-filter").forEach(function(cb) { f[cb.dataset.gtype] = cb.checked; });
  return f;
}

function drawBaitNetGraph() {
  const canvas = document.getElementById("baitnet-canvas");
  if (!canvas) return;
  const activeFilters = getActiveGraphFilters();
  const ctx = canvas.getContext("2d");
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = canvas.width / dpr, h = canvas.height / dpr;

  ctx.save(); ctx.scale(dpr, dpr); ctx.clearRect(0, 0, w, h);
  ctx.translate(w / 2 + graphCam.x, h / 2 + graphCam.y); ctx.scale(graphCam.zoom, graphCam.zoom);

  for (let i = 0; i < graphEdges.length; i++) {
    const e = graphEdges[i], s = graphNodeMap[e.source], t = graphNodeMap[e.target];
    if (!s || !t || activeFilters[s.type] === false || activeFilters[t.type] === false) continue;
    const dimmed = graphHighlightSet && !(graphHighlightSet.has(s.key) && graphHighlightSet.has(t.key));
    ctx.strokeStyle = dimmed ? "rgba(148,163,184,0.07)" : "rgba(148,163,184,0.32)";
    ctx.lineWidth = dimmed ? 1 : 1.4;
    ctx.beginPath(); ctx.moveTo(s.x, s.y); ctx.lineTo(t.x, t.y); ctx.stroke();
  }
  for (let i = 0; i < graphNodes.length; i++) {
    const n = graphNodes[i];
    if (activeFilters[n.type] === false) continue;
    ctx.globalAlpha = (graphHighlightSet && !graphHighlightSet.has(n.key)) ? 0.18 : 1;
    ctx.fillStyle = NODE_COLORS[n.type] || "#94a3b8";
    ctx.beginPath(); ctx.arc(n.x, n.y, n.r, 0, Math.PI * 2); ctx.fill();
    if (n.key === graphSelectedKey) { ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 2.5; ctx.stroke(); }
    if (n.type === "profile" || n.type === "domain" || n.key === graphSelectedKey || graphCam.zoom > 1.2) {
      ctx.fillStyle = "#e2e8f0"; ctx.font = "600 10px -apple-system, BlinkMacSystemFont, sans-serif";
      ctx.fillText(n.label.slice(0, 22), n.x + n.r + 4, n.y + 3);
    }
  }
  ctx.restore();
}

function screenToGraph(clientX, clientY) {
  const rect = document.getElementById("baitnet-canvas").getBoundingClientRect();
  return { x: (clientX - rect.left - rect.width / 2 - graphCam.x) / graphCam.zoom, y: (clientY - rect.top - rect.height / 2 - graphCam.y) / graphCam.zoom };
}

function hitTestGraphNode(gx, gy) {
  const activeFilters = getActiveGraphFilters();
  for (let i = graphNodes.length - 1; i >= 0; i--) {
    const n = graphNodes[i];
    if (activeFilters[n.type] === false) continue;
    const dx = gx - n.x, dy = gy - n.y;
    if (dx * dx + dy * dy <= (n.r + 6) * (n.r + 6)) return n;
  }
  return null;
}

function inspectGraphNode(n) {
  graphSelectedKey = n.key;
  const conns = graphEdges.filter(function(e) { return e.source === n.key || e.target === n.key; }).map(function(e) {
    const ok = e.source === n.key ? e.target : e.source, other = graphNodeMap[ok];
    return '<div style="font-size:0.78rem;padding:4px 0;border-bottom:1px solid var(--border);"><span style="color:#a5b4fc;">' + esc(e.relation) + '</span> → <strong>' + esc(other ? other.label : ok) + '</strong></div>';
  });
  const btn = (n.type === "profile" && n.meta && n.meta.profile_id) ? '<button type="button" class="btn btn-danger btn-sm" style="margin-top:8px;width:100%;" onclick="openScammerProfile(' + n.meta.profile_id + ')">Open Profile #' + n.meta.profile_id + ' →</button>' : "";
  document.getElementById("graph-inspector").innerHTML = '<div style="font-weight:800;font-size:0.95rem;color:#fff;margin-bottom:3px;">' + esc(n.label) + '</div><div style="font-size:0.76rem;color:var(--muted);margin-bottom:8px;">Type: <code class="code-pill">' + esc(n.type.toUpperCase()) + '</code> • Connections: ' + conns.length + '</div><div style="max-height:140px;overflow-y:auto;">' + (conns.join("") || "No edges") + '</div>' + btn;
  drawBaitNetGraph();
}

function bindBaitNetEvents() {
  if (graphBound) return;
  const canvas = document.getElementById("baitnet-canvas");
  if (!canvas) return;
  graphBound = true;
  canvas.addEventListener("pointerdown", function(e) {
    canvas.setPointerCapture(e.pointerId);
    const hit = hitTestGraphNode(...Object.values(screenToGraph(e.clientX, e.clientY)));
    graphLastPtr = { x: e.clientX, y: e.clientY }; graphMoved = false;
    if (hit) graphDragNode = hit; else graphPanning = true;
  });
  canvas.addEventListener("pointermove", function(e) {
    const dx = e.clientX - graphLastPtr.x, dy = e.clientY - graphLastPtr.y;
    if (Math.abs(dx) + Math.abs(dy) > 3) graphMoved = true;
    graphLastPtr = { x: e.clientX, y: e.clientY };
    if (graphDragNode) { graphDragNode.x += dx / graphCam.zoom; graphDragNode.y += dy / graphCam.zoom; drawBaitNetGraph(); }
    else if (graphPanning) { graphCam.x += dx; graphCam.y += dy; drawBaitNetGraph(); }
  });
  canvas.addEventListener("pointerup", function() {
    if (!graphMoved && graphDragNode) inspectGraphNode(graphDragNode);
    else if (!graphMoved && graphPanning) { graphHighlightSet = null; drawBaitNetGraph(); }
    graphDragNode = null; graphPanning = false;
  });
  canvas.addEventListener("wheel", function(e) { e.preventDefault(); zoomGraph(e.deltaY < 0 ? 1.12 : 0.9); }, { passive: false });
}

function toggleManualBlacklistBox() {
  const box = document.getElementById("manual-bl-box");
  box.style.display = box.style.display === "none" ? "block" : "none";
}

function debouncedProfiles() { clearTimeout(profilesTimer); profilesPage = 1; profilesTimer = setTimeout(loadReviewerProfiles, 250); }
function changeProfilesPage(delta) {
  const maxPage = Math.max(1, Math.ceil(profilesTotal / 18));
  profilesPage = Math.max(1, Math.min(maxPage, profilesPage + delta));
  loadReviewerProfiles();
}

async function loadReviewerProfiles() {
  const grid = document.getElementById("rev-cards-grid");
  grid.innerHTML = '<div style="color:var(--muted);">⏳ Loading blacklisted scammer profiles...</div>';
  const params = new URLSearchParams();
  params.set("page", String(profilesPage)); params.set("limit", "18");
  if (document.getElementById("rev-search").value.trim()) params.set("q", document.getElementById("rev-search").value.trim());
  if (document.getElementById("rev-plat-filter").value) params.set("platform", document.getElementById("rev-plat-filter").value);
  if (document.getElementById("rev-include-removed").checked) params.set("include_removed", "true");

  const res = await fetch(API_BASE + "/api/reviewer/profiles?" + params.toString(), { headers: { Authorization: "Bearer " + currentToken } }).catch(() => null);
  if (!res || !res.ok) { grid.innerHTML = '<div style="color:#f87171;">❌ Could not load blacklist directory.</div>'; return; }
  const data = await res.json();
  profilesTotal = data.total || 0;
  const list = data.items || [];
  const maxPage = Math.max(1, Math.ceil(profilesTotal / 18));
  document.getElementById("prof-page-lbl").textContent = "Page " + profilesPage + " of " + maxPage + " (" + profilesTotal + " profiles)";
  document.getElementById("prof-prev").disabled = profilesPage <= 1;
  document.getElementById("prof-next").disabled = profilesPage >= maxPage;

  if (!list.length) { grid.innerHTML = '<div style="color:var(--muted);">No matching scammer profiles found.</div>'; return; }
  grid.innerHTML = list.map(function(u) {
    const initials = (u.display_name || "BB").slice(0, 2).toUpperCase();
    const pfp = u.avatar_url ? '<img src="' + esc(u.avatar_url) + '" alt="" style="width:40px;height:40px;border-radius:50%;object-fit:cover;border:2px solid #ef4444;" />' : '<div class="srv-pill-fb" style="width:40px;height:40px;border:2px solid #ef4444;">' + esc(initials) + '</div>';
    const accBadges = (u.linked_accounts || []).map(function(a) { return '<span class="plat-pill">' + esc(a.platform.toUpperCase()) + ': ' + esc(a.account_name || a.account_id) + '</span>'; }).join("");
    return '<div style="background:#080b11;border:1px solid var(--border);border-radius:12px;padding:12px;display:flex;flex-direction:column;gap:8px;cursor:pointer;" onclick="openScammerProfile(' + u.id + ')">' +
      '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;"><div style="display:flex;align-items:center;gap:8px;min-width:0;">' + pfp + '<div style="min-width:0;"><div style="font-weight:800;font-size:0.9rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">' + esc(u.display_name) + '</div><code class="code-pill" style="font-size:0.72rem;">' + esc(u.primary_key) + '</code></div></div><span class="threat-badge" style="font-size:0.75rem;">' + u.threat_score + '/100</span></div>' +
      '<div style="display:flex;flex-wrap:wrap;gap:4px;">' + (accBadges || '<span style="color:var(--muted);font-size:0.72rem;">No linked accounts</span>') + '</div>' +
      '<div style="font-size:0.8rem;color:#e2e8f0;background:#0d121d;padding:7px 9px;border-radius:7px;overflow-wrap:anywhere;">' + esc(u.primary_reason) + '</div>' +
      '<div style="display:flex;justify-content:space-between;font-size:0.74rem;color:var(--muted);"><span>' + (u.source_ticket_number ? 'Ticket: ' + esc(u.source_ticket_number) : 'Legacy / Direct') + '</span><span>' + esc(u.status.toUpperCase()) + ' →</span></div>' +
    '</div>';
  }).join("");
}

function debouncedDomains() { clearTimeout(domainsTimer); domainsPage = 1; domainsTimer = setTimeout(loadBlacklistedDomainsSidebar, 250); }
function changeDomainsPage(delta) {
  const maxPage = Math.max(1, Math.ceil(domainsTotal / 25));
  domainsPage = Math.max(1, Math.min(maxPage, domainsPage + delta));
  loadBlacklistedDomainsSidebar();
}

async function loadBlacklistedDomainsSidebar() {
  const box = document.getElementById("bl-domains-sidebar");
  const q = document.getElementById("bl-domain-search").value.trim();
  const res = await fetch(API_BASE + "/api/reviewer/domains?q=" + encodeURIComponent(q) + "&page=" + domainsPage + "&limit=25", { headers: { Authorization: "Bearer " + currentToken } }).catch(() => null);
  if (!res || !res.ok) { box.innerHTML = '<div style="color:#f87171;">Could not load websites.</div>'; return; }
  const data = await res.json();
  domainsTotal = data.total || 0;
  const maxPage = Math.max(1, Math.ceil(domainsTotal / 25));
  document.getElementById("bl-domains-count").textContent = domainsTotal.toLocaleString() + " websites";
  document.getElementById("dom-page-lbl").textContent = "Page " + domainsPage + "/" + maxPage;
  document.getElementById("dom-prev").disabled = domainsPage <= 1;
  document.getElementById("dom-next").disabled = domainsPage >= maxPage;

  if (!data.items || !data.items.length) { box.innerHTML = '<div style="color:var(--muted);">No matching websites found.</div>'; return; }
  box.innerHTML = data.items.map(function(d) {
    return '<div style="display:flex; justify-content:space-between; align-items:center; gap:6px; padding:5px 8px; background:#0d121d; border-radius:6px;">' +
      '<code class="code-pill" style="font-size:0.75rem;">' + esc(d.domain) + '</code>' +
      '<button type="button" class="btn btn-ghost btn-sm" style="padding:1px 6px;min-height:22px;font-size:0.72rem;color:#f87171;" onclick="deleteDomainEntry(' + d.id + ')">✕</button></div>';
  }).join("");
}

async function deleteDomainEntry(id) {
  if (!confirm("Remove this blacklisted website?")) return;
  const res = await fetch(API_BASE + "/api/reviewer/domains/" + id, { method: "DELETE", headers: { Authorization: "Bearer " + currentToken } });
  if (res.ok) { loadBlacklistedDomainsSidebar(); loadPublicStats(); }
}

function closeProfileModal() { document.getElementById("profile-modal").classList.remove("open"); revokeBlobUrls(); activeProfileId = null; }

async function openScammerProfile(profileRef) {
  revokeBlobUrls();
  document.getElementById("profile-modal").classList.add("open");
  const res = await fetch(API_BASE + "/api/reviewer/profiles/" + encodeURIComponent(profileRef), { headers: { Authorization: "Bearer " + currentToken } }).catch(() => null);
  if (!res || !res.ok) { document.getElementById("pm-name").textContent = "Failed to load profile"; return; }
  const p = await res.json();
  activeProfileId = p.id;
  const initials = (p.display_name || "BB").slice(0, 2).toUpperCase();
  document.getElementById("pm-avatar").innerHTML = p.avatar_url ? '<img src="' + esc(p.avatar_url) + '" alt="" style="width:48px;height:48px;border-radius:50%;object-fit:cover;border:2px solid #ef4444;" />' : '<div class="srv-pill-fb" style="width:48px;height:48px;border:2px solid #ef4444;">' + esc(initials) + '</div>';
  document.getElementById("pm-name").textContent = p.display_name + " (Profile #" + p.id + ")";
  document.getElementById("pm-score").textContent = p.threat_score + "/100";
  document.getElementById("pm-status").textContent = p.status.toUpperCase();
  document.getElementById("pm-status").className = "st-badge " + (p.status === "active" ? "st-approved" : "st-dismissed");
  document.getElementById("pm-sub").innerHTML = 'Primary Key: <code class="code-pill">' + esc(p.primary_key) + '</code> • Created: ' + esc(fmtDate(p.created_at));
  document.getElementById("pm-record").innerHTML = '<div style="margin-bottom:6px;"><strong>Reason:</strong> ' + esc(p.primary_reason) + '</div><div style="margin-bottom:6px;"><strong>Offenses:</strong> ' + p.offense_count + 'x</div><div style="margin-bottom:6px;"><strong>Approved By:</strong> ' + esc(p.approved_by_name || "Legacy") + '</div><div style="margin-bottom:6px;"><strong>Reporter:</strong> ' + esc(p.original_reporter_name || p.original_reporter_id || "Legacy") + '</div><div><strong>Original Report:</strong> ' + (p.source_ticket_number ? '<button type="button" class="btn btn-ghost btn-sm" style="padding:2px 8px;min-height:24px;" onclick="closeProfileModal(); openTicketModal(\'' + esc(p.source_ticket_number) + '\')">' + esc(p.source_ticket_number) + ' →</button>' : 'Direct / Legacy') + '</div>';
  document.getElementById("pm-accounts").innerHTML = (p.linked_accounts && p.linked_accounts.length) ? p.linked_accounts.map(function(a) {
    const url = safeUrl(a.profile_url);
    return '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;padding:7px 10px;background:#0d121d;border-radius:8px;font-size:0.83rem;"><div><strong style="color:#93c5fd;">[' + esc(a.platform.toUpperCase()) + ']</strong> <code class="code-pill">' + esc(a.account_id) + '</code> ' + (a.account_name ? '(' + esc(a.account_name) + ')' : '') + (url ? ' <a href="' + esc(url) + '" target="_blank" rel="noopener" style="color:#60a5fa;">↗</a>' : '') + '</div><button type="button" class="btn btn-ghost btn-sm" style="padding:2px 7px;min-height:24px;color:#f87171;" onclick="removeProfileLinkedAccount(' + p.id + ', ' + a.id + ')">✕</button></div>';
  }).join("") : '<div style="color:var(--muted);font-size:0.82rem;">No linked accounts attached yet.</div>';
  renderServerBans(p.server_bans);
  const evBox = document.getElementById("pm-evidence");
  evBox.innerHTML = renderEvidenceCards(p.evidence);
  loadProtectedEvidenceImages(evBox, "/api/profile-evidence/", p.evidence);
  document.getElementById("pm-actions").innerHTML = '<button type="button" class="btn btn-primary btn-sm" onclick="focusGraphProfile(' + p.id + ')">🕸️ View in BaitNet Scam Graph</button>' + (p.status === "active" ? '<button type="button" class="btn btn-success btn-sm" onclick="unblacklistFromProfile(\'' + esc(p.primary_key) + '\')">✅ Unblacklist Profile</button>' : '<div style="color:var(--muted);font-size:0.83rem;">Profile removed.</div>');
  document.getElementById("pm-audit").innerHTML = (p.audit_history && p.audit_history.length) ? p.audit_history.map(function(a) { return '<div style="padding:7px 9px;background:#0d121d;border-radius:8px;font-size:0.78rem;"><div><strong>' + esc(a.action) + '</strong> by ' + esc(a.actor_name) + '</div><div style="color:var(--muted);font-size:0.72rem;">' + esc(fmtDate(a.created_at)) + '</div></div>'; }).join("") : '<div style="color:var(--muted);font-size:0.82rem;">No audit events recorded.</div>';
}

function renderServerBans(sb) {
  const box = document.getElementById("pm-server-bans");
  const counts = document.getElementById("pm-sb-counts");
  if (!box) return;
  sb = sb || { bans: [], warns: 0, timeouts: 0, kicks: 0 };
  counts.textContent = "Also: ⚠️ " + (sb.warns || 0) + " warns · ⏳ " + (sb.timeouts || 0) + " timeouts · 👢 " + (sb.kicks || 0) + " kicks";
  if (!sb.bans || !sb.bans.length) {
    box.innerHTML = '<div style="color:var(--muted);font-size:0.82rem;">Not banned in any BaitBreaker server on record.</div>';
    return;
  }
  box.innerHTML = '<div style="font-size:0.84rem; font-weight:750; color:#fecaca;">Banned in ' + sb.bans.length + ' server' + (sb.bans.length === 1 ? "" : "s") + '</div>' + sb.bans.map(function(b) {
    const temp = b.expires_at ? ' <span class="st-badge st-dismissed" style="font-size:0.62rem;">until ' + esc(fmtDate(b.expires_at)) + '</span>' : "";
    return '<div style="padding:8px 10px;background:#0d121d;border-radius:8px;font-size:0.82rem;"><div><strong>' + esc(b.guild_name) + '</strong> <code class="code-pill">' + esc(b.guild_id) + '</code>' + temp + '</div><div style="color:var(--muted);font-size:0.76rem;">' + esc(b.reason || "No reason") + ' · by ' + esc(b.mod_name || "unknown") + ' · ' + esc(fmtDate(b.created_at)) + '</div></div>';
  }).join("");
}

async function addProfileLinkedAccount() {
  if (!activeProfileId) return;
  const msg = document.getElementById("pm-add-msg");
  const res = await fetch(API_BASE + "/api/reviewer/profiles/" + activeProfileId + "/accounts", { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + currentToken }, body: JSON.stringify({ platform: document.getElementById("pm-add-plat").value, account_id: document.getElementById("pm-add-id").value.trim(), account_name: document.getElementById("pm-add-name").value.trim() }) });
  const data = await res.json().catch(() => ({}));
  if (res.ok) { msg.style.color = "#34d399"; msg.textContent = "✅ Attached!"; document.getElementById("pm-add-id").value = ""; document.getElementById("pm-add-name").value = ""; await openScammerProfile(activeProfileId); loadReviewerProfiles(); }
  else { msg.style.color = "#f87171"; msg.textContent = "❌ " + (data.detail || "Could not attach account."); }
}

async function removeProfileLinkedAccount(profileId, accId) {
  if (!confirm("Remove this linked account?")) return;
  if ((await fetch(API_BASE + "/api/reviewer/profiles/" + profileId + "/accounts/" + accId, { method: "DELETE", headers: { Authorization: "Bearer " + currentToken } })).ok) { await openScammerProfile(profileId); loadReviewerProfiles(); }
}

async function uploadProfileEvidence() {
  if (!activeProfileId) return;
  const linkOrNote = document.getElementById("pm-ev-link").value.trim(), files = Array.from(document.getElementById("pm-ev-files").files || []);
  if (!linkOrNote && !files.length) return;
  const fd = new FormData();
  if (/^https?:\/\//i.test(linkOrNote)) fd.append("evidence_links", linkOrNote); else if (linkOrNote) fd.append("note", linkOrNote);
  files.forEach(function(f) { fd.append("files", f); });
  if ((await fetch(API_BASE + "/api/reviewer/profiles/" + activeProfileId + "/evidence", { method: "POST", headers: { Authorization: "Bearer " + currentToken }, body: fd })).ok) { document.getElementById("pm-ev-link").value = ""; document.getElementById("pm-ev-files").value = ""; await openScammerProfile(activeProfileId); }
}

async function unblacklistFromProfile(primaryKey) {
  if (!confirm("Unblacklist " + primaryKey + "?")) return;
  if ((await fetch(API_BASE + "/api/reviewer/unblacklist/" + encodeURIComponent(primaryKey), { method: "POST", headers: { Authorization: "Bearer " + currentToken } })).ok) { closeProfileModal(); loadReviewerProfiles(); loadPublicStats(); loadPublicRadar(); }
}

async function reviewerAddBlacklist() {
  const target_id = document.getElementById("rev-target").value.trim();
  if (!target_id) return;
  const res = await fetch(API_BASE + "/api/blacklist", { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + currentToken }, body: JSON.stringify({ platform: document.getElementById("rev-platform").value, target_id: target_id, score: parseInt(document.getElementById("rev-score").value, 10) || 95, reason: document.getElementById("rev-reason").value.trim() }) });
  if (res.ok) { document.getElementById("rev-target").value = ""; document.getElementById("rev-reason").value = ""; loadReviewerProfiles(); loadBlacklistedDomainsSidebar(); loadPublicStats(); loadPublicRadar(); }
}

async function loadAuditLogs() {
  const box = document.getElementById("aud-list");
  const params = new URLSearchParams();
  if (document.getElementById("aud-type").value) params.set("entity_type", document.getElementById("aud-type").value);
  if (document.getElementById("aud-id").value.trim()) params.set("entity_id", document.getElementById("aud-id").value.trim());
  const res = await fetch(API_BASE + "/api/reviewer/audit-logs?" + params.toString(), { headers: { Authorization: "Bearer " + currentToken } }).catch(() => null);
  if (!res || !res.ok) { box.innerHTML = '<div style="color:#f87171;">❌ Failed to load audit logs.</div>'; return; }
  const rows = await res.json();
  box.innerHTML = rows.length ? rows.map(function(a) {
    return '<div style="display:flex;justify-content:space-between;flex-wrap:wrap;gap:8px;padding:9px 12px;background:#080b11;border:1px solid var(--border);border-radius:9px;font-size:0.82rem;"><div><strong style="color:#fca5a5;">' + esc(a.action) + '</strong> on <code class="code-pill">' + esc(a.entity_type + ' ' + a.entity_id) + '</code> by <strong>' + esc(a.actor_name) + '</strong><div style="color:var(--muted);font-size:0.75rem;">' + esc(JSON.stringify(a.details || {})) + '</div></div><div style="color:var(--muted);font-size:0.76rem;">' + esc(fmtDate(a.created_at)) + '</div></div>';
  }).join("") : '<div style="color:var(--muted);">No audit entries found.</div>';
}

async function checkOwnerAccess() {
  const res = await fetch(API_BASE + "/api/blacklist", { headers: { Authorization: "Bearer " + currentToken } }).catch(() => null);
  if (!res || !res.ok) return;
  const rows = await res.json();
  document.getElementById("bl-list").innerHTML = rows.length ? rows.map(function(r) {
    return '<div style="display:flex;justify-content:space-between;align-items:center;gap:10px;padding:9px 12px;background:#080b11;border:1px solid var(--border);border-radius:9px;"><span><strong style="color:#fca5a5;">[' + esc(r.platform.toUpperCase()) + ']</strong> <code class="code-pill">' + esc(r.target_id) + '</code> — ' + esc(r.reason || 'No reason') + '</span><div style="display:flex;align-items:center;gap:10px;flex-shrink:0;"><strong style="color:#f87171;">' + r.score + '/100</strong><button class="btn btn-ghost btn-sm" style="padding:4px 9px;color:#f87171;" onclick="deleteBlacklistEntry(' + r.id + ')">🗑️</button></div></div>';
  }).join("") : '<div style="color:var(--muted);">No blacklist entries yet.</div>';
}

async function addBlacklistEntry() {
  const target_id = document.getElementById("bl-target").value.trim();
  if (!target_id) return;
  const res = await fetch(API_BASE + "/api/blacklist", { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + currentToken }, body: JSON.stringify({ platform: document.getElementById("bl-platform").value, target_id: target_id, score: parseInt(document.getElementById("bl-score").value, 10) || 95, reason: document.getElementById("bl-reason").value.trim() }) });
  if (res.ok) { document.getElementById("bl-target").value = ""; document.getElementById("bl-reason").value = ""; checkOwnerAccess(); loadPublicStats(); loadPublicRadar(); }
}

async function deleteBlacklistEntry(id) {
  if ((await fetch(API_BASE + "/api/blacklist/" + id, { method: "DELETE", headers: { Authorization: "Bearer " + currentToken } })).ok) { checkOwnerAccess(); loadPublicStats(); loadPublicRadar(); }
}

async function sendOwnerEmbed() {
  const status = document.getElementById("emb-status");
  const channel_id = document.getElementById("emb-chan").value.trim();
  const title = document.getElementById("emb-title").value.trim();
  const description = document.getElementById("emb-desc").value.trim();
  const pinEl = document.getElementById("emb-pin-site");
  const pin_to_website = pinEl ? pinEl.checked : true;

  if (!channel_id || !title || !description) {
    status.style.color = "#fbbf24";
    status.textContent = "⚠️ Channel ID, Title, and Message are required.";
    return;
  }
  status.style.color = "#94a3b8";
  status.textContent = "⏳ Sending embed to Discord...";
  const res = await fetch(API_BASE + "/api/owner/announce", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: "Bearer " + currentToken },
    body: JSON.stringify({
      channel_id: channel_id,
      ping: document.getElementById("emb-ping").value,
      title: title,
      color: document.getElementById("emb-color").value,
      description: description,
      footer: document.getElementById("emb-footer").value.trim(),
      image_url: document.getElementById("emb-img").value.trim(),
      pin_to_website: pin_to_website
    })
  });
  if (res.ok) {
    status.style.color = "#34d399";
    status.textContent = pin_to_website ? "✅ Sent to Discord & pinned to Website Front Page!" : "✅ Embed sent to Discord!";
    if (pin_to_website && typeof loadLatestUpdate === "function") loadLatestUpdate();
  } else {
    status.style.color = "#f87171";
    status.textContent = "❌ " + (((await res.json().catch(() => ({}))).detail) || "Failed to send embed.");
  }
}

async function saveWebsiteLatestUpdateOnly() {
  const status = document.getElementById("emb-status");
  const title = document.getElementById("emb-title").value.trim();
  const description = document.getElementById("emb-desc").value.trim();
  if (!title || !description) {
    status.style.color = "#fbbf24";
    status.textContent = "⚠️ Title and Message are required to update the website.";
    return;
  }
  status.style.color = "#94a3b8";
  status.textContent = "⏳ Updating Website Front Page...";
  const res = await fetch(API_BASE + "/api/owner/latest-update", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: "Bearer " + currentToken },
    body: JSON.stringify({
      title: title,
      description: description,
      color: document.getElementById("emb-color").value,
      footer: document.getElementById("emb-footer").value.trim(),
      image_url: document.getElementById("emb-img").value.trim(),
      auto_sync_channel_id: document.getElementById("emb-chan").value.trim()
    })
  });
  const data = await res.json().catch(() => ({}));
  if (res.ok) {
    status.style.color = "#34d399";
    status.textContent = "✅ Website Latest Update saved!";
    if (data.update && typeof renderLatestUpdateCard === "function") renderLatestUpdateCard(data.update);
  } else {
    status.style.color = "#f87171";
    status.textContent = "❌ " + (data.detail || "Failed to update website.");
  }
}

async function pullLatestDiscordUpdate() {
  const status = document.getElementById("emb-status");
  const channel_id = document.getElementById("emb-chan").value.trim();
  if (!channel_id) {
    status.style.color = "#fbbf24";
    status.textContent = "⚠️ Paste your Discord Updates Channel ID first.";
    return;
  }
  status.style.color = "#94a3b8";
  status.textContent = "⏳ Pulling latest message/embed from Discord...";
  const res = await fetch(API_BASE + "/api/owner/latest-update/pull-discord", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: "Bearer " + currentToken },
    body: JSON.stringify({ channel_id: channel_id })
  });
  const data = await res.json().catch(() => ({}));
  if (res.ok && data.update) {
    document.getElementById("emb-title").value = data.update.title || "";
    document.getElementById("emb-desc").value = data.update.description || "";
    document.getElementById("emb-footer").value = data.update.footer || "BaitBreaker Official Update";
    document.getElementById("emb-img").value = data.update.image_url || "";
    status.style.color = "#34d399";
    status.textContent = "✅ Synced latest Discord update onto the Website Front Page!";
    if (typeof renderLatestUpdateCard === "function") renderLatestUpdateCard(data.update);
  } else {
    status.style.color = "#f87171";
    status.textContent = "❌ " + (data.detail || "Could not pull from Discord channel.");
  }
}
