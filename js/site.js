/* Logic Computer: language links, open/closed status, chapter list,
   light version for slow connections, loading screen, loading of the 3D view,
   and the strip of TikTok videos with its player.
   Classic script (defer). The 3D view is an ES module loaded with import(). */
(function () {
  'use strict';

  var root = document.documentElement;
  var lang = root.getAttribute('data-lang') || 'id';
  var dictEl = document.getElementById('i18n');
  var DICT = dictEl ? JSON.parse(dictEl.textContent) : {};
  var scriptSrc = document.currentScript && document.currentScript.src;
  // A PC: the main pointer is a mouse or a touchpad.
  var pc = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  // "Less motion" is a setting of the visitor's system. The site follows it on phones and tablets.
  // A PC keeps the animations: Windows also reports "less motion" when its own animation effects are
  // switched off to make the PC feel faster, and the 3D view would then lose its opening and jump
  // from step to step.
  var reduceMotion = window.matchMedia(
    '(prefers-reduced-motion: reduce) and (hover: none), (prefers-reduced-motion: reduce) and (pointer: coarse)');
  var LITE_AFTER_MS = 5000;
  // How long the loading screen may stay, without a tap, before the light version comes.
  // A PC waits longer: there the animated version is the point of the page.
  var BOOT_WAIT_MS = pc ? 15000 : LITE_AFTER_MS;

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
  var boot = setupBoot(); // the loading screen of the home page; null when it is not shown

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
    if (boot) boot.close();
  }
  if (bar) {
    bar.querySelector('[data-lite-full]').addEventListener('click', function () {
      function show() {
        lite = false;
        root.classList.remove('lite');
        bar.hidden = true;
        // the 3D view can be seen from now on: it plays its "lights on" opening from the start (js/laptop.js)
        document.dispatchEvent(new CustomEvent('logic:reveal'));
      }
      // the plain layout fades into the full layout where the browser can do that
      if (document.startViewTransition && !reduceMotion.matches) {
        var change = document.startViewTransition(show);
        if (change && change.finished) change.finished.catch(function () { /* the fade was skipped; the page has changed anyway */ });
      } else show();
    });
    bar.querySelector('[data-lite-stay]').addEventListener('click', function () { bar.hidden = true; });
  }
  document.addEventListener('logic:ready', function () {
    ready = true;
    if (lite) showBar('ready');
    if (boot) boot.finish();
  });
  var conn = navigator.connection;
  var slowNet = !!(conn && (conn.saveData || /(^|-)2g$/.test(conn.effectiveType || '')));
  // A visitor who is tightening screws on the loading screen keeps the loading screen:
  // the light version then waits until 5 seconds have passed without a tap on a screw.
  function liteCheck() {
    if (ready || lite) return;
    if (boot && boot.busy()) { setTimeout(liteCheck, 1000); return; }
    enterLite();
  }
  if (stages.length) {
    if (slowNet) enterLite();
    else setTimeout(liteCheck, Math.max(0, LITE_AFTER_MS - performance.now()));
  }

  /* ---- loading screen (home page) ----
     The script in <head> puts the class "intro" on <html> for a fresh visit. Then the loading
     screen covers the page from the first paint, and the visitor can tighten the 8 screws of a
     laptop base while the 3D view loads. When the 3D view is ready, the screws that are still
     loose turn tight by themselves, the light of the laptop comes on and the loading screen
     opens to the page.
     ?intro in the address shows the loading screen on every load. ?intro=stay also keeps it
     open until all 8 screws are tight, to try the screws on a fast connection. */
  function setupBoot() {
    var el = document.querySelector('[data-boot]');
    if (!el || !root.classList.contains('intro')) return null;
    var stay = /[?&]intro=stay\b/.test(location.search);
    // The script started late (slow connection): show the page; the light version follows at once.
    if (!stages.length || (performance.now() > BOOT_WAIT_MS && !stay)) {
      root.classList.remove('intro');
      return null;
    }
    var screws = Array.prototype.slice.call(el.querySelectorAll('[data-screw]'));
    var countEl = el.querySelector('[data-boot-count]');
    var statusEl = el.querySelector('[data-boot-status]');
    var againBtn = el.querySelector('[data-boot-again]');
    var skipBtn = el.querySelector('[data-boot-skip]');
    var driver = el.querySelector('[data-boot-driver]');
    var lid = el.querySelector('[data-boot-lid]');
    var tilt = el.querySelector('[data-boot-tilt]');
    var total = screws.length;
    var tight = 0;
    var firstTap = 0;        // time of the visitor's first tap on a screw in this round
    var lastAction = -1e9;   // time of the visitor's last tap
    var open = true;
    var done = false;        // the 3D view is ready
    var leaving = false;
    // everything else on the page cannot be reached with the keyboard while the loading screen is open
    var others = Array.prototype.filter.call(document.body.children, function (node) {
      return node !== el && node.tagName !== 'SCRIPT';
    });
    function isLoose(screw) { return screw.getAttribute('aria-pressed') !== 'true'; }

    function showCount() { countEl.textContent = t('boot.count', { n: tight, total: total }); }

    // the handle of the screwdriver comes down on the screw, turns and lifts off
    function drive(screw) {
      if (!driver || !driver.animate || reduceMotion.matches) return;
      driver.style.left = screw.style.getPropertyValue('--x');
      driver.style.top = screw.style.getPropertyValue('--y');
      driver.animate([
        { opacity: 0, transform: 'scale(1.4)' },
        { opacity: 1, transform: 'scale(1)', offset: 0.16 },
        { opacity: 1, transform: 'scale(1)', offset: 0.8 },
        { opacity: 0, transform: 'scale(1.4)' }
      ], { duration: 600, easing: 'ease-out' });
      var handle = driver.firstElementChild;
      if (handle && handle.animate) {
        handle.animate([{ transform: 'rotate(0deg)' }, { transform: 'rotate(540deg)' }],
          { duration: 600, easing: 'cubic-bezier(0.3, 0.7, 0.2, 1)' });
      }
    }

    // a ring and a few sparks fly out from under the handle of the screwdriver
    function burst(screw) {
      if (!lid || !lid.animate || reduceMotion.matches) return;
      var x = screw.style.getPropertyValue('--x'), y = screw.style.getPropertyValue('--y');
      var reach = (lid.offsetWidth || 560) * 0.11;
      var above = driver && driver.parentNode === lid ? driver : null; // the handle is drawn over them
      function fly(className, frames, ms) {
        var bit = document.createElement('i');
        bit.className = className;
        bit.style.left = x;
        bit.style.top = y;
        lid.insertBefore(bit, above);
        bit.animate(frames, { duration: ms, easing: 'cubic-bezier(0.15, 0.6, 0.3, 1)' });
        setTimeout(function () { if (bit.parentNode) bit.parentNode.removeChild(bit); }, ms + 40);
      }
      fly('boot__pulse', [
        { opacity: 0.9, transform: 'translate(-50%, -50%) scale(0.45)' },
        { opacity: 0, transform: 'translate(-50%, -50%) scale(1.5)' }
      ], 460);
      for (var i = 0; i < 7; i++) {
        var angle = (i + Math.random() * 0.8) / 7 * Math.PI * 2;
        var far = reach * (0.55 + Math.random() * 0.6);
        fly('boot__spark', [
          { opacity: 1, transform: 'translate(-50%, -50%) scale(1)' },
          { opacity: 0, transform: 'translate(-50%, -50%) translate(' + (Math.cos(angle) * far).toFixed(1) + 'px, ' +
            (Math.sin(angle) * far).toFixed(1) + 'px) scale(0.3)' }
        ], 380 + Math.round(Math.random() * 240));
      }
    }

    // all screws are tight: the light of the laptop comes on, `wait` ms from now
    function power(wait) {
      el.style.setProperty('--power-wait', wait + 'ms');
      el.classList.add('boot--tight');
    }

    function tighten(screw, byVisitor) {
      if (!isLoose(screw)) return;
      screw.setAttribute('aria-pressed', 'true');
      tight++;
      el.style.setProperty('--loose', String(total - tight));
      if (!byVisitor) return;
      var now = performance.now();
      if (!firstTap) firstTap = now;
      lastAction = now;
      drive(screw);
      burst(screw);
      if (navigator.vibrate) { try { navigator.vibrate(8); } catch (e) { /* not allowed here */ } }
      if (tight < total) { showCount(); return; }
      var seconds = ((now - firstTap) / 1000).toFixed(1);
      countEl.textContent = t('boot.done', { time: lang === 'id' ? seconds.replace('.', ',') : seconds });
      var moving = !reduceMotion.matches;
      power(moving ? 300 : 0); // the last screw has nearly stopped turning by then
      // the light is fully on 0.8 s after the tap; the screen opens a moment later
      if (done) { leaving = true; setTimeout(function () { hide(false); }, moving ? 1000 : 700); }
      else againBtn.hidden = false;
    }

    function hide(fast) {
      if (!open) return;
      open = false;
      root.classList.remove('boot-open');
      others.forEach(function (node) { node.removeAttribute('inert'); });
      if (el.contains(document.activeElement)) document.activeElement.blur();
      el.classList.add(fast ? 'boot--out' : 'boot--leave');
      // js/laptop.js starts its "lights on" opening again, now that the 3D view can be seen
      if (!fast) document.dispatchEvent(new CustomEvent('logic:reveal'));
      setTimeout(function () { root.classList.remove('intro'); }, fast ? 260 : 620);
    }

    function finish() {
      if (!open || done) return;
      done = true;
      statusEl.textContent = t('boot.ready');
      el.classList.add('boot--ready');
      skipBtn.hidden = true;
      if (stay && tight < total) return; // ?intro=stay: wait until the visitor has tightened all screws
      againBtn.hidden = true;
      leaving = true;
      var loose = screws.filter(isLoose);
      var moving = !reduceMotion.matches;
      loose.forEach(function (s, i) {
        if (moving) s.style.setProperty('--wait', (i * 45) + 'ms');
        tighten(s, false);
      });
      if (!loose.length) {
        // the visitor had tightened every screw before the 3D view was ready: the light is on already
        setTimeout(function () { hide(false); }, moving ? Math.max(250, 650 - (performance.now() - lastAction)) : 250);
        return;
      }
      showCount();
      // The last screw has stopped turning after `turned` ms. Then the light of the laptop comes on,
      // and the screen opens when the light is nearly at full strength.
      var turned = moving ? loose.length * 45 + 400 : 0;
      power(turned);
      setTimeout(function () { hide(false); }, moving ? turned + 450 : 250);
    }

    function onScrew(e) {
      var screw = e.target.closest && e.target.closest('[data-screw]');
      if (screw && open && !leaving) tighten(screw, true);
    }
    el.addEventListener('pointerdown', function (e) { if (e.isPrimary && e.button === 0) onScrew(e); });
    el.addEventListener('click', onScrew); // keyboard, and browsers without pointer events
    againBtn.addEventListener('click', function () {
      if (!open || leaving) return;
      var hadFocus = document.activeElement === againBtn;
      screws.forEach(function (s) { s.style.removeProperty('--wait'); s.setAttribute('aria-pressed', 'false'); });
      tight = 0;
      firstTap = 0;
      lastAction = performance.now();
      el.style.setProperty('--loose', String(total));
      // the light of the laptop goes off at once
      el.style.setProperty('--power-wait', '0ms');
      el.classList.remove('boot--tight');
      againBtn.hidden = true;
      showCount();
      if (hadFocus && screws[0]) screws[0].focus({ preventScroll: true });
    });
    skipBtn.addEventListener('click', function () {
      if (!ready) enterLite();
      hide(true);
    });
    // PC: the bench leans a little toward the mouse, and the light spot on the base follows the mouse
    if (pc && tilt) {
      var aim = null;
      var aimQueued = false;
      el.addEventListener('pointermove', function (e) {
        if (e.pointerType && e.pointerType !== 'mouse') return;
        aim = [e.clientX / Math.max(1, window.innerWidth) * 2 - 1, e.clientY / Math.max(1, window.innerHeight) * 2 - 1];
        if (aimQueued) return;
        aimQueued = true;
        requestAnimationFrame(function () {
          aimQueued = false;
          if (!open) return;
          tilt.style.setProperty('--px', Math.max(-1, Math.min(1, aim[0])).toFixed(3));
          tilt.style.setProperty('--py', Math.max(-1, Math.min(1, aim[1])).toFixed(3));
        });
      });
    }

    el.classList.add('boot--live');
    root.classList.add('boot-open');
    others.forEach(function (node) { node.setAttribute('inert', ''); });
    try { el.focus({ preventScroll: true }); } catch (e) { /* old browser: focus stays where it is */ }
    showCount();

    return {
      finish: finish,
      close: function () { hide(true); },
      // true while the loading screen holds the light version back: on a PC for the first 15 seconds,
      // and anywhere while the visitor is tightening screws
      busy: function () {
        var now = performance.now();
        return open && (stay || now < BOOT_WAIT_MS || now - lastAction < LITE_AFTER_MS);
      }
    };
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
    if (boot) boot.close();
  }

  function loadStages() {
    if (!stages.length) return;
    if (!hasWebGL()) { stages.forEach(stageFailed); return; }
    var target = new URL('laptop.js', scriptSrc || location.href);
    // the same version mark (?v=...) as this file, so the browser never pairs a new site.js with an old laptop.js
    if (scriptSrc) target.search = new URL(scriptSrc).search;
    var moduleUrl = target.href;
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

  /* ---- TikTok videos: a strip without an end ----
     The cards sit on a drum. The number "x" is how far the drum has turned, in px along the strip;
     card j has its place at j * step. A card that leaves on one side comes back on the other side.
     The strip moves slowly by itself. It stands still under the mouse pointer, with keyboard focus
     on a card, during a drag, while a video plays, after the stop button, outside the screen, and
     when the visitor's system asks for less motion.
     The card under the mouse (or the card with keyboard focus) stands out: it comes nearer and gets
     an orange edge, and the other cards go back and go dim. */
  function setupReel() {
    var reel = document.querySelector('[data-reel]');
    var track = reel && reel.querySelector('[data-reel-track]');
    if (!track || !window.requestAnimationFrame || !window.PointerEvent) return null;
    var originals = Array.prototype.slice.call(track.children);
    var count = originals.length;
    if (count < 3) return null;
    var nav = reel.querySelector('[data-reel-nav]');
    var stopBtn = reel.querySelector('[data-reel-stop]');
    var DRIFT = 0.03;          // px per millisecond
    var REST = 1800;           // ms without movement after the visitor has moved the strip

    var gap = parseFloat(getComputedStyle(track).columnGap) || 16;
    var items = originals.slice();   // every card on the strip, copies included
    var width = 0, cardW = 0, step = 0, loop = 0, radius = 0, lens = 0, reach = 0, flat = false;
    var x = 0;                 // position of the strip, px
    var drawn = null;          // position at the last drawing
    var velocity = 0;          // px per ms, left over from a drag
    var glide = null;          // a move to a target: {from, to, start, time}
    var drag = null;
    var dragging = false, hover = false, focusIn = false, stopped = false, held = false;
    var visible = !('IntersectionObserver' in window);
    var restUntil = 0, noClickUntil = 0, raf = 0, last = 0;
    var NEAR = 1.07, FAR = 0.9;    // size of the card that stands out, and of the other cards then (1 = normal size)
    var raised = null;             // the card that stands out
    var hoverItem = null, focusItem = null;
    var mouseAt = null;            // where the mouse is, while it is over the strip
    var dropAt = 0;                // when the card stops standing out, after the mouse has left it
    var easing = false, redraw = false;

    function setCopies(total) {
      while (items.length < total) {
        var copy = originals[items.length % count].cloneNode(true);   // a copy keeps the picture's current loading mode
        copy.classList.remove('is-near');
        copy._e = raised ? -1 : 0;
        copy.setAttribute('aria-hidden', 'true');
        var a = copy.querySelector('a');
        if (a) a.setAttribute('tabindex', '-1');
        track.appendChild(copy);
        items.push(copy);
      }
      while (items.length > total) track.removeChild(items.pop());
    }

    function measure() {
      width = reel.clientWidth;
      cardW = originals[0].offsetWidth;
      step = cardW + gap;
      flat = reduceMotion.matches;
      radius = Math.max(640, width * 1.05);
      lens = Math.max(1100, width * 1.05);
      track.style.perspective = flat ? 'none' : lens + 'px';
      // reach: how far from the middle, along the strip, a card is completely outside the view
      var edge = width / 2 + 8;
      if (flat) {
        reach = edge + cardW / 2;
      } else {
        var d = 0;
        for (; d < radius; d += step / 8) {
          var a = d / radius;
          var ex = radius * Math.sin(a) - cardW / 2 * Math.cos(a);
          var ez = radius * (Math.cos(a) - 1) + cardW / 2 * Math.sin(a);
          if (ex * lens / (lens - ez) >= edge) break;
        }
        reach = d;
      }
      setCopies(Math.max(1, Math.ceil((2 * reach + step) / (count * step))) * count);
      loop = items.length * step;
      items.forEach(function (el) { el._side = null; });
      drawn = null;
      if (hoverItem && items.indexOf(hoverItem) < 0) { hoverItem = null; dropAt = 0; pick(); }   // that copy is gone
    }

    /* ---- the card that stands out ----
       Every card has a number from -1 (pushed back) to 1 (standing out). The numbers move to
       their goals in about 0.2 seconds; draw() turns a number into size and brightness. */
    function pick() {
      var item = hoverItem || focusItem;
      if (item === raised) return;
      if (raised) raised.classList.remove('is-near');
      raised = item;
      if (raised) raised.classList.add('is-near');
      easing = true;
      wake();
    }
    function cardAt(node) {
      var item = node && node.closest ? node.closest('.reel__item') : null;
      return item && item._side === 0 ? item : null;
    }
    function hoverCard(item) {
      if (item) { dropAt = 0; hoverItem = item; pick(); }
      // a short wait before the card goes back: the mouse may only be crossing the gap to the next card
      else if (hoverItem && !dropAt) dropAt = performance.now() + 140;
    }
    function ease(dt) {
      if (!easing) return;
      var k = flat ? 1 : 1 - Math.exp(-dt / 80);
      easing = false;
      for (var j = 0; j < items.length; j++) {
        var el = items[j];
        var goal = !raised ? 0 : el === raised ? 1 : -1;
        var e = el._e || 0;
        if (e === goal) continue;
        e += (goal - e) * k;
        if (Math.abs(goal - e) < 0.005) e = goal; else easing = true;
        el._e = e;
        redraw = true;
      }
    }

    function draw() {
      if (drawn === x && !redraw) return;
      drawn = x;
      redraw = false;
      for (var j = 0; j < items.length; j++) {
        var el = items[j];
        var d = j * step - x;
        d -= Math.round(d / loop) * loop;
        var side = d > reach ? 1 : d < -reach ? -1 : 0;
        if (side) {
          if (el._side === side) continue;   // already waiting outside the view on this side
          d = side * reach;
        }
        el._side = side;
        var e = flat ? 0 : el._e || 0;
        if (flat) {
          el.style.transform = 'translate3d(' + d.toFixed(1) + 'px,0,0)';
        } else {
          var a = d / radius;
          var tx = radius * Math.sin(a);
          var tz = radius * (Math.cos(a) - 1);
          if (e) {
            // The card keeps its place on the screen and gets m times its size: it comes nearer
            // to the eye (m > 1) or goes further away (m < 1).
            var m = e > 0 ? 1 + (NEAR - 1) * e : 1 + (1 - FAR) * e;
            tx /= m;
            tz = lens - (lens - tz) / m;
          }
          el.style.transform = 'translate3d(' + tx.toFixed(1) + 'px,0,' + tz.toFixed(1) + 'px) rotateY(' + a.toFixed(4) + 'rad)';
        }
        var k = d / reach;
        var shown = 1 - 0.55 * k * k;
        if (e < 0) shown *= 1 + 0.42 * e;   // the cards that are pushed back go dim
        el.style.opacity = side ? '0' : shown.toFixed(3);
      }
    }

    function drifting(now) {
      return !stopped && !hover && !focusIn && !drag && !held && !reduceMotion.matches && now >= restUntil;
    }

    function tick(now) {
      raf = 0;
      var dt = Math.min(64, now - last);
      last = now;
      if (dropAt && now >= dropAt) { dropAt = 0; hoverItem = null; pick(); }
      if (glide) {
        var p = Math.min(1, (now - glide.start) / glide.time);
        x = glide.from + (glide.to - glide.from) * (1 - Math.pow(1 - p, 3));
        if (p >= 1) glide = null;
      } else if (!dragging && Math.abs(velocity) > 0.01) {
        x += velocity * dt;
        velocity *= Math.exp(-dt / 320);
        restUntil = now + REST;
      } else if (drifting(now)) {
        velocity = 0;
        x += DRIFT * dt;
      }
      if (!glide && !dragging) x -= Math.floor(x / loop) * loop;   // keep the number small
      ease(dt);
      var moved = x !== drawn;
      draw();
      // the strip has moved under a mouse that rests: another card may be under the mouse now
      if (moved && mouseAt && !dragging && document.elementFromPoint) {
        hoverCard(cardAt(document.elementFromPoint(mouseAt.x, mouseAt.y)));
      }
      wake();
    }
    function wake() {
      if (!raf && visible && !document.hidden) {
        if (!last || performance.now() - last > 200) last = performance.now();
        raf = requestAnimationFrame(tick);
      }
    }

    function moveTo(target) {
      velocity = 0;
      restUntil = performance.now() + REST;
      if (reduceMotion.matches) { glide = null; x = target; draw(); }
      else glide = { from: x, to: target, start: performance.now(), time: 520 };
      wake();
    }
    function page(dir) {
      var cards = Math.max(1, Math.floor(width / step) - 1);
      var from = glide ? glide.to : x;
      moveTo((Math.round(from / step) + dir * cards) * step);
    }
    function centre(j) {
      var target = j * step;
      moveTo(target + Math.round((x - target) / loop) * loop);
    }

    /* drag with mouse, pen or finger; an up-and-down swipe still scrolls the page (touch-action: pan-y) */
    track.addEventListener('pointerdown', function (e) {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      drag = { id: e.pointerId, x0: e.clientX, pos: x, moved: false, lastX: e.clientX, lastT: e.timeStamp, v: 0 };
      // a press stops a strip that is still moving from the last flick or button
      glide = null;
      velocity = 0;
    });
    track.addEventListener('pointermove', function (e) {
      if (!drag || e.pointerId !== drag.id) return;
      if (!drag.moved) {
        // the mouse button was released outside the strip before a drag began
        if (e.pointerType === 'mouse' && !(e.buttons & 1)) { drag = null; wake(); return; }
        if (Math.abs(e.clientX - drag.x0) < 6) return;
        drag.moved = true;
        dragging = true;
        hoverItem = null;   // no card stands out during a drag
        dropAt = 0;
        pick();
        glide = null;
        velocity = 0;
        drag.x0 = e.clientX;
        drag.pos = x;
        reel.classList.add('reel--dragging');
        try { track.setPointerCapture(drag.id); } catch (err) { /* the pointer is already gone */ }
      }
      var dt = e.timeStamp - drag.lastT;
      if (dt > 0) drag.v = 0.7 * ((drag.lastX - e.clientX) / dt) + 0.3 * drag.v;
      drag.lastX = e.clientX;
      drag.lastT = e.timeStamp;
      x = drag.pos - (e.clientX - drag.x0);
      wake();
    });
    function endDrag(e) {
      if (!drag || e.pointerId !== drag.id) return;
      if (drag.moved) {
        var now = performance.now();
        var flick = e.type === 'pointerup' && e.timeStamp - drag.lastT < 80 && !reduceMotion.matches;
        velocity = flick ? Math.max(-4, Math.min(4, drag.v)) : 0;
        dragging = false;
        noClickUntil = now + 350;   // the release at the end of a drag is not a click on a card
        reel.classList.remove('reel--dragging');
      }
      restUntil = performance.now() + REST;
      drag = null;
      wake();
    }
    track.addEventListener('pointerup', endDrag);
    track.addEventListener('pointercancel', endDrag);
    track.addEventListener('lostpointercapture', endDrag);
    track.addEventListener('click', function (e) {
      if (performance.now() < noClickUntil) { e.preventDefault(); e.stopPropagation(); }
    }, true);
    track.addEventListener('dragstart', function (e) { e.preventDefault(); });

    /* a sideways swipe on a touchpad, or Shift + mouse wheel */
    track.addEventListener('wheel', function (e) {
      if (Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return;
      e.preventDefault();
      glide = null;
      velocity = 0;
      x += e.deltaX * (e.deltaMode === 1 ? 32 : 1);
      restUntil = performance.now() + REST;
      wake();
    }, { passive: false });

    reel.addEventListener('pointerenter', function (e) { if (e.pointerType === 'mouse') hover = true; });
    reel.addEventListener('pointerleave', function () { hover = false; wake(); });
    /* the card under the mouse stands out (a finger has no "over") */
    track.addEventListener('pointermove', function (e) {
      if (e.pointerType !== 'mouse') return;
      mouseAt = { x: e.clientX, y: e.clientY };
      if (!dragging) hoverCard(cardAt(e.target));
    });
    track.addEventListener('pointerleave', function (e) {
      if (e.pointerType !== 'mouse') return;
      mouseAt = null;
      hoverCard(null);
    });

    /* keyboard: Tab goes from card to card, the arrow keys too; the card with focus moves to the middle */
    function focusVisible(el) {
      try { return el.matches(':focus-visible'); } catch (err) { return true; }
    }
    track.addEventListener('focusin', function (e) {
      var item = e.target.closest && e.target.closest('.reel__item');
      var j = items.indexOf(item);
      if (j < 0 || !focusVisible(e.target)) return;
      focusIn = true;
      focusItem = item;
      pick();
      track.scrollLeft = 0;   // the browser may have scrolled the strip to show the card
      centre(j);
    });
    track.addEventListener('focusout', function (e) {
      if (e.relatedTarget && track.contains(e.relatedTarget)) return;
      focusIn = false;
      focusItem = null;
      pick();
      wake();
    });
    track.addEventListener('keydown', function (e) {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      var item = e.target.closest && e.target.closest('.reel__item');
      var j = originals.indexOf(item);
      if (j < 0) return;
      e.preventDefault();
      var next = originals[(j + (e.key === 'ArrowRight' ? 1 : count - 1)) % count].querySelector('a');
      if (next) next.focus({ preventScroll: true });
    });

    if (nav) {
      nav.hidden = false;
      nav.querySelector('[data-reel-prev]').addEventListener('click', function () { page(-1); });
      nav.querySelector('[data-reel-next]').addEventListener('click', function () { page(1); });
      stopBtn.addEventListener('click', function () {
        stopped = !stopped;
        stopBtn.setAttribute('aria-pressed', String(stopped));
        wake();
      });
      stopBtn.hidden = reduceMotion.matches;   // nothing moves by itself then
    }

    function layout() {
      measure();
      draw();
      wake();
    }
    reel.classList.add('reel--live');
    track.scrollLeft = 0;
    layout();
    var queued = false;
    window.addEventListener('resize', function () {
      if (queued) return;
      queued = true;
      requestAnimationFrame(function () { queued = false; if (reel.clientWidth !== width || originals[0].offsetWidth !== cardW) layout(); });
    });
    reduceMotion.addEventListener('change', function () {
      if (stopBtn) stopBtn.hidden = reduceMotion.matches;
      glide = null;
      velocity = 0;
      layout();
    });
    document.addEventListener('visibilitychange', wake);
    // The pictures are marked loading="lazy". A card that waits outside the edge of the strip does not
    // count as "near the screen" for the browser, so its picture would only start to load when the card
    // slides in. All pictures are therefore requested as soon as the strip itself comes near the screen.
    function loadPictures() {
      Array.prototype.forEach.call(track.querySelectorAll('img[loading="lazy"]'), function (img) {
        img.setAttribute('loading', 'eager');
      });
    }
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (entries) {
        visible = entries[entries.length - 1].isIntersecting;
        wake();
      }, { rootMargin: '120px 0px' }).observe(reel);
      var near = new IntersectionObserver(function (entries) {
        if (!entries[entries.length - 1].isIntersecting) return;
        near.disconnect();
        loadPictures();
      }, { rootMargin: '900px 0px' });
      near.observe(reel);
    } else {
      loadPictures();
    }
    wake();

    return {
      // the strip stands still while a video plays
      hold: function (on) {
        held = on;
        if (!on) restUntil = performance.now() + REST;
        wake();
      },
      original: function (id) {
        for (var i = 0; i < count; i++) {
          var a = originals[i].querySelector('a');
          if (a && a.getAttribute('data-clip') === id) return a;
        }
        return null;
      }
    };
  }

  /* ---- TikTok player ----
     A click on a card plays the video in a dialog on this page, in TikTok's own player
     (https://developers.tiktok.com/doc/embed-player). Nothing is loaded from TikTok before that click.
     Where the browser has no <dialog>, the card stays a normal link to the video on TikTok. */
  function setupPlayer(reelApi) {
    var dialog = document.querySelector('[data-player]');
    if (!dialog || typeof dialog.showModal !== 'function') return;
    var box = dialog.querySelector('[data-player-box]');
    var titleEl = dialog.querySelector('[data-player-title]');
    var linkEl = dialog.querySelector('[data-player-link]');
    var openedId = '';

    document.addEventListener('click', function (e) {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      var a = e.target.closest && e.target.closest('a[data-clip]');
      if (!a) return;
      var id = a.getAttribute('data-clip');
      if (!/^\d{6,24}$/.test(id)) return;
      e.preventDefault();
      var titleNode = a.querySelector('.clip__title');
      var title = titleNode ? titleNode.textContent : '';
      var frame = document.createElement('iframe');
      frame.title = dialog.getAttribute('data-frame-title') + (title ? ': ' + title : '');
      frame.setAttribute('allow', 'autoplay; fullscreen; encrypted-media; picture-in-picture');
      frame.setAttribute('allowfullscreen', '');
      frame.src = 'https://www.tiktok.com/player/v1/' + id +
        '?autoplay=1&rel=0&music_info=0&description=0&native_context_menu=0';
      box.textContent = '';
      box.appendChild(frame);
      titleEl.textContent = title;
      linkEl.href = a.href;
      openedId = id;
      if (reelApi) reelApi.hold(true);
      dialog.showModal();
    });
    dialog.addEventListener('click', function (e) {
      // a click on the dark area around the dialog lands on the dialog element itself
      if (e.target === dialog) dialog.close();
    });
    dialog.querySelector('[data-player-close]').addEventListener('click', function () { dialog.close(); });
    dialog.addEventListener('close', function () {
      box.textContent = '';   // taking the frame away stops the video
      if (!reelApi) return;
      reelApi.hold(false);
      var card = reelApi.original(openedId);
      if (card) card.focus({ preventScroll: true });
    });
  }
  setupPlayer(setupReel());

  renderStatus();
  setInterval(function () {
    renderStatus();
    document.dispatchEvent(new CustomEvent('logic:status'));
  }, 60000);
  loadStages();
})();
