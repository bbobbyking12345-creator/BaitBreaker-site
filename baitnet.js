let inboxTimer = null;
let profilesTimer = null;

// BaitNet Graph State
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
    dupesHtml = '<div style="background:rgba(245,158,11,0.1);border:1px solid rgba(245,158,11,0.4);border-radius:12px;padding:13px;margin-bottom:12px;">' +
      '<div style="font-weight:800;color:#fbbf24;font-size:0.86rem;margin-bottom:6px;">⚠️ Duplicate Detection Alert</div>' +
      mp.map(function(p) {
        return '<div style="font-size:0.82rem;margin-bottom:5px;">Existing Profile <strong>#' + p.profile_id + '</strong> (' + esc(p.display_name) + ' — ' + esc(p.status) + ') ' +
          '<button type="button" class="btn btn-ghost btn-sm" style="padding:2px 8px;min-height:24px;font-size:0.74rem;" onclick="openScammerProfile(' + p.profile_id + ')">View Profile</button></div>';
      }).join("") +
      mt.map(function(dt) {
        return '<div style="display:flex;justify-content:space-between;align-items:center;gap:6px;font-size:0.8rem;margin-top:5px;">' +
          '<span>' + esc(dt.ticket_number) + ' (' + esc(dt.status) + ') by ' + esc(dt.reporter_name || "user") + '</span>' +
          '<button type="button" class="btn btn-warn btn-sm" style="padding:2px 8px;min-height:24px;font-size:0.74rem;" onclick="mergeDuplicateTicket(\'' + esc(dt.ticket_number) + '\')">Merge Into This</button>' +
        '</div>';
      }).join("") +
    '</div>';
  }

  const existingAttachId = (t.duplicates && t.duplicates.matching_profiles && t.duplicates.matching_profiles.length)
    ? t.duplicates.matching_profiles[0].profile_id : "";

  right.innerHTML =
    dupesHtml +
    '<div style="background:#080b11;border:1px solid var(--border);border-radius:12px;padding:14px;margin-bottom:12px;">' +
      '<div style="font-size:0.78rem;font-weight:800;color:var(--muted);text-transform:uppercase;margin-bottom:8px;">👤 Reviewer Assignment</div>' +
      '<div style="display:flex;gap:8px;flex-wrap:wrap;">' +
        '<select id="tm-assign-sel" class="mod-select" style="flex:1;">' + teamOpts + '</select>' +
        '<button type="button" class="btn btn-primary btn-sm" onclick="assignTicketFromDetail()">Assign</button>' +
      '</div>' +
      (t.first_seen_by ? '<div style="font-size:0.76rem;color:var(--muted);margin-top:6px;">First seen by ' + esc(t.first_seen_by) + ' at ' + esc(fmtDate(t.first_seen_at)) + '</div>' : '') +
    '</div>' +

    '<div style="background:#080b11;border:1px solid var(--border);border-radius:12px;padding:14px;margin-bottom:12px;">' +
      '<div style="font-size:0.78rem;font-weight:800;color:var(--muted);text-transform:uppercase;margin-bottom:8px;">📌 Status Update</div>' +
      '<select id="tm-status-sel" class="mod-select" style="width:100%;margin-bottom:8px;">' +
        '<option value="seen"' + (t.status === 'seen' ? ' selected' : '') + '>🔵 Seen / Investigating</option>' +
        '<option value="awaiting_evidence"' + (t.status === 'awaiting_evidence' ? ' selected' : '') + '>🟠 Awaiting Evidence</option>' +
        '<option value="dismissed"' + (t.status === 'dismissed' ? ' selected' : '') + '>⚫ Dismiss Report</option>' +
      '</select>' +
      '<input type="text" id="tm-status-note" class="mod-input" style="width:100%;margin-bottom:8px;" placeholder="Optional note sent to reporter..." />' +
      '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">' +
        '<label style="display:inline-flex;align-items:center;gap:5px;font-size:0.8rem;color:var(--muted);"><input type="checkbox" id="tm-status-dm" checked /> DM Reporter</label>' +
        '<button type="button" class="btn btn-ghost btn-sm" onclick="updateTicketStatusFromDetail()">Update Status</button>' +
      '</div>' +
    '</div>' +

    '<div style="background:rgba(16,185,129,0.06);border:1px solid rgba(16,185,129,0.35);border-radius:12px;padding:14px;margin-bottom:12px;">' +
      '<div style="font-size:0.78rem;font-weight:800;color:#34d399;text-transform:uppercase;margin-bottom:8px;">✅ Approve &amp; Blacklist</div>' +
      (t.linked_profile_id ? '<div style="margin-bottom:8px;"><button type="button" class="btn btn-success btn-sm" style="width:100%;" onclick="openScammerProfile(' + t.linked_profile_id + ')">Open Approved Scammer Profile #' + t.linked_profile_id + ' →</button></div>' : '') +
      '<div style="display:flex;gap:8px;margin-bottom:8px;">' +
        '<div style="flex:1;"><label class="field-lbl" style="font-size:0.7rem;">Threat Score (1-100)</label><input type="number" id="tm-app-score" class="mod-input" style="width:100%;min-width:0;" value="' + (t.auto_risk_score >= 50 ? t.auto_risk_score : 95) + '" min="1" max="100" /></div>' +
        '<div style="flex:1;"><label class="field-lbl" style="font-size:0.7rem;">Attach Profile ID (Opt)</label><input type="number" id="tm-app-profile" class="mod-input" style="width:100%;min-width:0;" value="' + esc(existingAttachId) + '" placeholder="New profile" /></div>' +
      '</div>' +
      '<input type="text" id="tm-app-reason" class="mod-input" style="width:100%;margin-bottom:8px;" value="' + esc(t.category) + '" placeholder="Final blacklist reason..." />' +
      '<div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;">' +
        '<div style="display:flex;gap:10px;font-size:0.78rem;color:var(--muted);">' +
          '<label style="display:inline-flex;align-items:center;gap:4px;"><input type="checkbox" id="tm-app-low" /> Low Blacklist</label>' +
          '<label style="display:inline-flex;align-items:center;gap:4px;"><input type="checkbox" id="tm-app-dm" checked /> DM Reporter</label>' +
        '</div>' +
        '<button type="button" class="btn btn-success btn-sm" onclick="approveTicketFromDetail()">🔨 Approve &amp; Blacklist</button>' +
      '</div>' +
    '</div>' +

    '<div style="background:#080b11;border:1px solid var(--border);border-radius:12px;padding:12px;">' +
      '<div style="font-size:0.76rem;font-weight:800;color:var(--muted);text-transform:uppercase;margin-bottom:6px;">📜 Ticket Audit Trail</div>' +
      '<div style="max-height:170px;overflow-y:auto;display:flex;flex-direction:column;gap:5px;font-size:0.76rem;">' +
        ((t.audit_history && t.audit_history.length) ? t.audit_history.map(function(a) {
          return '<div style="padding:5px 7px;background:#0d121d;border-radius:6px;"><strong>' + esc(a.action) + '</strong> by ' + esc(a.actor_name) + ' <span style="color:var(--muted);">(' + esc(fmtDate(a.created_at)) + ')</span></div>';
        }).join("") : '<div style="color:var(--muted);">No audit entries yet.</div>') +
      '</div>' +
    '</div>';
}

