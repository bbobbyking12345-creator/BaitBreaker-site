// Giveaways: owner-only page in the Threat Team workspace.
// The rules are checked by the API, never here; this page only shows the answers.

const GW_RULE_IDS = ["require_bot_server", "allow_server_mods", "min_server_members", "block_alts", "min_account_days", "min_join_days", "block_blacklisted",
  "min_invites", "required_role_id", "blocked_role_id", "invite_bonus", "invite_cap", "invite_min_account_days", "booster_bonus",
  "bonus_role_id", "bonus_role_entries"];

let gwData = { giveaways: [], servers: [], default_server: "", default_rules: {} };
let gwEditing = null;   // giveaway being edited, or null when making a new one
let gwOpenId = null;
let gwPollTimer = null;
let gwCheckedUser = null;

function gwEl(id) { return document.getElementById("gw-" + id); }

function gwStatus(text, kind) {
  const el = gwEl("status");
  el.textContent = text || "";
  el.className = "gw-status" + (kind ? " is-" + kind : "");

}

async function gwApi(method, path, body) {
  const opts = { method: method, headers: { Authorization: "Bearer " + currentToken } };
  if (body) { opts.headers["Content-Type"] = "application/json"; opts.body = JSON.stringify(body); }
  const res = await fetch(API_BASE + "/api/owner/giveaways" + path, opts).catch(() => null);
  if (!res) throw new Error("Couldn't reach BaitBreaker. Try again in a moment.");
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(typeof data.detail === "string" ? data.detail : "Something went wrong (" + res.status + ").");
  return data;
}

async function loadGiveaways() {
  if (!currentToken || !currentIsOwner) return;
  try {
    gwData = await gwApi("GET", "");
  } catch (e) {
    gwEl("list").innerHTML = '<div class="gw-empty">' + esc(e.message) + '</div>';
    return;
  }
  gwRenderList();
  if (gwOpenId) await gwOpenDetail(gwOpenId);
}

function gwDrawing(g) { return g.status === "active" && new Date(g.ends_at) <= new Date() || g.reroll_pending > 0; }

function gwBadge(g) {
  if (gwDrawing(g)) return '<span class="st-badge st-seen">⏳ Drawing</span>';
  if (g.status === "active") return '<span class="st-badge st-approved">● Live</span>';
  if (g.announce_failed) return '<span class="st-badge st-awaiting_evidence">⚠️ Not announced</span>';
  return '<span class="st-badge st-dismissed">' + (g.status === "cancelled" ? "Cancelled" : "Ended") + '</span>';
}

function gwRenderList() {
  const rows = gwData.giveaways;
  gwEl("list").innerHTML = rows.length ? rows.map(function(g) {
    return '<button type="button" class="gw-item' + (g.id === gwOpenId ? " is-open" : "") + '" data-gw-open="' + g.id + '">' +
      '<span class="gw-item-main"><strong>' + esc(g.prize) + '</strong><span>' + (g.status === "active" ? "Ends " : "Ended ") + esc(fmtDate(g.status === "active" ? g.ends_at : g.ended_at)) + '</span></span>' +
      '<span class="gw-item-side"><span>' + g.entry_count + (g.entry_count === 1 ? " person" : " people") + '</span>' + gwBadge(g) + '</span></button>';
  }).join("") : '<div class="gw-empty">No giveaways yet. Press <strong>+ New giveaway</strong> to post your first one.</div>';

  gwEl("check-card").style.display = rows.length ? "" : "none";
  const sel = gwEl("check-gid"), before = sel.value;
  sel.innerHTML = rows.map(function(g) { return '<option value="' + g.id + '">' + esc(g.prize) + (g.status === "active" ? "" : " (ended)") + '</option>'; }).join("");
  if (rows.some(function(g) { return String(g.id) === before; })) sel.value = before;

  // The bot draws within about half a minute, so keep looking until it's done.
  clearTimeout(gwPollTimer);
  if (rows.some(gwDrawing)) gwPollTimer = setTimeout(function() {
    if (document.getElementById("rev-sub-giveaways").offsetParent) loadGiveaways();
  }, 8000);
}

// ------------------------------------------------------------------- form

