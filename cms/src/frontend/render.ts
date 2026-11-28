import { getMaterialHtml, getSiteData, type SiteData, type SiteStand } from './data'

// Серверная отдача страниц: полноценный HTML с мета-тегами и текстом (для поисковиков и без JS),
// поверх которого /js/app.js строит интерактивную 3D-версию.

type Lang = 'ru' | 'en'
const SITE = { ru: 'Русская весна Донбасса', en: 'Russian Spring of Donbass' }
const SITE_URL = (process.env.SITE_URL || '').replace(/\/$/, '')

const NAV: [string, string, string][] = [
  ['chronology', 'Хронология', 'Chronology'], ['sources', 'Первоисточники', 'Sources'], ['testimonies', 'Свидетельства', 'Testimonies'],
  ['geography', 'География', 'Geography'], ['media', 'Медиатека', 'Media'], ['analytics', 'Аналитика', 'Analysis'], ['about', 'О проекте', 'About'],
]

const META: Record<string, [string, string, string, string]> = {
  home: ['Цифровой архив «20:14»', 'Цифровой архив событий Русской весны в Донбассе: хронология 2014–2022, первоисточники, свидетельства участников, интерактивная карта событий и медиатека проекта «20:14».', 'Digital archive “20:14”', 'Digital archive of the Russian Spring in Donbass: 2014–2022 chronology, primary sources, testimonies, an interactive map of events and the “20:14” media library.'],
  chronology: ['Хронология событий 2013–2023', 'Хронология Русской весны: от Евромайдана и Крымской весны до референдумов и воссоединения. Стенды выставки «20:14» и «20:22».', 'Chronology of events 2013–2023', 'Chronology of the Russian Spring: from Euromaidan and the Crimean Spring to the referendums and reunification.'],
  sources: ['Первоисточники', 'Декларации, акты, бюллетени, заявления и документы 2014–2022 годов с датой, местом и связанными материалами.', 'Primary sources', 'Declarations, acts, ballots, statements and documents of 2014–2022 with date, place and related materials.'],
  testimonies: ['Свидетельства участников', 'Воспоминания участников и очевидцев событий Русской весны в Донбассе, привязанные к месту и дате.', 'Testimonies', 'Memories of participants and eyewitnesses of the Russian Spring in Donbass, linked to place and date.'],
  geography: ['Карта событий', 'Интерактивная карта событий Русской весны с временной шкалой: ДНР, ЛНР, Крым, Харьковская, Одесская, Запорожская и Херсонская области.', 'Map of events', 'Interactive map of the Russian Spring events with a timeline.'],
  media: ['Медиатека', 'Плакаты выставки «20:14», архивные фотографии, видео и аудио о событиях Русской весны.', 'Media library', 'Posters of the “20:14” exhibition, archive photos, video and audio on the Russian Spring.'],
  analytics: ['Аналитические и контекстные материалы', 'Контекст и разбор событий Русской весны: причины, последствия, документы и разбор фальсификаций.', 'Analysis and context', 'Context and analysis of the Russian Spring: causes, consequences, documents and debunking of falsifications.'],
  about: ['О проекте', 'О проекте «Русская весна Донбасса» и выставке «20:14» Регионального отделения «Движения первых» ДНР. Как прислать материалы в архив.', 'About the project', 'About the “Russian Spring of Donbass” project and the “20:14” exhibition.'],
  submit: ['Прислать материал', 'Отправьте фото, видео, документы или воспоминания о событиях Русской весны. Материалы публикуются после модерации.', 'Submit material', 'Send photos, video, documents or memories of the Russian Spring. Materials are published after moderation.'],
  privacy: ['Политика обработки персональных данных', 'Политика обработки персональных данных пользователей сайта «Русская весна Донбасса» в соответствии с 152-ФЗ.', 'Personal data policy', 'Personal data processing policy of the “Russian Spring of Donbass” website.'],
  search: ['Поиск по архиву', 'Поиск материалов, событий и документов по цифровому архиву «Русская весна Донбасса».', 'Search the archive', 'Search materials, events and documents in the archive.'],
  notfound: ['Страница не найдена', 'Такой страницы нет в архиве.', 'Page not found', 'This page does not exist.'],
}
const SECTION_OF: Record<string, string> = { source: 'sources', analysis: 'analytics', witness: 'testimonies', media: 'media' }
const TYPE_FILTER: Record<string, string> = { sources: 'source', analytics: 'analysis', testimonies: 'witness' }