async function assignTicketFromDetail() {
  const sel = document.getElementById("tm-assign-sel");
  const opt = sel.options[sel.selectedIndex];
  const revId = sel.value;
  const revName = opt ? (opt.dataset.name || "") : "";
  const cleanRef = String(activeTicketRef).replace(/^#/, "");
  const res = await fetch(API_BASE + "/api/reviewer/tickets/" + encodeURIComponent(cleanRef) + "/assign", {
    method: "PATCH",
    headers: { "Content-Type": "application/json", Authorization: "Bearer " + currentToken },
    body: JSON.stringify({ reviewer_id: revId, reviewer_name: revName })
  });
  if (res.ok) await openTicketModal(activeTicketRef);
}

async function updateTicketStatusFromDetail() {
  const cleanRef = String(activeTicketRef).replace(/^#/, "");
  const res = await fetch(API_BASE + "/api/reviewer/tickets/" + encodeURIComponent(cleanRef) + "/status", {
    method: "PATCH",
    headers: { "Content-Type": "application/json", Authorization: "Bearer " + currentToken },
    body: JSON.stringify({
      status: document.getElementById("tm-status-sel").value,
      note: document.getElementById("tm-status-note").value.trim(),
      notify_reporter: document.getElementById("tm-status-dm").checked
    })
  });
  if (res.ok) await openTicketModal(activeTicketRef);
}

async function mergeDuplicateTicket(dupTicketNumber) {
  if (!confirm("Merge duplicate ticket " + dupTicketNumber + " into " + activeTicketData.ticket_number + "?")) return;
  const cleanRef = String(activeTicketRef).replace(/^#/, "");
  const res = await fetch(API_BASE + "/api/reviewer/tickets/" + encodeURIComponent(cleanRef) + "/merge", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: "Bearer " + currentToken },
    body: JSON.stringify({ duplicate_ticket_ref: dupTicketNumber })
  });
  if (res.ok) {
    await openTicketModal(activeTicketRef);
    loadReviewerInbox();
  }
}

async function approveTicketFromDetail() {
  const cleanRef = String(activeTicketRef).replace(/^#/, "");
  const attachVal = document.getElementById("tm-app-profile").value.trim();
  const res = await fetch(API_BASE + "/api/reviewer/tickets/" + encodeURIComponent(cleanRef) + "/approve", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: "Bearer " + currentToken },
    body: JSON.stringify({
      threat_score: parseInt(document.getElementById("tm-app-score").value, 10) || 95,
      reason: document.getElementById("tm-app-reason").value.trim(),
      low_blacklist: document.getElementById("tm-app-low").checked,
      attach_to_profile_id: attachVal ? parseInt(attachVal, 10) : null,
      notify_reporter: document.getElementById("tm-app-dm").checked
    })
  });
  if (res.ok) {
    await openTicketModal(activeTicketRef);
    loadReviewerInbox();
    loadReviewerProfiles();
    loadPublicStats();
    loadPublicRadar();
  } else {
    const err = await res.json().catch(() => ({}));
    alert(err.detail || "Failed to approve ticket.");
  }
}

// REVIEWER WORKSPACE TABS
function openReviewerTab(sub) {
  document.querySelectorAll(".page-view").forEach(function(v) { v.classList.remove("active"); });
  document.querySelectorAll(".top-tab").forEach(function(t) { t.classList.toggle("active", t.dataset.tab === "reviewer"); });
  document.getElementById("tab-reviewer").classList.add("active");
  loadReviewerTeam();
  switchRevSub(sub || "analytics");
}

function switchRevSub(sub) {
  document.querySelectorAll(".rev-subtab").forEach(function(b) {
    b.classList.toggle("active", b.dataset.revsub === sub);
  });
  document.querySelectorAll(".rev-subsec").forEach(function(s) {
    s.style.display = s.id === "rev-sub-" + sub ? "block" : "none";
  });
  if (sub === "analytics") loadReviewerAnalytics();
  if (sub === "inbox") loadReviewerInbox();
  if (sub === "graph") requestAnimationFrame(function() { loadScamGraph(); });
  if (sub === "profiles") loadReviewerProfiles();
  if (sub === "audit") loadAuditLogs();
}

async function loadReviewerTeam() {
  if (!currentToken) return;
  const res = await fetch(API_BASE + "/api/reviewer/team", {
    headers: { Authorization: "Bearer " + currentToken }
  }).catch(() => null);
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
  const day = (now.getUTCDay() + 6) % 7;
  const monday = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - day));
  if (mode === "last") monday.setUTCDate(monday.getUTCDate() - 7);
  const sunday = new Date(monday);
  sunday.setUTCDate(sunday.getUTCDate() + 6);
  document.getElementById("an-start").value = monday.toISOString().slice(0, 10);
  document.getElementById("an-end").value = sunday.toISOString().slice(0, 10);
  loadReviewerAnalytics();
}

