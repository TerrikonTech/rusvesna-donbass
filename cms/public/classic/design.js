// Издательский слой: мелкое движение поверх серверного HTML.
// Ничего не ломает при отключённом JS: весь контент уже в разметке.
(() => {
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];

  // --- индикатор чтения ---
  const bar = document.createElement('div');
  bar.className = 'rv-progress';
  bar.setAttribute('aria-hidden', 'true');
  document.body.appendChild(bar);

  // --- шапка: тень после прокрутки ---
  const hdr = $('.hdr');
  const collage = $('.collage .art');
  const banner = $('.page-hero.banner .bg');
  let ticking = false;

  // --- параллакс: коллаж на главной и фото в шапке раздела ---
  function parallax(y) {
    if (collage && innerWidth > 900) {
      const r = collage.getBoundingClientRect();
      if (r.bottom > 0 && r.top < innerHeight) collage.style.transform = `translate3d(0,${(y * 0.035).toFixed(1)}px,0)`;
    }
    if (banner && innerWidth > 900) {
      const r = banner.getBoundingClientRect();
      if (r.bottom > 0) banner.style.transform = `translate3d(0,${(-r.top * 0.06).toFixed(1)}px,0)`;
    }
  }

  const onScroll = () => {
    const h = document.documentElement;
    const max = h.scrollHeight - h.clientHeight;
    bar.style.width = max > 0 ? `${Math.min(100, (h.scrollTop / max) * 100)}%` : '0';
    if (hdr) hdr.classList.toggle('scrolled', h.scrollTop > 12);
    if (!reduce) parallax(h.scrollTop);
    ticking = false;
  };
  addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(onScroll); } }, { passive: true });
  onScroll();

  // --- числа: «500+», «99,23%» — плавно досчитываются при появлении ---
  const nums = $$('.stat b, .num-row b');
  const animate = (el) => {
    const raw = el.textContent.trim();
    const m = raw.match(/^(\d[\d\s]*)(.*)$/);
    if (!m) return;
    const target = Number(m[1].replace(/\s/g, ''));
    if (!Number.isFinite(target) || target === 0) return;
    const suffix = m[2] || '';
    const dur = 900, t0 = performance.now();
    const step = (t) => {
      const p = Math.min(1, (t - t0) / dur);
      const e = 1 - Math.pow(1 - p, 3);
      el.textContent = Math.round(target * e) + suffix;
      if (p < 1) requestAnimationFrame(step);
      else el.textContent = raw;
    };
    requestAnimationFrame(step);
  };
  if (!reduce && 'IntersectionObserver' in window) {
    const io = new IntersectionObserver((es) => es.forEach((en) => {
      if (en.isIntersecting) { animate(en.target); io.unobserve(en.target); }
    }), { threshold: 0.6 });
    nums.forEach((el) => io.observe(el));
  }

  // --- бегущая строка: добить содержимое до двух экранов ---
  const track = $('.rv-marquee .track');
  if (track && !reduce) {
    const base = track.innerHTML;
    let guard = 0;
    while (track.scrollWidth < innerWidth * 2 && guard < 6) { track.insertAdjacentHTML('beforeend', base); guard++; }
  }
})();
