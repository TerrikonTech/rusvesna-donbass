import { STANDS, EVENTS, REGIONS, TYPES, TESTIMONIES, SETTINGS, CURRENT } from './data.js';
import { setMode, sceneApi } from './scene.js';
import { createMap } from './map.js';
let mapApi = null;

gsap.registerPlugin(ScrollTrigger);
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const app = $('#app');

// ---------- i18n ----------
// язык определяется адресом: /en/... — английская версия, остальное — русская
let lang = location.pathname.startsWith('/en') ? 'en' : 'ru';
const I = {
  brand: ['Русская весна<br>Донбасса', 'Russian Spring<br>of Donbass'],
  chrono: ['Хронология', 'Chronology'], sources: ['Первоисточники', 'Sources'], witness: ['Свидетельства', 'Testimonies'],
  geo: ['География', 'Geography'], media: ['Медиатека', 'Media'], analytics: ['Аналитика', 'Analysis'], about: ['О проекте', 'About'],
  heroT: ['Русская весна', 'Russian Spring'], heroSub: ['Цифровой архив', 'Digital archive'],
  scroll: ['Листайте', 'Scroll'], search: ['Поиск по архиву…', 'Search the archive…'], all: ['Все', 'All'],
  submit: ['Прислать материал', 'Submit material'], open: ['Открыть', 'Open'], print: ['Печать / PDF', 'Print / PDF'],
  share: ['Поделиться', 'Share'], related: ['Связанные материалы', 'Related materials'], back: ['Назад', 'Back'],
  date: ['Дата', 'Date'], place: ['Место', 'Place'], type: ['Тип', 'Type'], stand: ['Стенд', 'Stand'],
  period: ['Период', 'Period'], events: ['событий', 'events'], onMap: ['На карте', 'On map'], nothing: ['Ничего не найдено', 'Nothing found'],
  enter: ['Войти в архив', 'Enter the archive'], toMap: ['Открыть карту', 'Open the map'],
  home: ['Главная', 'Home'], privacy: ['Политика обработки персональных данных', 'Personal data policy'],
  searchBtn: ['Поиск', 'Search'], searchRes: ['Результаты поиска', 'Search results'], material: ['Материал', 'Material'],
  sections: ['Разделы', 'Sections'], seeAll: ['Все результаты', 'All results'], events2: ['События', 'Events'],
};
const t = k => (I[k] || [k, k])[lang === 'ru' ? 0 : 1];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const T = s => lang === 'en' && s.tEn ? s.tEn : s.t;
const fmtDate = d => new Date(d).toLocaleDateString(lang === 'ru' ? 'ru-RU' : 'en-GB', { day: 'numeric', month: 'long', year: 'numeric' });

const NAV = [['chronology', 'chrono'], ['sources', 'sources'], ['testimonies', 'witness'], ['geography', 'geo'], ['media', 'media'], ['analytics', 'analytics'], ['about', 'about']];
// адрес с учётом языка: U('/sources') → /sources или /en/sources
const U = (p, l = lang) => (l === 'en' ? '/en' : '') + (p === '/' && l === 'en' ? '' : p) || '/';
const matUrl = s => U(`/material/${s.slug}`);
function renderChrome() {
  $('#nav').innerHTML = NAV.map(([r, k]) => `<a href="${U('/' + r)}" data-r="${r}">${t(k)}</a>`).join('');
  $('.logo').setAttribute('href', U('/'));
  $('[data-i18n=brand]').innerHTML = t('brand');
  $('#lang').innerHTML = lang === 'ru' ? 'RU / <b>EN</b>' : '<b>RU</b> / EN';
  $('#lang').setAttribute('aria-label', lang === 'ru' ? 'English version' : 'Русская версия');
  $('#sbtn').innerHTML = `<span aria-hidden="true">⌕</span><span class="sbtn-l">${t('searchBtn')}</span>`;
  // нижняя панель для телефонов: главные действия под большим пальцем
  let bar = $('#tabbar');
  if (!bar) { bar = document.createElement('nav'); bar.id = 'tabbar'; bar.className = 'tabbar'; document.body.appendChild(bar); }
  const cur = location.pathname.replace(/^\/en(?=\/|$)/, '').split('/')[1] || '';
  bar.setAttribute('aria-label', lang === 'ru' ? 'Быстрые разделы' : 'Quick sections');
  bar.innerHTML = [['chronology', t('chrono')], ['geography', lang === 'ru' ? 'Карта' : 'Map'], ['media', t('media')]]
    .map(([r, l]) => `<a href="${U('/' + r)}"${cur === r ? ' aria-current="page"' : ''}>${l}</a>`).join('')
    + `<button type="button" data-search>${t('searchBtn')}</button>`;
  $('[data-search]', bar).onclick = openSearch;
  const rest = location.pathname.replace(/^\/en(?=\/|$)/, '') || '/';
  $('#lang').setAttribute('href', U(rest, lang === 'ru' ? 'en' : 'ru'));
  document.documentElement.lang = lang;
}
$('#lang').onclick = e => {
  e.preventDefault(); e.stopPropagation();
  const rest = location.pathname.replace(/^\/en(?=\/|$)/, '') || '/';
  lang = lang === 'ru' ? 'en' : 'ru'; renderChrome(); navigate(U(rest) + location.search);
};
$('#burger').onclick = () => document.body.classList.toggle('menu');

// ---------- навигация без перезагрузки ----------
function navigate(url, replace) {
  if (url !== location.pathname + location.search) history[replace ? 'replaceState' : 'pushState']({}, '', url);
  route();
}
document.addEventListener('click', e => {
  const a = e.target.closest('a[href^="/"]');
  if (!a || a.target || a.hasAttribute('download') || a.hasAttribute('data-lb') || a.hasAttribute('data-full') || e.ctrlKey || e.metaKey || e.shiftKey || e.button) return;
  e.preventDefault(); navigate(a.getAttribute('href'));
});
addEventListener('popstate', () => route());

// ---------- поиск, доступный с любой страницы ----------
const sbox = $('#search');
function openSearch() { sbox.hidden = false; document.body.classList.add('searching'); $('#sq').placeholder = t('search'); $('#sq').focus(); drawSearch(); }
function closeSearch() { sbox.hidden = true; document.body.classList.remove('searching'); }
function drawSearch() {
  const q = $('#sq').value.trim().toLowerCase();
  if (!q) { $('#sres').innerHTML = `<div class="s-group"><div class="eyebrow">${t('sections')}</div>${NAV.map(([r, k]) => `<a href="${U('/' + r)}">${t(k)}</a>`).join('')}</div>`; return; }
  const mats = STANDS.filter(s => (s.t + ' ' + s.tEn + ' ' + s.text).toLowerCase().includes(q)).slice(0, 6);
  const evs = EVENTS.filter(e => (e.t + ' ' + e.place).toLowerCase().includes(q)).slice(0, 5);
  const secs = NAV.filter(([, k]) => t(k).toLowerCase().includes(q));
  $('#sres').innerHTML = [
    secs.length && `<div class="s-group"><div class="eyebrow">${t('sections')}</div>${secs.map(([r, k]) => `<a href="${U('/' + r)}">${t(k)}</a>`).join('')}</div>`,
    mats.length && `<div class="s-group"><div class="eyebrow">${lang === 'ru' ? 'Материалы' : 'Materials'}</div>${mats.map(s => `<a href="${matUrl(s)}"><img src="${s.img}" alt=""><span>${T(s)}<small>${fmtDate(s.date)}</small></span></a>`).join('')}</div>`,
    evs.length && `<div class="s-group"><div class="eyebrow">${t('events2')}</div>${evs.map(e => `<a href="${U('/geography')}?e=${e.id}"><span>${e.t}<small>${e.place} · ${fmtDate(e.date)}</small></span></a>`).join('')}</div>`,
  ].filter(Boolean).join('') + `<a class="cta" href="${U('/search')}?q=${encodeURIComponent(q)}">${t('seeAll')} →</a>` || `<div class="empty">${t('nothing')}</div>`;
}
$('#sbtn').onclick = openSearch;
$('#sclose').onclick = closeSearch;
$('#sq').oninput = drawSearch;
$('#sform').onsubmit = e => { e.preventDefault(); const q = $('#sq').value.trim(); if (q) { closeSearch(); navigate(`${U('/search')}?q=${encodeURIComponent(q)}`); } };
sbox.addEventListener('click', e => { if (e.target === sbox || e.target.closest('#sres a')) closeSearch(); });
addEventListener('keydown', e => {
  if (e.key === 'Escape' && !sbox.hidden) closeSearch();
  else if ((e.key === '/' || (e.key === 'k' && (e.ctrlKey || e.metaKey))) && sbox.hidden && !e.target.closest('input,textarea')) { e.preventDefault(); openSearch(); }
});