async function loadReviewerAnalytics() {
  const s = document.getElementById("an-start").value;
  const e = document.getElementById("an-end").value;
  let qs = "";
  if (s && e) qs = "?start_date=" + encodeURIComponent(s) + "&end_date=" + encodeURIComponent(e);
  const res = await fetch(API_BASE + "/api/reviewer/analytics" + qs, {
    headers: { Authorization: "Bearer " + currentToken }
  }).catch(() => null);
  if (!res || !res.ok) return;
  const d = await res.json();

  document.getElementById("an-start").value = d.period_start;
  document.getElementById("an-end").value = d.period_end;
  document.getElementById("an-period-lbl").textContent = "Showing unique reports from " + d.period_start + " to " + d.period_end + " (each report counted once)";

  const c = d.counts || {};
  document.getElementById("kpi-total").textContent = c.total ?? 0;
  document.getElementById("kpi-queued").textContent = c.queued ?? 0;
  document.getElementById("kpi-seen").textContent = c.seen ?? 0;
  document.getElementById("kpi-awaiting").textContent = c.awaiting_evidence ?? 0;
  document.getElementById("kpi-approved").textContent = c.approved ?? 0;
  document.getElementById("kpi-dismissed").textContent = c.dismissed ?? 0;
  document.getElementById("an-merged-note").textContent = c.merged_duplicates ? ("Merged duplicate tickets excluded from unique count: " + c.merged_duplicates) : "";

  const trEl = document.getElementById("an-top-reasons");
  trEl.innerHTML = (d.top_reasons && d.top_reasons.length) ? d.top_reasons.map(function(r) {
    const pct = c.total ? Math.round((r.count / c.total) * 100) : 0;
    return '<div><div style="display:flex;justify-content:space-between;font-size:0.84rem;margin-bottom:3px;"><span>' + esc(r.reason) + '</span><strong>' + r.count + ' (' + pct + '%)</strong></div>' +
      '<div style="height:6px;background:#141c2c;border-radius:999px;overflow:hidden;"><div style="height:100%;width:' + pct + '%;background:#ef4444;"></div></div></div>';
  }).join("") : '<div style="color:var(--muted);font-size:0.84rem;">No reports in this period.</div>';

  const srcEl = document.getElementById("an-sources");
  srcEl.innerHTML = (d.source_breakdown && d.source_breakdown.length) ? d.source_breakdown.map(function(sItem) {
    return '<div style="display:flex;justify-content:space-between;padding:7px 10px;background:#0d121d;border-radius:8px;font-size:0.85rem;"><span>' + esc(sourceLabel(sItem.source)) + '</span><strong>' + sItem.count + '</strong></div>';
  }).join("") : '<div style="color:var(--muted);font-size:0.84rem;">No sources logged in this period.</div>';

  const wkEl = document.getElementById("an-workload");
  wkEl.innerHTML = (d.reviewer_workload && d.reviewer_workload.length) ? d.reviewer_workload.map(function(w) {
    return '<div style="background:#0d121d;border:1px solid var(--border);border-radius:10px;padding:11px;font-size:0.82rem;">' +
      '<div style="font-weight:800;font-size:0.9rem;margin-bottom:6px;">' + esc(w.reviewer_name) + '</div>' +
      '<div>Open Assigned: <strong>' + w.open_assigned + '</strong></div>' +
      '<div style="color:#34d399;">Approved: <strong>' + w.approved + '</strong></div>' +
      '<div style="color:var(--muted);">Dismissed: <strong>' + w.dismissed + '</strong></div>' +
      '<div style="color:#a5b4fc;">Messages Sent: <strong>' + w.messages_sent + '</strong></div>' +
    '</div>';
  }).join("") : '<div style="color:var(--muted);font-size:0.84rem;">No reviewer activity recorded in this period.</div>';
}

function debouncedInbox() {
  clearTimeout(inboxTimer);
  inboxTimer = setTimeout(loadReviewerInbox, 250);
}

async function loadReviewerInbox() {
  const box = document.getElementById("inb-list");
  const params = new URLSearchParams();
  const q = document.getElementById("inb-q").value.trim();
  const st = document.getElementById("inb-status").value;
  const src = document.getElementById("inb-source").value;
  const asg = document.getElementById("inb-assigned").value;
  if (q) params.set("q", q);
  if (st) params.set("status", st);
  if (src) params.set("source", src);
  if (asg) params.set("assigned_to", asg);

  const res = await fetch(API_BASE + "/api/reviewer/tickets?" + params.toString(), {
    headers: { Authorization: "Bearer " + currentToken }
  }).catch(() => null);
  if (!res || !res.ok) {
    box.innerHTML = '<div style="color:#f87171;">❌ Failed to load ticket inbox.</div>';
    return;
  }
  const rows = await res.json();
  if (!rows.length) {
    box.innerHTML = '<div style="color:var(--muted);">No tickets match your current filters.</div>';
    return;
  }
  box.innerHTML = rows.map(function(t) {
    return '<div class="ticket-card ' + (t.status === 'queued' ? 'is-queued' : '') + '" onclick="openTicketModal(\'' + esc(t.ticket_number) + '\')">' +
      '<div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;">' +
        '<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">' +
          '<strong style="color:#fca5a5;">' + esc(t.ticket_number) + '</strong>' +
          statusBadge(t.status) +
          '<span class="plat-pill">' + esc(sourceLabel(t.source)) + '</span>' +
          '<span class="plat-pill">' + esc(t.platform.toUpperCase()) + '</span>' +
          (t.duplicate_count > 0 ? '<span class="st-badge st-awaiting_evidence">⚠️ ' + t.duplicate_count + ' Dupe(s)</span>' : '') +
        '</div>' +
        '<span style="font-size:0.78rem;color:var(--muted);">' + esc(fmtDate(t.created_at)) + '</span>' +
      '</div>' +
      '<div style="font-weight:750;font-size:0.94rem;">' + esc(t.category) + ' — ' + esc(t.target_name || t.target_id) + ' <code class="code-pill">' + esc(t.target_id) + '</code></div>' +
      '<div style="display:flex;gap:14px;flex-wrap:wrap;font-size:0.8rem;color:var(--muted);">' +
        '<span>Reporter: <strong>' + esc(t.reporter_name || t.reporter_id) + '</strong></span>' +
        '<span>Assigned: <strong>' + esc(t.assigned_reviewer_name || "Unassigned") + '</strong></span>' +
        '<span>📸 ' + t.evidence_count + '</span>' +
        '<span>💬 ' + t.message_count + '</span>' +
      '</div>' +
    '</div>';
  }).join("");
}

