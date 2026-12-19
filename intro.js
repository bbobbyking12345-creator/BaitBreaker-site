/* BaitBreaker opening intro: the hook drops, catches the BaitBreaker sign and
 * starts reeling it in, then Simba jumps up and bites the line. Snap.
 *
 * app.js shows the #bb-intro-splash overlay and calls window.BBIntro.play().
 * Everything is one inline SVG driven by a single clock, so it looks the same
 * on every device and can be paused at any moment for checking.
 */
(function () {
  "use strict";

  var DURATION = 3.7;   // seconds until the overlay is gone
  var EXIT_AT = 3.2;    // when the fade-out starts
  var isDecember = new Date().getMonth() === 11;

  /* ---------- maths ---------- */
  function clamp01(x) { return Math.min(1, Math.max(0, x)); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function easeOut(x) { x = clamp01(x); return 1 - Math.pow(1 - x, 3); }
  function easeIn(x) { x = clamp01(x); return x * x * x; }
  function easeInOut(x) { x = clamp01(x); return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; }
  // Damped spring from 0 to 1 starting at time 0.
  function spring(t, freq, damp) {
    if (t <= 0) return 0;
    var w = 2 * Math.PI * freq, wd = w * Math.sqrt(1 - damp * damp);
    return 1 - Math.exp(-damp * w * t) * (Math.cos(wd * t) + (damp * w / wd) * Math.sin(wd * t));
  }
  function wobble(t, freq, decay) { return t <= 0 ? 0 : Math.exp(-decay * t) * Math.sin(2 * Math.PI * freq * t); }
  function pulse(t, c, half) { var d = Math.abs(t - c) / half; return d >= 1 ? 0 : 1 - d * d * (3 - 2 * d); }
  function f(n) { return Math.round(n * 100) / 100; }

  /* ---------- scene layout (SVG units, viewBox 800 x 640) ---------- */
  var SIGN_X = 400, SIGN_Y = 372;          // centre of the sign at rest
  var RING = { x: 0, y: -84 };             // eyelet on top of the sign, sign coords
  var HOOK_CATCH = { x: 17, y: -176 };     // hook eye position when hooked on the ring, sign coords
  var BITE_Y = 66;                        // where Simba bites the line (world y)
  var SIMBA_SCALE = 0.78;
  var SIMBA_SEAT = { x: 178, y: -64 };     // where Simba sits on top of the sign, sign coords
  var PAWS = { x: 120 * 0.78, y: 246 * 0.78 };
  var MOUTH = { x: 120 * SIMBA_SCALE, y: 150 * SIMBA_SCALE };

  var T_HOOK_IN = 0.12, T_CATCH = 0.72, T_PULL = 0.8, T_JUMP = 1.2, T_SNAP = 1.45, T_LAND = 1.85;

  /* ---------- Simba art (same drawing as the corner mascot) ---------- */
  var SIMBA = '<g class="is-art">' +
    '<defs>' +
      '<radialGradient id="isimbaFur" cx="50%" cy="40%" r="65%">' +
        '<stop offset="0%" stop-color="#e2b47c"/><stop offset="100%" stop-color="#c48a52"/>' +
      '</radialGradient>' +
      '<linearGradient id="isimbaMask" x1="0" y1="0" x2="0" y2="1">' +
        '<stop offset="0%" stop-color="#3a2a1e" stop-opacity="0"/>' +
        '<stop offset="35%" stop-color="#2b1f17" stop-opacity="0.85"/>' +
        '<stop offset="100%" stop-color="#1a130e"/>' +
      '</linearGradient>' +
      '<linearGradient id="isimbaChest" x1="0" y1="0" x2="0" y2="1">' +
        '<stop offset="0%" stop-color="#d9a76d"/><stop offset="100%" stop-color="#f1dcbc"/>' +
      '</linearGradient>' +
    '</defs>' +

    /* tail (behind body) */
    '<g class="is-tail">' +
      '<path d="M168 214 C196 206 214 180 218 150 C220 138 232 140 231 154 C228 190 206 222 174 232 Z" fill="#c48a52"/>' +
      '<path d="M205 172 C214 160 218 148 220 140 C224 134 232 140 231 154 C229 168 222 182 212 194 Z" fill="#3a2a1e" opacity="0.75"/>' +
    '</g>' +

    /* body + chest */
    '<g class="is-body">' +
      '<path d="M52 250 C48 205 70 170 120 166 C170 170 192 205 188 250 Z" fill="url(#isimbaFur)"/>' +
      '<path d="M88 250 C86 214 100 186 120 184 C140 186 154 214 152 250 Z" fill="url(#isimbaChest)"/>' +
      /* paws */
      '<ellipse cx="96" cy="246" rx="17" ry="9" fill="#e9c995"/>' +
      '<ellipse cx="144" cy="246" rx="17" ry="9" fill="#e9c995"/>' +
    '</g>' +

    /* head group (tilts) */
    '<g class="is-head">' +
      /* ears */
      '<g class="is-ear simba-ear-l">' +
        '<path d="M70 92 C58 62 54 32 60 8 C78 22 100 46 112 74 Z" fill="#2e2219"/>' +
        '<path d="M76 84 C68 62 66 42 68 24 C80 38 94 56 102 74 Z" fill="#e7a3b3"/>' +
        '<path d="M76 84 C70 66 70 50 72 38" stroke="#c97d8f" stroke-width="2" fill="none" opacity="0.6"/>' +
      '</g>' +
      '<g class="is-ear simba-ear-r">' +
        '<path d="M170 92 C182 62 186 32 180 8 C162 22 140 46 128 74 Z" fill="#2e2219"/>' +
        '<path d="M164 84 C172 62 174 42 172 24 C160 38 146 56 138 74 Z" fill="#e7a3b3"/>' +
        '<path d="M164 84 C170 66 170 50 168 38" stroke="#c97d8f" stroke-width="2" fill="none" opacity="0.6"/>' +
      '</g>' +

      /* skull + cheeks */
      '<path d="M120 58 C152 58 176 78 180 108 C184 136 172 160 150 172 C138 178 102 178 90 172 C68 160 56 136 60 108 C64 78 88 58 120 58 Z" fill="url(#isimbaFur)"/>' +
      /* cheek fluff */
      '<path d="M62 128 C56 142 62 158 74 166 C70 152 70 140 72 130 Z" fill="#e9c995"/>' +
      '<path d="M178 128 C184 142 178 158 166 166 C170 152 170 140 168 130 Z" fill="#e9c995"/>' +
      /* forehead saddle marking */
      '<path d="M120 60 C108 62 100 72 104 86 C108 96 116 100 120 112 C124 100 132 96 136 86 C140 72 132 62 120 60 Z" fill="#7a5638" opacity="0.55"/>' +
      /* black mask / muzzle */
      '<path d="M120 96 C104 96 96 112 94 130 C92 150 102 166 120 168 C138 166 148 150 146 130 C144 112 136 96 120 96 Z" fill="url(#isimbaMask)"/>' +

      /* eyes */
      '<g class="is-eyes">' +
        '<ellipse cx="96" cy="112" rx="10" ry="10.5" fill="#1b120c"/>' +
        '<ellipse cx="144" cy="112" rx="10" ry="10.5" fill="#1b120c"/>' +
        '<g class="is-pupils">' +
          '<circle cx="96" cy="112" r="7.5" fill="#5a3416"/>' +
          '<circle cx="144" cy="112" r="7.5" fill="#5a3416"/>' +
          '<circle cx="96" cy="112" r="4.2" fill="#0b0705"/>' +
          '<circle cx="144" cy="112" r="4.2" fill="#0b0705"/>' +
          '<circle cx="99" cy="108.5" r="2.6" fill="#fff"/>' +
          '<circle cx="147" cy="108.5" r="2.6" fill="#fff"/>' +
          '<circle cx="93.5" cy="115" r="1.1" fill="#fff" opacity="0.8"/>' +
          '<circle cx="141.5" cy="115" r="1.1" fill="#fff" opacity="0.8"/>' +
        '</g>' +
        '<g class="is-lids">' +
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
      '<g class="is-tag">' +
        '<circle cx="120" cy="190" r="3" fill="none" stroke="#c9a227" stroke-width="2"/>' +
        '<path d="M110 194 H130 V204 C130 210 120 214 120 214 C120 214 110 210 110 204 Z" fill="#ef4444" stroke="#7f1d1d" stroke-width="1.5"/>' +
        '<text x="120" y="207" text-anchor="middle" font-family="Arial,Helvetica,sans-serif" font-weight="800" font-size="10" fill="#fff">S</text>' +
      '</g>' +

      '<g class="is-tongue">' +
        '<path d="M108 152 C107 176 111 192 120 194 C129 192 133 176 132 152 Z" fill="#e07a92"/>' +
        '<path d="M120 158 L120 186" stroke="#c25a74" stroke-width="2" stroke-linecap="round"/>' +
        '<ellipse cx="125" cy="182" rx="2" ry="1.4" fill="#6b3a52" opacity="0.5"/>' +
      '</g>' +
      /* santa hat, December only */
      (isDecember ?
        '<g class="is-hat"><g transform="translate(9 -3) scale(.9)">' +
          '<path d="M96 68 C100 40 126 26 150 34 C146 44 140 52 142 66 Z" fill="#dc2626"/>' +
          '<path d="M150 34 C160 36 168 44 170 52" stroke="#dc2626" stroke-width="10" fill="none" stroke-linecap="round"/>' +
          '<circle cx="171" cy="56" r="7" fill="#f8fafc"/>' +
          '<rect x="90" y="62" width="58" height="12" rx="6" fill="#f8fafc"/>' +
        '</g></g>' : '') +
    '</g>' +
    '</g>';

  var HOOK =
    '<g id="ih-hook">' +
      '<circle cx="0" cy="0" r="6" fill="none" stroke="#d7dde6" stroke-width="3.5"/>' +
      '<path d="M0 6 V68 C0 98 -34 98 -34 72 V60 L-24 70" fill="none" stroke="#d7dde6" stroke-width="5.5" stroke-linecap="round" stroke-linejoin="round"/>' +
      '<path d="M2 10 V66" stroke="#ffffff" stroke-opacity=".55" stroke-width="1.6" stroke-linecap="round"/>' +
    '</g>';

  function markup() {
    return '' +
      '<svg class="ih-svg" viewBox="0 -110 800 720" preserveAspectRatio="xMidYMid meet" xmlns="http://www.w3.org/2000/svg">' +
        '<g id="ih-shake">' +
          '<path id="ih-line-bottom" fill="none" stroke="#c7ced9" stroke-width="2" stroke-linecap="round"/>' +
          '<g id="ih-sign">' +
            '<rect x="-4" y="-80" width="8" height="18" rx="3" fill="#3b4558"/>' +
            '<circle cx="' + RING.x + '" cy="' + RING.y + '" r="11" fill="none" stroke="#aab3c2" stroke-width="5"/>' +
            '<rect x="-292" y="-66" width="584" height="132" rx="22" fill="#111622" stroke="#263046" stroke-width="2"/>' +
            '<rect x="-290" y="-64" width="580" height="40" rx="20" fill="#ffffff" fill-opacity=".025"/>' +
            '<text x="0" y="27" text-anchor="middle" class="ih-word">Bait<tspan fill="#ef4444">Breaker</tspan></text>' +
          '</g>' +
          '<g id="ih-hook-pos">' + HOOK + '</g>' +
          '<g id="ih-simba-pos"><g id="ih-simba">' + SIMBA + '</g></g>' +
          '<path id="ih-line-top" fill="none" stroke="#c7ced9" stroke-width="2" stroke-linecap="round"/>' +
          '<g id="ih-crack" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" opacity="0">' +
            '<path d="M-14 -10 L-26 -18"/><path d="M14 -8 L28 -14"/><path d="M-12 10 L-24 18"/><path d="M13 9 L26 16"/>' +
          '</g>' +
        '</g>' +
        '<text id="ih-sub" x="400" y="500" text-anchor="middle" class="ih-sub">Snap the hook before you take the bait.</text>' +
      '</svg>';
  }

  var el = null;
  function setup() {
    var splash = document.getElementById("bb-intro-splash");
    var stage = splash && splash.querySelector(".ih-stage");
    if (!stage) return null;
    stage.innerHTML = markup();
    var q = function (id) { return stage.querySelector("#" + id); };
    return {
      splash: splash, stage: stage,
      svg: stage.querySelector("svg"), narrow: null, shake: q("ih-shake"), sign: q("ih-sign"), hook: q("ih-hook-pos"),
      lineTop: q("ih-line-top"), lineBottom: q("ih-line-bottom"), crack: q("ih-crack"),
      simbaPos: q("ih-simba-pos"), simba: q("ih-simba"), sub: q("ih-sub"),
      head: stage.querySelector(".is-head"), tail: stage.querySelector(".is-tail"),
      tongue: stage.querySelector(".is-tongue"), lids: stage.querySelector(".is-lids"),
      earL: stage.querySelector(".is-ear-l"), earR: stage.querySelector(".is-ear-r"),
      pupils: stage.querySelector(".is-pupils"),
      raf: 0, start: 0, playing: false
    };
  }

  // Sign-space point to world-space, given the sign's current pose.
  function signToWorld(p, sx, sy, rot) {
    // rotation pivots around the ring
    var dx = p.x - RING.x, dy = p.y - RING.y;
    var c = Math.cos(rot), s = Math.sin(rot);
    return { x: sx + RING.x + dx * c - dy * s, y: sy + RING.y + dx * s + dy * c };
  }

  function fitView(e) {
    // Narrow screens: crop the empty sides so the sign and Simba fill the width.
    var narrow = (e.splash.clientWidth || window.innerWidth) < (e.splash.clientHeight || window.innerHeight);
    if (narrow !== e.narrow) {
      e.narrow = narrow;
      e.svg.setAttribute("viewBox", narrow ? "96 -110 608 720" : "0 -110 800 720");
    }
  }

  function pose(t) {
    var e = el;
    fitView(e);

    /* --- the sign: yanked up by the line, then dropped when the line snaps --- */
    var tug1 = spring(t - T_PULL, 3.2, 0.5);           // first sharp tug
    var tug2 = spring(t - (T_PULL + 0.28), 3.4, 0.55); // second tug
    var drop = spring(t - T_SNAP, 2.2, 0.32);           // falls back and bounces
    var lift = (tug1 * 42 + tug2 * 40) * (1 - drop);
    var rotDeg = (wobble(t - T_PULL, 2.4, 3.5) * 5 + wobble(t - (T_PULL + 0.28), 2.6, 3.5) * 4) * (1 - drop * 0.6) +
                 wobble(t - T_SNAP - 0.12, 2.0, 2.8) * 3.5;
    var rot = rotDeg * Math.PI / 180;
    var sx = SIGN_X, sy = SIGN_Y - lift;
    e.sign.setAttribute("transform", "translate(" + f(sx) + " " + f(sy) + ") rotate(" + f(rotDeg) + " " + RING.x + " " + RING.y + ")");

    /* --- the hook: drops in on its line, catches the ring, then falls away after the snap --- */
    var caught = signToWorld(HOOK_CATCH, sx, sy, rot);
    var hx, hy, hrot = 0;
    if (t < T_CATCH) {
      var d = easeOut((t - T_HOOK_IN) / (T_CATCH - T_HOOK_IN));
      hx = caught.x + Math.sin(t * 7) * 16 * (1 - d);
      hy = lerp(-700, caught.y, d);
      hrot = Math.sin(t * 7 + 0.6) * 9 * (1 - d);
    } else if (t < T_SNAP + 0.18) {
      // hangs on the ring; a little settle bounce when it catches
      hx = caught.x;
      hy = caught.y - wobble(t - T_CATCH, 5, 9) * 6;
      hrot = rotDeg * 0.6;
    } else {
      // slips off the ring and drops out of frame, spinning
      var ft = t - (T_SNAP + 0.18);
      var rest = signToWorld(HOOK_CATCH, sx, sy, rot);
      hx = rest.x - 70 * ft - 20 * Math.sin(ft * 6) * Math.exp(-ft * 3);
      hy = rest.y - 60 * ft + 1500 * ft * ft;
      hrot = -ft * 520;
    }
    e.hook.setAttribute("transform", "translate(" + f(hx) + " " + f(hy) + ") rotate(" + f(hrot) + ")");

    /* --- the line --- */
    var topX = SIGN_X + HOOK_CATCH.x;
    if (t < T_SNAP) {
      // one line from the top of the screen to the hook eye; slack while dropping, taut while pulling
      var slack = t < T_PULL ? 14 * (1 - easeOut((t - T_CATCH + 0.2) / 0.4)) : 0;
      var mx = (topX + hx) / 2 + slack, my = (-1200 + hy) / 2;
      e.lineTop.setAttribute("d", "M" + f(topX) + " -1200 Q" + f(mx) + " " + f(my) + " " + f(hx) + " " + f(hy - 6));
      e.lineBottom.setAttribute("d", "");
    } else {
      // snapped at the bite point: the top half whips up out of frame...
      var st = t - T_SNAP;
      var endY = lerp(BITE_Y, -900, easeIn(st / 0.4));
      var curl = Math.sin(clamp01(st / 0.32) * Math.PI) * 38;
      e.lineTop.setAttribute("d", "M" + f(topX) + " -1200 Q" + f(topX + curl) + " " + f((-1200 + endY) / 2) + " " + f(topX - curl * 0.4) + " " + f(endY));
      // ...and the bottom half goes limp and falls with the hook.
      var len = hy - 6 - BITE_Y;
      var limp = clamp01(st / 0.35);
      var tipY = hy - 6 - lerp(len, 40, limp);
      var tipX = hx + lerp(topX - hx, 26, limp);
      e.lineBottom.setAttribute("d", "M" + f(tipX) + " " + f(tipY) + " Q" + f(lerp((tipX + hx) / 2, hx - 30, limp)) + " " + f((tipY + hy) / 2) + " " + f(hx) + " " + f(hy - 6));
    }

    /* --- crack marks at the bite --- */
    var crack = pulse(t, T_SNAP + 0.05, 0.1);
    e.crack.setAttribute("opacity", f(crack));
    e.crack.setAttribute("transform", "translate(" + f(topX) + " " + BITE_Y + ") scale(" + f(0.7 + crack * 0.5) + ")");

    /* --- screen nudge on the snap --- */
    var shake = wobble(t - T_SNAP, 14, 16) * 5;
    e.shake.setAttribute("transform", "translate(" + f(shake) + " " + f(-shake * 0.5) + ")");

    /* --- Simba: watches, leaps for the line, bites it, lands --- */
    var biteAt = { x: topX - MOUTH.x, y: BITE_Y - MOUTH.y };
    // Simba rides on top of the sign, so the seat moves with it.
    var seat = signToWorld(SIMBA_SEAT, sx, sy, rot);
    var SIMBA_REST = { x: seat.x - PAWS.x, y: seat.y - PAWS.y };
    var x, y, srot = 0, sq = 1;
    var enter = easeOut((t - 0.0) / 0.5);
    if (t < T_JUMP) {
      // crouch slightly before the jump
      var crouch = pulse(t, T_JUMP - 0.08, 0.1);
      x = SIMBA_REST.x;
      y = SIMBA_REST.y + (1 - enter) * 24 + crouch * 8;
      sq = 1 - crouch * 0.06;
      srot = rotDeg;
    } else if (t < T_SNAP) {
      var j = easeOut((t - T_JUMP) / (T_SNAP - T_JUMP));
      x = lerp(SIMBA_REST.x, biteAt.x, j);
      y = lerp(SIMBA_REST.y, biteAt.y, j) - Math.sin(j * Math.PI) * 40;
      srot = -16 * j;
    } else if (t < T_LAND) {
      var k = (t - T_SNAP) / (T_LAND - T_SNAP);
      var kx = easeInOut(k);
      x = lerp(biteAt.x, SIMBA_REST.x, kx);
      y = lerp(biteAt.y, SIMBA_REST.y, easeIn(k)) - Math.sin(k * Math.PI) * 70 * (1 - k);
      srot = lerp(-16, 6, k);
    } else {
      var lt = t - T_LAND;
      x = SIMBA_REST.x;
      y = SIMBA_REST.y;
      srot = rotDeg + 6 * (1 - spring(lt, 2.5, 0.6));
      sq = 1 - wobble(lt, 4, 7) * 0.08;
    }
    e.simbaPos.setAttribute("transform", "translate(" + f(x) + " " + f(y) + ")");
    e.simba.setAttribute("transform",
      "rotate(" + f(srot) + " " + f(120 * SIMBA_SCALE) + " " + f(150 * SIMBA_SCALE) + ") " +
      "translate(0 " + f(250 * SIMBA_SCALE * (1 - sq)) + ") scale(" + SIMBA_SCALE + " " + f(SIMBA_SCALE * sq) + ")");
    e.simba.style.opacity = f(clamp01(t / 0.25));

    // Head follows the hook before the jump, then looks out at you.
    if (e.head) {
      var look = t < T_SNAP ? lerp(-4, -10, clamp01((t - 0.3) / 0.5)) : lerp(-10, 8, spring(t - T_LAND, 1.6, 0.6));
      var tiltIn = t > T_LAND + 0.5 ? Math.sin(clamp01((t - T_LAND - 0.5) / 0.5) * Math.PI / 2) * 6 : 0;
      e.head.setAttribute("transform", "rotate(" + f(look + tiltIn) + " 120 170)");
    }
    if (e.pupils) {
      var px = t < T_SNAP ? -3 : lerp(-3, 0, clamp01((t - T_LAND) / 0.3));
      var py = t < T_SNAP ? -3 : lerp(-3, 0, clamp01((t - T_LAND) / 0.3));
      e.pupils.setAttribute("transform", "translate(" + f(px) + " " + f(py) + ")");
    }
    if (e.tail) {
      var wag = t > T_LAND ? Math.sin((t - T_LAND) * 22) * 14 : Math.sin(t * 9) * 5;
      e.tail.setAttribute("transform", "rotate(" + f(wag) + " 172 226)");
    }
    if (e.tongue) {
      var pant = t > T_LAND ? Math.sin(t * 15) * 0.06 : 0;
      var hide = t > T_JUMP - 0.05 && t < T_LAND ? 0.35 : 1;   // tongue in while biting
      e.tongue.setAttribute("transform", "translate(120 152) scale(1 " + f(hide + pant) + ") translate(-120 -152)");
    }
    if (e.lids) {
      var blink = Math.max(pulse(t, 0.55, 0.07), pulse(t, 2.55, 0.07));
      e.lids.setAttribute("transform", "translate(0 112) scale(1 " + f(blink) + ") translate(0 -112)");
    }
    var perk = t > T_PULL && t < T_JUMP ? -6 : 0;
    if (e.earL) e.earL.setAttribute("transform", "rotate(" + f(perk + wobble(t - T_LAND, 6, 8) * 8) + " 100 80)");
    if (e.earR) e.earR.setAttribute("transform", "rotate(" + f(-perk - wobble(t - T_LAND - 0.05, 6, 8) * 8) + " 140 80)");

    /* --- tagline and overlay fade --- */
    var subIn = easeOut((t - (T_LAND - 0.15)) / 0.5);
    e.sub.style.opacity = f(subIn);
    e.sub.setAttribute("transform", "translate(0 " + f((1 - subIn) * 10) + ")");
    var exit = easeInOut((t - EXIT_AT) / (DURATION - EXIT_AT));
    e.stage.style.opacity = f(clamp01(t / 0.15));
    e.splash.style.opacity = f(1 - exit);
  }

  function frame(now) {
    if (!el || !el.playing) return;
    var t = (now - el.start) / 1000;
    pose(Math.min(t, DURATION));
    if (t >= DURATION) { finish(); return; }
    el.raf = requestAnimationFrame(frame);
  }

  function finish() {
    if (el) { el.playing = false; cancelAnimationFrame(el.raf); }
    if (typeof window.__bbIntroDone === "function") window.__bbIntroDone();
  }

  function play() {
    if (!el) el = setup();
    if (!el) { finish(); return false; }
    cancelAnimationFrame(el.raf);
    el.playing = true;
    pose(0);
    el.start = performance.now();
    el.raf = requestAnimationFrame(frame);
    return true;
  }

  function stop() {
    if (!el) return;
    el.playing = false;
    cancelAnimationFrame(el.raf);
  }

  // Draw one exact moment; used for checking frames without real time passing.
  function renderAt(t) {
    if (!el) el = setup();
    if (!el) return false;
    stop();
    pose(t);
    return true;
  }

  window.BBIntro = { play: play, stop: stop, renderAt: renderAt, DURATION: DURATION };
  if (typeof window.__bbIntroReady === "function") window.__bbIntroReady();
})();
