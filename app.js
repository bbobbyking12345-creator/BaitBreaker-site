const CLIENT_ID = "1576352151888855050";
const REDIRECT_URI = window.location.origin + "/";
const DISCORD_BASE = ["https://", "discord", ".com"].join("");
const DISCORD_CDN = ["https://", "cdn.", "discordapp", ".com"].join("");
const API_BASE = ["https://", "baitbreaker-api.", "onrender", ".com"].join("");

let currentToken = null;
let activeGuild = null;
let activeTicketRef = null;
let activeBlobUrls = [];

document.addEventListener("DOMContentLoaded", function() {
    initSplashIntro();
    initChristmasSnow();
    loadPublicStats();
    loadPublicRadar();
    loadLatestUpdate();
    initAuth();
});

function esc(s) { return String(s ?? "").replace(/[&<>"']/g, function(c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" }[c]; }); }
function fmtDate(iso) { if (!iso) return "—"; try { return new Date(iso).toLocaleString(); } catch (e) { return iso; } }
function formatUpdateMarkdown(raw) {
  let html = esc(raw || "");
  return html.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>").replace(/`([^`]+)`/g, '<code class="code-pill">$1</code>');
}

function initSplashIntro() {
  const rawHash = window.location.hash || "";
  if (!rawHash.includes("access_token") && !rawHash.startsWith("#ticket=")) playIntroSplash();
}

function playIntroSplash() {
  const splash = document.getElementById("bb-intro-splash");
  if (!splash) return;
  splash.classList.add("active", "is-playing");
  setTimeout(() => splash.classList.add("intro-fade-out"), 2550);
  setTimeout(() => splash.classList.remove("active", "is-playing", "intro-fade-out"), 3020);
}

function skipIntroSplash() {
  const splash = document.getElementById("bb-intro-splash");
  if (splash) splash.classList.add("intro-fade-out");
}

function initChristmasSnow() {
  const canvas = document.getElementById("xmas-snow-canvas");
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  function resize() { canvas.width = window.innerWidth; canvas.height = window.innerHeight; }
  window.addEventListener("resize", resize); resize();
  const snow = Array.from({length: 40}, () => ({x: Math.random()*canvas.width, y: Math.random()*canvas.height, r: Math.random()*2+1, s: Math.random()+0.5}));
  function draw() {
    ctx.clearRect(0,0,canvas.width, canvas.height);
    ctx.fillStyle = "rgba(255,255,255,0.6)";
    snow.forEach(p => { ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI*2); ctx.fill(); p.y += p.s; if (p.y > canvas.height) p.y = -5; });
    requestAnimationFrame(draw);
  }
  draw();
}

async function initAuth() {
  const hash = new URLSearchParams(window.location.hash.slice(1));
  let token = hash.get("access_token") || localStorage.getItem("bb_token");
  if (token) {
    localStorage.setItem("bb_token", token);
    currentToken = token;
    // UI logic for authenticated state...
  }
}

function openTicketModal(ticketRef) {
  activeTicketRef = ticketRef;
  const modal = document.getElementById("ticket-modal");
  if (modal) modal.classList.add("open");
  // Fetch and render logic...
}

function closeTicketModal() {
  const modal = document.getElementById("ticket-modal");
  if (modal) modal.classList.remove("open");
}

// Ensure these exist for the onclick handlers
window.closeTicketModal = closeTicketModal;
window.openTicketModal = openTicketModal;