// =========================================================================
// BAITNET INTERACTIVE SCAM GRAPH (CANVAS + TOUCH + SYNDICATE CLUSTERS)
// =========================================================================
function resizeBaitNetCanvas() {
  const canvas = document.getElementById("baitnet-canvas");
  if (!canvas || !canvas.parentElement) return;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = canvas.parentElement.clientWidth || 600;
  const h = canvas.parentElement.clientHeight || 460;
  canvas.width = w * dpr;
  canvas.height = h * dpr;
  drawBaitNetGraph();
}

window.addEventListener("resize", function() {
  if (document.getElementById("rev-sub-graph").style.display !== "none") {
    resizeBaitNetCanvas();
  }
});

async function loadScamGraph(centerProfileId) {
  if (!currentToken) return;
  const q = document.getElementById("graph-search").value.trim();
  const incTactics = document.getElementById("graph-tactics").checked;
  const params = new URLSearchParams();
  if (centerProfileId) params.set("center_profile_id", String(centerProfileId));
  if (q) params.set("q", q);
  if (incTactics) params.set("include_tactics", "true");

  document.getElementById("graph-meta-lbl").textContent = "⏳ Loading BaitNet graph...";
  const res = await fetch(API_BASE + "/api/reviewer/graph?" + params.toString(), {
    headers: { Authorization: "Bearer " + currentToken }
  }).catch(() => null);
  if (!res || !res.ok) {
    document.getElementById("graph-meta-lbl").textContent = "❌ Could not load BaitNet graph.";
    return;
  }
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
    const nodeObj = {
      key: n.key,
      type: n.type,
      label: n.label,
      risk_score: n.risk_score,
      meta: n.meta || {},
      x: Math.cos(angle) * rad,
      y: Math.sin(angle) * rad,
      vx: 0,
      vy: 0,
      r: n.type === "profile" ? 13 : (n.type === "domain" ? 10 : 8)
    };
    graphNodeMap[n.key] = nodeObj;
    return nodeObj;
  });
  graphEdges = (data.edges || []).filter(function(e) {
    return graphNodeMap[e.source] && graphNodeMap[e.target];
  });

  document.getElementById("graph-meta-lbl").textContent =
    "Showing " + graphNodes.length + " of " + data.total_nodes + " nodes • " + graphEdges.length + " links • " + graphClusters.length + " Syndicate Ring(s)";

  renderGraphClusters();
  bindBaitNetEvents();
  resizeBaitNetCanvas();
  runGraphLayoutSteps(120);
  if (graphSelectedKey && graphNodeMap[graphSelectedKey]) {
    inspectGraphNode(graphNodeMap[graphSelectedKey]);
  }
}

function resetGraphFilter() {
  document.getElementById("graph-search").value = "";
  graphHighlightSet = null;
  loadScamGraph();
}

async function rebuildScamGraph() {
  document.getElementById("graph-meta-lbl").textContent = "⏳ Rebuilding full BaitNet index...";
  const res = await fetch(API_BASE + "/api/reviewer/graph/rebuild", {
    method: "POST",
    headers: { Authorization: "Bearer " + currentToken }
  }).catch(() => null);
  if (res && res.ok) {
    await loadScamGraph();
    loadPublicRadar();
  }
}

function focusGraphProfile(profileId) {
  closeProfileModal();
  openReviewerTab("graph");
  setTimeout(function() { loadScamGraph(profileId); }, 60);
}

function focusGraphCluster(idx) {
  const c = graphClusters[idx];
  if (!c) return;
  graphHighlightSet = new Set(c.node_keys);
  drawBaitNetGraph();
}

function renderGraphClusters() {
  const el = document.getElementById("graph-clusters-list");
  if (!graphClusters.length) {
    el.innerHTML = '<div style="color:var(--muted);font-size:0.8rem;">No multi-profile syndicate rings detected yet. Link accounts or approve shared scam domains to grow the web!</div>';
    return;
  }
  el.innerHTML = graphClusters.map(function(c, idx) {
    return '<div style="background:#0d121d;border:1px solid var(--border);border-radius:9px;padding:9px;cursor:pointer;" onclick="focusGraphCluster(' + idx + ')">' +
      '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;">' +
        '<strong style="color:#fca5a5;font-size:0.83rem;">' + esc(c.cluster_id) + '</strong>' +
        '<span class="plat-pill">' + c.profile_count + ' profile(s)</span>' +
      '</div>' +
      '<div style="font-size:0.75rem;color:var(--muted);">Accounts: ' + c.account_count + ' • Domains: ' + c.domain_count + ' • Avatars: ' + c.shared_avatar_count + '</div>' +
      (c.profiles.length ? '<div style="font-size:0.75rem;color:#cbd5e1;margin-top:3px;">' + esc(c.profiles.join(", ")) + '</div>' : '') +
    '</div>';
  }).join("");
}

