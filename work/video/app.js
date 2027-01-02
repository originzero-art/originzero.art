(function () {
  "use strict";

  var vid = document.getElementById("vd-video");
  var shell = document.getElementById("vd-shell");
  var playBtn = document.getElementById("vd-play");
  var muteBtn = document.getElementById("vd-mute");
  var seek = document.getElementById("vd-seek");
  var tc = document.getElementById("vd-tc");
  var status = document.getElementById("vd-status");
  var rates = Array.prototype.slice.call(document.querySelectorAll(".vd-rate"));
  var asps = Array.prototype.slice.call(document.querySelectorAll(".vd-asp"));
  var jumps = Array.prototype.slice.call(document.querySelectorAll(".vd-scene-card"));

  function fmt(sec) {
    var s = Math.max(0, Math.floor(sec || 0));
    return "00:" + String(s).padStart(2, "0");
  }

  function updatePlayLabel() {
    if (!playBtn || !vid) return;
    var playing = !vid.paused;
    playBtn.textContent = playing ? "Pause Reel" : "Play Reel";
    playBtn.setAttribute("aria-pressed", playing ? "true" : "false");
  }

  if (playBtn && vid) {
    playBtn.addEventListener("click", function () {
      if (vid.paused) {
        vid.play().then(function () {
          updatePlayLabel();
          if (status) status.textContent = "Playing motion reel (muted=" + vid.muted + ").";
        }, function () {
          if (status) status.textContent = "Playback blocked. Press Play Reel again.";
        });
      } else {
        vid.pause();
        updatePlayLabel();
        if (status) status.textContent = "Reel paused at " + fmt(vid.currentTime) + ".";
      }
    });
  }

  if (muteBtn && vid) {
    muteBtn.addEventListener("click", function () {
      vid.muted = !vid.muted;
      muteBtn.textContent = vid.muted ? "Unmute" : "Mute";
      muteBtn.setAttribute("aria-pressed", vid.muted ? "true" : "false");
      if (status) status.textContent = vid.muted ? "Audio muted." : "Audio enabled.";
    });
  }

  if (vid) {
    vid.addEventListener("timeupdate", function () {
      var d = vid.duration || 13;
      if (seek) seek.value = String(Math.round((vid.currentTime / d) * 100));
      if (tc) tc.textContent = fmt(vid.currentTime) + " / " + fmt(d);
    });
    vid.addEventListener("pause", updatePlayLabel);
    vid.addEventListener("play", updatePlayLabel);
  }

  if (seek && vid) {
    seek.addEventListener("input", function () {
      var d = vid.duration || 13;
      vid.currentTime = (Number(seek.value) / 100) * d;
    });
  }

  rates.forEach(function (btn) {
    btn.addEventListener("click", function () {
      var r = Number(btn.getAttribute("data-rate")) || 1;
      if (vid) vid.playbackRate = r;
      rates.forEach(function (x) {
        var on = x === btn;
        x.classList.toggle("is-live", on);
        x.setAttribute("aria-pressed", on ? "true" : "false");
      });
    });
  });

  asps.forEach(function (btn) {
    btn.addEventListener("click", function () {
      var asp = btn.getAttribute("data-aspect") || "16:9";
      if (shell) shell.setAttribute("data-aspect", asp);
      asps.forEach(function (x) {
        var on = x === btn;
        x.classList.toggle("is-live", on);
        x.setAttribute("aria-pressed", on ? "true" : "false");
      });
      if (status) status.textContent = "Previewing " + asp + " crop mask.";
    });
  });

  jumps.forEach(function (card) {
    card.addEventListener("click", function () {
      if (!vid) return;
      vid.currentTime = Number(card.getAttribute("data-jump")) || 0;
      vid.play().catch(function () {});
      updatePlayLabel();
    });
  });

  var form = document.getElementById("vd-form");
  var msg = document.getElementById("vd-form-msg");
  if (form && msg) {
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      var fd = new FormData(form);
      var body = {
        name: String(fd.get("name") || "").trim(),
        email: String(fd.get("email") || "").trim(),
        concept: "Kinetic Reel Video Concept",
        message: String(fd.get("message") || "").trim(),
        website: String(fd.get("website") || "").trim()
      };
      if (!body.name || !body.email || !body.message) {
        msg.textContent = "Fill in name, email, and brief.";
        return;
      }
      msg.textContent = "Sending...";
      fetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body)
      }).then(function (r) {
        if (r.ok) { msg.textContent = "Sent to contact@originzero.art."; form.reset(); }
        else msg.textContent = "Delivery failed. Email contact@originzero.art.";
      }, function () {
        msg.textContent = "Network error. Email contact@originzero.art.";
      });
    });
  }
})();
