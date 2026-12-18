/* Logic Computer: language switch, open/closed status, and loading of the 3D view.
   Classic script (defer). The 3D view is an ES module loaded with import(). */
(function () {
  'use strict';

  var LANGS = ['id', 'en', 'zh'];
  var dictEl = document.getElementById('i18n');
  var DICT = dictEl ? JSON.parse(dictEl.textContent) : {};
  var scriptSrc = document.currentScript && document.currentScript.src;
  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  function pickLang() {
    var fromUrl = new URLSearchParams(location.search).get('lang');
    if (LANGS.indexOf(fromUrl) >= 0) return fromUrl;
    try {
      var saved = localStorage.getItem('logic-lang');
      if (LANGS.indexOf(saved) >= 0) return saved;
    } catch (e) { /* storage blocked: use the default */ }
    return 'id';
  }

  var lang = pickLang();

  function t(key, vars) {
    var entry = DICT[key];
    var text = entry ? (entry[lang] != null ? entry[lang] : entry.id) : key;
    if (vars) {
      Object.keys(vars).forEach(function (name) {
        text = String(text).split('{' + name + '}').join(vars[name]);
      });
    }
    return text;
  }

  function applyLang() {
    document.documentElement.lang = lang === 'zh' ? 'zh-Hans' : lang;
    document.querySelectorAll('[data-i18n]').forEach(function (el) {
      el.textContent = t(el.getAttribute('data-i18n'));
    });
    document.querySelectorAll('[data-i18n-attr]').forEach(function (el) {
      el.getAttribute('data-i18n-attr').split(';').forEach(function (pair) {
        var bits = pair.split(':');
        if (bits.length === 2) el.setAttribute(bits[0].trim(), t(bits[1].trim()));
      });
    });
    document.querySelectorAll('[data-lang-select]').forEach(function (sel) { sel.value = lang; });
    renderStatus();
    document.dispatchEvent(new CustomEvent('logic:lang', { detail: { lang: lang } }));
  }

  function setLang(next) {
    if (LANGS.indexOf(next) < 0 || next === lang) return;
    lang = next;
    try { localStorage.setItem('logic-lang', lang); } catch (e) { /* ignore */ }
    var url = new URL(location.href);
    if (url.searchParams.has('lang')) {
      url.searchParams.set('lang', lang);
      history.replaceState(null, '', url);
    }
    applyLang();
  }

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
      var dayName = step === 0 ? t('day.today') : step === 1 ? t('day.tomorrow') : DICT.days[lang][d];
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

  /* ---- 3D view ---- */
  function hasWebGL() {
    try {
      var c = document.createElement('canvas');
      return !!(window.WebGL2RenderingContext && c.getContext('webgl2'));
    } catch (e) { return false; }
  }

  function stageFailed(stage) {
    stage.classList.add('stage--failed');
    var status = stage.querySelector('.stage__status');
    if (status) {
      status.setAttribute('data-i18n', 'stage.error');
      status.textContent = t('stage.error');
    }
  }

  function loadStages() {
    var stages = document.querySelectorAll('[data-stage]');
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
    reduceMotion: reduceMotion
  };
  window.LogicSite = api;

  document.querySelectorAll('[data-lang-select]').forEach(function (sel) {
    sel.addEventListener('change', function () { setLang(sel.value); });
  });

  if (window.matchMedia('(hover: none)').matches) {
    document.querySelectorAll('[data-hint]').forEach(function (el) { el.setAttribute('data-i18n', 'hint.touch'); });
  }

  /* ---- chapter rail: mark the chapter in the middle of the screen ---- */
  var railLinks = Array.prototype.slice.call(document.querySelectorAll('[data-rail]'));
  function updateRail() {
    var mid = window.innerHeight / 2;
    var current = null;
    railLinks.forEach(function (a) {
      var section = document.getElementById(a.getAttribute('data-rail'));
      if (!section) return;
      var r = section.getBoundingClientRect();
      if (r.top <= mid && r.bottom > mid) current = a;
    });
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

  applyLang();
  setInterval(function () {
    renderStatus();
    document.dispatchEvent(new CustomEvent('logic:status'));
  }, 60000);
  loadStages();
})();