function runGraphLayoutSteps(steps) {
  if (graphSimRunning) return;
  graphSimRunning = true;
  let tick = 0;

  function step() {
    const nLen = graphNodes.length;
    for (let i = 0; i < nLen; i++) {
      const a = graphNodes[i];
      a.vx += -a.x * 0.008;
      a.vy += -a.y * 0.008;
      for (let j = i + 1; j < nLen; j++) {
        const b = graphNodes[j];
        let dx = b.x - a.x;
        let dy = b.y - a.y;
        let dist2 = dx * dx + dy * dy + 0.01;
        if (dist2 < 28000) {
          const force = 420 / dist2;
          const dist = Math.sqrt(dist2);
          const fx = (dx / dist) * force;
          const fy = (dy / dist) * force;
          a.vx -= fx; a.vy -= fy;
          b.vx += fx; b.vy += fy;
        }
      }
    }
    for (let k = 0; k < graphEdges.length; k++) {
      const e = graphEdges[k];
      const s = graphNodeMap[e.source];
      const t = graphNodeMap[e.target];
      if (!s || !t) continue;
      const dx = t.x - s.x;
      const dy = t.y - s.y;
      const dist = Math.sqrt(dx * dx + dy * dy) || 1;
      const targetLen = 78;
      const pull = (dist - targetLen) * 0.045;
      const fx = (dx / dist) * pull;
      const fy = (dy / dist) * pull;
      s.vx += fx; s.vy += fy;
      t.vx -= fx; t.vy -= fy;
    }
    for (let i = 0; i < nLen; i++) {
      const n = graphNodes[i];
      if (n === graphDragNode) continue;
      n.vx *= 0.82;
      n.vy *= 0.82;
      n.x += n.vx;
      n.y += n.vy;
    }
    drawBaitNetGraph();
    tick++;
    if (tick < steps) {
      requestAnimationFrame(step);
    } else {
      graphSimRunning = false;
    }
  }
  requestAnimationFrame(step);
}

function drawBaitNetGraph() {
  const canvas = document.getElementById("baitnet-canvas");
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = canvas.width / dpr;
  const h = canvas.height / dpr;

  ctx.save();
  ctx.scale(dpr, dpr);
  ctx.clearRect(0, 0, w, h);
  ctx.translate(w / 2 + graphCam.x, h / 2 + graphCam.y);
  ctx.scale(graphCam.zoom, graphCam.zoom);

  for (let i = 0; i < graphEdges.length; i++) {
    const e = graphEdges[i];
    const s = graphNodeMap[e.source];
    const t = graphNodeMap[e.target];
    if (!s || !t) continue;
    const dimmed = graphHighlightSet && !(graphHighlightSet.has(s.key) && graphHighlightSet.has(t.key));
    ctx.strokeStyle = dimmed ? "rgba(148,163,184,0.07)" : "rgba(148,163,184,0.32)";
    ctx.lineWidth = dimmed ? 1 : 1.4;
    ctx.beginPath();
    ctx.moveTo(s.x, s.y);
    ctx.lineTo(t.x, t.y);
    ctx.stroke();
  }

  for (let i = 0; i < graphNodes.length; i++) {
    const n = graphNodes[i];
    const dimmed = graphHighlightSet && !graphHighlightSet.has(n.key);
    ctx.globalAlpha = dimmed ? 0.18 : 1;
    ctx.fillStyle = NODE_COLORS[n.type] || "#94a3b8";
    ctx.beginPath();
    ctx.arc(n.x, n.y, n.r, 0, Math.PI * 2);
    ctx.fill();

    if (n.key === graphSelectedKey) {
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 2.5;
      ctx.stroke();
    }

    if (n.type === "profile" || n.type === "domain" || n.key === graphSelectedKey || graphCam.zoom > 1.2) {
      ctx.fillStyle = "#e2e8f0";
      ctx.font = "600 10px -apple-system, BlinkMacSystemFont, sans-serif";
      ctx.fillText(n.label.slice(0, 22), n.x + n.r + 4, n.y + 3);
    }
  }
  ctx.restore();
}

function screenToGraph(clientX, clientY) {
  const canvas = document.getElementById("baitnet-canvas");
  const rect = canvas.getBoundingClientRect();
  const x = clientX - rect.left;
  const y = clientY - rect.top;
  return {
    x: (x - rect.width / 2 - graphCam.x) / graphCam.zoom,
    y: (y - rect.height / 2 - graphCam.y) / graphCam.zoom
  };
}

function hitTestGraphNode(gx, gy) {
  for (let i = graphNodes.length - 1; i >= 0; i--) {
    const n = graphNodes[i];
    const dx = gx - n.x;
    const dy = gy - n.y;
    if (dx * dx + dy * dy <= (n.r + 6) * (n.r + 6)) return n;
  }
  return null;
}

function inspectGraphNode(n) {
  graphSelectedKey = n.key;
  const conns = graphEdges.filter(function(e) { return e.source === n.key || e.target === n.key; }).map(function(e) {
    const otherKey = e.source === n.key ? e.target : e.source;
    const other = graphNodeMap[otherKey];
    return '<div style="font-size:0.78rem;padding:4px 0;border-bottom:1px solid var(--border);">' +
      '<span style="color:#a5b4fc;">' + esc(e.relation) + '</span> → <strong>' + esc(other ? other.label : otherKey) + '</strong></div>';
  });
  let actionBtn = "";
  if (n.type === "profile" && n.meta && n.meta.profile_id) {
    actionBtn = '<button type="button" class="btn btn-danger btn-sm" style="margin-top:8px;width:100%;" onclick="openScammerProfile(' + n.meta.profile_id + ')">Open Scammer Profile #' + n.meta.profile_id + ' →</button>';
  }
  document.getElementById("graph-inspector").innerHTML =
    '<div style="font-weight:800;font-size:0.95rem;color:#fff;margin-bottom:3px;">' + esc(n.label) + '</div>' +
    '<div style="font-size:0.76rem;color:var(--muted);margin-bottom:8px;">Type: <code class="code-pill">' + esc(n.type.toUpperCase()) + '</code> • Connections: ' + conns.length + '</div>' +
    '<div style="max-height:140px;overflow-y:auto;">' + (conns.join("") || "No edges") + '</div>' +
    actionBtn;
  drawBaitNetGraph();
}

