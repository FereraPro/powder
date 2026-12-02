// Build 225: phone diagnostics. Loaded first: <script src="powder_diag.js" data-build="225"></script>
// Banner for context loss / JS errors, and a last-5-events log in localStorage (shown with ?log=1,
// or when the page reloads within 60 s of a context loss). The game adds steps via window.__powderLog(msg).
(function () {
  var KEY = 'powderDiag', LOST = 'powderCtxLost';
  var BUILD = (document.currentScript && document.currentScript.getAttribute('data-build')) || '?';
  var log = [], bannerEl = null, logEl = null;
  function ls(f) { try { return f(); } catch (e) { return null; } }
  log = ls(function () { return JSON.parse(localStorage.getItem(KEY) || '[]'); }) || [];
  if (!Array.isArray(log)) log = [];

  function clock(t) { return new Date(t).toISOString().slice(11, 23); }
  function lines() { return log.map(function (r) { return clock(r.t) + ' b' + r.b + ' ' + r.e; }).join('\n'); }
  function box(top, onTap) {
    var d = document.createElement('div');
    d.style.cssText = 'position:fixed;left:0;right:0;top:' + top + ';z-index:2147483647;padding:calc(6px + env(safe-area-inset-top)) 12px 6px;' +
      'background:#b3261e;color:#fff;font:600 14px/1.3 system-ui,sans-serif;white-space:pre-wrap;touch-action:manipulation';
    d.addEventListener('click', onTap); d.addEventListener('touchend', onTap);
    (document.body || document.documentElement).appendChild(d);
    return d;
  }
  function gone(el) { if (el && el.parentNode) el.parentNode.removeChild(el); }
  function banner(text, reload) {
    gone(bannerEl);
    bannerEl = box('0', function (ev) { ev.preventDefault(); if (reload) location.reload(); else { gone(bannerEl); bannerEl = null; } });
    bannerEl.textContent = String(text).slice(0, 120);
  }
  function showLog() {
    gone(logEl);
    logEl = box('auto', function () { gone(logEl); logEl = null; });
    logEl.style.top = bannerEl ? '2.6em' : '0'; logEl.style.background = 'rgba(0,0,0,0.85)'; logEl.style.fontWeight = '400';
    logEl.textContent = lines() + '\n(tap to close)';
  }
  function ev(msg) {
    log.push({ t: Date.now(), b: BUILD, e: String(msg).slice(0, 120) });
    if (log.length > 5) log = log.slice(-5);
    ls(function () { localStorage.setItem(KEY, JSON.stringify(log)); });
    if (logEl) showLog();
  }
  window.__powderLog = ev;

  window.addEventListener('error', function (e) {
    var m = e.message || 'error'; ev('error: ' + m); banner('JS error: ' + m, false);
  });
  window.addEventListener('unhandledrejection', function (e) {
    var r = e.reason, m = r && r.message ? r.message : String(r); ev('rejection: ' + m); banner('JS error: ' + m, false);
  });
  document.addEventListener('visibilitychange', function () { ev('visibility ' + document.visibilityState); });
  window.addEventListener('pagehide', function (e) { ev('pagehide' + (e.persisted ? ' (bfcache)' : '')); });
  window.addEventListener('pageshow', function (e) { ev('pageshow' + (e.persisted ? ' (restored from bfcache)' : '')); });

  var cv = document.getElementById('canvas');
  if (cv) {
    cv.addEventListener('webglcontextlost', function () {
      ev('webglcontextlost'); ls(function () { localStorage.setItem(LOST, String(Date.now())); });
      banner('Graphics context lost - tap to reload', true);
    });
    cv.addEventListener('webglcontextrestored', function () { ev('webglcontextrestored'); });
  }

  var lost = Number(ls(function () { return localStorage.getItem(LOST); })) || 0;
  ev('page load' + (lost && Date.now() - lost < 60000 ? ' (reload after context loss)' : ''));
  if (/[?&]log=1/.test(location.search) || (lost && Date.now() - lost < 60000)) {
    var show = function () { showLog(); };
    if (document.body) show(); else document.addEventListener('DOMContentLoaded', show);
  }
})();
