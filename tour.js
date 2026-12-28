// "See how close you are": moves through the four screens as you scroll, starting zoomed in on Hours.
// Without this script, on very short screens, or with reduced motion on, the four screens stay side by side.
(() => {
  const ZOOM = 0.7, REST = 0.1, STEP = 0.85, END = 0.2;  // lengths, in screen heights of scrolling
  const FOCUS = 0.68;                                    // the height on the Hours screen that the zoom centers on
  const GLIDE = 110;                                     // milliseconds the picture takes to catch up with a mouse wheel
  const clamp = (x) => Math.min(1, Math.max(0, x));
  const ease = (x) => 0.35 * x + 0.65 * x * x * (3 - 2 * x);  // slows near each screen but never stops
  const length = (count) => ZOOM + REST + (count - 1) * STEP + END;

  // After t screen heights of scrolling: how zoomed in Hours is, and which screen is in view (1.5 is between two).
  function where(t, count) {
    const s = Math.min(count - 1, Math.max(0, (t - ZOOM - REST) / STEP)), i = Math.floor(s);
    const z = clamp(t / ZOOM);
    return { zoom: 1 - z * z * (3 - 2 * z), at: i + ease(s - i) };
  }
  // Screen i as pixels, in a space roomW by roomH, with phones phoneW by phoneH.
  function place(w, i, roomW, roomH, phoneW, phoneH) {
    const d = i - w.at, far = Math.min(1, Math.abs(d));
    const most = Math.min(2, (roomW * 1.02) / phoneW), gap = Math.max(phoneH + 40, (roomH + phoneH) / 2 + 8);
    const scale = i ? 1 - 0.06 * far : (1 + (most - 1) * w.zoom) * (1 - 0.06 * far);
    const y = d * gap + (i ? 0 : (0.5 - FOCUS) * phoneH * scale * w.zoom);
    return { scale, y, shown: Math.abs(d) < 1.02, words: 1 - clamp((Math.abs(d) - 0.18) / 0.36), lift: d * 26 };
  }
  if (typeof module !== 'undefined') { module.exports = { where, place, length }; return; }

  const tour = document.querySelector('.tour');
  if (!tour) return;
  const stage = tour.querySelector('.stage'), row = tour.querySelector('.row'), rail = tour.querySelector('.rail i');
  const shots = [...tour.querySelectorAll('figure')].map((f) => ({ phone: f.querySelector('.phone'), words: f.querySelector('figcaption') }));
  const all = length(shots.length);
  const tall = matchMedia('(min-height: 540px)'), still = matchMedia('(prefers-reduced-motion: reduce)');
  // A finger already scrolls smoothly, so on touch screens the picture follows it exactly, with no glide.
  const touch = matchMedia('(hover: none) and (pointer: coarse)').matches;
  // Where the browser can, it moves the screens itself, in step with the scroll, and no script runs while scrolling.
  const native = touch && typeof ViewTimeline === 'function';
  let size, now = null, last = 0, running = false, moves = [];

  const measure = () => {
    const phone = shots[1].phone, spot = phone.parentElement, h = stage.clientHeight;
    size = {
      width: stage.clientWidth, stage: h, view: (tour.offsetHeight - h) / all,
      roomW: spot.clientWidth, roomH: 2 * (spot.clientHeight - phone.offsetTop),
      w: phone.offsetWidth, h: phone.offsetHeight, big: shots[0].phone.offsetWidth / phone.offsetWidth,
    };
  };
  const target = () => Math.min(all, Math.max(0, -tour.getBoundingClientRect().top / size.view));

  // The Hours phone is laid out larger than the others, so it stays sharp when zoomed in.
  const phoneAt = (p, i) => `translate3d(-50%, -50%, 0) translate3d(0, ${p.y.toFixed(2)}px, 0) scale(${(p.scale / (i ? 1 : size.big)).toFixed(5)})`;
  const wordsAt = (p) => `translate3d(0, ${p.lift.toFixed(2)}px, 0)`;
  const railAt = (w) => `scaleY(${((w.at + 1 - w.zoom) / shots.length).toFixed(4)})`;
  const at = (w, i) => place(w, i, size.roomW, size.roomH, size.w, size.h);

  function draw(t) {
    const w = where(t, shots.length);
    shots.forEach((s, i) => {
      const p = at(w, i);
      s.phone.style.transform = phoneAt(p, i);
      s.phone.style.visibility = p.shown ? 'visible' : 'hidden';
      s.words.style.opacity = p.words.toFixed(3);
      s.words.style.transform = wordsAt(p);
    });
    rail.style.transform = railAt(w);
  }
  function handOver() {
    const timeline = new ViewTimeline({ subject: tour, axis: 'block' });
    const how = { timeline, fill: 'both', easing: 'linear', rangeStart: 'contain 0%', rangeEnd: 'contain 100%' };
    const steps = Array.from({ length: 97 }, (_, k) => ({ offset: k / 96, w: where((k / 96) * all, shots.length) }));
    const move = (el, frame) => moves.push(el.animate(steps.map((s) => ({ offset: s.offset, ...frame(s.w) })), how));
    shots.forEach((s, i) => {
      move(s.phone, (w) => ({ transform: phoneAt(at(w, i), i) }));
      move(s.words, (w) => { const p = at(w, i); return { transform: wordsAt(p), opacity: +p.words.toFixed(3) }; });
    });
    move(rail, (w) => ({ transform: railAt(w) }));
  }
  function letGo() {
    for (const m of moves) m.cancel();
    moves = [];
    for (const s of shots) { s.phone.removeAttribute('style'); s.words.removeAttribute('style'); }
    rail.removeAttribute('style');
  }

  function frame(time) {
    const aim = target();
    if (now === null || touch) now = aim;
    now += (aim - now) * (1 - Math.exp(-Math.min(64, time - last) / GLIDE));
    last = time;
    if (Math.abs(aim - now) < 0.0004) { now = aim; running = false; }
    draw(now);
    if (running) requestAnimationFrame(frame);
  }
  const go = () => {
    if (running || moves.length || !tour.classList.contains('on')) return;
    running = true;
    last = performance.now();
    requestAnimationFrame(frame);
  };

  function set() {
    const on = tall.matches && !still.matches;
    letGo();
    tour.classList.toggle('on', on);
    if (!on) { row.tabIndex = 0; return; }
    row.removeAttribute('tabindex');
    tour.style.setProperty('--length', all);
    measure();
    if (native) { try { handOver(); return; } catch { letGo(); } }
    now = target();
    draw(now);
  }
  still.addEventListener('change', set);
  addEventListener('scroll', go, { passive: true });
  // A phone's browser bar changes the window's height while you scroll. That alone must not move anything.
  let width = innerWidth;
  addEventListener('resize', () => {
    if (touch && innerWidth === width && !(tour.classList.contains('on') && stage.clientHeight !== size.stage)) return;
    width = innerWidth;
    set();
  });
  set();

  // Get the four pictures ready before the section arrives, so none is unpacked in the middle of a scroll.
  if (typeof IntersectionObserver === 'function') {
    const soon = new IntersectionObserver((seen) => {
      if (!seen.some((s) => s.isIntersecting)) return;
      soon.disconnect();
      for (const img of tour.querySelectorAll('img')) { img.loading = 'eager'; if (img.decode) img.decode().catch(() => {}); }
    }, { rootMargin: '1500px 0px' });
    soon.observe(tour);
  }
})();