function bindBaitNetEvents() {
  if (graphBound) return;
  const canvas = document.getElementById("baitnet-canvas");
  if (!canvas) return;
  graphBound = true;

  canvas.addEventListener("pointerdown", function(e) {
    canvas.setPointerCapture(e.pointerId);
    const pt = screenToGraph(e.clientX, e.clientY);
    const hit = hitTestGraphNode(pt.x, pt.y);
    graphLastPtr = { x: e.clientX, y: e.clientY };
    graphMoved = false;
    if (hit) {
      graphDragNode = hit;
    } else {
      graphPanning = true;
    }
  });

  canvas.addEventListener("pointermove", function(e) {
    const dx = e.clientX - graphLastPtr.x;
    const dy = e.clientY - graphLastPtr.y;
    if (Math.abs(dx) + Math.abs(dy) > 3) graphMoved = true;
    graphLastPtr = { x: e.clientX, y: e.clientY };
    if (graphDragNode) {
      graphDragNode.x += dx / graphCam.zoom;
      graphDragNode.y += dy / graphCam.zoom;
      drawBaitNetGraph();
    } else if (graphPanning) {
      graphCam.x += dx;
      graphCam.y += dy;
      drawBaitNetGraph();
    }
  });

  canvas.addEventListener("pointerup", function(e) {
    if (!graphMoved && graphDragNode) {
      inspectGraphNode(graphDragNode);
    } else if (!graphMoved && graphPanning) {
      graphHighlightSet = null;
      drawBaitNetGraph();
    }
    graphDragNode = null;
    graphPanning = false;
  });

  canvas.addEventListener("wheel", function(e) {
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.12 : 0.9;
    graphCam.zoom = Math.max(0.35, Math.min(2.8, graphCam.zoom * factor));
    drawBaitNetGraph();
  }, { passive: false });
}

// =========================================================================
// BLACKLIST DIRECTORY & FULL SCAMMER PROFILES
// =========================================================================
function toggleManualBlacklistBox() {
  const box = document.getElementById("manual-bl-box");
  box.style.display = box.style.display === "none" ? "block" : "none";
}

function debouncedProfiles() {
  clearTimeout(profilesTimer);
  profilesTimer = setTimeout(loadReviewerProfiles, 250);
}

async function loadReviewerProfiles() {
  const grid = document.getElementById("rev-cards-grid");
  grid.innerHTML = '<div style="color:var(--muted);">⏳ Loading blacklisted scammer profiles...</div>';
  const q = document.getElementById("rev-search").value.trim();
  const inc = document.getElementById("rev-include-removed").checked;
  const res = await fetch(API_BASE + "/api/reviewer/profiles?q=" + encodeURIComponent(q) + "&include_removed=" + (inc ? "true" : "false"), {
    headers: { Authorization: "Bearer " + currentToken }
  }).catch(() => null);
  if (!res || !res.ok) {
    grid.innerHTML = '<div style="color:#f87171;">❌ Could not load blacklist directory.</div>';
    return;
  }
  const list = await res.json();
  if (!list.length) {
    grid.innerHTML = '<div style="color:var(--muted);">No matching scammer profiles found.</div>';
    return;
  }
  grid.innerHTML = list.map(function(u) {
    const initials = (u.display_name || "BB").slice(0, 2).toUpperCase();
    const pfp = u.avatar_url
      ? '<img src="' + esc(u.avatar_url) + '" alt="" style="width:42px;height:42px;border-radius:50%;object-fit:cover;border:2px solid #ef4444;" />'
      : '<div class="srv-pill-fb" style="width:42px;height:42px;border:2px solid #ef4444;">' + esc(initials) + '</div>';
    const accBadges = (u.linked_accounts || []).map(function(a) {
      return '<span class="plat-pill">' + esc(a.platform.toUpperCase()) + ': ' + esc(a.account_name || a.account_id) + '</span>';
    }).join("");
    return '<div style="background:#080b11;border:1px solid var(--border);border-radius:14px;padding:14px;display:flex;flex-direction:column;gap:9px;cursor:pointer;" onclick="openScammerProfile(' + u.id + ')">' +
      '<div style="display:flex;align-items:center;justify-content:space-between;gap:10px;">' +
        '<div style="display:flex;align-items:center;gap:10px;min-width:0;">' +
          pfp +
          '<div style="min-width:0;">' +
            '<div style="font-weight:800;font-size:0.94rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">' + esc(u.display_name) + '</div>' +
            '<code class="code-pill" style="font-size:0.74rem;">' + esc(u.primary_key) + '</code>' +
          '</div>' +
        '</div>' +
        '<span class="threat-badge">' + u.threat_score + '/100</span>' +
      '</div>' +
      '<div style="display:flex;flex-wrap:wrap;gap:5px;">' + (accBadges || '<span style="color:var(--muted);font-size:0.75rem;">No linked accounts</span>') + '</div>' +
      '<div style="font-size:0.83rem;color:#e2e8f0;background:#0d121d;padding:8px 10px;border-radius:8px;overflow-wrap:anywhere;">' + esc(u.primary_reason) + '</div>' +
      '<div style="display:flex;justify-content:space-between;font-size:0.75rem;color:var(--muted);">' +
        '<span>' + (u.source_ticket_number ? 'Ticket: ' + esc(u.source_ticket_number) : 'Legacy / Direct') + '</span>' +
        '<span>Status: ' + esc(u.status.toUpperCase()) + ' • View Profile →</span>' +
      '</div>' +
    '</div>';
  }).join("");
}

function closeProfileModal() {
  document.getElementById("profile-modal").classList.remove("open");
  revokeBlobUrls();
  activeProfileId = null;
}

