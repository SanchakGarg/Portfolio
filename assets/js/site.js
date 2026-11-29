/* Sanchak Garg — portfolio behaviour. Plain script (no modules) so it runs from file:// too.
   - reveal-on-scroll        .reveal              → adds .in when it enters the viewport
   - scroll parallax         data-speed="0.2"     → vertical drift relative to its section
                             data-xspeed="-0.4"   → horizontal drift (big background words)
                             data-rot="0.05"      → rotation in degrees per px of scroll
   - pointer parallax        data-mouse="24"      → follows the pointer inside [data-mouse-root]
   - BFS lattice             <svg class="lattice" data-cols data-rows> → glowing graph search  */
(function () {
  'use strict';
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  document.documentElement.classList.add('js');

  /* ---------- reveal ---------- */
  var reveals = [].slice.call(document.querySelectorAll('.reveal'));
  if ('IntersectionObserver' in window && !reduce) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); }
      });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });
    reveals.forEach(function (el) { io.observe(el); });
  } else {
    reveals.forEach(function (el) { el.classList.add('in'); });
  }

  /* ---------- parallax ---------- */
  var movers = [].slice.call(document.querySelectorAll('[data-speed],[data-xspeed],[data-rot],[data-mouse]')).map(function (el) {
    return {
      el: el,
      root: el.closest('[data-parallax-root]') || el.closest('section') || el.closest('header') || document.body,
      sy: parseFloat(el.getAttribute('data-speed') || '0'),
      sx: parseFloat(el.getAttribute('data-xspeed') || '0'),
      rot: parseFloat(el.getAttribute('data-rot') || '0'),
      m: parseFloat(el.getAttribute('data-mouse') || '0'),
      mx: 0, my: 0
    };
  });
  var pointer = { x: 0, y: 0, tx: 0, ty: 0 };
  var narrow = window.matchMedia('(max-width: 760px)');
  var ticking = false;

  function frame() {
    ticking = false;
    if (progs.length) setProgress();
    var vh = window.innerHeight;
    pointer.x += (pointer.tx - pointer.x) * 0.12;
    pointer.y += (pointer.ty - pointer.y) * 0.12;
    for (var i = 0; i < movers.length; i++) {
      var o = movers[i];
      var r = o.root.getBoundingClientRect();
      if (r.bottom < -200 || r.top > vh + 200) continue;
      var d = (r.top + r.height / 2) - vh / 2;
      var tx = d * o.sx + pointer.x * o.m;
      var ty = (narrow.matches ? 0 : d * o.sy) + pointer.y * o.m;
      var rot = d * o.rot;
      o.el.style.transform = 'translate3d(' + tx.toFixed(1) + 'px,' + ty.toFixed(1) + 'px,0)' + (rot ? ' rotate(' + rot.toFixed(2) + 'deg)' : '');
    }
    if (Math.abs(pointer.tx - pointer.x) > 0.002 || Math.abs(pointer.ty - pointer.y) > 0.002) request();
  }
  /* --p (0 → 1) as an element travels up through the viewport, for scroll-driven CSS */
  var progs = [].slice.call(document.querySelectorAll('[data-progress]'));
  function setProgress() {
    var vh = window.innerHeight;
    for (var i = 0; i < progs.length; i++) {
      var r = progs[i].getBoundingClientRect();
      var p = Math.min(1, Math.max(0, (vh - r.top) / (vh + r.height)));
      progs[i].style.setProperty('--p', p.toFixed(3));
    }
  }
  function request() { if (!ticking) { ticking = true; requestAnimationFrame(frame); } }

  if (!reduce && (movers.length || progs.length)) {
    window.addEventListener('scroll', request, { passive: true });
    window.addEventListener('resize', request);
    [].slice.call(document.querySelectorAll('[data-mouse-root]')).forEach(function (root) {
      root.addEventListener('pointermove', function (e) {
        if (e.pointerType === 'touch') return;
        var b = root.getBoundingClientRect();
        pointer.tx = ((e.clientX - b.left) / b.width - 0.5) * 2;
        pointer.ty = ((e.clientY - b.top) / b.height - 0.5) * 2;
        request();
      });
      root.addEventListener('pointerleave', function () { pointer.tx = 0; pointer.ty = 0; request(); });
    });
    request();
  }

  /* ---------- BFS lattice ---------- */
  var SVGNS = 'http://www.w3.org/2000/svg';
  var PALETTE = ['#FFD23F', '#FF3D7F', '#00C2A0', '#5B74FF', '#FF7A1A', '#B49BFF'];

  function buildLattice(svg) {
    var cols = +svg.getAttribute('data-cols') || 6;
    var rows = +svg.getAttribute('data-rows') || 4;
    var R = 40, h = Math.sqrt(3) * R;
    var verts = [], vIndex = {}, edges = [], eIndex = {};
    function vid(x, y) {
      var k = Math.round(x) + ',' + Math.round(y);
      if (!(k in vIndex)) { vIndex[k] = verts.length; verts.push({ x: x, y: y, adj: [] }); }
      return vIndex[k];
    }
    for (var c = 0; c < cols; c++) {
      for (var r = 0; r < rows; r++) {
        var cx = c * 1.5 * R, cy = r * h + (c % 2 ? h / 2 : 0);
        var ids = [];
        for (var k = 0; k < 6; k++) {
          var a = Math.PI / 3 * k;
          ids.push(vid(cx + R * Math.cos(a), cy + R * Math.sin(a)));
        }
        for (k = 0; k < 6; k++) {
          var p = ids[k], q = ids[(k + 1) % 6];
          var key = p < q ? p + '-' + q : q + '-' + p;
          if (!(key in eIndex)) {
            eIndex[key] = edges.length; edges.push({ a: p, b: q });
            verts[p].adj.push(q); verts[q].adj.push(p);
          }
        }
      }
    }
    var minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    verts.forEach(function (v) { minX = Math.min(minX, v.x); minY = Math.min(minY, v.y); maxX = Math.max(maxX, v.x); maxY = Math.max(maxY, v.y); });
    var pad = 16;
    svg.setAttribute('viewBox', (minX - pad) + ' ' + (minY - pad) + ' ' + (maxX - minX + pad * 2) + ' ' + (maxY - minY + pad * 2));
    svg.setAttribute('preserveAspectRatio', 'xMidYMid meet');

    // BFS from the vertex closest to the middle
    var mx = (minX + maxX) / 2, my = (minY + maxY) / 2, start = 0, best = Infinity;
    verts.forEach(function (v, i) { var dd = (v.x - mx) * (v.x - mx) + (v.y - my) * (v.y - my); if (dd < best) { best = dd; start = i; } });
    var depth = verts.map(function () { return -1; });
    depth[start] = 0;
    var queue = [start], maxD = 0;
    while (queue.length) {
      var u = queue.shift();
      verts[u].adj.forEach(function (w) { if (depth[w] < 0) { depth[w] = depth[u] + 1; maxD = Math.max(maxD, depth[w]); queue.push(w); } });
    }
    var step = 0.32, period = (maxD + 1) * step + 3.2;
    svg.style.setProperty('--period', period + 's');

    var gBase = document.createElementNS(SVGNS, 'g'), gLit = document.createElementNS(SVGNS, 'g'), gNodes = document.createElementNS(SVGNS, 'g');
    edges.forEach(function (e) {
      var A = verts[e.a], B = verts[e.b];
      var base = document.createElementNS(SVGNS, 'line');
      base.setAttribute('x1', A.x); base.setAttribute('y1', A.y); base.setAttribute('x2', B.x); base.setAttribute('y2', B.y);
      gBase.appendChild(base);
      var lit = base.cloneNode();
      var dpt = Math.min(depth[e.a], depth[e.b]);
      lit.setAttribute('class', 'lit');
      lit.style.setProperty('--delay', (dpt * step + 0.15) + 's');
      lit.style.setProperty('--c', PALETTE[Math.floor(dpt / 2) % PALETTE.length]);
      gLit.appendChild(lit);
    });
    verts.forEach(function (v, i) {
      var poly = document.createElementNS(SVGNS, 'polygon'), s = 8, pts = [];
      for (var k = 0; k < 6; k++) { var a = Math.PI / 3 * k; pts.push((v.x + s * Math.cos(a)).toFixed(1) + ',' + (v.y + s * Math.sin(a)).toFixed(1)); }
      poly.setAttribute('points', pts.join(' '));
      poly.setAttribute('class', 'lit');
      poly.style.setProperty('--delay', (depth[i] * step) + 's');
      gNodes.appendChild(poly);
    });
    svg.appendChild(gBase); svg.appendChild(gLit); svg.appendChild(gNodes);
  }
  [].slice.call(document.querySelectorAll('svg.lattice')).forEach(buildLattice);

  /* ---------- photo lightbox: <a class="zoom" href="full.jpg"><img></a> (plain link without JS) ---------- */
  var zooms = [].slice.call(document.querySelectorAll('a.zoom'));
  if (zooms.length && typeof HTMLDialogElement === 'function') {
    var box = document.createElement('dialog');
    box.className = 'lightbox';
    box.innerHTML = '<img alt=""><p></p><button type="button" aria-label="Close photo">×</button>';
    document.body.appendChild(box);
    var boxImg = box.querySelector('img'), boxCap = box.querySelector('p');
    zooms.forEach(function (a) {
      a.addEventListener('click', function (e) {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button) return;
        e.preventDefault();
        var img = a.querySelector('img'), cap = a.closest('figure') && a.closest('figure').querySelector('figcaption');
        boxImg.src = a.href; boxImg.alt = img ? img.alt : '';
        boxCap.textContent = cap ? cap.textContent : '';
        boxCap.hidden = !cap;
        box.showModal();
      });
    });
    box.addEventListener('click', function (e) { if (e.target !== boxImg) box.close(); });
    box.addEventListener('close', function () { boxImg.removeAttribute('src'); });
  }

  /* ---------- clips: <video data-autoplay muted loop> plays only while on screen ---------- */
  var clips = [].slice.call(document.querySelectorAll('video[data-autoplay]'));
  if (clips.length && !reduce && 'IntersectionObserver' in window) {
    var vio = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (e.isIntersecting) { var p = e.target.play(); if (p && p.catch) p.catch(function () {}); }
        else e.target.pause();
      });
    }, { threshold: 0.35 });
    clips.forEach(function (v) { vio.observe(v); });
  }

  /* ---------- YouTube: <a class="yt" data-yt="ID" href="watch?v=ID"> becomes the player on click ---------- */
  [].slice.call(document.querySelectorAll('a.yt[data-yt]')).forEach(function (a) {
    a.addEventListener('click', function (e) {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button) return;
      e.preventDefault();
      var f = document.createElement('iframe');
      f.className = 'yt-frame';
      f.src = 'https://www.youtube-nocookie.com/embed/' + encodeURIComponent(a.getAttribute('data-yt')) + '?autoplay=1&rel=0&playsinline=1';
      f.title = a.getAttribute('aria-label') || 'YouTube video';
      f.allow = 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share';
      f.referrerPolicy = 'strict-origin-when-cross-origin';
      f.allowFullscreen = true;
      a.parentNode.replaceChild(f, a);
    });
  });

  /* ---------- lid slider: .lid-stage holding <input type="range"> sets --p ---------- */
  [].slice.call(document.querySelectorAll('.lid-stage input[type="range"]')).forEach(function (input) {
    var stage = input.closest('.lid-stage');
    var set = function () { stage.style.setProperty('--p', input.value + '%'); };
    input.addEventListener('input', set);
    set();
  });

  /* ---------- footer year ---------- */
  [].slice.call(document.querySelectorAll('[data-year]')).forEach(function (el) { el.textContent = new Date().getFullYear(); });
})();
