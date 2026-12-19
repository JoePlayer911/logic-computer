/* Logic Computer: language links, open/closed status, chapter list,
   light version for slow connections, and loading of the 3D view.
   Classic script (defer). The 3D view is an ES module loaded with import(). */
(function () {
  'use strict';

  var root = document.documentElement;
  var lang = root.getAttribute('data-lang') || 'id';
  var dictEl = document.getElementById('i18n');
  var DICT = dictEl ? JSON.parse(dictEl.textContent) : {};
  var scriptSrc = document.currentScript && document.currentScript.src;
  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  var LITE_AFTER_MS = 5000;

  function t(key, vars) {
    var text = DICT[key] != null ? String(DICT[key]) : key;
    if (vars) {
      Object.keys(vars).forEach(function (name) { text = text.split('{' + name + '}').join(vars[name]); });
    }
    return text;
  }

  /* ---- language: each language has its own pages ---- */
  document.querySelectorAll('[data-lang-select]').forEach(function (sel) {
    sel.addEventListener('change', function () { location.href = sel.value + location.hash; });
  });
  if (window.matchMedia('(hover: none), (pointer: coarse)').matches) {
    document.querySelectorAll('[data-hint][data-touch]').forEach(function (el) { el.textContent = el.getAttribute('data-touch'); });
  }

  /* ---- links inside the page jump straight to their chapter ----
     The 3D view then moves directly to that step (js/laptop.js sees the jump)
     instead of playing every step in between. */
  document.addEventListener('click', function (e) {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    var a = e.target.closest && e.target.closest('a[href^="#"]');
    if (!a) return;
    var id = a.getAttribute('href').slice(1);
    var target = id && document.getElementById(id);
    if (!target) return;
    e.preventDefault();
    window.scrollTo({ top: target.getBoundingClientRect().top + window.scrollY, behavior: 'instant' });
    if (history.pushState) history.pushState(null, '', '#' + id);
    if (!target.hasAttribute('tabindex')) target.setAttribute('tabindex', '-1');
    target.focus({ preventScroll: true });
  });

  /* ---- open / closed, in Yogyakarta time (Asia/Jakarta, UTC+7) ---- */
  var HOURS = [null, [8, 20], [8, 20], [8, 20], [8, 20], [8, 20], [8, 18]]; // index 0 = Sunday
  var DAY_INDEX = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };

  function jakartaNow() {
    var parts = {};
    new Intl.DateTimeFormat('en-US', {
      timeZone: 'Asia/Jakarta', weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
    }).formatToParts(new Date()).forEach(function (p) { parts[p.type] = p.value; });
    return { day: DAY_INDEX[parts.weekday], minutes: Number(parts.hour) * 60 + Number(parts.minute) };
  }

  function clock(hour) {
    if (lang === 'id') return (hour < 10 ? '0' : '') + hour + '.00';
    if (lang === 'zh') return hour + ':00';
    var h12 = hour % 12 === 0 ? 12 : hour % 12;
    return h12 + (hour < 12 ? ' AM' : ' PM');
  }

  function statusText() {
    var now = jakartaNow();
    var today = HOURS[now.day];
    if (today && now.minutes >= today[0] * 60 && now.minutes < today[1] * 60) {
      return { open: true, text: t('status.open', { time: clock(today[1]) }) };
    }
    for (var step = 0; step <= 7; step++) {
      var d = (now.day + step) % 7;
      var h = HOURS[d];
      if (!h) continue;
      if (step === 0 && now.minutes >= h[0] * 60) continue;
      var dayName = step === 0 ? t('day.today') : step === 1 ? t('day.tomorrow') : (DICT.days || [])[d];
      return { open: false, text: t('status.closed', { day: dayName, time: clock(h[0]) }) };
    }
    return { open: false, text: '' };
  }

  function renderStatus() {
    var s = statusText();
    document.querySelectorAll('[data-status]').forEach(function (el) {
      el.textContent = s.text;
      el.classList.toggle('status--open', s.open);
    });
    var day = jakartaNow().day;
    document.querySelectorAll('tr[data-days]').forEach(function (row) {
      var spec = row.getAttribute('data-days');
      var hit = spec.indexOf('-') > 0
        ? day >= Number(spec.split('-')[0]) && day <= Number(spec.split('-')[1])
        : day === Number(spec);
      row.classList.toggle('is-today', hit);
    });
  }

  /* ---- chapter list: mark the chapter in the middle of the screen ---- */
  var railLinks = Array.prototype.slice.call(document.querySelectorAll('[data-rail]'));
  var railNav = document.querySelector('.rail');
  var railCurrent;
  function updateRail() {
    // the list is hidden on small screens: then skip the layout reads
    if (!railNav || railNav.offsetParent === null) return;
    var mid = window.innerHeight / 2;
    var current = null;
    railLinks.forEach(function (a) {
      var section = document.getElementById(a.getAttribute('data-rail'));
      if (!section) return;
      var r = section.getBoundingClientRect();
      if (r.top <= mid && r.bottom > mid) current = a;
    });
    if (current === railCurrent) return;
    railCurrent = current;
    railLinks.forEach(function (a) {
      if (a === current) a.setAttribute('aria-current', 'step');
      else a.removeAttribute('aria-current');
    });
  }
  if (railLinks.length) {
    var railQueued = false;
    window.addEventListener('scroll', function () {
      if (railQueued) return;
      railQueued = true;
      requestAnimationFrame(function () { railQueued = false; updateRail(); });
    }, { passive: true });
    updateRail();
  }

  /* ---- light version ----
     If the 3D view is not ready 5 seconds after the page started loading
     (or the browser asks to save data), the page switches to a plain layout.
     The 3D view keeps loading; when it is ready, a bar offers the full version. */
  var stages = document.querySelectorAll('[data-stage]');
  var bar = document.querySelector('[data-litebar]');
  var ready = false;
  var lite = false;

  function showBar(kind) {
    if (!bar) return;
    bar.hidden = false;
    bar.querySelector('[data-litebar-text]').textContent = t(kind === 'ready' ? 'lite.ready' : kind === 'error' ? 'stage.error' : 'lite.slow');
    bar.querySelector('[data-lite-full]').hidden = kind !== 'ready';
    bar.querySelector('[data-lite-stay]').hidden = false;
  }
  function enterLite() {
    if (ready || lite || !stages.length) return;
    lite = true;
    root.classList.add('lite');
    showBar('slow');
  }
  if (bar) {
    bar.querySelector('[data-lite-full]').addEventListener('click', function () {
      lite = false;
      root.classList.remove('lite');
      bar.hidden = true;
    });
    bar.querySelector('[data-lite-stay]').addEventListener('click', function () { bar.hidden = true; });
  }
  document.addEventListener('logic:ready', function () {
    ready = true;
    if (lite) showBar('ready');
  });
  var conn = navigator.connection;
  var slowNet = !!(conn && (conn.saveData || /(^|-)2g$/.test(conn.effectiveType || '')));
  if (stages.length) {
    if (slowNet) enterLite();
    else setTimeout(enterLite, Math.max(0, LITE_AFTER_MS - performance.now()));
  }

  /* ---- 3D view ---- */
  function hasWebGL() {
    try {
      var c = document.createElement('canvas');
      return !!(window.WebGL2RenderingContext && c.getContext('webgl2'));
    } catch (e) { return false; }
  }

  function stageFailed(stage) {
    stage.classList.add('stage--failed');
    ready = false;
    lite = true;
    root.classList.add('lite');
    showBar('error');
  }

  function loadStages() {
    if (!stages.length) return;
    if (!hasWebGL()) { stages.forEach(stageFailed); return; }
    var moduleUrl = new URL('laptop.js', scriptSrc || location.href).href;
    import(moduleUrl).then(function (mod) {
      stages.forEach(function (stage) {
        try { mod.mount(stage, api); } catch (err) { console.error(err); stageFailed(stage); }
      });
    }).catch(function (err) {
      console.error(err);
      stages.forEach(stageFailed);
    });
  }

  var api = {
    t: t,
    lang: function () { return lang; },
    status: statusText,
    reduceMotion: reduceMotion,
    isLite: function () { return root.classList.contains('lite'); }
  };
  window.LogicSite = api;

  /* ---- TikTok profile: load TikTok's script only when it is close to the screen ---- */
  var tiktok = document.querySelector('.tiktok-embed');
  if (tiktok && 'IntersectionObserver' in window) {
    var tiktokSeen = new IntersectionObserver(function (entries) {
      if (!entries[0].isIntersecting || root.classList.contains('lite')) return;
      tiktokSeen.disconnect();
      var s = document.createElement('script');
      s.src = 'https://www.tiktok.com/embed.js';
      s.async = true;
      document.body.appendChild(s);
    }, { rootMargin: '600px 0px' });
    tiktokSeen.observe(tiktok);
  }

  renderStatus();
  setInterval(function () {
    renderStatus();
    document.dispatchEvent(new CustomEvent('logic:status'));
  }, 60000);
  loadStages();
})();