// ---------- мета-теги ----------
const SITE = 'Русская весна Донбасса', SITE_EN = 'Russian Spring of Donbass';
function meta(name, val, attr = 'name') {
  let m = document.head.querySelector(`meta[${attr}="${name}"]`);
  if (!m) { m = document.createElement('meta'); m.setAttribute(attr, name); document.head.appendChild(m); }
  m.setAttribute('content', val);
}
function link(rel, href, hreflang) {
  const sel = `link[rel="${rel}"]${hreflang ? `[hreflang="${hreflang}"]` : ''}`;
  let l = document.head.querySelector(sel);
  if (!l) { l = document.createElement('link'); l.rel = rel; if (hreflang) l.hreflang = hreflang; document.head.appendChild(l); }
  l.href = href;
}
function setMeta({ title, desc, image }) {
  const full = `${title} — ${lang === 'ru' ? SITE : SITE_EN}`;
  document.title = full;
  meta('description', desc);
  meta('og:title', full, 'property'); meta('og:description', desc, 'property');
  meta('og:url', location.href.split('#')[0], 'property'); meta('og:image', new URL(image || '/assets/posters/p2014_1.jpg', location.origin).href, 'property');
  meta('og:locale', lang === 'ru' ? 'ru_RU' : 'en_US', 'property');
  meta('twitter:card', 'summary_large_image');
  const rest = location.pathname.replace(/^\/en(?=\/|$)/, '') || '/';
  link('canonical', location.origin + location.pathname + location.search);
  link('alternate', location.origin + U(rest, 'ru'), 'ru'); link('alternate', location.origin + U(rest, 'en'), 'en'); link('alternate', location.origin + U(rest, 'ru'), 'x-default');
}

