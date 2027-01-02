(function () {
  "use strict";

  var tracks = [
    { title: "Slate Nocturne", tag: "TRACK 01 · 72 BPM · D MINOR 9", src: "assets/nocturne.mp3", dur: 20 },
    { title: "Pulse Modular", tag: "TRACK 02 · 108 BPM · A MINOR ARP", src: "assets/modular.mp3", dur: 18 },
    { title: "Glass Lydian", tag: "TRACK 03 · 84 BPM · F LYDIAN CHIMES", src: "assets/glass.mp3", dur: 18 }
  ];

  var idx = 0;
  var visPaused = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var audioEl = document.getElementById("ms-audio");
  var scope = document.getElementById("ms-scope");
  var sctx = scope ? scope.getContext("2d") : null;
  var playBtn = document.getElementById("ms-play");
  var heroBtn = document.getElementById("ms-play-hero");
  var visBtn = document.getElementById("ms-vis-toggle");
  var seek = document.getElementById("ms-seek");
  var curLbl = document.getElementById("ms-cur");
  var durLbl = document.getElementById("ms-dur");
  var lpSlider = document.getElementById("ms-lp");
  var volSlider = document.getElementById("ms-vol");
  var rateSlider = document.getElementById("ms-rate");
  var statusEl = document.getElementById("ms-status");
  var titleEl = document.getElementById("ms-active-title");
  var tagEl = document.getElementById("ms-active-tag");
  var cards = Array.prototype.slice.call(document.querySelectorAll(".ms-track-card"));

  var ac = null;
  var filterNode = null;
  var gainNode = null;
  var analyser = null;
  var freqData = null;
  var rafId = 0;

  function ensureWebAudio() {
    if (ac || !audioEl) return;
    var Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    ac = new Ctx();
    var src = ac.createMediaElementSource(audioEl);
    filterNode = ac.createBiquadFilter();
    filterNode.type = "lowpass";
    filterNode.frequency.value = Number(lpSlider.value);
    gainNode = ac.createGain();
    gainNode.gain.value = Number(volSlider.value) / 100;
    analyser = ac.createAnalyser();
    analyser.fftSize = 128;
    freqData = new Uint8Array(analyser.frequencyBinCount);
    src.connect(filterNode);
    filterNode.connect(gainNode);
    gainNode.connect(analyser);
    analyser.connect(ac.destination);
  }

  function fmt(sec) {
    var s = Math.max(0, Math.floor(sec || 0));
    return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
  }

  function drawScope() {
    if (!scope || !sctx) return;
    var w = scope.width, h = scope.height;
    sctx.clearRect(0, 0, w, h);
    sctx.fillStyle = "#0c0908";
    sctx.fillRect(0, 0, w, h);
    var bars = 48;
    var gap = 6;
    var bw = (w - 40 - gap * (bars - 1)) / bars;
    var live = analyser && freqData && audioEl && !audioEl.paused && !visPaused;
    if (live) analyser.getByteFrequencyData(freqData);
    for (var i = 0; i < bars; i++) {
      var val;
      if (live) {
        val = freqData[Math.min(freqData.length - 1, Math.floor(i * 0.9))] / 255;
      } else {
        val = 0.12 + 0.28 * Math.abs(Math.sin(i * 0.26 + idx * 1.3));
      }
      var bh = Math.max(6, val * (h - 36));
      var x = 20 + i * (bw + gap);
      var y = (h - bh) * 0.5;
      sctx.fillStyle = i % 6 === 0 ? "#e89c45" : (live ? "#d8b26e" : "#4a3d31");
      sctx.fillRect(x, y, bw, bh);
    }
    if (live) {
      rafId = window.requestAnimationFrame(drawScope);
    } else {
      rafId = 0;
    }
  }

  function loadTrack(nextIdx, autoPlay) {
    idx = (nextIdx + tracks.length) % tracks.length;
    var tr = tracks[idx];
    if (titleEl) titleEl.textContent = tr.title;
    if (tagEl) tagEl.textContent = tr.tag;
    if (durLbl) durLbl.textContent = fmt(tr.dur);
    if (curLbl) curLbl.textContent = "0:00";
    if (seek) seek.value = "0";
    if (audioEl) {
      audioEl.src = tr.src;
      audioEl.playbackRate = Number(rateSlider.value);
      audioEl.load();
    }
    cards.forEach(function (c, i) {
      var on = i === idx;
      c.classList.toggle("is-selected", on);
      c.setAttribute("aria-pressed", on ? "true" : "false");
    });
    if (autoPlay) togglePlay(true);
    else drawScope();
  }

  function togglePlay(forcePlay) {
    if (!audioEl) return;
    var shouldPlay = typeof forcePlay === "boolean" ? forcePlay : audioEl.paused;
    if (shouldPlay) {
      ensureWebAudio();
      if (ac && ac.state === "suspended") ac.resume();
      audioEl.play().then(function () {
        if (playBtn) { playBtn.textContent = "Pause Audio"; playBtn.setAttribute("aria-pressed", "true"); }
        if (statusEl) statusEl.textContent = "Playing: " + tracks[idx].title;
        if (!visPaused && !rafId) drawScope();
      }, function () {
        if (statusEl) statusEl.textContent = "Audio playback blocked by browser policy. Press Play Audio again.";
      });
    } else {
      audioEl.pause();
      if (playBtn) { playBtn.textContent = "Play Audio"; playBtn.setAttribute("aria-pressed", "false"); }
      if (statusEl) statusEl.textContent = "Paused: " + tracks[idx].title;
      drawScope();
    }
  }

  if (playBtn) playBtn.addEventListener("click", function () { togglePlay(); });
  if (heroBtn) heroBtn.addEventListener("click", function () { loadTrack(0, true); });
  var prevBtn = document.getElementById("ms-prev");
  var nextBtn = document.getElementById("ms-next");
  if (prevBtn) prevBtn.addEventListener("click", function () { loadTrack(idx - 1, !audioEl.paused); });
  if (nextBtn) nextBtn.addEventListener("click", function () { loadTrack(idx + 1, !audioEl.paused); });
  cards.forEach(function (c) {
    c.addEventListener("click", function () { loadTrack(Number(c.getAttribute("data-track-idx")), true); });
  });

  if (visBtn) {
    visBtn.textContent = visPaused ? "Play Visuals" : "Pause Visuals";
    visBtn.setAttribute("aria-pressed", visPaused ? "true" : "false");
    visBtn.addEventListener("click", function () {
      visPaused = !visPaused;
      visBtn.textContent = visPaused ? "Play Visuals" : "Pause Visuals";
      visBtn.setAttribute("aria-pressed", visPaused ? "true" : "false");
      if (!visPaused && audioEl && !audioEl.paused && !rafId) drawScope();
      else drawScope();
    });
  }

  if (audioEl) {
    audioEl.addEventListener("timeupdate", function () {
      var d = audioEl.duration || tracks[idx].dur;
      if (seek) seek.value = String(Math.round((audioEl.currentTime / d) * 100));
      if (curLbl) curLbl.textContent = fmt(audioEl.currentTime);
      if (durLbl && audioEl.duration) durLbl.textContent = fmt(audioEl.duration);
    });
    audioEl.addEventListener("ended", function () {
      if (playBtn) { playBtn.textContent = "Play Audio"; playBtn.setAttribute("aria-pressed", "false"); }
      if (statusEl) statusEl.textContent = "Finished: " + tracks[idx].title;
      drawScope();
    });
  }

  if (seek && audioEl) {
    seek.addEventListener("input", function () {
      var d = audioEl.duration || tracks[idx].dur;
      audioEl.currentTime = (Number(seek.value) / 100) * d;
    });
  }
  if (lpSlider) {
    lpSlider.addEventListener("input", function () {
      var hz = Number(lpSlider.value);
      document.getElementById("ms-lp-out").textContent = hz + " Hz";
      if (filterNode) filterNode.frequency.value = hz;
    });
  }
  if (volSlider) {
    volSlider.addEventListener("input", function () {
      var pct = Number(volSlider.value);
      document.getElementById("ms-vol-out").textContent = pct + "%";
      if (gainNode) gainNode.gain.value = pct / 100;
      else if (audioEl) audioEl.volume = pct / 100;
    });
  }
  if (rateSlider && audioEl) {
    rateSlider.addEventListener("input", function () {
      var rt = Number(rateSlider.value);
      document.getElementById("ms-rate-out").textContent = rt.toFixed(2) + "x";
      audioEl.playbackRate = rt;
    });
  }

  var form = document.getElementById("ms-form");
  var msg = document.getElementById("ms-form-msg");
  if (form && msg) {
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      var fd = new FormData(form);
      var payload = {
        name: String(fd.get("name") || "").trim(),
        email: String(fd.get("email") || "").trim(),
        concept: "Sonic Lab Audio Concept",
        message: String(fd.get("message") || "").trim(),
        website: String(fd.get("website") || "").trim()
      };
      if (!payload.name || !payload.email || !payload.message) {
        msg.textContent = "Complete name, email, and project brief first.";
        return;
      }
      msg.textContent = "Sending brief...";
      fetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      }).then(function (r) {
        if (r.ok) {
          msg.textContent = "Brief sent to contact@originzero.art.";
          form.reset();
        } else {
          msg.textContent = "Could not deliver. Email contact@originzero.art directly.";
        }
      }, function () {
        msg.textContent = "Network error. Email contact@originzero.art directly.";
      });
    });
  }

  drawScope();
})();
