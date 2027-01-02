(function () {
  "use strict";

  var film = document.getElementById("cm-film");
  var screen = document.getElementById("cm-screen");
  var playBtn = document.getElementById("cm-play");
  var soundBtn = document.getElementById("cm-sound");
  var clock = document.getElementById("cm-clock");
  var cap = document.getElementById("cm-caption");
  var lutBtns = Array.prototype.slice.call(document.querySelectorAll(".cm-lut"));
  var gateBtns = Array.prototype.slice.call(document.querySelectorAll(".cm-gate"));
  var shots = Array.prototype.slice.call(document.querySelectorAll(".cm-shot"));

  var acts = [
    "Act I: Basalt Dawn (00:00 to 00:05). Calm sea mist and warm tungsten flare.",
    "Act II: Concrete Skylight (00:05 to 00:10). Geometric daylight shafts.",
    "Act III: Alpine Dome (00:10 to 00:15). Midnight silhouette over pine ridges."
  ];

  function fmt(sec) {
    return "00:" + String(Math.max(0, Math.floor(sec || 0))).padStart(2, "0");
  }

  function syncPlay() {
    if (!playBtn || !film) return;
    var playing = !film.paused;
    playBtn.textContent = playing ? "Pause Film" : "Screen Film";
    playBtn.setAttribute("aria-pressed", playing ? "true" : "false");
  }

  if (playBtn && film) {
    playBtn.addEventListener("click", function () {
      if (film.paused) film.play().then(syncPlay, function () {});
      else { film.pause(); syncPlay(); }
    });
  }

  if (soundBtn && film) {
    soundBtn.addEventListener("click", function () {
      film.muted = !film.muted;
      soundBtn.textContent = film.muted ? "Unmute Score" : "Mute Score";
      soundBtn.setAttribute("aria-pressed", film.muted ? "true" : "false");
    });
  }

  if (film) {
    film.addEventListener("timeupdate", function () {
      var t = film.currentTime;
      var d = film.duration || 15;
      if (clock) clock.textContent = fmt(t) + " / " + fmt(d);
      var a = t < 5 ? 0 : (t < 10 ? 1 : 2);
      if (cap) cap.textContent = acts[a];
      shots.forEach(function (s, i) { s.classList.toggle("is-now", i === a); });
    });
    film.addEventListener("play", syncPlay);
    film.addEventListener("pause", syncPlay);
  }

  lutBtns.forEach(function (btn) {
    btn.addEventListener("click", function () {
      var lut = btn.getAttribute("data-lut") || "neutral";
      if (screen) screen.setAttribute("data-lut", lut);
      lutBtns.forEach(function (x) {
        var on = x === btn;
        x.classList.toggle("is-on", on);
        x.setAttribute("aria-pressed", on ? "true" : "false");
      });
    });
  });

  gateBtns.forEach(function (btn) {
    btn.addEventListener("click", function () {
      var gate = btn.getAttribute("data-gate") || "2.39";
      if (screen) screen.setAttribute("data-gate", gate);
      gateBtns.forEach(function (x) {
        var on = x === btn;
        x.classList.toggle("is-on", on);
        x.setAttribute("aria-pressed", on ? "true" : "false");
      });
    });
  });

  shots.forEach(function (s) {
    s.addEventListener("click", function () {
      if (!film) return;
      film.currentTime = Number(s.getAttribute("data-seek")) || 0;
      film.play().then(syncPlay, function () {});
    });
  });

  var form = document.getElementById("cm-form");
  var msg = document.getElementById("cm-form-msg");
  if (form && msg) {
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      var fd = new FormData(form);
      var data = {
        name: String(fd.get("name") || "").trim(),
        email: String(fd.get("email") || "").trim(),
        concept: "Nocturne Reel Cinematography Concept",
        message: String(fd.get("message") || "").trim(),
        website: String(fd.get("website") || "").trim()
      };
      if (!data.name || !data.email || !data.message) {
        msg.textContent = "Complete name, email, and brief.";
        return;
      }
      msg.textContent = "Dispatching...";
      fetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data)
      }).then(function (r) {
        if (r.ok) { msg.textContent = "Brief delivered to contact@originzero.art."; form.reset(); }
        else msg.textContent = "Could not send. Email contact@originzero.art.";
      }, function () {
        msg.textContent = "Network error. Email contact@originzero.art.";
      });
    });
  }
})();
