/*
 * Open Loop Apps: share a new best score.
 *
 *   OLShare.share({ game: "<slug or board id>", score: "1,234", label: "Score" })  -> Promise<"shared"|"copied"|"cancelled"|"failed">
 *
 * Opens the device's share menu where there is one, otherwise copies the text and link.
 * The link is the game's landing page (/games/<slug>/), which carries that game's share image.
 * Game names come from /arcade/catalog.json, written at build time from lib/games.json,
 * so a rename there needs no change here. Nothing is sent anywhere unless the player picks a target.
 */
(function () {
  "use strict";
  if (window.OLShare) return;

  // Loaded up front: the share menu must open inside the tap itself (Safari rejects it after an await)
  var cat = {};
  fetch("/arcade/catalog.json", { cache: "no-cache" })
    .then(function (r) { return r.ok ? r.json() : {}; })
    .then(function (j) { if (j && typeof j === "object") cat = j; })
    .catch(function () {});

  function base() {
    var h = location.hostname;
    // Production shares always point at the canonical host; previews and local builds point at themselves
    return /(^|\.)openloopapps\.com$/.test(h) ? "https://openloopapps.com" : location.origin;
  }
  function pretty(slug) {
    return String(slug).split("-").map(function (w) { return w.charAt(0).toUpperCase() + w.slice(1); }).join(" ");
  }

  function message(title, score, label) {
    var what = label && label.toLowerCase() !== "score" ? " (" + label.toLowerCase() + ")" : "";
    return "New best in " + title + ": " + score + what + ". Can you beat it?";
  }

  function copy(text) {
    if (navigator.clipboard && window.isSecureContext) {
      return navigator.clipboard.writeText(text).then(function () { return true; }, function () { return legacyCopy(text); });
    }
    return Promise.resolve(legacyCopy(text));
  }
  function legacyCopy(text) {
    var ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.cssText = "position:fixed;top:0;left:0;opacity:0;pointer-events:none";
    document.body.appendChild(ta);
    ta.select();
    var ok = false;
    try { ok = document.execCommand("copy"); } catch (e) { ok = false; }
    ta.remove();
    return ok;
  }

  function share(o) {
    var game = o && o.game;
    if (!game) return Promise.resolve("failed");
    var info = cat[game] || {};
    var title = info.title || pretty(game);
    var url = base() + "/games/" + (info.slug || game) + "/";
    var text = message(title, o.score, o.label || info.label);
    var data = { title: title + " | Open Loop Apps", text: text, url: url };
    var fallback = function () { return copy(text + " " + url).then(function (ok) { return ok ? "copied" : "failed"; }); };
    if (navigator.share && (!navigator.canShare || navigator.canShare(data))) {
      return navigator.share(data).then(
        function () { return "shared"; },
        function (e) { return e && e.name === "AbortError" ? "cancelled" : fallback(); }
      );
    }
    return fallback();
  }

  // Wire a button: shares on click and shows a short result next to it (optional status element)
  function wire(btn, getOpts, status) {
    btn.addEventListener("click", function () {
      btn.disabled = true;
      share(getOpts()).then(function (r) {
        btn.disabled = false;
        if (!status) return;
        status.textContent =
          r === "copied" ? "Link copied. Paste it anywhere." :
          r === "failed" ? "Couldn't share from this browser." : "";
      });
    });
  }

  window.OLShare = { share: share, wire: wire };
})();