function gwSetEnds(date) {
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
  gwEl("ends").value = local.toISOString().slice(0, 16);
}

function gwSyncRows() {
  const show = gwEl("require_bot_server").checked ? "" : "none";
  gwEl("row-mods").style.display = show;
  gwEl("row-members").style.display = show;
}

async function gwLoadServer(gid, rules) {
  const chan = gwEl("channel");
  chan.innerHTML = '<option value="">Loading channels…</option>';
  const res = await fetch(API_BASE + "/api/guild-meta/" + gid, { headers: { Authorization: "Bearer " + currentToken } }).catch(() => null);
  const meta = res && res.ok ? await res.json() : { channels: [], roles: [] };
  if (gwEditing ? gwEditing.guild_id !== gid : gwEl("server").value !== gid) return;   // switched server meanwhile
  chan.innerHTML = '<option value="">' + (meta.channels.length ? "Pick a channel" : "Couldn't load channels") + '</option>' +
    meta.channels.map(function(c) { return '<option value="' + esc(c.id) + '">#' + esc(c.name) + '</option>'; }).join("");
  ["required_role_id", "blocked_role_id", "bonus_role_id"].forEach(function(id) {
    const saved = String(rules[id] || "");
    const known = !saved || meta.roles.some(function(r) { return r.id === saved; });
    gwEl(id).innerHTML = '<option value="">None</option>' + meta.roles.map(function(r) { return '<option value="' + esc(r.id) + '">' + esc(r.name) + '</option>'; }).join("") +
      (known ? "" : '<option value="' + esc(saved) + '">Unknown role (' + esc(saved) + ')</option>');
    gwEl(id).value = saved;
  });
}

function gwOpenForm(g) {
  gwEditing = g || null;
  const rules = g ? g.rules : gwData.default_rules;
  gwEl("form-title").textContent = g ? "Edit giveaway" : "New giveaway";
  gwEl("submit").textContent = g ? "💾 Save changes" : "🎁 Post giveaway";
  document.querySelectorAll(".gw-create-only").forEach(function(el) { el.style.display = g ? "none" : ""; });
  gwEl("prize").value = g ? g.prize : "";
  gwEl("desc").value = g ? g.description : "";
  gwEl("winners").value = g ? g.winner_count : 1;
  gwEl("ping").value = "";
  gwSetEnds(g ? new Date(g.ends_at) : new Date(Date.now() + 3 * 86400000));
  GW_RULE_IDS.forEach(function(id) {
    const el = gwEl(id);
    if (el.type === "checkbox") el.checked = Boolean(rules[id]);
    else if (el.tagName === "INPUT") el.value = rules[id];
  });
  gwSyncRows();
  gwEl("server").innerHTML = gwData.servers.map(function(s) { return '<option value="' + esc(s.id) + '">' + esc(s.name) + '</option>'; }).join("");
  if (gwData.servers.some(function(s) { return s.id === gwData.default_server; })) gwEl("server").value = gwData.default_server;
  const gid = g ? g.guild_id : gwEl("server").value;
  if (gid) gwLoadServer(gid, rules);
  gwStatus("");
  gwEl("form").style.display = "";
  gwEl("form").scrollIntoView({ behavior: "smooth", block: "start" });
  gwEl("prize").focus({ preventScroll: true });
}

async function gwSubmit(e) {
  e.preventDefault();
  const rules = {};
  GW_RULE_IDS.forEach(function(id) {
    const el = gwEl(id);
    rules[id] = el.type === "checkbox" ? el.checked : el.type === "number" ? parseInt(el.value, 10) || 0 : el.value;
  });
  const body = {
    prize: gwEl("prize").value, description: gwEl("desc").value, winner_count: parseInt(gwEl("winners").value, 10) || 1,
    ends_at: new Date(gwEl("ends").value).toISOString(), rules: rules
  };
  const editing = gwEditing;
  if (!editing) {
    body.guild_id = gwEl("server").value;
    body.channel_id = gwEl("channel").value;
    body.ping = gwEl("ping").value;
    if (!body.channel_id) { gwStatus("Pick a channel to post it in.", "bad"); return; }
  }
  const btn = gwEl("submit");
  btn.disabled = true;
  try {
    const out = await gwApi(editing ? "PUT" : "POST", editing ? "/" + editing.id : "", body);
    gwEl("form").style.display = "none";
    gwOpenId = editing ? editing.id : out.id;
    await loadGiveaways();
    gwStatus(editing ? "Saved. Everyone is checked against the new rules when it ends." : "Posted! Your giveaway is live.", "good");
  } catch (err) {
    gwStatus(err.message, "bad");
  }
  btn.disabled = false;
}

