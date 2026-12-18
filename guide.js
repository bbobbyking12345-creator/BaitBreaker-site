// Setup guide, module videos and home page motion.
(function() {
  "use strict";

  var reduceMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var canObserve = "IntersectionObserver" in window;

  // ---------- Videos ----------
  function loadVideo(v) {
    if (!v.getAttribute("src") && v.dataset.src) {
      v.setAttribute("src", v.dataset.src);
    }
  }

  function playVideo(v) {
    loadVideo(v);
    var p = v.play();
    if (p && p.catch) p.catch(function() {});
  }

  function setFramePlaying(frame, playing) {
    if (frame) frame.classList.toggle("is-playing", playing);
  }

  function initGuideVideos() {
    var frames = document.querySelectorAll(".guide-video-frame");
    frames.forEach(function(frame) {
      var v = frame.querySelector("video");
      if (!v) return;
      v.addEventListener("play", function() { setFramePlaying(frame, true); });
      v.addEventListener("pause", function() { setFramePlaying(frame, false); });
      frame.addEventListener("click", function() {
        if (v.paused) { frame.dataset.userPaused = ""; playVideo(v); }
        else { frame.dataset.userPaused = "1"; v.pause(); }
      });
    });

    if (!canObserve || reduceMotion) return;
    var io = new IntersectionObserver(function(entries) {
      entries.forEach(function(e) {
        var v = e.target.querySelector("video");
        if (!v) return;
        if (e.isIntersecting && e.intersectionRatio >= 0.55) {
          if (e.target.dataset.userPaused !== "1") playVideo(v);
        } else if (!v.paused) {
          v.pause();
        }
      });
    }, { threshold: [0, 0.55] });
    frames.forEach(function(f) { io.observe(f); });
  }

  function initHomeModuleRail() {
    document.querySelectorAll(".sc-mod").forEach(function(card) {
      var v = card.querySelector("video");
      if (!v) return;
      card.addEventListener("mouseenter", function() { if (!reduceMotion) playVideo(v); });
      card.addEventListener("mouseleave", function() { v.pause(); });
      card.addEventListener("focus", function() { if (!reduceMotion) playVideo(v); });
      card.addEventListener("blur", function() { v.pause(); });
    });
  }

  // ---------- Guide navigation ----------
  function markToc(id) {
    document.querySelectorAll(".guide-toc button").forEach(function(b) {
      b.classList.toggle("active", b.dataset.target === id);
    });
  }

  window.scrollToGuide = function(id) {
    var el = document.getElementById(id);
    if (!el) return;
    setTimeout(function() {
      el.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "start" });
    }, 30);
    markToc(id);
  };

  window.openGuide = function(id) {
    if (typeof switchTab === "function") switchTab("guide");
    if (id) {
      window.scrollToGuide(id);
    } else {
      window.scrollTo(0, 0);
      markToc("guide-start");
    }
  };

  window.openGuideModule = function(sec) {
    if (typeof switchTab === "function") switchTab("dashboard");
    window.scrollTo(0, 0);
    var btn = document.querySelector('.sb-item[data-sec="' + sec + '"]');
    if (btn && typeof openSection === "function") openSection(sec, btn);
  };

  function initTocSpy() {
    if (!canObserve) return;
    var sections = document.querySelectorAll(".guide-section");
    var io = new IntersectionObserver(function(entries) {
      entries.forEach(function(e) {
        if (e.isIntersecting) markToc(e.target.id);
      });
    }, { rootMargin: "-30% 0px -60% 0px" });
    sections.forEach(function(s) { io.observe(s); });
  }

  // ---------- Reveal on scroll ----------
  function initReveal() {
    var els = document.querySelectorAll(".bb-reveal, .guide-section");
    if (!canObserve || reduceMotion) {
      els.forEach(function(el) { el.classList.add("is-visible"); });
      return;
    }
    document.documentElement.classList.add("bb-motion");
    var io = new IntersectionObserver(function(entries) {
      entries.forEach(function(e) {
        if (e.isIntersecting) {
          e.target.classList.add("is-visible");
          io.unobserve(e.target);
        }
      });
    }, { threshold: 0.12, rootMargin: "0px 0px -40px 0px" });
    els.forEach(function(el) { io.observe(el); });
  }

  // Hero plays its entrance once the intro splash is out of the way.
  function initHeroEntrance() {
    var hero = document.querySelector(".sc-hero");
    if (!hero) return;
    if (reduceMotion) { hero.classList.add("is-in"); return; }
    document.documentElement.classList.add("bb-motion");
    var splash = document.getElementById("bb-intro-splash");
    function go() { hero.classList.add("is-in"); }
    if (!splash) { go(); return; }
    var started = false;
    function check() {
      if (started) return;
      if (!splash.classList.contains("active") || splash.classList.contains("intro-fade-out")) {
        started = true; go();
      }
    }
    new MutationObserver(check).observe(splash, { attributes: true, attributeFilter: ["class"] });
    // The splash starts on load, so give it a moment before checking.
    setTimeout(check, 120);
    setTimeout(function() { if (!started) { started = true; go(); } }, 3400);
  }

  // ---------- Count up ----------
  window.bbCountUp = function(el, target) {
    if (!el) return;
    target = Number(target) || 0;
    if (reduceMotion || target === 0) { el.textContent = target.toLocaleString(); return; }
    var start = null, dur = 1100;
    function step(t) {
      if (start === null) start = t;
      var k = Math.min(1, (t - start) / dur);
      var eased = 1 - Math.pow(1 - k, 3);
      el.textContent = Math.round(target * eased).toLocaleString();
      if (k < 1) requestAnimationFrame(step);
    }
    requestAnimationFrame(step);
  };

  function init() {
    initGuideVideos();
    initHomeModuleRail();
    initTocSpy();
    initReveal();
    initHeroEntrance();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