async function openScammerProfile(profileRef) {
  revokeBlobUrls();
  document.getElementById("profile-modal").classList.add("open");
  const res = await fetch(API_BASE + "/api/reviewer/profiles/" + encodeURIComponent(profileRef), {
    headers: { Authorization: "Bearer " + currentToken }
  }).catch(() => null);
  if (!res || !res.ok) {
    document.getElementById("pm-name").textContent = "Failed to load profile";
    return;
  }
  const p = await res.json();
  activeProfileId = p.id;

  const initials = (p.display_name || "BB").slice(0, 2).toUpperCase();
  document.getElementById("pm-avatar").innerHTML = p.avatar_url
    ? '<img src="' + esc(p.avatar_url) + '" alt="" style="width:48px;height:48px;border-radius:50%;object-fit:cover;border:2px solid #ef4444;" />'
    : '<div class="srv-pill-fb" style="width:48px;height:48px;border:2px solid #ef4444;">' + esc(initials) + '</div>';
  document.getElementById("pm-name").textContent = p.display_name + " (Profile #" + p.id + ")";
  document.getElementById("pm-score").textContent = p.threat_score + "/100";
  document.getElementById("pm-status").textContent = p.status.toUpperCase();
  document.getElementById("pm-status").className = "st-badge " + (p.status === "active" ? "st-approved" : "st-dismissed");
  document.getElementById("pm-sub").innerHTML = 'Primary Key: <code class="code-pill">' + esc(p.primary_key) + '</code> • Created: ' + esc(fmtDate(p.created_at));

  document.getElementById("pm-record").innerHTML =
    '<div style="margin-bottom:6px;"><strong>Primary Reason:</strong> ' + esc(p.primary_reason) + '</div>' +
    '<div style="margin-bottom:6px;"><strong>Offenses Logged:</strong> ' + p.offense_count + 'x</div>' +
    '<div style="margin-bottom:6px;"><strong>Approved By:</strong> ' + esc(p.approved_by_name || "Legacy / System") + '</div>' +
    '<div style="margin-bottom:6px;"><strong>Original Reporter:</strong> ' + esc(p.original_reporter_name || p.original_reporter_id || "Legacy / System") + '</div>' +
    '<div><strong>Original Report:</strong> ' +
      (p.source_ticket_number ? '<button type="button" class="btn btn-ghost btn-sm" style="padding:2px 8px;min-height:24px;" onclick="closeProfileModal(); openTicketModal(\'' + esc(p.source_ticket_number) + '\')">' + esc(p.source_ticket_number) + ' →</button>' : 'Direct / Legacy Entry') +
    '</div>';

  document.getElementById("pm-accounts").innerHTML = (p.linked_accounts && p.linked_accounts.length)
    ? p.linked_accounts.map(function(a) {
        const url = safeUrl(a.profile_url);
        return '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;padding:7px 10px;background:#0d121d;border-radius:8px;font-size:0.83rem;">' +
          '<div><strong style="color:#93c5fd;">[' + esc(a.platform.toUpperCase()) + ']</strong> <code class="code-pill">' + esc(a.account_id) + '</code> ' +
          (a.account_name ? '<span>(' + esc(a.account_name) + ')</span>' : '') +
          (url ? ' <a href="' + esc(url) + '" target="_blank" rel="noopener" style="color:#60a5fa;">↗</a>' : '') +
          '</div>' +
          '<button type="button" class="btn btn-ghost btn-sm" style="padding:2px 7px;min-height:24px;color:#f87171;" onclick="removeProfileLinkedAccount(' + p.id + ', ' + a.id + ')">✕</button>' +
        '</div>';
      }).join("")
    : '<div style="color:var(--muted);font-size:0.82rem;">No linked accounts attached yet.</div>';

  const evBox = document.getElementById("pm-evidence");
  evBox.innerHTML = renderEvidenceCards(p.evidence);
  loadProtectedEvidenceImages(evBox, "/api/profile-evidence/", p.evidence);

  document.getElementById("pm-actions").innerHTML =
    '<button type="button" class="btn btn-primary btn-sm" onclick="focusGraphProfile(' + p.id + ')">🕸️ View in BaitNet Scam Graph</button>' +
    (p.status === "active"
      ? '<button type="button" class="btn btn-success btn-sm" onclick="unblacklistFromProfile(\'' + esc(p.primary_key) + '\')">✅ Unblacklist Profile</button>'
      : '<div style="color:var(--muted);font-size:0.83rem;">This profile is currently removed/unblacklisted.</div>');

  document.getElementById("pm-audit").innerHTML = (p.audit_history && p.audit_history.length)
    ? p.audit_history.map(function(a) {
        return '<div style="padding:7px 9px;background:#0d121d;border-radius:8px;font-size:0.78rem;">' +
          '<div><strong>' + esc(a.action) + '</strong> by ' + esc(a.actor_name) + '</div>' +
          '<div style="color:var(--muted);font-size:0.72rem;">' + esc(a.entity_type) + ' ' + esc(a.entity_id) + ' • ' + esc(fmtDate(a.created_at)) + '</div>' +
        '</div>';
      }).join("")
    : '<div style="color:var(--muted);font-size:0.82rem;">No audit events recorded.</div>';
}

async function addProfileLinkedAccount() {
  if (!activeProfileId) return;
  const msg = document.getElementById("pm-add-msg");
  const res = await fetch(API_BASE + "/api/reviewer/profiles/" + activeProfileId + "/accounts", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: "Bearer " + currentToken },
    body: JSON.stringify({
      platform: document.getElementById("pm-add-plat").value,
      account_id: document.getElementById("pm-add-id").value.trim(),
      account_name: document.getElementById("pm-add-name").value.trim()
    })
  });
  const data = await res.json().catch(() => ({}));
  if (res.ok) {
    msg.style.color = "#34d399";
    msg.textContent = "✅ Account attached!";
    document.getElementById("pm-add-id").value = "";
    document.getElementById("pm-add-name").value = "";
    await openScammerProfile(activeProfileId);
    loadReviewerProfiles();
  } else {
    msg.style.color = "#f87171";
    msg.textContent = "❌ " + (data.detail || "Could not attach account.");
  }
}

async function removeProfileLinkedAccount(profileId, accId) {
  if (!confirm("Remove this linked account from the profile?")) return;
  const res = await fetch(API_BASE + "/api/reviewer/profiles/" + profileId + "/accounts/" + accId, {
    method: "DELETE",
    headers: { Authorization: "Bearer " + currentToken }
  });
  if (res.ok) {
    await openScammerProfile(profileId);
    loadReviewerProfiles();
  }
}

async function uploadProfileEvidence() {
  if (!activeProfileId) return;
  const linkOrNote = document.getElementById("pm-ev-link").value.trim();
  const files = Array.from(document.getElementById("pm-ev-files").files || []);
  if (!linkOrNote && !files.length) return;
  const fd = new FormData();
  if (/^https?:\/\//i.test(linkOrNote)) {
    fd.append("evidence_links", linkOrNote);
  } else if (linkOrNote) {
    fd.append("note", linkOrNote);
  }
  files.forEach(function(f) { fd.append("files", f); });
  const res = await fetch(API_BASE + "/api/reviewer/profiles/" + activeProfileId + "/evidence", {
    method: "POST",
    headers: { Authorization: "Bearer " + currentToken },
    body: fd
  });
  if (res.ok) {
    document.getElementById("pm-ev-link").value = "";
    document.getElementById("pm-ev-files").value = "";
    await openScammerProfile(activeProfileId);
  }
}

