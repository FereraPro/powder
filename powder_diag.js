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
// Sound readout: only with ?sound=1. Shows what this phone's audio really does; changes nothing until a button is pressed.
(function () {
  if (!/[?&]sound=1/.test(location.search)) return;
  var build = (document.currentScript && document.currentScript.getAttribute('data-build')) || '?';
  var ctxs = [], errs = [], taps = 0, loop = null, conn = AudioNode.prototype.connect;
  function note(m) { errs.push(String(m).slice(0, 90)); if (errs.length > 4) errs.shift(); }
  AudioNode.prototype.connect = function (d) {
    try {
      if (d && d === this.context.destination && !this.__own) {
        var c = this.context, r = ctxs.filter(function (x) { return x.c === c; })[0];
        if (!r) {
          r = { c: c, an: c.createAnalyser(), peak: 0, t: 0, moving: false, seen: [c.state] };
          r.an.fftSize = 2048; ctxs.push(r);
          c.addEventListener('statechange', function () { r.seen.push(c.state); if (r.seen.length > 6) r.seen.shift(); });
        }
        conn.call(this, r.an);
      }
    } catch (e) { note('tap: ' + e.message); }
    return conn.apply(this, arguments);
  };
  if (window.AudioWorklet) {
    var add = AudioWorklet.prototype.addModule;
    AudioWorklet.prototype.addModule = function (u) {
      return add.apply(this, arguments).then(function (v) { note('module ok'); return v; }, function (e) { note('module FAILED ' + u + ' ' + e.message); throw e; });
    };
  }
  document.addEventListener('touchend', function () { taps++; }, true);
  document.addEventListener('mouseup', function () { taps++; }, true);
  function beep(c, who) {
    try {
      if (c.state !== 'running') c.resume().catch(function (e) { note(who + ' resume: ' + e.message); });
      var o = c.createOscillator(), g = c.createGain();
      g.__own = true; g.gain.value = 0.3; o.frequency.value = 660;
      o.connect(g); g.connect(c.destination); o.start(); o.stop(c.currentTime + 0.7);
      setTimeout(function () { note(who + ' beep: ' + c.state); }, 400);
    } catch (e) { note(who + ' beep: ' + e.message); }
  }
  function wav() {
    var n = 8000, b = new Uint8Array(44 + n), v = new DataView(b.buffer);
    function s(p, t) { for (var i = 0; i < t.length; i++) b[p + i] = t.charCodeAt(i); }
    s(0, 'RIFF'); v.setUint32(4, 36 + n, true); s(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
    v.setUint32(24, 8000, true); v.setUint32(28, 8000, true); v.setUint16(32, 1, true); v.setUint16(34, 8, true); s(36, 'data'); v.setUint32(40, n, true);
    b.fill(128, 44); return URL.createObjectURL(new Blob([b], { type: 'audio/wav' }));
  }
  function saved() {
    try {
      for (var i = 0; i < localStorage.length; i++) {
        var s = localStorage.getItem(localStorage.key(i)) || '';
        if (s.indexOf('sound_on') < 0) continue;
        return 'saved: ' + ['sound_on', 'sound_volume', 'music_on', 'music_volume'].map(function (k) {
          var m = s.match(new RegExp(k + '[^a-z0-9.]+(true|false|[0-9.]+)')); return k.replace('_volume', ' vol').replace('_on', '') + '=' + (m ? m[1].slice(0, 4) : '?'); }).join(' ');
      }
    } catch (e) { return 'saved: ' + e.message; }
    return 'saved: nothing yet';
  }
  function ui() {
    var p = document.createElement('div'), txt = document.createElement('div'), row = document.createElement('div'), t0 = Date.now(), fresh = null;
    p.style.cssText = 'position:fixed;left:env(safe-area-inset-left);top:0;z-index:2147483646;width:min(430px,60vw);padding:6px 10px;background:rgba(0,0,0,.8);color:#fff;font:12px/1.35 ui-monospace,Menlo,monospace;white-space:pre-wrap;overflow-wrap:anywhere;pointer-events:none';
    row.style.cssText = 'pointer-events:auto;display:flex;gap:8px;margin-top:6px';
    [['BEEP 1', function () { ctxs.length ? beep(ctxs[0].c, '1') : note('1: game has no audio yet'); }],
     ['BEEP 2', function () { try { fresh = fresh || new (window.AudioContext || window.webkitAudioContext)(); beep(fresh, '2'); } catch (e) { note('2: ' + e.message); } }],
     ['BEEP 3', function () {
       if (!loop) { loop = new Audio(wav()); loop.loop = true; loop.setAttribute('playsinline', ''); }
       loop.play().then(function () { note('3 loop playing'); }, function (e) { note('3 loop: ' + e.message); });
       ctxs.length ? beep(ctxs[0].c, '3') : note('3: game has no audio yet');
     }]].forEach(function (b) {
      var e = document.createElement('button'); e.textContent = b[0];
      e.style.cssText = 'flex:1;min-height:44px;border:0;border-radius:8px;background:#fff;color:#000;font:700 14px system-ui;touch-action:manipulation';
      e.addEventListener('click', b[1]); row.appendChild(e);
    });
    p.appendChild(txt); p.appendChild(row); document.body.appendChild(p);
    setInterval(function () {
      var L = [], mode = ['fullscreen', 'standalone', 'minimal-ui', 'browser'].filter(function (m) { return matchMedia('(display-mode: ' + m + ')').matches; })[0];
      L.push('SOUND CHECK build ' + build + '  ' + location.host.split('.')[0] + location.pathname + '  ' + Math.round((Date.now() - t0) / 1000) + 's');
      L.push('opened: ' + mode + (navigator.standalone ? ' icon' : '') + '  taps ' + taps + '  session ' + (navigator.audioSession ? navigator.audioSession.type + '/' + navigator.audioSession.state : 'none'));
      L.push(saved()); L.push('contexts ' + ctxs.length);
      ctxs.forEach(function (r) {
        var b = new Float32Array(2048), s = 0, i; r.an.getFloatTimeDomainData(b);
        for (i = 0; i < b.length; i++) s += b[i] * b[i];
        s = Math.sqrt(s / b.length); r.peak = Math.max(r.peak, s); r.moving = r.c.currentTime > r.t; r.t = r.c.currentTime;
        L.push(' ' + r.c.state.toUpperCase() + ' clock ' + (r.moving ? 'MOVING' : 'STOPPED') + ' ' + r.t.toFixed(1) + '  ' + r.c.sampleRate + 'Hz');
        L.push(' level ' + s.toFixed(4) + '  peak ' + r.peak.toFixed(4) + '  [' + r.seen.join('>') + ']');
      });
      L.push(errs.join('\n')); L.push(navigator.userAgent.replace(/^Mozilla\/5.0 /, '').slice(0, 150));
      txt.textContent = L.join('\n');
    }, 500);
  }
  if (document.body) ui(); else document.addEventListener('DOMContentLoaded', ui);
})();