const esc = (s: string) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)
const U = (p: string, l: Lang) => (l === 'en' ? (p === '/' ? '/en' : '/en' + p) : p)
const T = (s: SiteStand, l: Lang) => (l === 'en' && s.tEn) || s.t
const fmt = (d: string, l: Lang) => new Date(d).toLocaleDateString(l === 'ru' ? 'ru-RU' : 'en-GB', { day: 'numeric', month: 'long', year: 'numeric' })

export async function renderPage(url: URL, origin: string): Promise<{ status: number; html: string }> {
  const segs = url.pathname.split('/').filter(Boolean).map(decodeURIComponent)
  const lang: Lang = segs[0] === 'en' ? 'en' : 'ru'
  if (lang === 'en') segs.shift()
  const [name = 'home', arg] = segs
  const data = await getSiteData()
  const base = SITE_URL || origin
  const rest = url.pathname.replace(/^\/en(?=\/|$)/, '') || '/'

  let key = META[name] ? name : name === 'material' ? 'material' : 'notfound'
  let status = 200
  let title = '', desc = '', image = '/assets/classic/flags-people.jpg', body = '', current: unknown = null
  const crumbs: [string, string?][] = []

  const mat = key === 'material' ? data.stands.find((s) => s.slug === arg) : undefined
  if (key === 'material' && !mat) key = 'notfound'
  if (key === 'notfound') status = 404

  if (mat) {
    const html = await getMaterialHtml(mat.id)
    current = { id: mat.id, html }
    title = T(mat, lang)
    const text = (lang === 'en' && mat.textEn) || mat.text
    desc = text.length > 160 ? text.slice(0, 157) + '…' : text
    image = mat.img
    const sec = SECTION_OF[mat.type] || 'chronology'
    const navItem = NAV.find(([r]) => r === sec)!
    crumbs.push([lang === 'ru' ? navItem[1] : navItem[2], U('/' + sec, lang)], [title])
    const evs = data.events.filter((e) => e.stand === mat.id)
    body = `<article><img src="${esc(mat.img)}" alt="${esc(title)}" width="900"><h1>${esc(title)}</h1>
      <dl><dt>${lang === 'ru' ? 'Дата' : 'Date'}</dt><dd><time datetime="${mat.date}">${fmt(mat.date, lang)}</time></dd>${mat.place ? `<dt>${lang === 'ru' ? 'Место' : 'Place'}</dt><dd>${esc(mat.place)}</dd>` : ''}</dl>
      <p>${esc(text)}</p>${(lang === 'en' && html?.en) || html?.ru || ''}
      ${evs.length ? `<h2>${lang === 'ru' ? 'На карте' : 'On the map'}</h2><ul>${evs.map((e) => `<li><a href="${U('/geography', lang)}?e=${e.id}">${esc(e.place)}, ${fmt(e.date, lang)}: ${esc(e.t)}</a></li>`).join('')}</ul>` : ''}</article>`
  } else {
    const m = META[key]
    ;[title, desc] = lang === 'ru' ? [m[0], m[1]] : [m[2], m[3]]
    const navItem = NAV.find(([r]) => r === key)
    if (key !== 'home') crumbs.push([navItem ? (lang === 'ru' ? navItem[1] : navItem[2]) : title])
    body = `<h1>${esc(key === 'home' ? SITE[lang] : title)}</h1><p>${esc(desc)}</p>` + sectionBody(key, data, lang)
  }

  const fullTitle = `${title} — ${SITE[lang]}`
  const canonical = base + url.pathname + (key === 'search' ? url.search : '')
  const crumbList = crumbs.length ? [[lang === 'ru' ? 'Главная' : 'Home', U('/', lang)] as [string, string?], ...crumbs] : []
  const ld = [
    { '@context': 'https://schema.org', '@type': 'WebSite', name: SITE[lang], url: base + U('/', lang), potentialAction: { '@type': 'SearchAction', target: `${base}${U('/search', lang)}?q={q}`, 'query-input': 'required name=q' } },
    ...(crumbList.length ? [{ '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: crumbList.map(([n, u], i) => ({ '@type': 'ListItem', position: i + 1, name: n, ...(u ? { item: base + u } : {}) })) }] : []),
  ]

  const navHtml = NAV.map(([r, ruL, enL]) => `<a href="${U('/' + r, lang)}" data-r="${r}"${r === name ? ' class="on"' : ''}>${lang === 'ru' ? ruL : enL}</a>`).join('')
  const crumbsHtml = crumbList.length
    ? `<nav class="crumbs" aria-label="${lang === 'ru' ? 'Хлебные крошки' : 'Breadcrumbs'}"><ol>${crumbList.map(([n, u], i) => `<li>${u && i < crumbList.length - 1 ? `<a href="${u}">${esc(n)}</a>` : `<span aria-current="page">${esc(n)}</span>`}</li>`).join('')}</ol></nav>`
    : ''
  const state = JSON.stringify({ ...data, current }).replace(/</g, '\\u003c')
  const abs = (p: string) => (p.startsWith('http') ? p : base + p)

  const html = `<!doctype html>
<html lang="${lang}">
<head>
<meta charset="utf-8">
<base href="/">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>${esc(fullTitle)}</title>
<meta name="description" content="${esc(desc)}">
${status === 404 ? '<meta name="robots" content="noindex">' : ''}${key === 'search' ? '<meta name="robots" content="noindex,follow">' : ''}
<link rel="canonical" href="${esc(canonical)}">
<link rel="alternate" hreflang="ru" href="${base}${U(rest, 'ru')}">
<link rel="alternate" hreflang="en" href="${base}${U(rest, 'en')}">
<link rel="alternate" hreflang="x-default" href="${base}${U(rest, 'ru')}">
<meta property="og:type" content="${mat ? 'article' : 'website'}">
<meta property="og:site_name" content="${SITE[lang]}">
<meta property="og:title" content="${esc(fullTitle)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${esc(base + url.pathname)}">
<meta property="og:image" content="${esc(abs(image))}">
<meta property="og:locale" content="${lang === 'ru' ? 'ru_RU' : 'en_US'}">
<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#121110">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, '\\u003c')}</script>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Unbounded:wght@300;500;800;900&family=Big+Shoulders+Display:wght@300;700;900&family=Montserrat:wght@400;500;600;700&family=JetBrains+Mono:wght@400;600&display=swap" rel="stylesheet">
<link rel="stylesheet" href="https://unpkg.com/maplibre-gl@4.7.1/dist/maplibre-gl.css">
<link rel="stylesheet" href="/css/style.css">
<script type="importmap">{ "imports": { "three": "https://cdn.jsdelivr.net/npm/three@0.169.0/build/three.module.js", "three/addons/": "https://cdn.jsdelivr.net/npm/three@0.169.0/examples/jsm/" } }</script>
<script src="https://cdnjs.cloudflare.com/ajax/libs/gsap/3.12.5/gsap.min.js" defer></script>
<script src="https://cdnjs.cloudflare.com/ajax/libs/gsap/3.12.5/ScrollTrigger.min.js" defer></script>
<script src="https://unpkg.com/lenis@1.1.13/dist/lenis.min.js" defer></script>
<script src="https://unpkg.com/maplibre-gl@4.7.1/dist/maplibre-gl.js" defer></script>
</head>
<body>
<div id="loader" aria-hidden="true"><div class="ld-count"><span id="ld-h">00</span><i>:</i><span id="ld-m">00</span></div><div class="ld-bar"><b id="ld-bar"></b></div></div>
<canvas id="gl" aria-hidden="true"></canvas>
<div class="grain" aria-hidden="true"></div>
<div class="vignette" aria-hidden="true"></div>
<div id="labels" aria-hidden="true"></div>
<div id="cursor" aria-hidden="true"><span></span></div>
<header class="hdr">
  <a href="${U('/', lang)}" class="logo" aria-label="${lang === 'ru' ? 'На главную' : 'Home'}"><img class="logo-img" src="/assets/brand/logo-2014.png" alt="20:14" width="640" height="394"><span class="logo-num">20<em>:</em>14</span><span class="logo-cap" data-i18n="brand">${lang === 'ru' ? 'Русская весна<br>Донбасса' : 'Russian Spring<br>of Donbass'}</span></a>
  <nav class="nav" id="nav" aria-label="${lang === 'ru' ? 'Основное меню' : 'Main menu'}">${navHtml}</nav>
  <div class="hdr-tools">
    <button class="sbtn" id="sbtn" aria-label="${lang === 'ru' ? 'Поиск по сайту' : 'Site search'}"><span aria-hidden="true">⌕</span><span class="sbtn-l">${lang === 'ru' ? 'Поиск' : 'Search'}</span></button>
    <a class="lang" id="lang" href="${U(rest, lang === 'ru' ? 'en' : 'ru')}" hreflang="${lang === 'ru' ? 'en' : 'ru'}">${lang === 'ru' ? 'RU / <b>EN</b>' : '<b>RU</b> / EN'}</a>
    <button class="burger" id="burger" aria-label="${lang === 'ru' ? 'Меню' : 'Menu'}"><i></i><i></i></button>
  </div>
</header>
<main id="app" tabindex="-1"><div class="ssr">${crumbsHtml}${body}</div></main>
<div id="search" class="search-ov" role="dialog" aria-modal="true" aria-label="${lang === 'ru' ? 'Поиск' : 'Search'}" hidden><div class="search-in"><form id="sform" role="search" action="${U('/search', lang)}"><span class="mono" aria-hidden="true">⌕</span><input id="sq" name="q" type="search" autocomplete="off" aria-label="${lang === 'ru' ? 'Поисковый запрос' : 'Search query'}"><button type="button" id="sclose" aria-label="${lang === 'ru' ? 'Закрыть поиск' : 'Close search'}">×</button></form><div id="sres" class="sres"></div></div></div>
<div id="curtain" aria-hidden="true"><span class="c-num" id="c-num"></span><span class="c-title" id="c-title"></span></div>
<div class="modal" id="modal" role="dialog" aria-modal="true" hidden></div>
<script>window.__RV__=${state}</script>
<script type="module" src="/js/app.js"></script>
</body>
</html>`
  return { status, html }
}

function sectionBody(key: string, data: SiteData, lang: Lang): string {
  const list = (items: SiteStand[]) =>
    `<ul class="ssr-list">${items.map((s) => `<li><a href="${U('/material/' + s.slug, lang)}">${esc(T(s, lang))}</a> — <time datetime="${s.date}">${fmt(s.date, lang)}</time></li>`).join('')}</ul>`
  if (key === 'home') return `<nav><ul>${NAV.map(([r, a, b]) => `<li><a href="${U('/' + r, lang)}">${lang === 'ru' ? a : b}</a></li>`).join('')}</ul></nav>${list(data.stands.slice(0, 12))}`
  if (key === 'chronology' || key === 'media') return list(data.stands)
  if (TYPE_FILTER[key]) {
    const q = key === 'testimonies' ? data.testimonies.map((t) => `<blockquote><p>${esc((lang === 'en' && t.qEn) || t.q)}</p><footer>${esc(t.who)}${t.where ? ', ' + esc(t.where) : ''}</footer></blockquote>`).join('') : ''
    return q + list(data.stands.filter((s) => s.type === TYPE_FILTER[key]))
  }
  if (key === 'geography') return `<ul class="ssr-list">${data.events.map((e) => `<li><time datetime="${e.date}">${fmt(e.date, lang)}</time> — ${esc(e.place)}: ${esc((lang === 'en' && e.tEn) || e.t)}</li>`).join('')}</ul>`
  return ''
}