async function unblacklistFromProfile(primaryKey) {
  if (!confirm("Unblacklist " + primaryKey + "?")) return;
  const res = await fetch(API_BASE + "/api/reviewer/unblacklist/" + encodeURIComponent(primaryKey), {
    method: "POST",
    headers: { Authorization: "Bearer " + currentToken }
  });
  if (res.ok) {
    closeProfileModal();
    loadReviewerProfiles();
    loadPublicStats();
    loadPublicRadar();
  }
}

async function reviewerAddBlacklist() {
  const target_id = document.getElementById("rev-target").value.trim();
  if (!target_id) return;
  const res = await fetch(API_BASE + "/api/blacklist", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: "Bearer " + currentToken },
    body: JSON.stringify({
      platform: document.getElementById("rev-platform").value,
      target_id: target_id,
      score: parseInt(document.getElementById("rev-score").value, 10) || 95,
      reason: document.getElementById("rev-reason").value.trim()
    })
  });
  if (res.ok) {
    document.getElementById("rev-target").value = "";
    document.getElementById("rev-reason").value = "";
    loadReviewerProfiles();
    loadPublicStats();
    loadPublicRadar();
  }
}

async function loadAuditLogs() {
  const box = document.getElementById("aud-list");
  const et = document.getElementById("aud-type").value;
  const eid = document.getElementById("aud-id").value.trim();
  const params = new URLSearchParams();
  if (et) params.set("entity_type", et);
  if (eid) params.set("entity_id", eid);
  const res = await fetch(API_BASE + "/api/reviewer/audit-logs?" + params.toString(), {
    headers: { Authorization: "Bearer " + currentToken }
  }).catch(() => null);
  if (!res || !res.ok) {
    box.innerHTML = '<div style="color:#f87171;">❌ Failed to load audit logs.</div>';
    return;
  }
  const rows = await res.json();
  box.innerHTML = rows.length ? rows.map(function(a) {
    return '<div style="display:flex;justify-content:space-between;flex-wrap:wrap;gap:8px;padding:9px 12px;background:#080b11;border:1px solid var(--border);border-radius:9px;font-size:0.82rem;">' +
      '<div><strong style="color:#fca5a5;">' + esc(a.action) + '</strong> on <code class="code-pill">' + esc(a.entity_type + ' ' + a.entity_id) + '</code> by <strong>' + esc(a.actor_name) + '</strong>' +
      '<div style="color:var(--muted);font-size:0.75rem;">' + esc(JSON.stringify(a.details || {})) + '</div></div>' +
      '<div style="color:var(--muted);font-size:0.76rem;">' + esc(fmtDate(a.created_at)) + '</div>' +
    '</div>';
  }).join("") : '<div style="color:var(--muted);">No audit entries found.</div>';
}

// OWNER TOOLS
async function checkOwnerAccess() {
  const res = await fetch(API_BASE + "/api/blacklist", {
    headers: { Authorization: "Bearer " + currentToken }
  }).catch(() => null);
  if (!res || !res.ok) return;
  const rows = await res.json();
  document.getElementById("sb-owner-wrap").style.display = "block";
  document.getElementById("rev-owner-embed-box").style.display = "block";
  document.getElementById("bl-list").innerHTML = rows.length ? rows.map(function(r) {
    return '<div style="display:flex;justify-content:space-between;align-items:center;gap:10px;padding:9px 12px;background:#080b11;border:1px solid var(--border);border-radius:9px;">' +
      '<span><strong style="color:#fca5a5;">[' + esc(r.platform.toUpperCase()) + ']</strong> <code class="code-pill">' + esc(r.target_id) + '</code> — ' + esc(r.reason || 'No reason') + '</span>' +
      '<div style="display:flex;align-items:center;gap:10px;flex-shrink:0;">' +
        '<strong style="color:#f87171;">' + r.score + '/100</strong>' +
        '<button class="btn btn-ghost btn-sm" style="padding:4px 9px;color:#f87171;" onclick="deleteBlacklistEntry(' + r.id + ')">🗑️</button>' +
      '</div>' +
    '</div>';
  }).join("") : '<div style="color:var(--muted);">No blacklist entries yet.</div>';
}

async function addBlacklistEntry() {
  const target_id = document.getElementById("bl-target").value.trim();
  if (!target_id) return;
  const res = await fetch(API_BASE + "/api/blacklist", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: "Bearer " + currentToken },
    body: JSON.stringify({
      platform: document.getElementById("bl-platform").value,
      target_id: target_id,
      score: parseInt(document.getElementById("bl-score").value, 10) || 95,
      reason: document.getElementById("bl-reason").value.trim()
    })
  });
  if (res.ok) {
    document.getElementById("bl-target").value = "";
    document.getElementById("bl-reason").value = "";
    checkOwnerAccess();
    loadPublicStats();
    loadPublicRadar();
  }
}

async function deleteBlacklistEntry(id) {
  const res = await fetch(API_BASE + "/api/blacklist/" + id, {
    method: "DELETE",
    headers: { Authorization: "Bearer " + currentToken }
  });
  if (res.ok) {
    checkOwnerAccess();
    loadPublicStats();
    loadPublicRadar();
  }
}

async function sendOwnerEmbed() {
  const status = document.getElementById("emb-status");
  const channel_id = document.getElementById("emb-chan").value.trim();
  const title = document.getElementById("emb-title").value.trim();
  const description = document.getElementById("emb-desc").value.trim();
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
      image_url: document.getElementById("emb-img").value.trim()
    })
  });
  if (res.ok) {
    status.style.color = "#34d399";
    status.textContent = "✅ Embed sent to Discord!";
    document.getElementById("emb-title").value = "";
    document.getElementById("emb-desc").value = "";
  } else {
    const err = await res.json().catch(() => ({}));
    status.style.color = "#f87171";
    status.textContent = "❌ " + (err.detail || "Failed to send embed.");
  }
}