// ----------------------------------------------------------------- detail

async function gwOpenDetail(id) {
  let d;
  try { d = await gwApi("GET", "/" + id); } catch (e) { gwStatus(e.message, "bad"); return; }
  gwOpenId = id;
  document.querySelectorAll("[data-gw-open]").forEach(function(b) { b.classList.toggle("is-open", b.dataset.gwOpen === String(id)); });
  const g = d.giveaway, live = g.status === "active" && !gwDrawing(g);
  const ins = d.entries.filter(function(e) { return !e.removed_reason; }), outs = d.entries.filter(function(e) { return e.removed_reason; });
  const total = ins.reduce(function(n, e) { return n + e.tickets; }, 0);

  const winners = d.winners.map(function(w) {
    const old = w.status === "rerolled";
    return '<div class="gw-winner' + (old ? " is-old" : "") + '"><span>' + (old ? "↩ " : "🏆 ") + '<strong>' + esc(w.user_name) + '</strong> <code class="code-pill">' + esc(w.user_id) + '</code>' + (old ? " replaced" : "") + '</span>' +
      (old || g.reroll_pending ? "" : '<button type="button" class="btn btn-ghost btn-sm" data-gw-reroll="' + esc(w.user_id) + '">🎲 Reroll</button>') + '</div>';
  }).join("");
  const row = function(e) {
    const chance = total && g.status === "active" ? Math.round(e.tickets / total * 1000) / 10 + "%" : "";
    return '<div class="gw-entry"><img src="' + esc(e.avatar_url || "logo.png") + '" alt="" /><div class="gw-entry-main"><strong>' + esc(e.user_name) + '</strong>' +
      '<span>' + (e.removed_reason ? esc(e.removed_reason) : "@" + esc(e.username) + (e.invites ? " · " + e.invites + (e.invites === 1 ? " invite" : " invites") : "")) + (e.override === "allow" ? " · allowed by you" : e.override === "block" ? " · blocked by you" : "") + '</span></div>' +
      (e.removed_reason ? "" : '<div class="gw-entry-side"><strong>' + e.tickets + '</strong> ' + (e.tickets === 1 ? "entry" : "entries") + '<span>' + chance + '</span></div>') +
      '<button type="button" class="btn btn-ghost btn-sm" data-gw-check="' + esc(e.user_id) + '">Check</button>' +
      (live ? '<button type="button" class="btn btn-ghost btn-sm" data-gw-remove="' + esc(e.user_id) + '" data-gw-name="' + esc(e.user_name) + '" title="Remove from this giveaway" aria-label="Remove ' + esc(e.user_name) + '">✕</button>' : "") + '</div>';
  };
  const box = gwEl("detail");
  box.style.display = "";
  box.innerHTML =
    '<div class="gw-detail-head"><div><h3 class="gw-h">' + esc(g.prize) + '</h3>' + gwBadge(g) + '</div><div class="gw-actions">' +
      (live ? '<button type="button" class="btn btn-ghost btn-sm" data-gw-act="edit">✏️ Edit</button><button type="button" class="btn btn-success btn-sm" data-gw-act="end">🎲 End and draw now</button><button type="button" class="btn btn-ghost btn-sm" data-gw-act="cancel">Cancel giveaway</button>' : "") +
    '</div></div>' +
    (gwDrawing(g) ? '<p class="gw-note">BaitBreaker is checking everyone again and picking. This takes up to a minute.</p>' : "") +
    (g.announce_failed ? '<div class="gw-warn"><span>The winners are picked but couldn\'t be posted. ' + esc(g.last_error) + '</span><button type="button" class="btn btn-warn btn-sm" data-gw-act="announce">Try again</button></div>' : "") +
    (winners ? '<div class="gw-block"><div class="field-lbl">Winners</div>' + winners + '</div>' : (g.status === "ended" && !gwDrawing(g) ? '<p class="gw-note">Nobody eligible entered, so there\'s no winner.</p>' : "")) +
    '<div class="gw-block"><div class="field-lbl">Entered (' + ins.length + (ins.length === 1 ? " person, " : " people, ") + total + (total === 1 ? " entry)" : " entries)") + '</div>' + (ins.map(row).join("") || '<div class="gw-empty">Nobody has entered yet.</div>') + '</div>' +
    (live ? '<form id="gw-add-form" class="gw-add-form"><label class="field-lbl" for="gw-add-user">Add someone yourself</label><div><input type="text" id="gw-add-user" class="mod-input" placeholder="User ID or exact username" required /><button type="submit" class="btn btn-primary">+ Add</button></div></form>' : "") +
    (outs.length ? '<div class="gw-block"><div class="field-lbl">Removed at the draw (' + outs.length + ')</div>' + outs.map(row).join("") + '</div>' : "");
}

