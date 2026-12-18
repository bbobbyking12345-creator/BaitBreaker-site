/* Simba — BaitBreaker's mascot.
 * A floating, animated German Shepherd that greets visitors and gives tips.
 * Self-contained: injects its own styles and markup. Safe to remove by deleting
 * this file and its <script> tag.
 */
(function () {
  "use strict";

  var STORE_KEY = "bb-simba-hidden";
  var COOL_KEY = "bb-simba-cool";
  var reduceMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var isDecember = new Date().getMonth() === 11;

  var TIPS = {
    home: [
      "Hi, I'm Simba! 🐾 I sniff out scammers so you don't have to.",
      "Got a sketchy link? Paste it in the checker and I'll have a sniff.",
      "Add BaitBreaker to your server and I'll guard it 24/7. Good girl duty!"
    ],
    report: [
      "Someone tried to bait you? Tell me everything. Screenshots help a lot! 📸",
      "The more evidence you give, the faster the Threat Team can act."
    ],
    mytickets: [
      "Here are your tickets. I'll keep an ear out for replies! 👂"
    ],
    dashboard: [
      "Start with the Security Audit. It shows what to fix first. 🛡️",
      "New Member Lock stops brand new accounts from getting risky roles.",
      "Not sure where to begin? Try a Preset and tweak from there."
    ],
    guide: [
      "Every module has a short video. Grab a treat and watch along! 🎬"
    ],
    legal: [
      "The boring bit. Even I have to follow the rules. 📜"
    ],
    reviewer: [
      "Threat Team on duty! Let's catch some scammers. 🚨"
    ],
    _pet: [
      "Woof! 🐶", "*happy tail wags*", "Thanks for the pets! 💛",
      "Did someone say treat? 🦴", "Bork! Scammers beware!"
    ]
  };

  var SVG =
    '<svg class="simba-svg" viewBox="0 0 240 250" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Simba the German Shepherd">' +
    '<defs>' +
      '<radialGradient id="simbaFur" cx="50%" cy="40%" r="65%">' +
        '<stop offset="0%" stop-color="#e2b47c"/><stop offset="100%" stop-color="#c48a52"/>' +
      '</radialGradient>' +
      '<linearGradient id="simbaMask" x1="0" y1="0" x2="0" y2="1">' +
        '<stop offset="0%" stop-color="#3a2a1e" stop-opacity="0"/>' +
        '<stop offset="35%" stop-color="#2b1f17" stop-opacity="0.85"/>' +
        '<stop offset="100%" stop-color="#1a130e"/>' +
      '</linearGradient>' +
      '<linearGradient id="simbaChest" x1="0" y1="0" x2="0" y2="1">' +
        '<stop offset="0%" stop-color="#d9a76d"/><stop offset="100%" stop-color="#f1dcbc"/>' +
      '</linearGradient>' +
    '</defs>' +

    /* tail (behind body) */
    '<g class="simba-tail">' +
      '<path d="M168 214 C196 206 214 180 218 150 C220 138 232 140 231 154 C228 190 206 222 174 232 Z" fill="#c48a52"/>' +
      '<path d="M205 172 C214 160 218 148 220 140 C224 134 232 140 231 154 C229 168 222 182 212 194 Z" fill="#3a2a1e" opacity="0.75"/>' +
    '</g>' +

    /* body + chest */
    '<g class="simba-body">' +
      '<path d="M52 250 C48 205 70 170 120 166 C170 170 192 205 188 250 Z" fill="url(#simbaFur)"/>' +
      '<path d="M88 250 C86 214 100 186 120 184 C140 186 154 214 152 250 Z" fill="url(#simbaChest)"/>' +
      /* paws */
      '<ellipse cx="96" cy="246" rx="17" ry="9" fill="#e9c995"/>' +
      '<ellipse cx="144" cy="246" rx="17" ry="9" fill="#e9c995"/>' +
    '</g>' +

    /* head group (tilts) */
    '<g class="simba-head">' +
      /* ears */
      '<g class="simba-ear simba-ear-l">' +
        '<path d="M70 92 C58 62 54 32 60 8 C78 22 100 46 112 74 Z" fill="#2e2219"/>' +
        '<path d="M76 84 C68 62 66 42 68 24 C80 38 94 56 102 74 Z" fill="#e7a3b3"/>' +
        '<path d="M76 84 C70 66 70 50 72 38" stroke="#c97d8f" stroke-width="2" fill="none" opacity="0.6"/>' +
      '</g>' +
      '<g class="simba-ear simba-ear-r">' +
        '<path d="M170 92 C182 62 186 32 180 8 C162 22 140 46 128 74 Z" fill="#2e2219"/>' +
        '<path d="M164 84 C172 62 174 42 172 24 C160 38 146 56 138 74 Z" fill="#e7a3b3"/>' +
        '<path d="M164 84 C170 66 170 50 168 38" stroke="#c97d8f" stroke-width="2" fill="none" opacity="0.6"/>' +
      '</g>' +

      /* skull + cheeks */
      '<path d="M120 58 C152 58 176 78 180 108 C184 136 172 160 150 172 C138 178 102 178 90 172 C68 160 56 136 60 108 C64 78 88 58 120 58 Z" fill="url(#simbaFur)"/>' +
      /* cheek fluff */
      '<path d="M62 128 C56 142 62 158 74 166 C70 152 70 140 72 130 Z" fill="#e9c995"/>' +
      '<path d="M178 128 C184 142 178 158 166 166 C170 152 170 140 168 130 Z" fill="#e9c995"/>' +
      /* forehead saddle marking */
      '<path d="M120 60 C108 62 100 72 104 86 C108 96 116 100 120 112 C124 100 132 96 136 86 C140 72 132 62 120 60 Z" fill="#7a5638" opacity="0.55"/>' +
      /* black mask / muzzle */
      '<path d="M120 96 C104 96 96 112 94 130 C92 150 102 166 120 168 C138 166 148 150 146 130 C144 112 136 96 120 96 Z" fill="url(#simbaMask)"/>' +

      /* eyes */
      '<g class="simba-eyes">' +
        '<ellipse cx="96" cy="112" rx="10" ry="10.5" fill="#1b120c"/>' +
        '<ellipse cx="144" cy="112" rx="10" ry="10.5" fill="#1b120c"/>' +
        '<g class="simba-pupils">' +
          '<circle cx="96" cy="112" r="7.5" fill="#5a3416"/>' +
          '<circle cx="144" cy="112" r="7.5" fill="#5a3416"/>' +
          '<circle cx="96" cy="112" r="4.2" fill="#0b0705"/>' +
          '<circle cx="144" cy="112" r="4.2" fill="#0b0705"/>' +
          '<circle cx="99" cy="108.5" r="2.6" fill="#fff"/>' +
          '<circle cx="147" cy="108.5" r="2.6" fill="#fff"/>' +
          '<circle cx="93.5" cy="115" r="1.1" fill="#fff" opacity="0.8"/>' +
          '<circle cx="141.5" cy="115" r="1.1" fill="#fff" opacity="0.8"/>' +
        '</g>' +
        '<g class="simba-lids">' +
          '<ellipse cx="96" cy="112" rx="11.5" ry="12" fill="#3a2a1e"/>' +
          '<ellipse cx="144" cy="112" rx="11.5" ry="12" fill="#3a2a1e"/>' +
        '</g>' +
      '</g>' +

      /* mouth + tongue */
      '<path d="M104 150 C110 160 130 160 136 150 C132 164 108 164 104 150 Z" fill="#5b1f27"/>' +
      '<path d="M98 146 C106 156 114 152 120 146 C126 152 134 156 142 146" stroke="#120c08" stroke-width="3" fill="none" stroke-linecap="round"/>' +
      /* nose */
      '<path d="M108 132 C108 124 132 124 132 132 C132 140 124 144 120 144 C116 144 108 140 108 132 Z" fill="#0f0a07"/>' +
      '<ellipse cx="115" cy="129" rx="4" ry="2" fill="#fff" opacity="0.35"/>' +

      /* collar + tag */
      '<path d="M78 166 C100 182 140 182 162 166 L166 176 C142 194 98 194 74 176 Z" fill="#7a3b1c"/>' +
      '<path d="M78 170 C100 185 140 185 162 170" stroke="#5a2a12" stroke-width="1.5" fill="none" opacity="0.7"/>' +
      '<g class="simba-tag">' +
        '<circle cx="120" cy="190" r="3" fill="none" stroke="#c9a227" stroke-width="2"/>' +
        '<path d="M110 194 H130 V204 C130 210 120 214 120 214 C120 214 110 210 110 204 Z" fill="#ef4444" stroke="#7f1d1d" stroke-width="1.5"/>' +
        '<text x="120" y="207" text-anchor="middle" font-family="Arial,Helvetica,sans-serif" font-weight="800" font-size="10" fill="#fff">S</text>' +
      '</g>' +

      '<g class="simba-tongue">' +
        '<path d="M108 152 C107 176 111 192 120 194 C129 192 133 176 132 152 Z" fill="#e07a92"/>' +
        '<path d="M120 158 L120 186" stroke="#c25a74" stroke-width="2" stroke-linecap="round"/>' +
        '<ellipse cx="125" cy="182" rx="2" ry="1.4" fill="#6b3a52" opacity="0.5"/>' +
      '</g>' +
      /* secret sunglasses, unlocked by 5 quick pets */
      '<g class="simba-shades">' +
        '<path d="M80 104 H160 V108 H80 Z" fill="#0b0b0f"/>' +
        '<path d="M82 106 H110 C110 120 104 126 96 126 C88 126 82 120 82 106 Z" fill="#0b0b0f"/>' +
        '<path d="M130 106 H158 C158 120 152 126 144 126 C136 126 130 120 130 106 Z" fill="#0b0b0f"/>' +
        '<path d="M88 110 L96 110 L88 118 Z M136 110 L144 110 L136 118 Z" fill="#fff" opacity="0.35"/>' +
      '</g>' +
      /* santa hat, December only */
      (isDecember ?
        '<g class="simba-hat"><g transform="translate(9 -3) scale(.9)">' +
          '<path d="M96 68 C100 40 126 26 150 34 C146 44 140 52 142 66 Z" fill="#dc2626"/>' +
          '<path d="M150 34 C160 36 168 44 170 52" stroke="#dc2626" stroke-width="10" fill="none" stroke-linecap="round"/>' +
          '<circle cx="171" cy="56" r="7" fill="#f8fafc"/>' +
          '<rect x="90" y="62" width="58" height="12" rx="6" fill="#f8fafc"/>' +
        '</g></g>' : '') +
    '</g>' +
    '</svg>';

  var CSS = [
    "#simba-mascot{position:fixed;left:18px;bottom:14px;z-index:110;display:flex;align-items:flex-end;gap:6px;pointer-events:none;font-family:inherit;}",
    "#simba-mascot.simba-hidden .simba-dog,#simba-mascot.simba-hidden .simba-bubble{display:none;}",
    "#simba-mascot:not(.simba-hidden) .simba-paw{display:none;}",
    ".simba-dog{position:relative;width:140px;height:146px;pointer-events:auto;cursor:pointer;filter:drop-shadow(0 8px 18px rgba(0,0,0,.55));transform-origin:50% 100%;animation:simba-in .7s cubic-bezier(.2,1.4,.4,1) both;}",
    ".simba-dog:focus-visible{outline:2px solid var(--red,#ef4444);outline-offset:4px;border-radius:12px;}",
    ".simba-svg{width:100%;height:100%;overflow:visible;}",
    ".simba-svg *{transform-box:fill-box;}",
    ".simba-close{position:absolute;top:-4px;right:-6px;width:22px;height:22px;border-radius:50%;border:1px solid var(--border,#1e2638);background:var(--bg-card,#111622);color:var(--muted,#94a3b8);font-size:13px;line-height:1;cursor:pointer;opacity:0;transition:opacity .2s;pointer-events:auto;}",
    ".simba-dog:hover .simba-close,.simba-dog:focus-within .simba-close{opacity:1;}",
    ".simba-paw{pointer-events:auto;cursor:pointer;border:1px solid var(--border,#1e2638);background:var(--bg-card,#111622);color:#e2b47c;border-radius:999px;padding:8px 12px;font-size:1.1rem;box-shadow:0 6px 18px rgba(0,0,0,.45);}",
    ".simba-paw:hover{border-color:var(--red,#ef4444);}",
    ".simba-bubble{pointer-events:auto;position:relative;max-width:230px;margin-bottom:92px;padding:10px 13px;background:var(--bg-card,#111622);color:var(--text,#f1f5f9);border:1px solid var(--border,#1e2638);border-radius:14px 14px 14px 4px;font-size:.84rem;line-height:1.4;box-shadow:0 10px 28px rgba(0,0,0,.5);opacity:0;transform:translateY(6px) scale(.96);transform-origin:0 100%;transition:opacity .45s,transform .45s;}",
    ".simba-bubble.show{opacity:1;transform:none;}",
    ".simba-shades{display:none;}",
    "#simba-mascot.simba-cool .simba-shades{display:inline;}",
    ".simba-dog.simba-zoom{animation:simba-zoomies 2.6s ease-in-out;}",
    ".simba-dog.simba-zoom .simba-tail{animation-duration:.12s;}",
    ".simba-dog.simba-zoom .simba-svg{animation:simba-hop .26s ease-in-out infinite alternate;}",
    ".simba-treat{position:fixed;top:-40px;font-size:24px;pointer-events:none;z-index:111;animation:simba-fall linear forwards;}",
    ".simba-bubble b{color:#e2b47c;}",
    ".simba-bubble::before{content:'';position:absolute;left:-7px;bottom:10px;width:12px;height:12px;background:inherit;border-left:1px solid var(--border,#1e2638);border-bottom:1px solid var(--border,#1e2638);transform:rotate(45deg);}",
    /* idle animations */
    ".simba-tail{transform-origin:0% 90%;animation:simba-wag .5s ease-in-out infinite alternate;}",
    ".simba-body{transform-origin:50% 100%;animation:simba-breathe 2.4s ease-in-out infinite;}",
    ".simba-head{transform-origin:50% 85%;animation:simba-bob 2.4s ease-in-out infinite;transition:transform .3s;}",
    ".simba-tongue{transform-origin:50% 0%;animation:simba-pant .45s ease-in-out infinite alternate;}",
    ".simba-lids{transform-origin:50% 50%;transform:scaleY(0);animation:simba-blink 4.6s infinite;}",
    ".simba-ear-l{transform-origin:70% 100%;animation:simba-ear 7s ease-in-out infinite;}",
    ".simba-ear-r{transform-origin:30% 100%;animation:simba-ear 7s ease-in-out 3.4s infinite reverse;}",
    ".simba-pupils{transition:transform .15s ease-out;}",
    ".simba-hat{transform-origin:20% 100%;animation:simba-hat 2.4s ease-in-out infinite;}",
    ".simba-dog:hover .simba-head{animation:simba-tilt 1.2s ease-in-out infinite alternate;}",
    ".simba-dog:hover .simba-tail{animation-duration:.22s;}",
    ".simba-dog.simba-jump{animation:simba-jump .55s cubic-bezier(.3,1.6,.5,1);}",
    ".simba-dog.simba-jump .simba-tail{animation-duration:.15s;}",
    ".simba-heart{position:absolute;left:50%;top:10px;font-size:16px;pointer-events:none;animation:simba-heart 1.1s ease-out forwards;}",
    "@keyframes simba-zoomies{0%{transform:none;}22%{transform:translateX(calc(100vw - 190px));}26%{transform:translateX(calc(100vw - 190px)) scaleX(-1);}50%{transform:translateX(0) scaleX(-1);}54%{transform:rotate(-360deg);}62%{transform:none;}74%{transform:translateY(-40px) rotate(-12deg);}86%{transform:none;}100%{transform:none;}}",
    "@keyframes simba-hop{from{transform:translateY(0);}to{transform:translateY(-10px);}}",
    "@keyframes simba-fall{to{transform:translateY(calc(100vh + 80px)) rotate(var(--rot,180deg));}}",
    "@keyframes simba-in{from{opacity:0;transform:translateY(40px) scale(.7);}to{opacity:1;transform:none;}}",
    "@keyframes simba-wag{from{transform:rotate(-14deg);}to{transform:rotate(16deg);}}",
    "@keyframes simba-breathe{0%,100%{transform:scale(1,1);}50%{transform:scale(1.015,1.03);}}",
    "@keyframes simba-bob{0%,100%{transform:translateY(0);}50%{transform:translateY(-2px);}}",
    "@keyframes simba-tilt{from{transform:rotate(-9deg);}to{transform:rotate(7deg);}}",
    "@keyframes simba-pant{from{transform:scaleY(.82);}to{transform:scaleY(1.08);}}",
    "@keyframes simba-blink{0%,93%,100%{transform:scaleY(0);}96%{transform:scaleY(1);}}",
    "@keyframes simba-ear{0%,82%,100%{transform:rotate(0);}86%{transform:rotate(-10deg);}90%{transform:rotate(4deg);}94%{transform:rotate(-6deg);}}",
    "@keyframes simba-hat{0%,100%{transform:rotate(0);}50%{transform:rotate(-3deg);}}",
    "@keyframes simba-jump{0%{transform:none;}35%{transform:translateY(-26px) scale(1.04,.96);}70%{transform:translateY(0) scale(1.06,.92);}100%{transform:none;}}",
    "@keyframes simba-heart{from{opacity:1;transform:translate(-50%,0) scale(.6);}to{opacity:0;transform:translate(calc(-50% + var(--dx,0px)),-60px) scale(1.2);}}",
    "@media (max-width:640px){.simba-dog{width:74px;height:78px;}.simba-bubble{max-width:180px;font-size:.78rem;margin-bottom:46px;}#simba-mascot{left:10px;bottom:10px;}}",
    "@media (prefers-reduced-motion:reduce){.simba-svg,.simba-svg *,.simba-dog,.simba-heart,.simba-treat{animation:none!important;}.simba-treat{display:none;}}"
  ].join("\n");

  var root, dog, bubble, pupils, bubbleTimer, tabTimer, tipIndex = {}, currentTab = "home";
  var clickTimes = [], secretBusy = false;

  function pick(list, key) {
    var i = tipIndex[key] || 0;
    tipIndex[key] = (i + 1) % list.length;
    return list[i];
  }

  function say(text, ms) {
    if (!bubble || root.classList.contains("simba-hidden")) return;
    bubble.innerHTML = "<b>Simba:</b> " + text;
    bubble.classList.add("show");
    clearTimeout(bubbleTimer);
    // Long enough to read comfortably: ~85ms per character, 7 to 12 seconds.
    var auto = Math.min(12000, Math.max(7000, text.length * 85));
    bubbleTimer = setTimeout(function () { bubble.classList.remove("show"); }, ms || auto);
  }

  function tipFor(tab) {
    var list = TIPS[tab] || TIPS.home;
    say(pick(list, tab));
  }

  function hearts() {
    if (reduceMotion) return;
    for (var i = 0; i < 3; i++) {
      var h = document.createElement("span");
      h.className = "simba-heart";
      h.textContent = i === 1 ? "🐾" : "💛";
      h.style.setProperty("--dx", (i - 1) * 24 + "px");
      h.style.animationDelay = i * 0.12 + "s";
      dog.appendChild(h);
      setTimeout((function (el) { return function () { el.remove(); }; })(h), 1500);
    }
  }

  function pet() {
    if (secretBusy) return;
    var now = Date.now();
    clickTimes = clickTimes.filter(function (t) { return now - t < 3000; });
    clickTimes.push(now);
    dog.classList.remove("simba-jump");
    void dog.offsetWidth;
    dog.classList.add("simba-jump");
    hearts();
    clearTimeout(tabTimer);
    if (clickTimes.length >= 5) { clickTimes = []; secret(); return; }
    if (clickTimes.length === 3) { say("Keep going... 👀", 4000); return; }
    if (clickTimes.length === 1) say(pick(TIPS._pet, "_pet"), 5000);
  }

  // Easter egg: five quick pets and Simba does the zoomies.
  function secret() {
    secretBusy = true;
    var cool = !root.classList.contains("simba-cool");
    say(cool ? "🤫 You found my secret! ZOOMIES! 🐕💨" : "Okay, shades off. Back to work! 🫡", 4000);
    if (!reduceMotion) {
      dog.classList.remove("simba-jump");
      dog.classList.add("simba-zoom");
      treatRain();
    }
    setTimeout(function () {
      dog.classList.remove("simba-zoom");
      root.classList.toggle("simba-cool", cool);
      try { localStorage.setItem(COOL_KEY, cool ? "1" : "0"); } catch (e) {}
      if (cool) say("<b>Cool mode</b> unlocked 😎 The real Simba says hi! 💛 (Pet me 5 times again to take them off.)", 11000);
      secretBusy = false;
    }, reduceMotion ? 600 : 2700);
  }

  function treatRain() {
    var items = ["🦴", "🐾", "💛", "🦴", "🐾", "🎾"];
    for (var i = 0; i < 22; i++) {
      var t = document.createElement("span");
      t.className = "simba-treat";
      t.textContent = items[i % items.length];
      t.style.left = Math.random() * 96 + "vw";
      t.style.animationDuration = 1.8 + Math.random() * 1.6 + "s";
      t.style.animationDelay = Math.random() * 0.9 + "s";
      t.style.setProperty("--rot", (Math.random() * 540 - 270) + "deg");
      document.body.appendChild(t);
      setTimeout((function (el) { return function () { el.remove(); }; })(t), 4500);
    }
  }

  function setHidden(hidden) {
    root.classList.toggle("simba-hidden", hidden);
    try { localStorage.setItem(STORE_KEY, hidden ? "1" : "0"); } catch (e) {}
  }

  function followCursor(e) {
    if (!pupils || reduceMotion || root.classList.contains("simba-hidden")) return;
    var r = dog.getBoundingClientRect();
    var cx = r.left + r.width / 2, cy = r.top + r.height * 0.45;
    var dx = e.clientX - cx, dy = e.clientY - cy;
    var d = Math.sqrt(dx * dx + dy * dy) || 1;
    var m = Math.min(1, d / 300) * 2.6;
    pupils.style.transform = "translate(" + (dx / d * m).toFixed(2) + "px," + (dy / d * m).toFixed(2) + "px)";
  }

  function activeTab() {
    var v = document.querySelector(".page-view.active");
    return v && v.id ? v.id.replace(/^tab-/, "") : "home";
  }

  function init() {
    if (document.getElementById("simba-mascot")) return;
    var style = document.createElement("style");
    style.id = "simba-style";
    style.textContent = CSS;
    document.head.appendChild(style);

    root = document.createElement("div");
    root.id = "simba-mascot";
    root.innerHTML =
      '<div class="simba-dog" tabindex="0" role="button" aria-label="Pet Simba, the BaitBreaker mascot">' + SVG +
        '<button type="button" class="simba-close" aria-label="Hide Simba" title="Hide Simba">×</button>' +
      '</div>' +
      '<div class="simba-bubble" role="status" aria-live="polite"></div>' +
      '<button type="button" class="simba-paw" aria-label="Bring Simba back" title="Bring Simba back">🐾</button>';
    document.body.appendChild(root);

    dog = root.querySelector(".simba-dog");
    bubble = root.querySelector(".simba-bubble");
    pupils = root.querySelector(".simba-pupils");

    dog.addEventListener("click", function (e) {
      if (e.target.closest(".simba-close")) return;
      pet();
    });
    dog.addEventListener("keydown", function (e) {
      if (e.key === "Enter" || e.key === " ") { e.preventDefault(); pet(); }
    });
    root.querySelector(".simba-close").addEventListener("click", function (e) {
      e.stopPropagation();
      bubble.classList.remove("show");
      setHidden(true);
    });
    root.querySelector(".simba-paw").addEventListener("click", function () {
      setHidden(false);
      say("I'm back! 🐾", 3000);
    });
    document.addEventListener("mousemove", followCursor, { passive: true });

    var hidden = false;
    try { hidden = localStorage.getItem(STORE_KEY) === "1"; } catch (e) {}
    root.classList.toggle("simba-hidden", hidden);
    try { root.classList.toggle("simba-cool", localStorage.getItem(COOL_KEY) === "1"); } catch (e) {}

    // Say something whenever the visitor changes page.
    if (typeof window.switchTab === "function") {
      var original = window.switchTab;
      window.switchTab = function (tabId) {
        var out = original.apply(this, arguments);
        if (tabId && tabId !== currentTab) {
          currentTab = tabId;
          // Wait a moment so quick tab hopping doesn't flood the bubble.
          clearTimeout(tabTimer);
          tabTimer = setTimeout(function () { tipFor(currentTab); }, 1200);
        }
        return out;
      };
    }

    // First greeting once the intro splash is out of the way.
    currentTab = activeTab();
    tabTimer = setTimeout(function () { tipFor(currentTab); }, 4500);
  }

  window.simbaSay = say;

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
