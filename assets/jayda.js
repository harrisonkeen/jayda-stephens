/* Shared behaviour for the three package pages (p1/p2/p3.html), round 3: reel player with an ambient glow,
   depth engine (parallax layers, sideways-pinned rows, reveals), photo lightbox, balanced credit columns,
   dark-footer overscroll colour. Each page styles these itself. */
(() => {
  const root = document.documentElement;
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---------- Player: [data-player] holds one <video>, an optional .play button and [role=tab] pickers.
  // Each tab carries src, poster (tagged by the client editor), data-title and data-ratio ("9 / 16"); the stage morphs to that
  // shape, then to the video's real shape once it loads (a reel the client swapped in may differ).
  // A canvas[data-glow] inside the section is painted with the picture (poster, then the live frames while it plays):
  // the page blurs it into an ambient light behind the screen. [data-watch="n"] anywhere on the page scrolls to the
  // player and starts tab n. ----------
  document.querySelectorAll('[data-player]').forEach(sec => {
    const video = sec.querySelector('video');
    const tabs = [...sec.querySelectorAll('[role="tab"]')];
    const now = sec.querySelectorAll('[data-now]');
    const glow = sec.querySelector('canvas[data-glow]');
    const g = glow && glow.getContext('2d', { alpha: false });
    let loop = 0;
    const paint = src => { if (g) try { g.drawImage(src, 0, 0, glow.width, glow.height); } catch (e) {} };
    const paintPoster = url => { if (!g || !url) return; const im = new Image(); im.onload = () => paint(im); im.src = url; };
    const tick = () => { paint(video); loop = video.paused ? 0 : requestAnimationFrame(tick); };
    const setRatio = tab => { const [w, h] = (tab.dataset.ratio || '9/16').split('/'); sec.style.setProperty('--rw', w.trim()); sec.style.setProperty('--rh', h.trim()); };
    const start = () => { sec.classList.add('played'); video.controls = true; video.play().catch(() => {}); };
    sec.querySelector('.play')?.addEventListener('click', start);
    video.addEventListener('loadedmetadata', () => { if (video.videoWidth && video.videoHeight) { sec.style.setProperty('--rw', video.videoWidth); sec.style.setProperty('--rh', video.videoHeight); } });
    video.addEventListener('playing', () => { sec.classList.add('playing'); if (g && !still && !loop) loop = requestAnimationFrame(tick); });
    ['pause', 'ended', 'emptied'].forEach(e => video.addEventListener(e, () => sec.classList.remove('playing')));
    new IntersectionObserver(([e]) => { if (!e.isIntersecting && !video.paused) video.pause(); }).observe(video);
    const label = tab => now.forEach(n => n.textContent = tab.dataset.title || '');
    const pick = (tab, autoplay) => {
      tabs.forEach(t => t.setAttribute('aria-selected', t === tab));
      setRatio(tab); label(tab);
      sec.dataset.current = tab.dataset.key || '';
      const src = tab.getAttribute('src'), poster = tab.getAttribute('poster');
      if (video.getAttribute('src') !== src) {
        video.pause(); sec.classList.remove('played'); video.controls = false;
        video.poster = poster; video.src = src; paintPoster(poster);
      }
      if (autoplay) start();
    };
    tabs.forEach(tab => tab.addEventListener('click', () => {
      if (tab.getAttribute('aria-selected') === 'true') return video.paused ? start() : null;
      pick(tab, true);
    }));
    const first = tabs.find(t => t.getAttribute('aria-selected') === 'true') || tabs[0];
    if (first) { setRatio(first); label(first); sec.dataset.current = first.dataset.key || ''; paintPoster(first.getAttribute('poster')); }
    document.querySelectorAll('[data-watch]').forEach(b => b.addEventListener('click', e => {
      e.preventDefault();
      sec.scrollIntoView({ behavior: still ? 'auto' : 'smooth' });
      const t = tabs[+b.dataset.watch || 0]; if (t) pick(t, true);
    }));
  });

  // ---------- Lightbox: every button inside [data-gallery]; the full-size file is the widest srcset entry (or src) ----------
  const frames = [...document.querySelectorAll('[data-gallery] button')];
  if (frames.length) {
    const box = document.createElement('dialog');
    box.className = 'lightbox';
    box.setAttribute('aria-label', 'Photo viewer');
    box.innerHTML = '<img alt=""><button class="lb-prev" aria-label="Previous photo">&lsaquo;</button><button class="lb-next" aria-label="Next photo">&rsaquo;</button><button class="lb-close" aria-label="Close">&times;</button>';
    document.body.append(box);
    const big = box.querySelector('img');
    let at = 0;
    const widest = img => { let best = null, bw = 0; (img.getAttribute('srcset') || '').split(',').forEach(c => { const [u, w] = c.trim().split(/\s+/); if (u && parseInt(w) > bw) { bw = parseInt(w); best = u; } }); return best || img.currentSrc || img.src; };
    const show = n => { at = (n + frames.length) % frames.length; const img = frames[at].querySelector('img'); big.src = widest(img); big.alt = img.alt; };
    frames.forEach((f, n) => f.addEventListener('click', () => { show(n); box.showModal(); document.body.classList.add('locked'); }));
    box.addEventListener('close', () => document.body.classList.remove('locked'));
    box.querySelector('.lb-prev').addEventListener('click', () => show(at - 1));
    box.querySelector('.lb-next').addEventListener('click', () => show(at + 1));
    box.querySelector('.lb-close').addEventListener('click', () => box.close());
    box.addEventListener('click', e => { if (e.target === box) box.close(); });
    box.addEventListener('keydown', e => { if (e.key === 'ArrowLeft') show(at - 1); if (e.key === 'ArrowRight') show(at + 1); });
    let sx = null, sy = 0;
    box.addEventListener('touchstart', e => { if (e.touches.length === 1) { sx = e.touches[0].clientX; sy = e.touches[0].clientY; } else sx = null; }, { passive: true });
    box.addEventListener('touchend', e => { if (sx === null) return; const t = e.changedTouches[0], dx = t.clientX - sx, dy = t.clientY - sy; sx = null;
      if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.4) show(at + (dx < 0 ? 1 : -1)); }, { passive: true });
  }

  // ---------- Credits: .credits[data-balance] → balanced columns that end on the same line ----------
  document.querySelectorAll('.credits[data-balance]').forEach(credits => {
    const rows = [...credits.children];
    const want = () => credits.parentElement.clientWidth > +(credits.dataset.balance || 620) ? 2 : 1;
    let last = 0;
    const layout = (force) => {
      const n = want();
      if (n === last && !force) return;
      last = n;
      credits.style.setProperty('--cols', n);
      const cols = Array.from({ length: n }, () => { const d = document.createElement('div'); d.className = 'credit-col'; return d; });
      cols[0].append(...rows);
      credits.replaceChildren(...cols);
      if (n === 1) return;
      const h = rows.map(r => r.offsetHeight);
      const sum = (a, b) => h.slice(a, b).reduce((x, y) => x + y, 0);
      let best = null;
      for (let a = 1; a < rows.length; a++) {
        const score = Math.max(sum(0, a), sum(a, rows.length)) + (rows[a].classList.contains('credit-keep') ? 0 : 40);
        if (!best || score <= best.score) best = { score, a };
      }
      cols[0].replaceChildren(...rows.slice(0, best.a));
      cols[1].replaceChildren(...rows.slice(best.a));
    };
    layout(true);
    addEventListener('resize', () => layout());
    document.fonts.ready.then(() => layout(true));
  });

  // ---------- Depth ----------
  // [data-depth="k"]: parallax. Sets the CSS `translate` property (so an element's own transform/rotation survives) to
  //   k × (element centre − viewport centre) px, on the Y axis, or X with data-axis="x". Small k (±.05–.2) = layers.
  // [data-hscroll]: a tall section whose sticky .hs-pin holds a .hs-track that slides sideways as you scroll down.
  //   Under 760px (or reduced motion) it falls back to the page's .hs-native layout (which must reset height + translate).
  // [data-reveal]: gets .in once it is 15% on screen. Stays in.
  // [data-progress]: gets --sp, 0 → 1 as the element travels from the bottom of the screen to the top.
  const layers = [...document.querySelectorAll('[data-depth]')];
  const tracks = [...document.querySelectorAll('[data-hscroll]')];
  const reveals = [...document.querySelectorAll('[data-reveal]')];
  const progs = [...document.querySelectorAll('[data-progress]')];
  if (still) reveals.forEach(r => r.classList.add('in'));
  else if (reveals.length) {
    const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { threshold: .15 });
    reveals.forEach(r => io.observe(r));
  }
  const narrow = () => innerWidth < 760;
  const sizeTracks = () => tracks.forEach(sec => {
    const track = sec.querySelector('.hs-track');
    const off = still || narrow();
    sec.classList.toggle('hs-native', off);
    if (off) return; // the page's .hs-native CSS overrides the inline height/translate with !important, so nothing is cleared here
    const extra = Math.max(0, track.scrollWidth - innerWidth);
    sec.style.height = (innerHeight + extra) + 'px';
    sec.dataset.extra = extra;
  });
  let queued = false;
  const frame = () => {
    queued = false;
    const vh = innerHeight, mid = vh / 2;
    if (!still) layers.forEach(el => {
      const r = el.getBoundingClientRect();
      if (r.bottom < -400 || r.top > vh + 400) return;
      const k = +el.dataset.depth * (narrow() ? .5 : 1), d = ((r.top + r.height / 2) - mid) * k;
      el.style.translate = el.dataset.axis === 'x' ? `${d.toFixed(1)}px 0` : `0 ${d.toFixed(1)}px`;
    });
    progs.forEach(el => {
      const r = el.getBoundingClientRect();
      el.style.setProperty('--sp', Math.min(1, Math.max(0, (vh - r.top) / (vh + r.height))).toFixed(3));
    });
    tracks.forEach(sec => {
      if (sec.classList.contains('hs-native')) return;
      const r = sec.getBoundingClientRect(), extra = +sec.dataset.extra || 0;
      const p = Math.min(1, Math.max(0, -r.top / Math.max(1, r.height - vh)));
      sec.querySelector('.hs-track').style.translate = `${(-p * extra).toFixed(1)}px 0`;
      sec.style.setProperty('--hp', p.toFixed(3));
    });
  };
  const queue = () => { if (!queued) { queued = true; requestAnimationFrame(frame); } };
  if (layers.length || tracks.length || progs.length) {
    sizeTracks(); frame();
    addEventListener('scroll', queue, { passive: true });
    let w = innerWidth;
    addEventListener('resize', () => { if (tracks.length && (innerWidth !== w || !matchMedia('(pointer: coarse)').matches)) { w = innerWidth; sizeTracks(); } queue(); });
    addEventListener('load', () => { sizeTracks(); queue(); });
    tracks.forEach(sec => sec.querySelectorAll('img').forEach(im => im.addEventListener('load', () => { sizeTracks(); queue(); })));
  }

  // ---------- Laurels (round 4): every .wreath gets a left and a mirrored right branch around its text. Branch geometry is
  // Brooklyn Hislop's (bh.js); leaves carry --i (base → tip) so the page's CSS can grow them on reveal. ----------
  const NS = 'http://www.w3.org/2000/svg';
  const branch = () => {
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', '40 16 100 160'); svg.setAttribute('aria-hidden', 'true');
    const cx = 140, cy = 92, R = 76, a0 = 104, a1 = 226, n = 8, rad = d => d * Math.PI / 180;
    const pt = (a, r) => [cx + r * Math.cos(rad(a)), cy + r * Math.sin(rad(a))];
    const put = (node, x, y, deg) => { const w = document.createElementNS(NS, 'g'); w.setAttribute('transform', `translate(${x.toFixed(2)} ${y.toFixed(2)}) rotate(${deg.toFixed(1)})`); w.append(node); svg.append(w); };
    const [sx, sy] = pt(a0, R), [ex, ey] = pt(a1, R);
    const stem = document.createElementNS(NS, 'path');
    stem.setAttribute('class', 'stem'); stem.setAttribute('pathLength', '1');
    stem.setAttribute('d', `M${sx} ${sy} A ${R} ${R} 0 0 1 ${ex} ${ey}`); svg.append(stem);
    for (let k = 0; k < n; k++) {
      const a = a0 + (a1 - a0) * (k + .5) / n, size = 1 - k / n * .38;
      [[R + 1, -34], [R - 1, 34]].forEach(([r, tilt], side) => {
        const [x, y] = pt(a, r), L = 17 * size, W = 5.4 * size, leaf = document.createElementNS(NS, 'path');
        leaf.setAttribute('class', 'leaf');
        leaf.setAttribute('d', `M0 0 C ${L * .3} ${-W}, ${L * .75} ${-W}, ${L} 0 C ${L * .75} ${W}, ${L * .3} ${W}, 0 0 Z`);
        leaf.style.setProperty('--i', k * 2 + side); put(leaf, x, y, a + 90 + tilt);
      });
    }
    const tip = document.createElementNS(NS, 'path');
    tip.setAttribute('class', 'leaf'); tip.setAttribute('d', 'M0 0 C 4 -3.6, 9 -3.6, 12 0 C 9 3.6, 4 3.6, 0 0 Z');
    tip.style.setProperty('--i', n * 2); put(tip, ex, ey, a1 + 90);
    return svg;
  };
  document.querySelectorAll('.wreath').forEach(w => { const r = branch(); r.classList.add('r'); w.prepend(branch()); w.append(r); });

  // ---------- Dark footer: past halfway, colour the page behind it so the overscroll strip matches ----------
  const atEnd = () => root.classList.toggle('at-end', scrollY > (root.scrollHeight - innerHeight) / 2);
  addEventListener('scroll', atEnd, { passive: true }); atEnd();
})();