async function gwAdd(who) {
  const id = gwOpenId;
  const btn = document.querySelector("#gw-add-form button");
  btn.disabled = true;
  try {
    let r = await gwApi("POST", "/" + id + "/add", { user_id: who });
    if (r.reasons.length && !r.added && confirm(r.name + " doesn't meet your rules:\n\n• " + r.reasons.join("\n• ") + "\n\nAdd them anyway? They'll stay in at the final check too.")) {
      r = await gwApi("POST", "/" + id + "/add", { user_id: r.user_id, force: true });
    }
    if (r.already_entered) gwStatus(r.name + " is already entered.");
    else if (r.added) { gwStatus(r.name + " has been added.", "good"); await loadGiveaways(); }
    else gwStatus(r.name + " wasn't added.");
  } catch (e) { gwStatus(e.message, "bad"); }
  btn.disabled = false;
}

async function gwRemove(userId, name) {
  if (!confirm("Remove " + name + " from this giveaway? They can enter again if they meet your rules.")) return;
  try { await gwApi("POST", "/" + gwOpenId + "/remove", { user_id: userId }); gwStatus(name + " has been removed.", "good"); }
  catch (e) { gwStatus(e.message, "bad"); }
  loadGiveaways();
}

async function gwAct(act) {
  const id = gwOpenId;
  const g = gwData.giveaways.find(function(x) { return x.id === id; });
  if (!g) return;
  if (act === "edit") { gwOpenForm(g); return; }
  if (act === "end" && !confirm("End \"" + g.prize + "\" now and pick the winner? This can't be undone.")) return;
  if (act === "cancel" && !confirm("Cancel \"" + g.prize + "\"? Nobody will win and it can't be restarted.")) return;
  try {
    await gwApi("POST", "/" + id + "/" + act);
    gwStatus({ end: "Ended. Picking the winner now.", cancel: "Giveaway cancelled.", announce: "Winners posted." }[act], "good");
  } catch (e) { gwStatus(e.message, "bad"); }
  loadGiveaways();
}

async function gwReroll(userId) {
  if (!confirm("Replace this winner? BaitBreaker picks someone else and posts it in Discord.")) return;
  try { await gwApi("POST", "/" + gwOpenId + "/reroll", { user_id: userId }); gwStatus("Picking a new winner.", "good"); }
  catch (e) { gwStatus(e.message, "bad"); }
  loadGiveaways();
}

// ---------------------------------------------------- eligibility checker