// ---------- хлебные крошки ----------
function crumbs(items) {
  const all = [[t('home'), U('/')], ...items];
  let ld = document.getElementById('ld-bc');
  if (!ld) { ld = document.createElement('script'); ld.type = 'application/ld+json'; ld.id = 'ld-bc'; document.head.appendChild(ld); }
  ld.textContent = JSON.stringify({ '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: all.map(([name, url], i) => ({ '@type': 'ListItem', position: i + 1, name, item: url ? location.origin + url : undefined })) });
  return `<nav class="crumbs" aria-label="${lang === 'ru' ? 'Хлебные крошки' : 'Breadcrumbs'}"><ol>${all.map(([name, url], i) => `<li>${url && i < all.length - 1 ? `<a href="${url}">${name}</a>` : `<span aria-current="page">${name}</span>`}</li>`).join('')}</ol></nav>`;
}

// ---------- smooth scroll ----------
const lenis = new Lenis({ lerp: .085, wheelMultiplier: 1 });
lenis.on('scroll', ScrollTrigger.update);
gsap.ticker.add(time => lenis.raf(time * 1000)); gsap.ticker.lagSmoothing(0);

// ---------- cursor ----------
const cur = $('#cursor'); let cx = innerWidth / 2, cy = innerHeight / 2, tx = cx, ty = cy;
// касание пальцем — сразу и навсегда выключаем свой курсор (некоторые телефоны выдают себя за «мышь» в CSS)
addEventListener('touchstart', () => document.body.classList.add('touch'), { once: true, passive: true });
addEventListener('pointermove', e => { if (e.pointerType !== 'mouse') return document.body.classList.add('touch'); tx = e.clientX; ty = e.clientY; });
gsap.ticker.add(() => {
  cx += (tx - cx) * .2; cy += (ty - cy) * .2; cur.style.transform = `translate(${cx}px,${cy}px)`;
  const el = document.elementFromPoint(tx, ty);
  const overUI = el && el.closest('a,button,input,select,textarea,label,.drop');
  const view = !overUI && sceneApi().hovering?.();
  cur.classList.toggle('is-hover', !!overUI && !el.closest('.card,.masonry a'));
  cur.classList.toggle('is-view', !!view || !!(el && el.closest('.card,.masonry a')));
});

// magnetic buttons
document.addEventListener('pointermove', e => {
  $$('.cta').forEach(b => {
    const r = b.getBoundingClientRect(), dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2);
    const near = Math.hypot(dx, dy) < 120; gsap.to(b, { x: near ? dx * .25 : 0, y: near ? dy * .35 : 0, duration: .6, ease: 'power3.out' });
  });
});

// clicks on 3D objects
document.addEventListener('click', e => {
  if (e.target.closest('a,button,input,select,textarea,label,.map-ui > *')) return;
  const hit = sceneApi().pick?.(); if (!hit) return;
  if (hit.idx !== undefined) navigate(matUrl(hit));
  else if (hit.lat) openEvent(hit);
});

// ---------- helpers ----------
function split(el) {
  el.classList.add('split');
  el.innerHTML = el.innerHTML.split(/(<br>)/).map(part => part === '<br>' ? part : part.split(' ').filter(Boolean).map(w => `<span class="w"><span>${w}</span></span>`).join(' ')).join('');
  return $$('.w>span', el);
}
function animateIn() {
  $$('[data-split]').forEach(el => gsap.to(split(el), { y: 0, duration: 1.3, ease: 'expo.out', stagger: .06, delay: .25 }));
  $$('.rv').forEach(el => gsap.to(el, { opacity: 1, y: 0, duration: 1.2, ease: 'expo.out', scrollTrigger: { trigger: el, start: 'top 88%' } }));
  $$('[data-count]').forEach(el => { const o = { v: 0 }; gsap.to(o, { v: +el.dataset.count, duration: 2.4, ease: 'expo.out', scrollTrigger: { trigger: el, start: 'top 85%' }, onUpdate: () => el.firstChild.textContent = Math.round(o.v) }); });
}
const footer = () => `<footer class="footer"><div class="big slogan">${lang === 'ru' ? 'Помнить. <em>Изучать.</em> Сохранять.' : 'Remember. <em>Study.</em> Preserve.'}</div>
  <div class="row"><span>© 2026 «Движение первых» ДНР</span><span>${lang === 'ru' ? 'Цифровой архив проекта «Русская весна Донбасса»' : 'Digital archive of the “Russian Spring of Donbass” project'}</span><a href="${U('/privacy')}">${t('privacy')}</a><a href="${lang === 'ru' ? '/classic' : '/classic/en'}" data-full>${lang === 'ru' ? 'Версия без 3D' : 'Version without 3D'}</a><a href="${U('/submit')}">${t('submit')} →</a></div></footer>`;
const card = s => `<a class="card rv" href="${matUrl(s)}"><div class="in"><div class="ph"><img src="${s.img}" alt="${T(s)}" loading="lazy"><span class="tag">${TYPES[s.type][lang]}</span></div>
  <div class="meta"><span>${s.y === 2014 ? '20:14' : '20:22'} · №${s.n}</span><span>${new Date(s.date).getFullYear()}</span></div><h3 class="h-s">${T(s)}</h3></div></a>`;
function tilt(root = document) {
  $$('.card', root).forEach(c => {
    const i = $('.in', c);
    c.onpointermove = e => { const r = c.getBoundingClientRect(); const x = (e.clientX - r.left) / r.width - .5, y = (e.clientY - r.top) / r.height - .5; i.style.transform = `rotateY(${x * 14}deg) rotateX(${-y * 14}deg) translateZ(10px)`; };
    c.onpointerleave = () => i.style.transform = '';
  });
}
// первый аргумент оставлен для совместимости вызовов: декоративную надпись над заголовком больше не выводим
const pageHero = (_eye, title, lead, short) => `<section class="page-hero ${short ? 'short' : ''}"><h1 class="h-l" data-split>${title}</h1>${lead ? `<p class="lead rv">${lead}</p>` : ''}</section>`;

// =====================================================================
// PAGES
// =====================================================================
const pages = {};

pages.home = () => {
  app.innerHTML = `
  <section class="hero">
    <div class="chev" aria-hidden="true"></div><div class="chev two" aria-hidden="true"></div>
    <div class="hero-title"><h1 class="h-xl" data-split>${t('heroT')}<br>${lang === 'ru' ? 'Донбасса' : 'of Donbass'}</h1></div>
    <div class="hero-meta">
      <div><b>32</b>${lang === 'ru' ? 'стенда проекта' : 'project stands'}</div>
      <div><b>${EVENTS.length}</b>${lang === 'ru' ? 'события на карте' : 'events on the map'}</div>
      <div><b>6</b>${lang === 'ru' ? 'территорий' : 'territories'}</div>
      <div><a class="cta" href="${U('/chronology')}">${t('enter')} →</a></div>
    </div>
  </section>
  <section class="manifest sec"><p id="manifest">${lang === 'ru'
    ? 'С 2014 года история Донбасса стала объектом фальсификаций и искажений. Это история народа, его самобытности и выбора, который не подлежит забвению или переписыванию.'
    : 'Since 2014 the history of Donbass has been subject to falsification and distortion. It is the story of a people, its identity and a choice that cannot be forgotten or rewritten.'}</p></section>
  <section class="helix-space" id="helix"><div class="helix-cap"><div class="num" id="hx-num">01</div>
    <div class="info"><div class="h-s" id="hx-t"></div><p class="hx-d" id="hx-d"></p><span id="hx-eye" hidden></span></div></div></section>
  <div class="marquee"><div class="track">${Array(2).fill(['Евромайдан', 'Крымская весна', 'Белый дом', 'Референдум', 'Саур-Могила', 'Иловайск', 'Аэропорт', 'Мариуполь', 'Воссоединение'].map(w => `<span>${w}</span>`).join('')).join('')}</div></div>
  <section class="sec sections-wrap"><div class="wrap">
    <h2 class="h-m rv" style="margin-bottom:28px">${lang === 'ru' ? 'Разделы архива' : 'Archive sections'}</h2>
    <div class="sections-grid">${NAV.map(([r, k], i) => `<a class="tile rv" href="${U('/' + r)}"><div class="bg" style="background-image:url(${STANDS[(i * 5 + 2) % STANDS.length]?.img || ''})"></div><div><h2 class="h-m">${t(k)}</h2><p>${({
      chrono: ['Путь от Евромайдана до воссоединения — 32 главы.', 'From Euromaidan to reunification — 32 chapters.'],
      sources: ['Декларации, документы, указы и заявления.', 'Declarations, documents and statements.'],
      witness: ['Голоса тех, кто был там.', 'Voices of those who were there.'],
      geo: ['Интерактивная 3D-карта с временной шкалой.', 'Interactive 3D map with a timeline.'],
      media: ['Фото, плакаты, видео и аудио.', 'Photos, posters, video and audio.'],
      analytics: ['Контекст и разбор событий.', 'Context and analysis.'],
      about: ['Команда, партнёры и как прислать материал.', 'Team, partners, how to contribute.'],
    })[k][lang === 'ru' ? 0 : 1]}</p></div></a>`).join('')}</div></div></section>
  <section class="sec" style="background:var(--ink)"><div class="wrap stats">
    <div class="stat rv"><div class="n" data-count="500">0<sup>+</sup></div><p>${lang === 'ru' ? 'единиц материалов в архиве' : 'archive items'}</p></div>
    <div class="stat rv"><div class="n" data-count="${EVENTS.length}">0</div><p>${lang === 'ru' ? 'событий с географической привязкой' : 'geo-referenced events'}</p></div>
    <div class="stat rv"><div class="n" data-count="32">0</div><p>${lang === 'ru' ? 'стенда «20:14» и «20:22»' : 'stands “20:14” & “20:22”'}</p></div>
    <div class="stat rv"><div class="n" data-count="2">0</div><p>${lang === 'ru' ? 'языка интерфейса' : 'interface languages'}</p></div>
  </div></section>
  <section class="sec" style="background:var(--ink);text-align:center"><h2 class="h-l rv" style="margin:0 auto 40px;max-width:14ch">${lang === 'ru' ? 'Есть что рассказать? <span class="mark">Сохраним вместе.</span>' : 'Have a story? <span class="mark">Let’s preserve it.</span>'}</h2>
    <a class="cta fill rv" href="${U('/submit')}">${t('submit')} →</a></section>
  ${footer()}`;

  return { mode: 'home', after(api) {
    ScrollTrigger.create({ trigger: '.hero', start: 'top top', end: 'bottom top', scrub: true, onUpdate: s => api.set?.({ hero: s.progress }) });
    // manifest: word-by-word light-up
    const m = $('#manifest'); m.innerHTML = m.textContent.split(' ').map(w => `<span class="dim">${w}</span>`).join(' ');
    const words = $$('#manifest span');
    ScrollTrigger.create({ trigger: '.manifest', start: 'top 70%', end: 'bottom 60%', scrub: true, onUpdate: s => words.forEach((w, i) => w.style.color = i / words.length < s.progress ? 'var(--bone)' : '') });
    let last = -1;
    ScrollTrigger.create({ trigger: '#helix', start: 'top top', end: 'bottom bottom', scrub: true, onUpdate: s => {
      api.set?.({ helix: Math.max(.0001, s.progress) });
      const i = Math.round(s.progress * (STANDS.length - 1)); if (i === last) return; last = i; const st = STANDS[i];
      $('#hx-num').textContent = String(st.n).padStart(2, '0'); $('#hx-eye').textContent = st.y === 2014 ? '20:14' : '20:22';
      $('#hx-t').textContent = T(st); $('#hx-d').textContent = fmtDate(st.date);
      gsap.fromTo('#hx-t', { opacity: 0, y: 12 }, { opacity: 1, y: 0, duration: .5 });
    }, onLeaveBack: () => api.set?.({ helix: 0 }) });
  } };
};

pages.chronology = () => {
  const n = STANDS.length;
  app.innerHTML = `<div class="chrono-progress" id="cp"></div>
  <section class="page-hero short" style="min-height:100vh">
    <h1 class="h-xl" data-split>${lang === 'ru' ? 'Путь<br>домой' : 'The way<br>home'}</h1><p class="lead rv">${lang === 'ru' ? 'Прокрутите, чтобы пройти по выставке «20:14» и «20:22». Нажмите на стенд, чтобы открыть материал.' : 'Scroll to walk through the “20:14” and “20:22” exhibition. Click a stand to open it.'}</p></section>
  <div class="chrono-space" style="height:${n * 55}vh"></div>
  <div class="chrono-hud" id="hud" style="opacity:0"><div class="chrono-year" id="cy">20<span>:</span>14</div>
    <a class="chrono-card" id="cc" href="#"><div class="meta-line" id="cc-e"></div><div class="h-s" id="cc-t"></div><p id="cc-p"></p></a></div>
  <div class="chrono-ticks" id="ticks">${STANDS.map(() => '<i></i>').join('')}</div>`;
  return { mode: 'chrono', after(api) {
    let last = -1; const ticks = $$('#ticks i');
    ScrollTrigger.create({ trigger: '.chrono-space', start: 'top bottom', end: 'bottom bottom', scrub: true, onUpdate: s => {
      api.set?.({ p: s.progress }); $('#cp').style.width = s.progress * 100 + '%';
      $('#hud').style.opacity = s.progress > .01 ? 1 : 0;
      const i = Math.min(n - 1, Math.round(s.progress * (n - 1) + .3)); if (i === last) return; last = i; const st = STANDS[i];
      ticks.forEach((tk, j) => tk.classList.toggle('on', j === i));
      $('#cy').innerHTML = st.y === 2014 ? '20<span>:</span>14' : '20<span>:</span>22';
      $('#cc').href = matUrl(st); $('#cc-e').textContent = `№${st.n} · ${fmtDate(st.date)}`; $('#cc-t').textContent = T(st); $('#cc-p').textContent = st.text.slice(0, 180) + '…';
      gsap.fromTo('#cc', { opacity: 0, x: 20 }, { opacity: 1, x: 0, duration: .5, ease: 'power3.out' });
    } });
  } };
};

function catalog(preset, title, lead, eye) {
  app.innerHTML = `${pageHero(eye, title, lead, true)}
  <section style="padding:0 var(--pad) 120px"><div class="wrap">
    <div class="filters">
      <label class="search"><span class="mono">⌕</span><input id="q" placeholder="${t('search')}" autocomplete="off"></label>
      <div id="types" style="display:flex;gap:8px;flex-wrap:wrap">${['', ...Object.keys(TYPES)].map(k => `<button class="chip ${k === (preset || '') ? 'on' : ''}" data-t="${k}">${k ? TYPES[k][lang] : t('all')}</button>`).join('')}</div>
      <select class="sel" id="reg"><option value="">${lang === 'ru' ? 'Все территории' : 'All territories'}</option>${Object.entries(REGIONS).map(([k, v]) => `<option value="${k}">${v[lang]}</option>`).join('')}</select>
      <select class="sel" id="yr"><option value="">${lang === 'ru' ? 'Все годы' : 'All years'}</option>${[...new Set(STANDS.map(s => s.date.slice(0, 4)))].sort().map(y => `<option>${y}</option>`).join('')}</select>
    </div>
    <div class="mono" id="cnt" style="color:var(--ash);margin-top:8px"></div>
    <div class="grid" id="grid"></div>
  </div></section>${footer()}`;
  let type = preset || '';
  const draw = () => {
    const q = $('#q').value.trim().toLowerCase(), r = $('#reg').value, y = $('#yr').value;
    const list = STANDS.filter(s => (!type || s.type === type) && (!r || s.region === r) && (!y || s.date.startsWith(y)) && (!q || (s.t + s.tEn + s.text).toLowerCase().includes(q)));
    $('#grid').innerHTML = list.map(card).join('') || `<div class="empty">${t('nothing')}</div>`;
    $('#cnt').textContent = `${list.length} / ${STANDS.length}`;
    gsap.fromTo('#grid .card', { opacity: 0, y: 40 }, { opacity: 1, y: 0, stagger: .04, duration: .9, ease: 'expo.out' });
    tilt($('#grid')); ScrollTrigger.refresh();
  };
  $('#q').oninput = draw; $('#reg').onchange = draw; $('#yr').onchange = draw;
  $$('#types .chip').forEach(b => b.onclick = () => { type = b.dataset.t; $$('#types .chip').forEach(x => x.classList.toggle('on', x === b)); draw(); });
  const q0 = new URLSearchParams(location.search).get('q'); if (q0) $('#q').value = q0;
  draw();
}
pages.sources = () => { catalog('source', t('sources'), lang === 'ru' ? 'Декларации, акты, бюллетени, заявления и документы эпохи — с датой, местом и связями.' : 'Declarations, acts, ballots and statements — with date, place and links.', '02 · Archive'); return { mode: 'page', seed: 1 }; };
pages.analytics = () => { catalog('analysis', t('analytics'), lang === 'ru' ? 'Контекстные и аналитические материалы: причины, последствия, разбор фальсификаций.' : 'Context and analysis: causes, consequences, debunking falsifications.', '06 · Context'); return { mode: 'page', seed: 4 }; };
pages.search = () => { catalog('', t('searchRes'), lang === 'ru' ? 'Поиск по всем материалам архива. Уточните запрос фильтрами по типу, территории и году.' : 'Search across all archive materials. Narrow it down by type, territory and year.', 'Search'); return { mode: 'page', seed: 2 }; };

pages.notfound = () => {
  app.innerHTML = `${pageHero('404', pm('notfound')[0], pm('notfound')[1], true)}<section style="padding:0 var(--pad) 120px"><a class="cta fill" href="${U('/')}">${t('home')} →</a></section>${footer()}`;
  return { mode: 'page', seed: 9 };
};

pages.privacy = () => {
  const ru = lang === 'ru';
  // реквизиты оператора берутся из «Настроек сайта» в CMS
  const S = SETTINGS || {}, fill = (v, ph) => v ? esc(v) : ph;
  const pDate = S.policyDate ? new Date(S.policyDate).toLocaleDateString(ru ? 'ru-RU' : 'en-GB') : '22.10.2026';
  app.innerHTML = `${pageHero(ru ? 'Документы' : 'Documents', t('privacy'), ru ? `Редакция от ${pDate}.` : `Version of ${pDate}.`, true)}
  <section style="padding:0 var(--pad) 120px"><div class="wrap doc rv">
    <h2 class="h-s">1. ${ru ? 'Оператор' : 'Operator'}</h2>
    <p>${ru ? `Оператором персональных данных является ${fill(S.operatorName, 'Региональное отделение «Движения первых» ДНР')} (далее — Оператор). Адрес: ${fill(S.operatorAddress, '[заполняет Заказчик]')}. E-mail для обращений: ${fill(S.operatorEmail, '[заполняет Заказчик]')}.` : `The personal data operator is the Regional Branch of the “Movement of the First” in the Donetsk People’s Republic (the Operator). E-mail: ${fill(S.operatorEmail, '[to be filled in]')}.`}</p>
    <h2 class="h-s">2. ${ru ? 'Какие данные мы обрабатываем' : 'Data we process'}</h2>
    <p>${ru ? 'При отправке материала через форму «Прислать материал»: имя или ФИО автора, контактные данные (телефон и/или e-mail), описание материала, дата и место события, загруженные файлы и содержащиеся в них сведения. Технические данные: IP-адрес, сведения о браузере, дата и время обращения.' : 'When you submit material: author name, contact details, description, date and place of the event, uploaded files. Technical data: IP address, browser details, date and time of the request.'}</p>
    <h2 class="h-s">3. ${ru ? 'Цели обработки' : 'Purposes'}</h2>
    <p>${ru ? 'Рассмотрение и модерация присланных материалов; связь с автором для уточнения сведений; публикация материала в архиве с указанием авторства по согласию автора; обеспечение безопасности и защиты формы от автоматизированного спама.' : 'Review and moderation of submissions; contacting the author; publication with attribution subject to consent; security and spam protection.'}</p>
    <h2 class="h-s">4. ${ru ? 'Правовое основание' : 'Legal basis'}</h2>
    <p>${ru ? 'Согласие субъекта персональных данных (п. 1 ч. 1 ст. 6 Федерального закона от 27.07.2006 № 152-ФЗ «О персональных данных»), выраженное путём проставления отметки в форме перед отправкой.' : 'Consent of the data subject under Federal Law No. 152-FZ, given by ticking the checkbox before submission.'}</p>
    <h2 class="h-s">5. ${ru ? 'Хранение и защита' : 'Storage and protection'}</h2>
    <p>${ru ? `Данные передаются по защищённому протоколу HTTPS и хранятся на серверах, расположенных на территории Российской Федерации. Доступ к поступившим материалам имеют только уполномоченные администраторы и редакторы. Срок хранения — до достижения целей обработки или отзыва согласия, но не более ${fill(S.retention, '[срок утверждает Заказчик]')}.` : 'Data is transferred over HTTPS and stored on servers in the Russian Federation. Only authorised administrators and editors have access.'}</p>
    <h2 class="h-s">6. ${ru ? 'Права пользователя' : 'Your rights'}</h2>
    <p>${ru ? `Пользователь вправе получить сведения об обработке своих данных, потребовать их уточнения, блокирования или уничтожения, а также отозвать согласие, направив запрос Оператору по адресу: ${fill(S.operatorEmail, '[e-mail Оператора]')}. Отклонённые модератором материалы и связанные с ними данные удаляются.` : 'You may request access, correction, blocking or deletion of your data and withdraw consent by contacting the Operator. Rejected submissions are deleted.'}</p>
    <h2 class="h-s">7. ${ru ? 'Изменения политики' : 'Changes'}</h2>
    <p>${ru ? 'Оператор вправе вносить изменения в настоящую Политику. Актуальная редакция всегда доступна на этой странице.' : 'The Operator may amend this Policy. The current version is always available on this page.'}</p>
  </div></section>${footer()}`;
  return { mode: 'page', seed: 8 };
};

pages.testimonies = () => {
  app.innerHTML = `${pageHero('03 · Voices', t('witness'), lang === 'ru' ? 'Воспоминания участников и очевидцев. Каждое свидетельство проходит модерацию и привязано к месту и дате.' : 'Memories of participants and eyewitnesses, moderated and linked to place and date.')}
  <section style="padding:0 var(--pad) 80px"><div class="wrap">
    ${TESTIMONIES.map((q, i) => `<a class="quote rv" href="${U('/material/' + q.slug)}"><div class="who">${String(i + 1).padStart(2, '0')}<br>${esc(q.who)}${q.where ? '<br>' + esc(q.where) : ''}</div><div class="q">${esc((lang === 'en' && q.qEn) || q.q)}</div></a>`).join('') || `<p class="lead">${lang === 'ru' ? 'Свидетельства появятся после модерации присланных материалов.' : 'Testimonies will appear after moderation.'}</p>`}
    <h2 class="h-m rv" style="margin:80px 0 24px">${lang === 'ru' ? 'Материалы раздела' : 'Section materials'}</h2>
    <div class="grid">${STANDS.filter(s => s.type === 'witness').map(card).join('')}</div>
    <div style="margin-top:80px"><a class="cta fill" href="${U('/submit')}">${t('submit')} →</a></div>
  </div></section>${footer()}`;
  tilt(); return { mode: 'page', seed: 3 };
};

pages.media = () => {
  app.innerHTML = `${pageHero('05 · Media', t('media'), lang === 'ru' ? 'Плакаты выставки, архивные фотографии, видео и аудио. Нажмите, чтобы открыть в полном размере.' : 'Exhibition posters, archive photos, video and audio.')}
  <section style="padding:0 var(--pad) 120px"><div class="wrap masonry">${STANDS.map(s => `<a href="${s.img}" data-lb class="rv"><img src="${s.img}" alt="${T(s)}" loading="lazy"><div class="cap">${T(s)}</div></a>`).join('')}</div></section>${footer()}`;
  $$('[data-lb]').forEach(a => a.onclick = e => { e.preventDefault(); const m = $('#modal'); m.innerHTML = `<button class="x" aria-label="close">×</button><img src="${a.href}" alt="">`; m.hidden = false; gsap.fromTo('#modal img', { scale: .9, opacity: 0 }, { scale: 1, opacity: 1, duration: .6, ease: 'expo.out' }); m.onclick = () => m.hidden = true; });
  return { mode: 'page', seed: 5 };
};

pages.about = () => {
  const ru = lang === 'ru';
  // тексты — из презентации проекта «20:14» заказчика
  app.innerHTML = `${pageHero('', t('about'), ru ? 'Главная идея проекта — собрать историю Республики в одном пространстве и сделать её близкой каждому.' : 'The main idea of the project is to gather the history of the Republic in one place and make it close to everyone.')}
  <section class="sec" style="padding-top:0"><div class="wrap">
    <figure class="about-photo rv"><img src="/assets/brand/stands-boulevard.jpg" alt="${ru ? 'Стенды выставки «20:14» на бульваре Пушкина в Донецке' : '“20:14” stands on Pushkin Boulevard, Donetsk'}" loading="lazy"></figure>
    <h2 class="h-m rv" style="margin-bottom:18px">${ru ? 'С 2024 года проект <span style="color:var(--red)">«20:14»</span>' : 'Since 2024 the <span style="color:var(--red)">“20:14”</span> project'}</h2>
    <p class="lead rv" style="margin-bottom:56px">${ru ? 'сохраняет память о событиях 2014 года на Донбассе и людях, которые стали их участниками. Выставочный проект создан Региональным отделением «Движения первых» Донецкой Народной Республики.' : 'preserves the memory of the 2014 events in Donbass and the people who took part in them. Created by the DPR branch of the “Movement of the First”.'}</p>
    <h2 class="h-m rv" style="margin-bottom:18px">${ru ? 'Сегодня «20:14» — <span style="color:var(--red)">не только выставка</span>' : 'Today “20:14” is <span style="color:var(--red)">more than an exhibition</span>'}</h2>
    <p class="lead rv">${ru ? 'Проект масштабируется и выходит за рамки регионального — планируется появление экспозиций в Москве, Абхазии и даже в Аргентине.' : 'The project is growing beyond the region — exhibitions are planned in Moscow, Abkhazia and even Argentina.'}</p>
    <p class="rv" style="margin:22px 0 0"><span class="mark" style="font-weight:700;font-size:18px">${ru ? 'Выставки — лекции — экскурсии — интерактивные форматы' : 'Exhibitions — lectures — tours — interactive formats'}</span></p>
  </div></section>
  <section class="sec" style="padding-top:0"><div class="wrap" style="display:flex;gap:16px;flex-wrap:wrap"><a class="cta fill" href="${U('/submit')}">${t('submit')} →</a><a class="cta" href="${U('/geography')}">${t('toMap')} →</a></div></section>${footer()}`;
  return { mode: 'page', seed: 6 };
};

pages.submit = () => {
  app.innerHTML = `${pageHero('Upload', t('submit'), lang === 'ru' ? 'Фото, видео, документы и воспоминания. После отправки материал попадёт к редактору на модерацию.' : 'Photos, video, documents and memories. Submissions go to an editor for moderation.', true)}
  <section style="padding:0 var(--pad) 120px"><form class="form" id="form" novalidate>
    <div class="fld"><label>${lang === 'ru' ? 'Имя / ФИО автора' : 'Author name'} *</label><input name="name" required></div>
    <div class="fld"><label>${lang === 'ru' ? 'Контакты (телефон или e-mail)' : 'Contacts'} *</label><input name="contact" required></div>
    <div class="fld"><label>${lang === 'ru' ? 'Дата события' : 'Event date'}</label><input name="date" type="date"></div>
    <div class="fld"><label>${lang === 'ru' ? 'Место события' : 'Event place'}</label><input name="place" list="places"><datalist id="places">${[...new Set(EVENTS.map(e => e.place))].map(p => `<option>${p}</option>`).join('')}</datalist></div>
    <div class="fld full"><label>${lang === 'ru' ? 'Описание материала' : 'Description'} *</label><textarea name="desc" rows="4" required></textarea></div>
    <div class="fld full"><label>${lang === 'ru' ? 'Файлы' : 'Files'}</label><div class="drop" id="drop">${lang === 'ru' ? 'Перетащите файлы сюда или нажмите' : 'Drop files here or click'}<small>${lang === 'ru' ? 'Фото, видео до 200 МБ, PDF и архивы до 50 МБ' : 'Photos, video ≤ 200 MB, PDF/archives ≤ 50 MB'}</small><input type="file" id="file" multiple hidden></div><div class="files" id="files"></div></div>
    <div class="fld full"><label style="display:flex;gap:10px;align-items:center;text-transform:none;letter-spacing:0;font-family:var(--f-body);font-size:14px"><input type="checkbox" name="consent" required style="width:auto"> <span>${lang === 'ru' ? `Согласен(на) на обработку персональных данных в соответствии с <a class="ul" href="${U('/privacy')}" target="_blank" rel="noopener">Политикой обработки персональных данных</a>` : `I consent to the processing of my personal data under the <a class="ul" href="${U('/privacy')}" target="_blank" rel="noopener">Personal data policy</a>`} *</span></label></div>
    <input type="text" name="website" tabindex="-1" autocomplete="off" class="hp" aria-hidden="true">
    <div class="full"><button class="cta fill" type="submit">${lang === 'ru' ? 'Отправить на модерацию' : 'Send for moderation'} →</button><div id="ok"></div></div>
  </form></section>${footer()}`;
  const drop = $('#drop'), inp = $('#file'); let files = [];
  const show = () => $('#files').innerHTML = files.map(f => {
    const big = (/^video/.test(f.type) && f.size > 200e6) || (/pdf|zip|rar|7z/.test(f.name) && f.size > 50e6);
    return `<div style="color:${big ? 'var(--red2)' : ''}">${f.name} · ${(f.size / 1e6).toFixed(1)} MB${big ? (lang === 'ru' ? ' — превышен лимит' : ' — too large') : ''}</div>`;
  }).join('');
  drop.onclick = () => inp.click(); inp.onchange = () => { files = [...files, ...inp.files]; show(); };
  drop.ondragover = e => { e.preventDefault(); drop.classList.add('over'); }; drop.ondragleave = () => drop.classList.remove('over');
  drop.ondrop = e => { e.preventDefault(); drop.classList.remove('over'); files = [...files, ...e.dataTransfer.files]; show(); };
  const startedAt = Date.now();
  $('#form').onsubmit = e => {
    e.preventDefault(); const f = e.target; if (!f.checkValidity()) { f.reportValidity(); return; }
    const fd = new FormData(f);
    files.forEach(file => fd.append('files', file));
    fd.set('ts', startedAt); fd.set('locale', lang);
    const btn = $('button[type=submit]', f); btn.disabled = true;
    const msg = (html, ok) => $('#ok').innerHTML = `<div class="ok${ok ? '' : ' err'}" role="status">${html}</div>`;
    // XHR вместо fetch — чтобы показывать прогресс загрузки больших видео
    const xhr = new XMLHttpRequest();
    xhr.open('POST', '/form/submit');
    xhr.upload.onprogress = ev => { if (ev.lengthComputable && files.length) msg(`${lang === 'ru' ? 'Загрузка' : 'Uploading'}… ${Math.round(ev.loaded / ev.total * 100)}%`, true); };
    xhr.onload = () => {
      btn.disabled = false;
      let r = {}; try { r = JSON.parse(xhr.responseText); } catch {}
      if (xhr.status === 200 && r.ok) {
        f.reset(); files = []; show();
        msg(lang === 'ru' ? 'Спасибо! Материал отправлен на модерацию. Редакция свяжется с вами, если понадобятся уточнения.' : 'Thank you! Your material has been sent for moderation.', true);
      } else msg(esc(r.error || (lang === 'ru' ? 'Не удалось отправить. Попробуйте позже.' : 'Could not send. Please try again later.')));
    };
    xhr.onerror = () => { btn.disabled = false; msg(lang === 'ru' ? 'Нет связи с сервером. Попробуйте позже.' : 'Network error. Please try again later.'); };
    xhr.send(fd);
  };
  return { mode: 'page', seed: 7 };
};

pages.material = id => {
  const s = STANDS.find(x => x.slug === id || x.id === id || id?.startsWith(x.id + '-'));
  if (!s) return pages.notfound();
  const evs = EVENTS.filter(e => e.stand === s.id);
  const rel = STANDS.filter(x => x !== s && (x.type === s.type || x.region === s.region)).slice(0, 4);
  const sec = { source: 'sources', analysis: 'analytics', witness: 'testimonies', media: 'media' }[s.type] || 'chronology';
  const secK = NAV.find(([r]) => r === sec)[1];
  setMeta({ title: T(s), desc: s.text.length > 160 ? s.text.slice(0, 157) + '…' : s.text, image: s.img });
  app.innerHTML = `${crumbs([[t(secK), U('/' + sec)], [T(s)]])}<article class="mat"><div class="poster"><img src="${s.img.replace('assets/posters', 'assets/posters')}" alt="${T(s)}" id="pimg"></div>
    <div><h1 class="h-l" style="margin:0 0 24px" data-split>${T(s)}</h1>
      <dl><dt>${t('date')}</dt><dd>${fmtDate(s.date)}</dd><dt>${t('place')}</dt><dd>${REGIONS[s.region][lang]}${evs[0] ? ' · ' + [...new Set(evs.map(e => e.place))].join(', ') : ''}</dd><dt>${t('type')}</dt><dd>${TYPES[s.type][lang]}</dd><dt>${t('stand')}</dt><dd>${s.y === 2014 ? '20:14' : '20:22'} · №${s.n}</dd></dl>
      <div class="body rv" id="mbody"><p>${esc((lang === 'en' && s.textEn) || s.text)}</p></div>
      ${evs.length ? `<h2 class="h-s" style="margin:32px 0 14px">${t('onMap')}</h2><div style="display:flex;flex-wrap:wrap;gap:8px">${evs.map(e => `<a class="chip" href="${U('/geography')}?e=${e.id}">${e.place} · ${e.date.slice(0, 4)}</a>`).join('')}</div>` : ''}
      <div class="acts" style="margin-top:36px"><button class="cta" id="print">${t('print')}</button><button class="cta" id="share">${t('share')}</button></div>
    </div></article>
  <section style="padding:0 var(--pad) 120px"><div class="wrap"><h2 class="h-m" style="margin-bottom:24px">${t('related')}</h2><div class="related">${rel.map(card).join('')}</div></div></section>${footer()}`;
  // полный текст: при первой загрузке он уже пришёл с сервера, при переходах — догружаем
  const putHtml = h => { const html = h && ((lang === 'en' && h.en) || h.ru); if (html && $('#mbody')) $('#mbody').innerHTML = html; };
  if (CURRENT?.id === s.id) putHtml(CURRENT.html);
  else fetch(`/rv-api/material/${s.id}`).then(r => r.ok ? r.json() : null).then(putHtml).catch(() => {});
  $('#print').onclick = () => print();
  $('#share').onclick = () => navigator.share ? navigator.share({ title: T(s), url: location.href }) : navigator.clipboard?.writeText(location.href);
  const p = $('.mat .poster'), img = $('#pimg');
  p.onpointermove = e => { const r = p.getBoundingClientRect(); const x = (e.clientX - r.left) / r.width - .5, y = (e.clientY - r.top) / r.height - .5; img.style.transform = `perspective(1200px) rotateY(${x * 16}deg) rotateX(${-y * 16}deg) scale(1.02)`; };
  p.onpointerleave = () => img.style.transform = '';
  tilt(); return { mode: 'page', seed: s.idx };
};

pages.geography = () => {
  const yrs = EVENTS.map(e => +new Date(e.date)); const min = Math.min(...yrs), max = Math.max(...yrs);
  const bins = Array(48).fill(0); yrs.forEach(y => bins[Math.min(47, Math.floor((y - min) / (max - min) * 48))]++);
  const bmax = Math.max(...bins);
  app.innerHTML = `<div id="map" class="map-gl"></div><div class="map-shade"></div><div class="map-ui">
    <div class="map-head"><h1 class="h-l" data-split>${lang === 'ru' ? 'Карта<br>событий' : 'Map of<br>events'}</h1></div>
    <div class="map-filters" id="mf">${['', ...Object.keys(REGIONS).filter(k => k !== 'other')].map(k => `<button class="chip ${k ? '' : 'on'}" data-r="${k}">${k ? REGIONS[k][lang] : t('all')}</button>`).join('')}</div>
    <div class="map-time"><div class="row"><button class="play" id="play" aria-label="play">▶</button><span class="mono" id="rl"></span><span><span class="map-count" id="mc">0</span> <span class="mono">${t('events')}</span></span><span class="mono" id="rr"></span></div>
      <div class="range"><div class="hist">${bins.map(b => `<i style="height:${b / bmax * 100}%"></i>`).join('')}</div><div class="rail"></div><div class="fill" id="rf"></div>
        <input type="range" id="r0" min="0" max="1000" value="0" aria-label="from"><input type="range" id="r1" min="0" max="1000" value="1000" aria-label="to"></div></div>
    <aside class="map-card" id="mcard"></aside>
  </div>`;
  document.documentElement.style.overflow = 'hidden';
  let reg = '';
  const apply = () => {
    let a = +$('#r0').value, b = +$('#r1').value; if (a > b) [a, b] = [b, a];
    const from = min + (max - min) * a / 1000, to = min + (max - min) * b / 1000;
    $('#rl').textContent = fmtDate(from); $('#rr').textContent = fmtDate(to);
    $('#rf').style.left = a / 10 + '%'; $('#rf').style.width = (b - a) / 10 + '%';
    const fn = e => { const d = +new Date(e.date); return d >= from - 864e5 && d <= to + 864e5 && (!reg || e.region === reg); };
    $('#mc').textContent = EVENTS.filter(fn).length; mapApi?.filter(fn);
  };
  $('#r0').oninput = $('#r1').oninput = () => { stopPlay(); apply(); };
  $$('#mf .chip').forEach(b => b.onclick = () => { reg = b.dataset.r; $$('#mf .chip').forEach(x => x.classList.toggle('on', x === b)); apply(); mapApi?.region(reg); });
  // «проиграть» историю: окно в полгода едет по шкале
  let playT = null;
  const stopPlay = () => { clearInterval(playT); playT = null; $('#play').textContent = '▶'; };
  $('#play').onclick = () => {
    if (playT) return stopPlay();
    $('#play').textContent = '❚❚'; let a = 0; const w = 60;
    playT = setInterval(() => { $('#r0').value = a; $('#r1').value = a + w; apply(); a += 4; if (a + w > 1000) { stopPlay(); $('#r0').value = 0; $('#r1').value = 1000; apply(); } }, 60);
  };
  mapApi = createMap({ el: $('#map'), events: EVENTS, stands: STANDS, lang, onEvent: openEvent, onList: openList });
  return { mode: 'none', after() {
    apply();
    const e0 = new URLSearchParams(location.search).get('e'); if (e0) openEvent(EVENTS[+e0]);
    gsap.from('.map-time', { y: 80, opacity: 0, duration: 1.2, ease: 'expo.out', delay: .4 });
  } };
};

function openEvent(ev) {
  const c = $('#mcard'); if (!c) return;
  const s = STANDS.find(x => x.id === ev.stand);
  c.innerHTML = `<button class="x" aria-label="close">×</button>${s ? `<img src="${s.img}" alt="">` : ''}<div class="meta-line">${fmtDate(ev.date)}</div><div class="h-s">${ev.t}</div>
    <p>${ev.place} · ${REGIONS[ev.region][lang]} · ${ev.lat.toFixed(2)}°N ${ev.lon.toFixed(2)}°E</p>${s ? `<a class="cta" href="${matUrl(s)}">${t('open')}: ${T(s)} →</a>` : ''}`;
  c.classList.add('on'); mapApi?.focus(ev);
  $('.x', c).onclick = () => { c.classList.remove('on'); mapApi?.reset(); };
}
// несколько событий в одной точке — показываем список
function openList(list) {
  const c = $('#mcard'); if (!c) return;
  c.innerHTML = `<button class="x" aria-label="close">×</button><div class="meta-line">${list[0].place} · ${list.length} ${t('events')}</div>
    <ol class="ev-list">${list.sort((a, b) => a.date.localeCompare(b.date)).map(e => `<li><button data-e="${e.id}"><span class="mono">${fmtDate(e.date)}</span>${e.t}</button></li>`).join('')}</ol>`;
  c.classList.add('on');
  $$('[data-e]', c).forEach(b => b.onclick = () => openEvent(EVENTS[+b.dataset.e]));
  $('.x', c).onclick = () => c.classList.remove('on');
}

// =====================================================================
// ROUTER
// =====================================================================
let booted = false;
const wait = ms => new Promise(r => setTimeout(r, ms));
async function curtain(name) {
  const c = $('#curtain'), i = NAV.findIndex(([r]) => r === name);
  const label = name === 'material' ? t('material') : i >= 0 ? t(NAV[i][1]) : PAGE_META[name] ? pm(name)[0] : '20:14';
  $('#c-num').textContent = i >= 0 ? `0${i + 1}` : '20:14'; $('#c-title').textContent = label;
  c.style.transition = 'none'; c.className = ''; void c.offsetWidth; c.style.transition = '';
  c.classList.add('in'); await wait(650);
}
// Title / Description для разделов
const PAGE_META = {
  home: [['Цифровой архив «20:14»', 'Цифровой архив событий Русской весны в Донбассе: хронология 2014–2022, первоисточники, свидетельства участников, интерактивная карта событий и медиатека проекта «20:14».'],
    ['Digital archive “20:14”', 'Digital archive of the Russian Spring in Donbass: 2014–2022 chronology, primary sources, testimonies, an interactive map of events and the “20:14” media library.']],
  chronology: [['Хронология событий 2013–2023', 'Хронология Русской весны: от Евромайдана и Крымской весны до референдумов и воссоединения. 32 стенда выставки «20:14» и «20:22».'],
    ['Chronology of events 2013–2023', 'Chronology of the Russian Spring: from Euromaidan and the Crimean Spring to the referendums and reunification. 32 stands of the “20:14” and “20:22” exhibition.']],
  sources: [['Первоисточники', 'Декларации, акты, бюллетени, заявления и документы 2014–2022 годов с датой, местом и связанными материалами.'],
    ['Primary sources', 'Declarations, acts, ballots, statements and documents of 2014–2022 with date, place and related materials.']],
  testimonies: [['Свидетельства участников', 'Воспоминания участников и очевидцев событий Русской весны в Донбассе, привязанные к месту и дате.'],
    ['Testimonies', 'Memories of participants and eyewitnesses of the Russian Spring in Donbass, linked to place and date.']],
  geography: [['Карта событий', 'Интерактивная карта событий Русской весны с временной шкалой: ДНР, ЛНР, Крым, Харьковская, Одесская, Запорожская и Херсонская области.'],
    ['Map of events', 'Interactive map of the Russian Spring events with a timeline: DPR, LPR, Crimea, Kharkov, Odessa, Zaporozhye and Kherson regions.']],
  media: [['Медиатека', 'Плакаты выставки «20:14», архивные фотографии, видео и аудио о событиях Русской весны.'],
    ['Media library', 'Posters of the “20:14” exhibition, archive photos, video and audio on the Russian Spring.']],
  analytics: [['Аналитические и контекстные материалы', 'Контекст и разбор событий Русской весны: причины, последствия, документы и разбор фальсификаций.'],
    ['Analysis and context', 'Context and analysis of the Russian Spring: causes, consequences, documents and debunking of falsifications.']],
  about: [['О проекте', 'О проекте «Русская весна Донбасса» и выставке «20:14» Регионального отделения «Движения первых» ДНР. Как прислать материалы в архив.'],
    ['About the project', 'About the “Russian Spring of Donbass” project and the “20:14” exhibition. How to contribute materials to the archive.']],
  submit: [['Прислать материал', 'Отправьте фото, видео, документы или воспоминания о событиях Русской весны. Материалы публикуются после модерации.'],
    ['Submit material', 'Send photos, video, documents or memories of the Russian Spring. Materials are published after moderation.']],
  privacy: [['Политика обработки персональных данных', 'Политика обработки персональных данных пользователей сайта «Русская весна Донбасса» в соответствии с 152-ФЗ.'],
    ['Personal data policy', 'Personal data processing policy of the “Russian Spring of Donbass” website.']],
  notfound: [['Страница не найдена', 'Такой страницы нет в архиве.'], ['Page not found', 'This page does not exist.']],
  search: [['Поиск по архиву', 'Поиск материалов, событий и документов по цифровому архиву «Русская весна Донбасса».'],
    ['Search the archive', 'Search materials, events and documents in the “Russian Spring of Donbass” archive.']],
};
const pm = k => PAGE_META[k][lang === 'ru' ? 0 : 1];

async function route() {
  // старые ссылки вида /#/sources превращаем в /sources
  if (location.hash.startsWith('#/')) { const [p, q] = location.hash.slice(1).split('?'); history.replaceState({}, '', p + (q ? '?' + q : '')); }
  const segs = location.pathname.split('/').filter(Boolean);
  lang = segs[0] === 'en' ? 'en' : 'ru'; if (segs[0] === 'en') segs.shift();
  const [name = 'home', arg] = segs;
  renderChrome(); closeSearch();
  if (booted) await curtain(name);
  document.body.classList.remove('menu');
  if (mapApi) { mapApi.destroy(); mapApi = null; }
  ScrollTrigger.getAll().forEach(s => s.kill());
  document.documentElement.style.overflow = '';
  $('#modal').hidden = true;
  $$('#nav a').forEach(a => a.classList.toggle('on', a.dataset.r === name));
  gsap.set(app, { opacity: 0 });
  const key = pages[name] ? name : 'notfound';
  const res = pages[key](arg) || {};
  // мета и крошки: страницы материала задают их сами
  if (key !== 'material') {
    const [title, desc] = pm(PAGE_META[key] ? key : 'home'); setMeta({ title, desc });
    if (key !== 'home') {
      const navK = NAV.find(([r]) => r === key)?.[1];
      app.insertAdjacentHTML('afterbegin', crumbs([[navK ? t(navK) : pm(key)[0]]]));
    }
  }
  lenis.scrollTo(0, { immediate: true });
  app.focus({ preventScroll: true });
  animateIn();
  gsap.to(app, { opacity: 1, duration: .6, delay: .15 });
  const modeP = setMode(res.mode || 'page', { stands: STANDS, events: EVENTS, regions: REGIONS, lang, seed: res.seed || 0 });
  if (booted) { await wait(250); $('#curtain').classList.replace('in', 'out'); }
  booted = true;
  const api = await modeP;
  if (api && res.after) res.after(api);
  ScrollTrigger.refresh();
}

// ---------- boot with loader ----------
renderChrome();
(async () => {
  const imgs = STANDS.slice(0, 12).map(s => new Promise(r => { const i = new Image(); i.onload = i.onerror = r; i.src = s.img; }));
  let done = 0; imgs.forEach(p => p.then(() => { done++; const k = done / imgs.length; $('#ld-bar').style.width = k * 100 + '%'; $('#ld-h').textContent = String(Math.round(k * 20)).padStart(2, '0'); $('#ld-m').textContent = String(Math.round(k * 14)).padStart(2, '0'); }));
  await Promise.all([...imgs, document.fonts.ready]);
  $('#ld-h').textContent = '20'; $('#ld-m').textContent = '14';
  await route();
  const ld = $('#loader'); ld.style.transition = 'clip-path 1.1s cubic-bezier(.87,0,.13,1) .3s'; ld.style.clipPath = 'inset(0 0 0 0)';
  requestAnimationFrame(() => ld.style.clipPath = 'inset(0 0 100% 0)'); setTimeout(() => ld.remove(), 1600);
})();
