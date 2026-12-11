/*
 * Open Loop Apps: optional global leaderboards for the game runtimes.
 *
 * Games call   window.OLBoard && OLBoard.offer({ game: "<slug>", score: <int> })
 * at the end of a run. The sheet opens only when the score beats the best score this
 * browser has already been offered for that game, and only if /api/arcade/scores answers.
 * Posting is optional; nothing is sent unless the player taps Post.
 * The sheet also offers "Share my score" (see /arcade/share.js). If the leaderboard can't be
 * reached, a new best still opens the sheet with sharing only.
 * The sheet shows This week (resets Monday 00:00 UTC, best score per alias) and All time tabs.
 */
(function () {
  "use strict";

  var API = "/api/arcade/scores";

  // Sharing lives in its own file so games without the board can use it too
  if (!window.OLShare && !document.getElementById("olshare-js")) {
    var sj = document.createElement("script");
    sj.id = "olshare-js"; sj.src = "/arcade/share.js"; sj.defer = true;
    (document.head || document.documentElement).appendChild(sj);
  }
  var BOARDS = {
    "flappy-bird": { label: "Score" },
    "pixel-diner": { label: "Score" },
    "echokeys": { label: "Score" },
    "echokeys-scaletrainer": { label: "Score" },
    "tap-escape-speedrun": { label: "Sectors cleared" },
    "reelloop": { label: "Heaviest catch", fmt: function (v) { return (v / 100).toFixed(2) + " lb"; } },
  };
  var BAD = ["FUCK","SHIT","CUNT","NIGG","FAG","BITCH","DICK","COCK","PUSSY","SLUT","WHORE","RAPE","NAZI","KKK","HITLER"];

  function store(k, v) {
    try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) { return null; }
  }
  function fmt(game, v) { var b = BOARDS[game]; return b && b.fmt ? b.fmt(v) : Number(v).toLocaleString("en-US"); }
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }

  function req(opts, query) {
    var c = new AbortController(), t = setTimeout(function () { c.abort(); }, 4000);
    var o = opts || {}; o.cache = "no-store"; o.signal = c.signal;
    return fetch(API + (query || ""), o)
      .then(function (r) { return r.json().catch(function () { return null; }).then(function (j) { return { ok: r.ok, status: r.status, j: j }; }); })
      .catch(function () { return null; })
      .finally(function () { clearTimeout(t); });
  }
  function top(game, period) {
    return req(null, "?mode=" + encodeURIComponent(game) + "&period=" + (period || "week")).then(function (r) {
      return r && r.ok && r.j && Array.isArray(r.j.scores) ? r.j.scores : null;
    });
  }

  var CSS =
    ".olb{position:fixed;inset:0;z-index:2147483000;display:flex;align-items:flex-end;justify-content:center;background:rgba(2,6,23,.62);font:15px/1.45 system-ui,-apple-system,'Segoe UI',Roboto,Arial,sans-serif;color:#e5e7eb}" +
    ".olb *{box-sizing:border-box}" +
    ".olb-c{width:calc(100% - 20px);max-width:420px;max-height:calc(100% - 20px);overflow:auto;margin:0 0 max(10px,env(safe-area-inset-bottom));padding:16px;border:1px solid #1e293b;border-radius:16px;background:#0b1220;box-shadow:0 18px 50px rgba(0,0,0,.5)}" +
    ".olb-h{display:flex;align-items:baseline;justify-content:space-between;gap:10px;margin-bottom:10px}" +
    ".olb-h b{font-size:18px}.olb-h span{color:#94a3b8;font-size:13px}" +
    ".olb form{display:flex;gap:8px;margin:0 0 6px}" +
    ".olb input{flex:1;min-width:0;min-height:44px;padding:8px 12px;border-radius:10px;border:1px solid #334155;background:#020617;color:#e5e7eb;font:700 16px ui-monospace,Menlo,monospace;letter-spacing:.08em;text-transform:uppercase}" +
    ".olb button{min-height:44px;padding:8px 16px;border-radius:10px;border:1px solid #38bdf8;background:#38bdf8;color:#020617;font:700 15px system-ui,sans-serif;cursor:pointer}" +
    ".olb button.g{background:transparent;color:#cbd5e1;border-color:#334155}" +
    ".olb :focus-visible{outline:3px solid #fbbf24;outline-offset:2px}" +
    ".olb-m{min-height:1.4em;margin:0 0 8px;color:#94a3b8;font-size:13px}.olb-m.e{color:#f87171}" +
    ".olb-t{display:flex;gap:6px;margin:6px 0 8px}" +
    ".olb .olb-t button{min-height:34px;padding:4px 12px;border-radius:999px;border:1px solid #334155;background:transparent;color:#94a3b8;font:600 13px system-ui,sans-serif}" +
    ".olb .olb-t button[aria-selected=true]{border-color:#38bdf8;color:#e5e7eb;background:rgba(56,189,248,.14)}" +
    ".olb ol{margin:0;padding:0;list-style:none;display:grid;gap:2px}" +
    ".olb li{display:grid;grid-template-columns:2em minmax(0,1fr) auto;gap:8px;padding:4px 6px;border-radius:6px}" +
    ".olb li:nth-child(odd){background:rgba(148,163,184,.07)}.olb li b{text-align:right;font-variant-numeric:tabular-nums}" +
    ".olb li.me{outline:1px solid #38bdf8}" +
    ".olb-s{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin:0 0 8px}.olb-s span{color:#94a3b8;font-size:13px}" +
    ".olb button.s{background:transparent;color:#38bdf8}" +
    ".olb-f{display:flex;justify-content:space-between;align-items:center;gap:10px;margin-top:12px;font-size:12px;color:#7d8ba5}.olb-f a{color:#7fb3ff}";

  function rows(game, list, mine) {
    if (!list.length) return '<li><span></span><span>No scores yet. Be the first.</span><b></b></li>';
    return list.map(function (r, i) {
      var me = mine && r.a === mine.a && r.s === mine.s;
      return '<li class="' + (me ? "me" : "") + '"><span>' + (i + 1) + ".</span><span>" + esc(r.a) + "</span><b>" + esc(fmt(game, r.s)) + "</b></li>";
    }).join("");
  }

  // list is null when the leaderboard didn't answer: the sheet then offers sharing only
  function open(game, score, list) {
    if (document.querySelector(".olb")) return;
    if (!document.getElementById("olb-css")) {
      var st = document.createElement("style"); st.id = "olb-css"; st.textContent = CSS; document.head.appendChild(st);
    }
    var b = BOARDS[game], alias = store("olboard_alias") || "";
    var root = document.createElement("div");
    root.className = "olb";
    root.setAttribute("role", "dialog");
    root.setAttribute("aria-modal", "true");
    root.setAttribute("aria-label", "Leaderboard");
    root.innerHTML =
      '<div class="olb-c">' +
      '<div class="olb-h"><b>' + (score ? "New best: " + esc(fmt(game, score)) : "Leaderboard") + "</b><span>" + esc(b.label) + "</span></div>" +
      (score && list ? '<form><input maxlength="8" autocomplete="off" spellcheck="false" aria-label="Alias" placeholder="ALIAS" value="' + esc(alias) + '"><button type="submit">Post</button></form>' : "") +
      (list ? '<p class="olb-m" aria-live="polite">' + (score ? "Post it to the global top 10? Optional." : "") + "</p>" : "") +
      (score ? '<div class="olb-s"><button type="button" class="s">Share my score</button><span aria-live="polite"></span></div>' : "") +
      (list ? '<div class="olb-t" role="tablist" aria-label="Leaderboard period"><button type="button" role="tab" data-p="week" aria-selected="true">This week</button><button type="button" role="tab" data-p="all" aria-selected="false">All time</button></div>' + "<ol>" + rows(game, list) + "</ol>" : "") +
      '<div class="olb-f"><span>' + (list ? 'Stores your alias, score and a daily IP hash. <a href="/privacy/" target="_top">Privacy</a>' : "") + '</span><button type="button" class="g">' + (score ? "Not now" : "Close") + "</button></div>" +
      "</div>";

    // Keep taps and keys inside the sheet from reaching the game underneath
    ["pointerdown", "pointerup", "mousedown", "mouseup", "touchstart", "touchend", "click", "keydown", "keyup", "keypress"].forEach(function (t) {
      root.addEventListener(t, function (e) {
        if (t === "keydown" && e.key === "Escape") close();
        if (e.target === root && t === "pointerdown") close();
        e.stopPropagation();
      });
    });
    function close() { root.remove(); }
    root.querySelector(".olb-f button").addEventListener("click", close);

    var sb = root.querySelector(".olb-s button");
    if (sb) {
      var ss = root.querySelector(".olb-s span");
      sb.addEventListener("click", function () {
        if (!window.OLShare) { ss.textContent = "Sharing isn't ready yet. Try again in a moment."; return; }
        sb.disabled = true;
        window.OLShare.share({ game: game, score: fmt(game, score), label: b.label }).then(function (r) {
          sb.disabled = false;
          ss.textContent = r === "copied" ? "Link copied. Paste it anywhere." : r === "failed" ? "Couldn't share from this browser." : "";
        });
      });
    }

    var form = root.querySelector("form"), msg = root.querySelector(".olb-m"), ol = root.querySelector("ol");
    var period = "week", mine = null;
    function load() { top(game, period).then(function (l) { if (l) ol.innerHTML = rows(game, l, mine); }); }
    var tabs = root.querySelector(".olb-t");
    if (tabs) tabs.addEventListener("click", function (e) {
      var t = e.target.closest("button"); if (!t) return;
      period = t.getAttribute("data-p");
      root.querySelectorAll(".olb-t button").forEach(function (x) { x.setAttribute("aria-selected", String(x === t)); });
      load();
    });
    if (form) {
      var input = form.querySelector("input"), btn = form.querySelector("button");
      input.addEventListener("input", function () { input.value = input.value.toUpperCase().replace(/[^A-Z0-9_-]/g, "").slice(0, 8); });
      form.addEventListener("submit", function (e) {
        e.preventDefault();
        var a = input.value.trim();
        msg.className = "olb-m e";
        if (!a) { msg.textContent = "Enter an alias (up to 8 letters or digits)."; return; }
        if (BAD.some(function (w) { return a.indexOf(w) >= 0; })) { msg.textContent = "Pick a different alias."; return; }
        btn.disabled = true; msg.className = "olb-m"; msg.textContent = "Posting...";
        req({ method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ mode: game, a: a, s: score }) }).then(function (r) {
          if (r && r.ok) {
            store("olboard_alias", a);
            form.remove(); msg.textContent = "Posted.";
            root.querySelector(".olb-f button").textContent = "Close";
            mine = { a: a, s: score }; load();
          } else {
            btn.disabled = false; msg.className = "olb-m e";
            msg.textContent = (r && r.j && r.j.error) || "Couldn't reach the leaderboard. Try again later.";
          }
        });
      });
      setTimeout(function () { try { input.focus({ preventScroll: true }); } catch (e) {} }, 50);
    }
    else if (sb) setTimeout(function () { try { sb.focus({ preventScroll: true }); } catch (e) {} }, 50);
    document.body.appendChild(root);
  }

  window.OLBoard = {
    offer: function (o) {
      var game = o && o.game, score = Math.floor(Number(o && o.score));
      if (!BOARDS[game] || !(score > 0)) return;
      var key = "olboard_best_" + game, prev = Number(store(key)) || 0;
      if (score <= prev) return;
      store(key, String(score));           // offered once per new best, posted or not
      top(game, "week").then(function (list) { open(game, score, list); });
    },
    show: function (game) {
      if (!BOARDS[game]) return;
      top(game, "week").then(function (list) { if (list) open(game, 0, list); });
    },
  };
})();