async function gwCheck(gid, who) {
  const box = gwEl("check-result");
  box.innerHTML = '<p class="gw-note">Checking…</p>';
  let r;
  try { r = await gwApi("POST", "/" + gid + "/check", { user_id: who }); }
  catch (e) { box.innerHTML = '<div class="gw-warn">' + esc(e.message) + '</div>'; return; }
  gwCheckedUser = { gid: gid, id: r.user.id, override: r.override };
  const dec = r.override.decision;
  box.innerHTML =
    '<div class="gw-verdict ' + (r.eligible ? "is-ok" : "is-no") + '"><img src="' + esc(r.user.avatar_url || "logo.png") + '" alt="" /><div><strong>' + esc(r.user.name) + (r.eligible ? " can enter" : " can't enter") + '</strong>' +
      '<span>@' + esc(r.user.username) + ' · ' + (r.already_entered ? "already entered" : "not entered") + '</span></div></div>' +
    '<ul class="gw-checks">' + r.checks.map(function(c) {
      const detail = c.owner_detail.replace(/<@&(\d+)>/g, function(m, id) {
        const o = document.querySelector('#gw-required_role_id option[value="' + id + '"]');
        return o ? "@" + o.textContent : "role " + id;
      });
      return '<li class="' + (c.ok ? "is-ok" : "is-no") + '"><span aria-hidden="true">' + (c.ok ? "✓" : "✕") + '</span><div>' + esc(c.label) + (detail ? '<span>' + esc(detail) + '</span>' : "") + '</div></li>';
    }).join("") + '</ul>' +
    '<div class="gw-tickets">' + r.entries.map(function(e) { return esc(e.label) + ' <strong>' + e.tickets + '</strong>'; }).join(" + ") + ' = <strong>' + r.tickets + (r.tickets === 1 ? " entry" : " entries") + '</strong></div>' +
    '<div class="gw-override"><label for="gw-ov-decision">Your decision</label><select id="gw-ov-decision" class="mod-select"><option value="">Follow the rules</option><option value="allow">Always allow</option><option value="block">Block</option></select>' +
      '<label for="gw-ov-bonus">Extra entries</label><input type="number" id="gw-ov-bonus" class="mod-input" min="0" max="1000" value="' + (r.override.bonus || 0) + '" /><button type="button" class="btn btn-primary btn-sm" id="gw-ov-save">Save</button></div>';
  gwEl("ov-decision").value = dec;
}

async function gwSaveOverride() {
  const u = gwCheckedUser;
  if (!u) return;
  try {
    await gwApi("POST", "/" + u.gid + "/override", { user_id: u.id, decision: gwEl("ov-decision").value, bonus: parseInt(gwEl("ov-bonus").value, 10) || 0 });
    await gwCheck(u.gid, u.id);
    if (gwOpenId) gwOpenDetail(gwOpenId);
    gwStatus("Saved.", "good");
  } catch (e) { gwStatus(e.message, "bad"); }
}

// ----------------------------------------------------------------- events

gwEl("new").addEventListener("click", function() { gwOpenForm(null); });
gwEl("form-close").addEventListener("click", function() { gwEl("form").style.display = "none"; });
gwEl("form").addEventListener("submit", gwSubmit);
gwEl("require_bot_server").addEventListener("change", gwSyncRows);
gwEl("server").addEventListener("change", function() { gwLoadServer(this.value, {}); });
gwEl("check-form").addEventListener("submit", function(e) { e.preventDefault(); gwCheck(gwEl("check-gid").value, gwEl("check-user").value.trim()); });
gwEl("detail").addEventListener("submit", function(e) { e.preventDefault(); gwAdd(gwEl("add-user").value.trim()); });
document.getElementById("rev-sub-giveaways").addEventListener("click", function(e) {
  const b = e.target.closest("button");
  if (!b) return;
  if (b.dataset.gwDays) gwSetEnds(new Date(Date.now() + b.dataset.gwDays * 86400000));
  else if (b.dataset.gwOpen) gwOpenDetail(Number(b.dataset.gwOpen)).then(function() { gwEl("detail").scrollIntoView({ behavior: "smooth", block: "nearest" }); });
  else if (b.dataset.gwAct) gwAct(b.dataset.gwAct);
  else if (b.dataset.gwReroll) gwReroll(b.dataset.gwReroll);
  else if (b.dataset.gwRemove) gwRemove(b.dataset.gwRemove, b.dataset.gwName);
  else if (b.dataset.gwCheck) {
    gwEl("check-gid").value = String(gwOpenId);
    gwEl("check-user").value = b.dataset.gwCheck;
    gwCheck(gwOpenId, b.dataset.gwCheck);
    gwEl("check-card").scrollIntoView({ behavior: "smooth", block: "start" });
  } else if (b.id === "gw-ov-save") gwSaveOverride();
});
