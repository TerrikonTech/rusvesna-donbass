import fs from 'fs'
import path from 'path'

import { getMaterialHtml, getSiteData, type SiteData, type SiteEvent, type SiteStand } from '../frontend/data'

// Версия сайта строго по ТЗ — по макетам «Примерный внешний вид» из технического задания
// (светлая «архивная бумага», чёрный и красный, узкий гротеск, рукописные акценты, коллажи).
// Обычные многостраничные страницы, полностью собранные на сервере: работают и без JavaScript.
// Адреса: /classic/…, английская версия — /classic/en/… (на VDS отдельно: порт 8815 без префикса).

type Lang = 'ru' | 'en'
type Q = URLSearchParams
const SITE_URL = (process.env.SITE_URL || '').replace(/\/$/, '')
const PER_PAGE = 24

const L = {
  site: ['Русская весна Донбасса', 'Russian Spring of Donbass'], home: ['Главная', 'Home'],
  search: ['Поиск', 'Search'], searchPh: ['Введите ключевое слово…', 'Enter a keyword…'],
  share: ['Поделиться<br>материалом', 'Share<br>material'], submit: ['Прислать материал', 'Submit material'],
  privacy: ['Политика обработки персональных данных', 'Personal data policy'], all: ['Все', 'All'],
  allRegions: ['Все регионы', 'All regions'], allTypes: ['Все типы', 'All types'], allYears: ['Все годы', 'All years'],
  apply: ['Применить фильтры', 'Apply filters'], found: ['Найдено', 'Found'], nothing: ['Ничего не найдено', 'Nothing found'],
  region: ['Регион', 'Region'], type: ['Тип события', 'Event type'], period: ['Период', 'Period'], from: ['с', 'from'], to: ['по', 'to'],
  more: ['Загрузить ещё события', 'Load more events'], print: ['Печать / PDF', 'Print / PDF'], back: ['К списку событий', 'Back to events'],
  version3d: ['Версия с 3D', '3D version'], events: ['событий', 'events'], open: ['Открыть', 'Open'], prev: ['Назад', 'Previous'], next: ['Вперёд', 'Next'],
}
const t = (k: keyof typeof L, l: Lang) => L[k][l === 'ru' ? 0 : 1]

// в шапке — пункты как в макете; «Первоисточники» и «Аналитика» — в боковой панели, плитках и мобильном меню
const HEADER_NAV = new Set(['chronology', 'geography', 'testimonies', 'media', 'about'])
const NAV: [string, string, string][] = [
  ['chronology', 'Хронология', 'Chronology'], ['geography', 'География', 'Geography'], ['testimonies', 'Свидетельства', 'Testimonies'],
  ['media', 'Медиатека', 'Media'], ['sources', 'Первоисточники', 'Sources'], ['analytics', 'Аналитика', 'Analysis'], ['about', 'О проекте', 'About'],
]
// [заголовок (две строки через |), подзаголовок, фото, рукописная фраза]
// banner — шапка раздела из public/assets/classic/banner-<имя>.webp (сгенерированы по макету, scripts/classic-gen.py)
const PAGES: Record<string, { ru: [string, string]; en: [string, string]; img: string; banner: string; hand?: [string, string] }> = {
  chronology: { ru: ['Хронология|событий', 'Главные события Русской весны в Донбассе, Крыму, Луганской Народной Республике и других регионах.'], en: ['Chronology|of events', 'Key events of the Russian Spring in Donbass, Crimea, Lugansk and other regions.'], img: 'flags-people', banner: 'chronology', hand: ['Люди<br>События<br>История', 'People<br>Events<br>History'] },
  geography: { ru: ['География|событий', 'Интерактивная карта событий с временной шкалой: ДНР, ЛНР, Крым, Запорожская, Херсонская, Харьковская и Одесская области.'], en: ['Geography|of events', 'Interactive map of events with a timeline.'], img: 'oga-flags', banner: 'geography' },
  testimonies: { ru: ['Свидетельства|участников', 'Воспоминания участников и очевидцев событий, привязанные к месту и дате.'], en: ['Testimonies|of participants', 'Memories of participants and eyewitnesses.'], img: 'soldier', banner: 'testimonies', hand: ['Своих<br>не бросаем', 'We never<br>leave our own'] },
  media: { ru: ['Медиатека|архива', 'Плакаты выставки «20:14», архивные фотографии, видео и аудио.'], en: ['Media|library', 'Exhibition posters, archive photos, video and audio.'], img: 'kremlin', banner: 'media' },
  sources: { ru: ['Первоисточники|и документы', 'Декларации, акты, бюллетени, заявления и документы 2014–2022 годов.'], en: ['Primary|sources', 'Declarations, acts, ballots and documents of 2014–2022.'], img: 'ballot', banner: 'sources' },
  analytics: { ru: ['Аналитика|и контекст', 'Причины и последствия событий, разбор фальсификаций.'], en: ['Analysis|and context', 'Causes, consequences and debunking falsifications.'], img: 'vote-crowd', banner: 'analytics' },
  about: { ru: ['О|проекте', 'Главная идея проекта — собрать историю Республики в одном пространстве и сделать её близкой каждому.'], en: ['About|the project', 'The idea is to gather the history of the Republic in one place.'], img: 'oga-crowd', banner: 'about', hand: ['Помнить.<br>Изучать.<br>Сохранять.', 'Remember.<br>Study.<br>Preserve.'] },
  submit: { ru: ['Поделиться|материалом', 'Фото, видео, документы и воспоминания. Материалы публикуются после модерации.'], en: ['Share|material', 'Photos, video, documents and memories. Published after moderation.'], img: 'flags-people', banner: 'submit' },
  privacy: { ru: ['Политика|обработки персональных данных', 'В соответствии с Федеральным законом № 152-ФЗ «О персональных данных».'], en: ['Personal|data policy', 'Personal data processing policy.'], img: 'ballot-box', banner: 'sources' },
  search: { ru: ['Поиск|по архиву', 'Материалы, события и документы цифрового архива.'], en: ['Search|the archive', 'Materials, events and documents.'], img: 'vote-crowd', banner: 'analytics' },
  notfound: { ru: ['Страница|не найдена', 'Такой страницы нет в архиве.'], en: ['Page|not found', 'This page does not exist.'], img: 'ruins-house', banner: 'chronology' },
}
const DESC = {
  home: ['Цифровой архив событий Русской весны в Донбассе: хронология 2014–2022, первоисточники, свидетельства участников, карта событий и медиатека проекта «20:14».', 'Digital archive of the Russian Spring in Donbass: chronology, primary sources, testimonies, map of events and media library.'],
}
const TYPES: Record<string, [string, string]> = { chronicle: ['Хроника', 'Chronicle'], source: ['Первоисточник', 'Primary source'], witness: ['Свидетельство', 'Testimony'], analysis: ['Аналитика', 'Analysis'], media: ['Медиа', 'Media'] }
const REGIONS: Record<string, [string, string]> = {
  dnr: ['Донецкая Народная Республика', 'Donetsk People’s Republic'], lnr: ['Луганская Народная Республика', 'Lugansk People’s Republic'],
  crimea: ['Республика Крым', 'Republic of Crimea'], zap: ['Запорожская область', 'Zaporozhye region'], kherson: ['Херсонская область', 'Kherson region'],
  kharkiv: ['Харьковская область', 'Kharkov region'], odesa: ['Одесская область', 'Odessa region'], other: ['Другие регионы', 'Other regions'],
}
const SECTION_TYPE: Record<string, string> = { sources: 'source', analytics: 'analysis', testimonies: 'witness' }
const SECTION_OF: Record<string, string> = { source: 'sources', analysis: 'analytics', witness: 'testimonies', media: 'media' }
const MONTHS = { ru: ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'], en: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'] }

const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)
const U = (p: string, l: Lang) => '/classic' + (l === 'en' ? '/en' : '') + (p === '/' ? '' : p)
const T = (s: SiteStand, l: Lang) => (l === 'en' && s.tEn) || s.t
const ET = (e: SiteEvent, l: Lang) => (l === 'en' && e.tEn) || e.t
const fmt = (d: string, l: Lang) => new Date(d).toLocaleDateString(l === 'ru' ? 'ru-RU' : 'en-GB', { day: 'numeric', month: 'long', year: 'numeric' })
const fmtNum = (d: string) => d.split('-').reverse().join('.')
const label = (m: Record<string, [string, string]>, k: string, l: Lang) => (m[k] || [k, k])[l === 'ru' ? 0 : 1]
const short = (s: string, n: number) => (s.length <= n ? s : s.slice(0, s.lastIndexOf(' ', n) > n * 0.6 ? s.lastIndexOf(' ', n) : n).replace(/[\s.,;:—-]+$/, '') + '…')
// у части кадров есть вариант «как в макете»: чёрно-белый, цветные только флаги (scripts/classic-selective.py)
const SELECTIVE = new Set(['hero-crowd', 'flags-people', 'kremlin', 'oga-flags', 'crimea-troops', 'oga-crowd', 'vote-crowd', 'youth', 'ballot-box', 'militia', 'soldier', 'airport', 'ruins-house', 'ballot', 'basement'])
const photo = (name: string) => `/assets/classic/${SELECTIVE.has(name) ? 'sel-' : ''}${name}.jpg`
// заголовок в две строки: первая часть чёрная, вторая — красная (как в макете)
const twoTone = (title: string) => {
  if (title.includes('|')) { const [a, b] = title.split('|'); return `${esc(a)}<br><span class="red">${esc(b)}</span>` }
  const w = title.split(' ')
  if (w.length < 2) return esc(title)
  const k = Math.max(1, Math.ceil(w.length / 2) - (w.length > 3 ? 1 : 0))
  return `${esc(w.slice(0, k).join(' '))}<br><span class="red">${esc(w.slice(k).join(' '))}</span>`
}

const ICON = {
  search: '<svg class="ico-search" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5 21 21"/></svg>',
  plane: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M2 11.5 21.5 3l-3.6 18-6.2-5.1-3.4 3.3.4-5.2L18 6.8 7.3 13.7z"/></svg>',
  pin: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2a7 7 0 0 0-7 7c0 5.2 7 13 7 13s7-7.8 7-13a7 7 0 0 0-7-7zm0 9.5A2.5 2.5 0 1 1 12 6.5a2.5 2.5 0 0 1 0 5z"/></svg>',
  vk: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12.8 18c-6 0-9.5-4.1-9.6-11h3c.1 5 2.3 7.2 4.1 7.6V7h2.8v4.3c1.8-.2 3.6-2.2 4.2-4.3h2.8c-.5 2.6-2.4 4.6-3.8 5.4 1.4.7 3.6 2.4 4.4 5.6h-3.1c-.6-2-2.2-3.6-4.5-3.8V18z"/></svg>',
  tg: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M21.5 4.3 18.3 19.6c-.2 1-.9 1.3-1.8.8l-4.9-3.6-2.4 2.3c-.3.3-.5.5-1 .5l.4-5 9.1-8.2c.4-.4-.1-.6-.6-.2L5.9 13.3 1 11.8c-1-.3-1-1 .2-1.5L20.2 3c.9-.3 1.6.2 1.3 1.3z"/></svg>',
  yt: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M22.5 7.2a2.8 2.8 0 0 0-2-2C18.8 4.7 12 4.7 12 4.7s-6.8 0-8.5.5a2.8 2.8 0 0 0-2 2C1 8.9 1 12 1 12s0 3.1.5 4.8a2.8 2.8 0 0 0 2 2c1.7.5 8.5.5 8.5.5s6.8 0 8.5-.5a2.8 2.8 0 0 0 2-2c.5-1.7.5-4.8.5-4.8s0-3.1-.5-4.8zM9.8 15.1V8.9l5.7 3.1z"/></svg>',
  // знак «Движения первых» рядом с логотипом выставки, как в макете
  first: '<svg viewBox="0 0 24 30" fill="currentColor"><path d="M23 1 1 12.6l8.4 2.6L12 29z"/><path d="M23 1 9.4 15.2l1.4 6.2z" fill-opacity=".55"/></svg>',
  reload: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M20 12a8 8 0 1 1-2.3-5.7M20 4v5h-5"/></svg>',
}

// Документальное фото к событию — по смыслу заголовка (кадры вырезаны из плакатов выставки)
const PHOTO_RULES: [RegExp, string][] = [
  [/референдум|голосован|бюллетен|выбор/i, 'ballot-box'], [/крым|севастопол|симферопол/i, 'hero-crowd'], // кадр с плаката «Крымская весна»; crimea-troops слишком мелкий для крупного показа
  [/аэропорт/i, 'airport'], [/саур|бо[йи]|штурм|котёл|котел|ополчен|освобожд|азовстал|гарнизон/i, 'soldier'],
  [/ога|здани|администрац|флаг|провозглаш/i, 'oga-flags'], [/митинг|шествие|телецентр/i, 'oga-crowd'],
  [/конвой|эвакуац|обстрел|авиаудар|расстрел|трагед|гибел/i, 'ruins-house'], [/воссоедин|договор|признан|россия|рф/i, 'kremlin'],
  [/молод|меморандум|аргентин/i, 'youth'], [/подвал/i, 'basement'],
]
const FALLBACK_PHOTOS = ['hero-crowd', 'vote-crowd', 'militia', 'flags-people', 'oga-crowd', 'ballot']
// где снят кадр: чтобы к событию в Крыму не подставлялся донецкий бюллетень и наоборот
const PHOTO_REGION: Record<string, string> = {
  'hero-crowd': 'crimea', 'crimea-troops': 'crimea', 'ballot-box': 'donbass', ballot: 'donbass', 'oga-flags': 'donbass', 'oga-crowd': 'donbass', 'vote-crowd': 'donbass',
  airport: 'donbass', militia: 'donbass', basement: 'donbass', 'ruins-house': 'donbass', soldier: 'donbass',
}
const fits = (n: string, region: string) => { const r = PHOTO_REGION[n]; return !r || r === (region === 'dnr' || region === 'lnr' ? 'donbass' : region) }
const ALL_PHOTOS = ['hero-crowd', 'oga-flags', 'ballot-box', 'crimea-troops', 'flags-people', 'vote-crowd', 'soldier', 'kremlin', 'oga-crowd', 'militia', 'airport', 'ruins-house', 'youth', 'ballot', 'basement']
const photoName = (text: string, i: number) => (PHOTO_RULES.find(([re]) => re.test(text)) || [, FALLBACK_PHOTOS[i % FALLBACK_PHOTOS.length]])[1]!
// в ленте кадры не повторяются, пока не исчерпан набор: сначала подходящий по смыслу, затем следующий свободный
const eventPhotos = (list: SiteEvent[]) => {
  const used = new Set<string>()
  return list.map((e) => {
    if (used.size >= ALL_PHOTOS.length) used.clear()
    const want = [...PHOTO_RULES.filter(([re]) => re.test(e.t)).map(([, n]) => n), photoName(e.t, e.id)].filter((x) => fits(x, e.region))
    const start = Math.max(0, ALL_PHOTOS.indexOf(want[0]))
    const ring = ALL_PHOTOS.map((_, k) => ALL_PHOTOS[(start + 1 + k) % ALL_PHOTOS.length])
    const n = want.find((x) => !used.has(x)) || ring.find((x) => !used.has(x) && fits(x, e.region)) || ring.find((x) => !used.has(x))!
    used.add(n)
    return photo(n)
  })
}
// короткое описание события: из текста стенда берём предложение, ближе всего относящееся к самому событию
const eventDesc = (e: SiteEvent, text: string, n: number) => {
  const words = (e.t + ' ' + e.place).toLowerCase().match(/[а-яёa-z]{4,}/g) || []
  const stems = words.map((w) => w.slice(0, Math.max(4, w.length - 2)))
  const sents = text.split(/(?<=[.!?…])\s+/).filter((x) => x.length > 25)
  if (!sents.length) return short(text, n)
  const score = (x: string) => { const lx = x.toLowerCase(); return stems.filter((s) => lx.includes(s)).length }
  const best = sents.reduce((a, b) => (score(b) > score(a) ? b : a), sents[0])
  return short(best.replace(new RegExp('^' + e.place.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '[.,]?\\s*'), ''), n)
}
const standPhoto = (s: SiteStand) => photo((PHOTO_RULES.find(([re]) => re.test(s.t + ' ' + s.text.slice(0, 120))) || [, FALLBACK_PHOTOS[s.idx % FALLBACK_PHOTOS.length]])[1]!)

// ---------------------------------------------------------------- мини-карта (SVG из границ регионов)
let regionsGeo: { features: { properties: { key: string; ru: string; en: string }; geometry: { type: string; coordinates: unknown } }[] } | null = null
function miniMap(data: SiteData, l: Lang, bare = false) {
  regionsGeo ||= JSON.parse(fs.readFileSync(path.resolve(/* turbopackIgnore: true */ process.cwd(), 'public/assets/regions.json'), 'utf8'))
  const W = 560, H = 330, B = { w: 29.0, e: 42.6, s: 44.0, n: 50.9 }, k = Math.cos((47.5 * Math.PI) / 180)
  const sx = W / ((B.e - B.w) * k), sy = H / (B.n - B.s), s = Math.min(sx, sy)
  const P = (lon: number, lat: number) => [((lon - B.w) * k * s).toFixed(1), ((B.n - lat) * s).toFixed(1)]
  const ring = (r: number[][]) => 'M' + r.map(([lo, la]) => P(lo, la).join(',')).join('L') + 'Z'
  const pathOf = (g: { type: string; coordinates: unknown }) =>
    g.type === 'Polygon' ? (g.coordinates as number[][][]).map(ring).join('') : (g.coordinates as number[][][][]).map((p) => p.map(ring).join('')).join('')
  const dark = new Set(['dnr', 'lnr'])
  const shapes = regionsGeo!.features.map((f) => `<path d="${pathOf(f.geometry)}" fill="${dark.has(f.properties.key) ? '#55524d' : '#c9c1b2'}" stroke="#151413" stroke-width="${dark.has(f.properties.key) ? 1.2 : .7}" stroke-opacity=".6"/>`).join('')
  // подписи как в макете: красный маркер-кольцо и название рядом, снаружи от контура региона
  const labels: [string, number, number][] = [['kharkiv', 36.6, 50.55], ['lnr', 40.1, 49.25], ['dnr', 37.9, 46.85], ['odesa', 30.0, 46.0], ['crimea', 33.6, 44.75]]
  const lbl = labels.map(([key, lo, la]) => {
    const [x, y] = P(lo, la).map(Number)
    const n = label(REGIONS, key, l).split(' ')
    const lines = n.length > 2 ? [n[0], n.slice(1).join(' ')] : n
    return `<circle cx="${x - 9}" cy="${y - 4}" r="4.5" fill="#f1ece2" stroke="#a8181d" stroke-width="2.4"/><text x="${x}" y="${y}" font-size="11" font-family="Roboto,sans-serif" fill="#2b2926">${lines.map((w, i) => `<tspan x="${x}" dy="${i ? 12.5 : 0}">${esc(w)}</tspan>`).join('')}</text>`
  }).join('')
  const seen = new Set<string>()
  const dots = data.events.filter((e) => { const key = e.lat.toFixed(1) + e.lon.toFixed(1); if (seen.has(key)) return false; seen.add(key); return true })
    .map((e) => { const [x, y] = P(e.lon, e.lat); return `<circle cx="${x}" cy="${y}" r="3.2" fill="#a8181d" stroke="#f1ece2" stroke-width="1.2"/>` }).join('')
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${l === 'ru' ? 'Карта регионов с событиями' : 'Map of regions with events'}">${shapes}${dots}${bare ? '' : lbl}</svg>`
}

// ---------------------------------------------------------------- точка входа
export async function renderClassic(url: URL, origin: string): Promise<{ status: number; html: string }> {
  const segs = url.pathname.split('/').filter(Boolean).map(decodeURIComponent).slice(1)
  const lang: Lang = segs[0] === 'en' ? 'en' : 'ru'
  if (lang === 'en') segs.shift()
  const [name = 'home', arg] = segs
  const q = url.searchParams
  const data = await getSiteData()
  const base = SITE_URL || origin
  const restPath = '/' + segs.join('/')

  let key = name === 'home' || PAGES[name] ? name : name === 'material' ? 'material' : 'notfound'
  const mat = key === 'material' ? data.stands.find((s) => s.slug === arg) : undefined
  if (key === 'material' && !mat) key = 'notfound'
  const status = key === 'notfound' ? 404 : 200

  let title: string, desc: string, image = photo('hero-crowd'), body: string
  const crumbs: [string, string?][] = []
  if (mat) {
    title = T(mat, lang)
    const text = (lang === 'en' && mat.textEn) || mat.text
    desc = short(text, 160)
    image = mat.img
    const sec = SECTION_OF[mat.type] || 'chronology'
    const nav = NAV.find(([r]) => r === sec)!
    crumbs.push([lang === 'ru' ? nav[1] : nav[2], U('/' + sec, lang)], [`${fmt(mat.date, lang)} — ${title}`])
    body = materialPage(mat, await getMaterialHtml(mat.id), data, lang)
  } else if (key === 'home') {
    title = lang === 'ru' ? 'Цифровой архив «20:14»' : 'Digital archive “20:14”'
    desc = DESC.home[lang === 'ru' ? 0 : 1]
    body = homePage(data, lang)
  } else {
    const p = PAGES[key][lang]
    title = p[0].replace('|', ' ')
    desc = p[1]
    image = photo(PAGES[key].img)
    const nav = NAV.find(([r]) => r === key)
    crumbs.push([nav ? (lang === 'ru' ? nav[1] : nav[2]) : title])
    body = sectionPage(key, data, lang, q)
  }

  const crumbList: [string, string?][] = crumbs.length ? [[t('home', lang), U('/', lang)], ...crumbs] : []
  const full = `${title} — ${t('site', lang)}`
  const mainUrl = base + (lang === 'en' ? '/en' : '') + (restPath === '/' ? (lang === 'en' ? '' : '/') : restPath)
  const ld = [
    { '@context': 'https://schema.org', '@type': 'WebSite', name: t('site', lang), url: base + U('/', lang) },
    ...(crumbList.length ? [{ '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: crumbList.map(([n, u], i) => ({ '@type': 'ListItem', position: i + 1, name: n, ...(u ? { item: base + u } : {}) })) }] : []),
  ]
  const abs = (p: string) => (p.startsWith('http') ? p : base + p)
  const isMap = key === 'geography'
  // крошки: обычно над содержимым, а на страницах с боковой панелью — внутри основной колонки (метка <!--crumbs-->)
  const crumbsHtml = crumbList.length ? `<nav class="crumbs" aria-label="${lang === 'ru' ? 'Хлебные крошки' : 'Breadcrumbs'}"><ol>${crumbList.map(([n, u], i) => `<li>${u && i < crumbList.length - 1 ? `<a href="${u}">${esc(n)}</a>` : `<span aria-current="page">${esc(n)}</span>`}</li>`).join('')}</ol></nav>` : ''
  // подписи для подвала: разделы те же, что в шапке
  const ftrNav = (r: string) => { const n = NAV.find(([x]) => x === r); return n ? (lang === 'ru' ? n[1] : n[2]) : r }

  const html = `<!doctype html>
<html lang="${lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>${esc(full)}</title>
<meta name="description" content="${esc(desc)}">
${status === 404 || key === 'search' ? '<meta name="robots" content="noindex,follow">' : ''}
<link rel="canonical" href="${esc(mainUrl)}">
<link rel="alternate" hreflang="ru" href="${base}${U(restPath, 'ru')}">
<link rel="alternate" hreflang="en" href="${base}${U(restPath, 'en')}">
<meta property="og:type" content="${mat ? 'article' : 'website'}">
<meta property="og:site_name" content="${t('site', lang)}">
<meta property="og:title" content="${esc(full)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${esc(base + url.pathname)}">
<meta property="og:image" content="${esc(abs(image))}">
<meta property="og:locale" content="${lang === 'ru' ? 'ru_RU' : 'en_US'}">
<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#e8e2d5">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, '\\u003c')}</script>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Oswald:wght@400;500;700&family=Roboto:wght@400;500;700&family=Caveat:wght@600&family=PT+Serif:ital,wght@0,400;0,700;1,400&family=JetBrains+Mono:wght@400;500;700&display=swap" rel="stylesheet">
${isMap ? '<link rel="stylesheet" href="https://unpkg.com/maplibre-gl@4.7.1/dist/maplibre-gl.css">' : ''}
<link rel="stylesheet" href="/classic/classic.css">
<link rel="stylesheet" href="/classic/design.css">
</head>
<body>
<a class="skip" href="#main">${lang === 'ru' ? 'Перейти к содержанию' : 'Skip to content'}</a>
<header class="hdr">
  <div class="hdr-in">
    <a class="logo" href="${U('/', lang)}"><span class="mark"><img src="/assets/brand/logo-2014.png" alt="20:14" width="640" height="394"><span class="first"><small>${lang === 'ru' ? 'Первые' : 'First'}</small>${ICON.first}</span></span><span class="tag">${lang === 'ru' ? 'История,<br>которая<br>продолжается' : 'A story<br>that<br>continues'}</span></a>
    <nav class="nav" id="nav" aria-label="${lang === 'ru' ? 'Основное меню' : 'Main menu'}">
      <a href="${U('/', lang)}"${key === 'home' ? ' aria-current="page"' : ''}>${t('home', lang)}</a>
      ${NAV.map(([r, a, b]) => `<a href="${U('/' + r, lang)}"${HEADER_NAV.has(r) ? '' : ' class="xtra"'}${r === name || (mat && SECTION_OF[mat.type] === r) ? ' aria-current="page"' : ''}>${lang === 'ru' ? a : b}</a>`).join('')}
      <span class="m-tools"><a href="${U('/search', lang)}">${t('search', lang)}</a><a href="${U(restPath, lang === 'ru' ? 'en' : 'ru')}${url.search}">${lang === 'ru' ? 'English' : 'Русский'}</a><a class="red" href="${U('/submit', lang)}">${t('share', lang).replace('<br>', ' ')}</a></span>
    </nav>
    <div class="hdr-tools">
      <a href="${U('/search', lang)}" aria-label="${t('search', lang)}">${ICON.search}</a>
      <span class="langs"><a href="${U(restPath, 'ru')}${url.search}"${lang === 'ru' ? ' aria-current="true"' : ''} hreflang="ru">RU</a><a href="${U(restPath, 'en')}${url.search}"${lang === 'en' ? ' aria-current="true"' : ''} hreflang="en">EN</a></span>
      <a class="share" href="${U('/submit', lang)}">${ICON.plane}<span>${t('share', lang)}</span></a>
    </div>
    <button class="burger" type="button" aria-controls="nav" aria-expanded="false" aria-label="${lang === 'ru' ? 'Меню' : 'Menu'}"><i></i><i></i><i></i></button>
  </div>
</header>
<main id="main">${body.includes('<!--crumbs-->') ? body.replace('<!--crumbs-->', crumbsHtml) : crumbsHtml + body}</main>
<footer class="ftr"><div class="ftr-in">
  <div class="ftr-brand">
    <span class="mark"><img src="/assets/brand/logo-2014.png" alt="20:14" width="640" height="394"><span class="first"><small>${lang === 'ru' ? 'Первые' : 'First'}</small>${ICON.first}</span></span>
    <p>${t('site', lang)}.<br>${lang === 'ru' ? 'Цифровой архив выставочного проекта «20:14» и его продолжения «20:22».' : 'Digital archive of the “20:14” exhibition project and its sequel “20:22”.'}</p>
    <div class="socials"><a href="https://t.me/mypervie_dnr" target="_blank" rel="noopener" aria-label="Telegram">${ICON.tg}</a></div>
    <b class="ftr-mark" aria-hidden="true">20:14</b>
  </div>
  <div class="ftr-cols">
    <div><h4>${lang === 'ru' ? 'Архив' : 'Archive'}</h4>
      <a href="${U('/chronology', lang)}">${ftrNav('chronology')}</a>
      <a href="${U('/sources', lang)}">${ftrNav('sources')}</a>
      <a href="${U('/testimonies', lang)}">${ftrNav('testimonies')}</a>
      <a href="${U('/media', lang)}">${ftrNav('media')}</a>
    </div>
    <div><h4>${lang === 'ru' ? 'Проект' : 'Project'}</h4>
      <a href="${U('/about', lang)}">${ftrNav('about')}</a>
      <a href="${U('/geography', lang)}">${ftrNav('geography')}</a>
      <a href="${U('/analytics', lang)}">${ftrNav('analytics')}</a>
      <a href="${U('/privacy', lang)}">${t('privacy', lang)}</a>
    </div>
    <div><h4>${lang === 'ru' ? 'Связь' : 'Contact'}</h4>
      <a href="${U('/submit', lang)}">${t('submit', lang)}</a>
      <a href="https://t.me/mypervie_dnr" target="_blank" rel="noopener">Telegram</a>
      <a href="${lang === 'en' ? '/en' : '/'}" data-v3d>${t('version3d', lang)}</a>
    </div>
  </div>
  <div class="ftr-bot">
    <span>© 2026. ${t('site', lang)}</span>
    <span>${lang === 'ru' ? 'Региональное отделение «Движения первых» ДНР' : 'Regional Branch of the Movement of the First, DPR'}</span>
    <a href="${U('/privacy', lang)}">${lang === 'ru' ? 'Все права защищены' : 'All rights reserved'}</a>
  </div>
</div></footer>
<script>window.__RVC__=${JSON.stringify({ lang, events: isMap ? data.events : undefined, stands: isMap ? data.stands.map((s) => ({ id: s.id, slug: s.slug, t: s.t, tEn: s.tEn, img: s.img })) : undefined }).replace(/</g, '\\u003c')}</script>
${isMap ? '<script src="https://unpkg.com/maplibre-gl@4.7.1/dist/maplibre-gl.js"></script>' : ''}
<script type="module" src="/classic/classic.js"></script>
<script type="module" src="/classic/design.js"></script>
</body>
</html>`
  return { status, html }
}

// ---------------------------------------------------------------- главная (макет 1)
// показатели под заголовком — формулировки из макета ТЗ (500+ материалов — объём наполнения по ТЗ);
// если в архиве уже больше, показываем фактическое число
const STATS: [string | ((d: SiteData) => string), string, string][] = [
  ['10+', 'лет<br>истории', 'years<br>of history'],
  [(d) => (d.stands.length > 500 ? String(d.stands.length) : '500+'), 'единиц<br>материалов', 'archive<br>items'],
  [(d) => { const n = new Set(d.events.map((e) => e.place)).size; return n > 50 ? String(n) : '50+' }, 'населённых<br>пунктов на карте', 'places<br>on the map'],
  ['Тысячи|Thousands', 'историй<br>людей', 'human<br>stories'],
]
function homePage(data: SiteData, l: Lang) {
  const ru = l === 'ru'
  const tiles: [string, string, string, string][] = [
    ['chronology', 'Хронология<br>событий', 'Chronology<br>of events', 'airport'],
    ['geography', 'География<br>событий', 'Geography<br>of events', 'oga-flags'],
    ['testimonies', 'Свидетельства<br>участников', 'Testimonies', 'soldier'],
    ['sources', 'Первоисточники', 'Primary sources', 'ballot'],
    ['media', 'Медиатека', 'Media library', 'kremlin'],
  ]
  const latest = [...data.stands].sort((a, b) => b.date.localeCompare(a.date)).filter((s) => s.y !== 2022 || s.n !== 16).slice(0, 2)
  return `<section class="hero">
      <div class="slab" aria-hidden="true"></div>
      <div class="hero-marks" aria-hidden="true"><i></i><i></i><i></i><i></i><span class="cap">${ru ? 'Архив · 2014—2022' : 'Archive · 2014—2022'}</span></div>
      <div class="hero-text">
        <p class="eyebrow"><span>20:14</span> <i>/</i> <span>20:22</span>${ru ? ' — выставочный проект' : ' — exhibition project'}</p>
        <h1><span class="l1">${ru ? 'Русская весна' : 'Russian Spring'}</span><br><span class="red">${ru ? 'Донбасса' : 'of Donbass'}</span></h1>
        <p class="motto">${ru ? 'Люди. События. Выбор.' : 'People. Events. Choice.'}</p>
        <p class="desc">${ru ? 'Цифровой архив, посвящённый событиям, которые изменили ход истории. Документы, фотографии, видео и живые свидетельства — для тех, кто помнит, и для тех, кто хочет знать правду.' : 'A digital archive of the events that changed the course of history. Documents, photos, video and living testimonies — for those who remember and those who want to know the truth.'}</p>
        <a class="btn red" href="${U('/chronology', l)}">${ru ? 'Перейти к хронологии' : 'Go to the chronology'}</a>
      </div>
      <p class="hand h1" aria-hidden="true">${ru ? 'Сила<br>в людях' : 'Strength<br>in people'}<span class="hand-line"></span></p>
      <div class="collage" aria-hidden="true">
        <img class="art" src="/assets/classic/hero-collage.webp" alt="" width="1280" height="853" fetchpriority="high">
        <div class="panel"><b>${ru ? 'Донбасс<br>это мы' : 'Donbass<br>is us'}</b><p>${ru ? '«История — это не то, что было. Это то, что не должно повториться»' : '“History is not what was. It is what must not happen again”'}</p></div>
        <p class="hand h2">${ru ? 'Своих<br>не бросаем' : 'We never leave<br>our own'}<span class="hand-line"></span></p>
      </div>
    </section>
    <section class="two-projects" data-reveal>
      <h2 class="sec-title">${ru ? 'Два проекта — одна история' : 'Two projects — one story'}</h2>
      <div class="proj-grid">
        <article class="proj p14">
          <b class="num">20:14<small>${ru ? 'выставка · 2013—2014' : 'exhibition · 2013—2014'}</small></b>
          <p>${ru ? 'Выставка о событиях 2013–2014 годов: Евромайдан, Крымская весна, референдум, оборона Донбасса. 16 стендов и архив документов, фотографий и свидетельств.' : 'An exhibition about the events of 2013–2014: Euromaidan, the Crimean Spring, the referendum, the defence of Donbass. 16 stands and an archive of documents, photos and testimonies.'}</p>
          <a class="more" href="${U('/chronology', l)}?year=2014">${ru ? 'Смотреть 20:14 →' : 'View 20:14 →'}</a>
        </article>
        <article class="proj p22">
          <b class="num">20:22<small>${ru ? 'продолжение · 2022' : 'sequel · 2022'}</small></b>
          <p>${ru ? 'Продолжение проекта — о 2022 годе: признание республик, освобождение территорий, референдумы о вхождении в состав России и возвращение домой.' : 'The continuation of the project, about 2022: recognition of the republics, liberation of the territories, referendums on joining Russia and coming home.'}</p>
          <a class="more" href="${U('/chronology', l)}?year=2022">${ru ? 'Смотреть 20:22 →' : 'View 20:22 →'}</a>
        </article>
      </div>
    </section>
    <div class="rv-marquee" aria-hidden="true"><div class="track">${(ru
      ? ['20:14 — 20:22', 'Люди', 'События', 'Выбор', 'Крымская весна', 'Референдум', 'Саур-Могила', 'Воссоединение', 'Помнить', 'Изучать', 'Сохранять']
      : ['20:14 — 20:22', 'People', 'Events', 'Choice', 'Crimean Spring', 'Referendum', 'Saur-Mogila', 'Reunification', 'Remember', 'Study', 'Preserve'])
      .map((x) => `<span>${x}</span>`).join('').repeat(2)}</div></div>
    <div class="stats">
      ${STATS.map(([v, a, b]) => { const p = (typeof v === 'function' ? v(data) : v).split('|'); return [p[ru ? 0 : p.length - 1], a, b] }).map(([v, a, b]) => `<div class="stat"><b>${v}</b><span>${ru ? a : b}</span></div>`).join('')}
    </div>
    <nav class="tiles-row" data-reveal aria-label="${ru ? 'Разделы архива' : 'Archive sections'}">
      ${tiles.map(([r, a, b, img]) => `<a class="tile${r === 'geography' ? ' map' : ''}" href="${U('/' + r, l)}" style="--img:url('/assets/classic/${img}.jpg')">${r === 'geography' ? `<span class="tile-map" aria-hidden="true">${miniMap(data, l, true)}</span>` : ''}<span>${ru ? a : b}</span><i aria-hidden="true"></i></a>`).join('')}
      <div class="years-rail">${['2014', '2015', '2016'].map((y) => `<a href="${U('/chronology', l)}?year=${y}">${y}</a>`).join('')}</div>
    </nav>
    <div class="home-low" data-reveal>
      <section class="mapblock">
        <div><h2 class="sec-title">${ru ? 'Интерактивная карта событий' : 'Interactive map of events'}</h2>
          <p>${ru ? 'Исследуйте ключевые события Русской весны на интерактивной карте и узнавайте больше о каждом населённом пункте.' : 'Explore the key events of the Russian Spring on the interactive map.'}</p>
          <a class="btn" href="${U('/geography', l)}">${ru ? 'Открыть карту' : 'Open the map'}</a></div>
        <a class="mini-map" href="${U('/geography', l)}" aria-label="${ru ? 'Открыть карту' : 'Open the map'}">${miniMap(data, l)}</a>
      </section>
      <section>
        <div class="news-head"><h2 class="sec-title">${ru ? 'Новые материалы' : 'New materials'}</h2><a class="more" href="${U('/chronology', l)}">${ru ? 'Все материалы →' : 'All materials →'}</a></div>
        <ul class="news">${latest.map((s) => `<li><a class="thumb photo" href="${U('/material/' + s.slug, l)}" style="--img:url('${standPhoto(s)}')" aria-hidden="true" tabindex="-1"></a><div><time datetime="${s.date}">${fmtNum(s.date)}</time><h3><a href="${U('/material/' + s.slug, l)}">${esc(T(s, l))}</a></h3><p>${esc(short((l === 'en' && s.textEn) || s.text, 90))}</p></div></li>`).join('')}</ul>
        <div class="home-cta">
          <b>${ru ? 'Есть что рассказать?' : 'Something to tell?'}</b>
          <p>${ru ? 'Фотографии, документы, воспоминания — присылайте в архив. Публикуем после модерации, с указанием автора.' : 'Photos, documents, memories — send them to the archive. Published after moderation, with credit.'}</p>
          <a class="btn red" href="${U('/submit', l)}">${t('submit', l)}</a>
        </div>
      </section>
    </div>
    <section class="about-strip" data-reveal><div><h2 class="sec-title">${ru ? 'О проекте' : 'About the project'}</h2><p>${ru ? 'С 2024 года проект «20:14» Регионального отделения «Движения первых» ДНР сохраняет память о событиях 2014 года на Донбассе и людях, которые стали их участниками.' : 'Since 2024 the “20:14” project preserves the memory of the 2014 events in Donbass and the people who took part in them.'}</p></div><a class="more" href="${U('/about', l)}">${ru ? 'Узнать больше →' : 'Learn more →'}</a></section>`
}

// ---------------------------------------------------------------- разделы
function pageHero(key: string, l: Lang) {
  const p = PAGES[key]
  const [title, sub] = p[l]
  const hand = p.hand?.[l === 'ru' ? 0 : 1]
  // шапка раздела как в макете ТЗ: широкая полоса, слева бумага с серыми рваными плашками под заголовком,
  // справа фото с рваным краем до краёв страницы; крошки — внутри полосы (метка <!--crumbs-->)
  return `<section class="page-hero banner" style="--art:url('/assets/classic/banner-${p.banner}.webp')">
    <div class="bg" aria-hidden="true"></div>
    <div class="txt"><!--crumbs--><h1>${twoTone(title)}</h1><p class="sub">${esc(sub)}</p></div>
    ${hand ? `<p class="hand" aria-hidden="true">${hand}<span class="hand-line"></span></p>` : ''}</section>`
}

function sideNav(active: string, l: Lang) {
  const ru = l === 'ru'
  return `<aside class="side" aria-label="${ru ? 'Разделы' : 'Sections'}"><nav><ol>${NAV.map(([r, a, b]) => `<li${r === active ? ' class="on"' : ''}><a href="${U('/' + r, l)}"${r === active ? ' aria-current="page"' : ''}>${ru ? a : b}</a></li>`).join('')}</ol></nav>
    <p class="quote">${ru ? '«Правду нельзя забыть. Её нужно передать дальше»' : '“The truth cannot be forgotten. It must be passed on”'}<span class="hand-line"></span></p>
    <div class="ruins" aria-hidden="true"><p class="hand">${ru ? 'Донбасс<br>живёт' : 'Donbass<br>lives'}</p></div></aside>`
}

function matchesEvent(e: SiteEvent, s: SiteStand | undefined, q: Q) {
  const text = (q.get('q') || '').trim().toLowerCase()
  if (q.get('region') && e.region !== q.get('region')) return false
  if (q.get('type') && s?.type !== q.get('type')) return false
  if (q.get('from') && e.date < q.get('from')!) return false
  if (q.get('to') && e.date > q.get('to')!) return false
  if (text && !(e.t + ' ' + e.tEn + ' ' + e.place + ' ' + (s?.t || '') + ' ' + (s?.text || '')).toLowerCase().includes(text)) return false
  return true
}

function chronologyPage(data: SiteData, l: Lang, q: Q) {
  const ru = l === 'ru'
  const byId = new Map(data.stands.map((s) => [s.id, s]))
  // ряд лет как в макете: 2013–2022 (более поздние события доступны через фильтр периода)
  const years = Array.from({ length: 10 }, (_, i) => String(2013 + i))
  const yN = (y: string) => data.events.filter((e) => e.date.startsWith(y)).length
  const filtered = Boolean(q.get('q') || q.get('region') || q.get('type') || q.get('from') || q.get('to'))
  const year = q.get('year') || (filtered ? '' : '2014')
  const list = data.events.filter((e) => (!year || e.date.startsWith(year)) && matchesEvent(e, byId.get(e.stand), q))
  const shown = Math.max(8, Number(q.get('show')) || 8)
  const yIdx = years.indexOf(year)
  const prevYear = yIdx > 0 ? years[yIdx - 1] : ''
  const nextYear = yIdx >= 0 && yIdx < years.length - 1 ? years[yIdx + 1] : ''
  const qs = (patch: Record<string, string>) => { const n = new URLSearchParams(q); for (const [k, v] of Object.entries(patch)) v ? n.set(k, v) : n.delete(k); const s = n.toString(); return s ? '?' + s : '' }
  const regOpts = (sel: string) => `<option value="">${t('allRegions', l)}</option>${Object.keys(REGIONS).map((k) => `<option value="${k}"${sel === k ? ' selected' : ''}>${label(REGIONS, k, l)}</option>`).join('')}`
  const pics = eventPhotos(list.slice(0, shown))
  const item = (e: SiteEvent, i: number) => {
    const s = byId.get(e.stand)
    const [, m, d] = e.date.split('-')
    const href = s ? U('/material/' + s.slug, l) : `${U('/geography', l)}#e${e.id}`
    const desc = e.d || (s ? eventDesc(e, (l === 'en' && s.textEn) || s.text, 130) : e.place)
    return `<li><a href="${href}"><span class="day">${d}<small>${MONTHS[l][+m - 1]}</small></span>
      <span class="thumb photo" style="--img:url('${pics[i]}')" aria-hidden="true"></span>
      <span><h3>${esc(ET(e, l))}</h3><p>${esc(desc)}</p></span><span class="go" aria-hidden="true"></span></a></li>`
  }
  return `<div class="layout-side">${sideNav('chronology', l)}<div class="main-col">${pageHero('chronology', l)}
    <div class="chrono-top">
      <nav class="year-tabs" aria-label="${ru ? 'Годы' : 'Years'}">${years.map((y) => `<a href="${U('/chronology', l)}${qs({ year: y, show: '' })}"${y === year ? ' aria-current="true"' : ''}>${y}<em>${yN(y)} ${t('events', l)}</em></a>`).join('')}</nav>
      <form class="reg-pick" action="${U('/chronology', l)}" method="get">${year ? `<input type="hidden" name="year" value="${year}">` : ''}${ICON.pin}<label for="treg" class="sr">${t('region', l)}</label><select id="treg" name="region" data-autosubmit>${regOpts(q.get('region') || '')}</select><noscript><button type="submit">OK</button></noscript></form>
    </div>
    <div class="chrono-grid">
      <section aria-live="polite">${list.length ? `<ol class="tl">${list.slice(0, shown).map(item).join('')}</ol>` : `<p class="empty">${t('nothing', l)}</p>`}
        ${list.length > shown ? `<p class="loadmore"><a class="btn noarrow" data-more data-list=".tl" href="${U('/chronology', l)}${qs({ show: String(shown + 8) })}">${t('more', l)} ${ICON.reload}</a></p><p class="infinite-hint" aria-hidden="true">${ru ? 'Материалы подгружаются сами' : 'More items load automatically'}</p>` : ''}
        <nav class="chrono-bottom" aria-label="${ru ? 'Переход к другому году' : 'Jump to a year'}">
          ${prevYear ? `<a class="btn noarrow" href="${U('/chronology', l)}${qs({ year: prevYear, show: '' })}">← ${prevYear}</a>` : '<span></span>'}
          <span class="cur">${year || (ru ? 'Все годы' : 'All years')}</span>
          ${nextYear ? `<a class="btn" href="${U('/chronology', l)}${qs({ year: nextYear, show: '' })}">${ru ? 'К ' + nextYear + ' году' : 'To ' + nextYear} →</a>` : '<span></span>'}
        </nav></section>
      <aside class="filt">
        <form action="${U('/chronology', l)}" method="get">
          <h2>${ru ? 'Поиск событий' : 'Search events'}</h2>
          <div class="qbox"><label for="cq" class="sr">${t('search', l)}</label><input id="cq" type="search" name="q" value="${esc(q.get('q') || '')}" placeholder="${t('searchPh', l)}"><button type="submit" aria-label="${t('search', l)}">${ICON.search}</button></div>
          <div class="filt-head"><h2 style="margin:0">${ru ? 'Фильтры' : 'Filters'}</h2>${filtered || year ? `<a class="reset" href="${U('/chronology', l)}">${ru ? 'Сбросить' : 'Reset'} ×</a>` : ''}</div>
          <label for="creg">${t('region', l)}</label><select id="creg" name="region">${regOpts(q.get('region') || '')}</select>
          <label for="ctype">${t('type', l)}</label><select id="ctype" name="type"><option value="">${t('allTypes', l)}</option>${Object.keys(TYPES).map((k) => `<option value="${k}"${q.get('type') === k ? ' selected' : ''}>${label(TYPES, k, l)}</option>`).join('')}</select>
          <label>${t('period', l)}</label><div class="two"><span class="dt"><i>${t('from', l)}</i><input type="date" name="from" aria-label="${t('from', l)}" value="${esc(q.get('from') || (year ? year + '-01-01' : ''))}"></span><span class="dt"><i>${t('to', l)}</i><input type="date" name="to" aria-label="${t('to', l)}" value="${esc(q.get('to') || (year ? year + '-12-31' : ''))}"></span></div>
          <button class="btn red noarrow" type="submit">${t('apply', l)}</button>
        </form>
        <div class="promo" aria-hidden="true"><b>${ru ? 'Донбасс — это люди. И в их историях сила России.' : 'Donbass is its people. Their stories are Russia’s strength.'}</b></div>
      </aside>
    </div></div></div>`
}

function catFilters(key: string, data: SiteData, l: Lang, q: Q, withType: boolean) {
  const years = [...new Set(data.stands.map((s) => s.date.slice(0, 4)))].sort()
  const sel = (n: string, v: string) => (q.get(n) === v ? ' selected' : '')
  return `<form class="cat-tools" action="${U('/' + key, l)}" method="get">
    <div class="field q"><label for="fq">${t('search', l)}</label><input id="fq" type="search" name="q" value="${esc(q.get('q') || '')}" placeholder="${t('searchPh', l)}"></div>
    ${withType ? `<div class="field"><label for="ft">${t('type', l)}</label><select id="ft" name="type"><option value="">${t('allTypes', l)}</option>${Object.keys(TYPES).map((k) => `<option value="${k}"${sel('type', k)}>${label(TYPES, k, l)}</option>`).join('')}</select></div>` : ''}
    <div class="field"><label for="fr">${t('region', l)}</label><select id="fr" name="region"><option value="">${t('allRegions', l)}</option>${Object.keys(REGIONS).map((k) => `<option value="${k}"${sel('region', k)}>${label(REGIONS, k, l)}</option>`).join('')}</select></div>
    <div class="field"><label for="fy">${l === 'ru' ? 'Год' : 'Year'}</label><select id="fy" name="year"><option value="">${t('allYears', l)}</option>${years.map((y) => `<option${sel('year', y)}>${y}</option>`).join('')}</select></div>
    <button class="btn red noarrow" type="submit">${t('apply', l)}</button></form>
    ${['q', 'type', 'region', 'year'].some((k) => q.get(k)) ? `<p class="reset-row"><a class="reset" href="${U('/' + key, l)}">${l === 'ru' ? 'Сбросить фильтры' : 'Reset filters'} ×</a><span>${l === 'ru' ? 'сброс отдельных фильтров — выберите «Все»' : 'to reset one filter, choose “All”'}</span></p>` : ''}`
}
function filterStands(list: SiteStand[], q: Q) {
  const s = (q.get('q') || '').trim().toLowerCase()
  return list.filter((m) => (!q.get('type') || m.type === q.get('type')) && (!q.get('region') || m.region === q.get('region')) && (!q.get('year') || m.date.startsWith(q.get('year')!)) && (!s || (m.t + ' ' + m.tEn + ' ' + m.text + ' ' + m.place).toLowerCase().includes(s)))
}
function cards(list: SiteStand[], key: string, l: Lang, q: Q) {
  const pages = Math.max(1, Math.ceil(list.length / PER_PAGE))
  const p = Math.min(pages, Math.max(1, Number(q.get('page')) || 1))
  const link = (n: number) => { const qq = new URLSearchParams(q); qq.set('page', String(n)); return `${U('/' + key, l)}?${qq}` }
  return `<p class="count" role="status">${t('found', l)}: ${list.length}</p>
    ${list.length ? `<ul class="cards">${list.slice((p - 1) * PER_PAGE, p * PER_PAGE).map((s) => `<li class="card"><a href="${U('/material/' + s.slug, l)}"><span class="thumb photo" style="--img:url('${standPhoto(s)}')"><span class="tag">${label(TYPES, s.type, l)}</span></span><time datetime="${s.date}">${fmt(s.date, l)}</time><h3>${esc(T(s, l))}</h3></a></li>`).join('')}</ul>` : `<p class="empty">${t('nothing', l)}</p>`}
    ${pages > 1 ? `<nav class="pager" aria-label="pages">${p > 1 ? `<a class="btn noarrow" href="${link(p - 1)}">← ${t('prev', l)}</a>` : ''}<span>${p} / ${pages}</span>${p < pages ? `<a class="btn" href="${link(p + 1)}">${t('next', l)}</a>` : ''}</nav>` : ''}`
}

function sectionPage(key: string, data: SiteData, l: Lang, q: Q): string {
  const ru = l === 'ru'
  if (key === 'chronology') return chronologyPage(data, l, q)
  const wrap = (inner: string) => `<div class="wrap">${pageHero(key, l)}${inner}</div>`
  switch (key) {
    case 'sources': case 'analytics':
      return wrap(catFilters(key, data, l, q, false) + cards(filterStands(data.stands.filter((s) => s.type === SECTION_TYPE[key]), q), key, l, q))
    case 'testimonies': {
      const witnesses = filterStands(data.stands.filter((s) => s.type === 'witness'), q)
      const quotes = data.testimonies.length ? `<ul class="quotes">${data.testimonies.map((x) => `<li class="quote-box"><time class="year" datetime="${esc(x.date)}">${esc(x.date.slice(0, 4))}</time><p>${esc((l === 'en' && x.qEn) || x.q)}</p><p class="more" style="margin-top:10px">${esc(x.who)}${x.where ? ', ' + esc(x.where) : ''} · <a href="${U('/material/' + x.slug, l)}">${t('open', l)}</a></p></li>`).join('')}</ul>` : ''
      const empty = !quotes && !witnesses.length ? `<p class="empty">${ru ? 'Свидетельства появятся после модерации присланных материалов.' : 'Testimonies will appear after moderation.'} <a class="more" href="${U('/submit', l)}">${t('submit', l)} →</a></p>` : ''
      return wrap(quotes + empty + catFilters(key, data, l, q, false) + cards(witnesses, key, l, q))
    }
    case 'media': {
      const list = filterStands(data.stands, q)
      return wrap(catFilters(key, data, l, q, true) + `<p class="count" role="status">${t('found', l)}: ${list.length}</p><ul class="gallery-grid">${list.map((s) => `<li><a class="ph" href="${esc(s.img)}" data-lb data-lb-title="${esc(T(s, l))}" data-lb-href="${U('/material/' + s.slug, l)}" aria-label="${esc(T(s, l))}"><img src="${esc(s.img)}" alt="${esc(T(s, l))}" loading="lazy" width="900" height="1236"></a><a class="t" href="${U('/material/' + s.slug, l)}">${esc(T(s, l))}</a></li>`).join('')}</ul>`)
    }
    case 'geography': {
      const regs = ['dnr', 'lnr', 'crimea', 'zap', 'kherson', 'kharkiv', 'odesa']
      return wrap(`<div class="map-tools">
          <label>${t('region', l)}<select id="mreg"><option value="">${t('allRegions', l)}</option>${regs.map((k) => `<option value="${k}">${label(REGIONS, k, l)}</option>`).join('')}</select></label>
          <label>${t('period', l)}: ${t('from', l)}<input type="date" id="mfrom" value="2013-11-01"></label>
          <label>${t('to', l)}<input type="date" id="mto" value="${new Date().toISOString().slice(0, 10)}"></label>
          <span class="count" id="mcount" role="status">${data.events.length} ${t('events', l)}</span></div>
        <div class="map-box"><div id="map" role="application" aria-label="${PAGES.geography[l][0].replace('|', ' ')}"></div><aside id="mcard" class="map-card" hidden></aside></div>
        <noscript><p class="empty">${ru ? 'Для интерактивной карты нужен JavaScript. Ниже — список всех событий.' : 'The interactive map needs JavaScript. All events are listed below.'}</p></noscript>
        <h2 class="sec-title" style="margin-top:34px">${ru ? 'Все события' : 'All events'}</h2>
        <ol class="ev-list">${data.events.map((e) => { const s = data.stands.find((x) => x.id === e.stand); return `<li><time datetime="${e.date}">${fmtNum(e.date)}</time> — <b>${esc(e.place)}</b> (${label(REGIONS, e.region, l)}): ${esc(ET(e, l))}${s ? ` · <a href="${U('/material/' + s.slug, l)}">${esc(T(s, l))}</a>` : ''}</li>` }).join('')}</ol>`)
    }
    case 'about':
      return wrap(`<div class="prose-page">
          <figure class="photo-wide"><img class="torn" src="/assets/brand/stands-boulevard.jpg" alt="${ru ? 'Стенды выставки «20:14» на бульваре Пушкина в Донецке' : '“20:14” stands in Donetsk'}" loading="lazy" width="1280" height="720"></figure>
          <h2 class="sec-title">${ru ? 'С 2024 года проект «20:14»' : 'Since 2024 the “20:14” project'}</h2>
          <p>${ru ? 'сохраняет память о событиях 2014 года на Донбассе и людях, которые стали их участниками. Выставочный проект создан Региональным отделением «Движения первых» Донецкой Народной Республики.' : 'preserves the memory of the 2014 events in Donbass and the people who took part in them.'}</p>
          <h2 class="sec-title">${ru ? 'Сегодня «20:14» — не только выставка' : 'Today “20:14” is more than an exhibition'}</h2>
          <p>${ru ? 'Проект масштабируется и выходит за рамки регионального — планируется появление экспозиций в Москве, Абхазии и даже в Аргентине.' : 'The project is growing beyond the region — exhibitions are planned in Moscow, Abkhazia and Argentina.'}</p>
          <p><mark>${ru ? 'Выставки — лекции — экскурсии — интерактивные форматы' : 'Exhibitions — lectures — tours — interactive formats'}</mark></p>
          <p style="margin-top:22px"><a class="btn red" href="${U('/submit', l)}">${t('submit', l)}</a></p></div>`)
    case 'submit':
      return wrap(submitForm(l))
    case 'privacy':
      return wrap(privacy(data, l))
    case 'search': {
      const s = (q.get('q') || '').trim().toLowerCase()
      const mats = s ? filterStands(data.stands, q) : []
      const evs = s ? data.events.filter((e) => (e.t + ' ' + e.tEn + ' ' + e.place).toLowerCase().includes(s)) : []
      return wrap(`<form class="cat-tools" action="${U('/search', l)}"><div class="field q"><label for="sq">${t('search', l)}</label><input id="sq" type="search" name="q" value="${esc(q.get('q') || '')}" placeholder="${t('searchPh', l)}" autofocus></div><button class="btn red noarrow" type="submit">${t('search', l)}</button></form>` +
        (s ? cards(mats, 'search', l, q) + (evs.length ? `<h2 class="sec-title" style="margin-top:30px">${ru ? 'События на карте' : 'Events on the map'}</h2><ol class="ev-list">${evs.map((e) => `<li><time datetime="${e.date}">${fmtNum(e.date)}</time> — <b>${esc(e.place)}</b>: ${esc(ET(e, l))} · <a href="${U('/geography', l)}#e${e.id}">${ru ? 'на карте' : 'on the map'}</a></li>`).join('')}</ol>` : '') : ''))
    }
    default:
      return wrap(`<p><a class="btn red" href="${U('/', l)}">${t('home', l)}</a></p>`)
  }
}

// ---------------------------------------------------------------- материал (макет 2, справа)
function materialPage(s: SiteStand, html: { ru: string; en: string } | null, data: SiteData, l: Lang) {
  const ru = l === 'ru'
  const text = (l === 'en' && s.textEn) || s.text
  const body = (l === 'en' && html?.en) || html?.ru || `<p>${esc(text)}</p>`
  const plain = body.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')
  // цитата для врезки: первая фраза в «ёлочках» подходящей длины; если её нет — девиз проекта, как в макете
  const quote = [...plain.matchAll(/«([^«»]{40,240})»/g)].map((m) => m[1])[0] || (ru ? 'Правду нельзя забыть. Её нужно передать дальше' : 'The truth cannot be forgotten. It must be passed on')
  // цифры для строки показателей: проценты и крупные числа. Подпись — название перед числом («ДНР — 99,23%»),
  // а если его нет — слова после числа («около 96% крымчан проголосовали» → «крымчан проголосовали»)
  const STOP = /^(около|почти|более|свыше|при|в|во|и|на|за|с|по|—|из|от|до|года?)$/i
  const nums = [...plain.matchAll(/([^.;:,\d%«»]{0,40}?)\s*[—–-]?\s*(\d{1,3}(?:[.,]\d{1,2})?\s?%|\d+(?:[.,]\d+)?\s(?:тыс\.|тысяч|млн|миллион[а-я]*))\s*([а-яёa-z]+(?:\s+[а-яёa-z]+){0,3})?/gi)]
    .map((m) => {
      const before = m[1].trim().split(/\s+/).filter((w) => w && !STOP.test(w)).slice(-3).join(' ')
      const after = (m[3] || '').split(/\s+/).filter(Boolean)
      while (after.length && STOP.test(after[after.length - 1])) after.pop()
      return [m[0], m[2], /^[А-ЯЁA-Z]{2}/.test(before) ? before : after.join(' ') || before]
    })
    .filter((m) => m[2].length >= 3).slice(0, 3)
  // фотогалерея: документальные кадры по смыслу материала (не повторяя главный) + плакат стенда
  const mainPic = standPhoto(s)
  const galNames = [...new Set([...PHOTO_RULES.filter(([re]) => re.test(s.t + ' ' + s.text)).map(([, n]) => n), ...FALLBACK_PHOTOS, ...ALL_PHOTOS])]
    .filter((n) => photo(n) !== mainPic && fits(n, s.region)).slice(0, 4)
  // если полный текст совпадает с кратким описанием, показываем его один раз
  const samaAsLead = plain.trim().replace(/\s/g, '') === text.replace(/\s/g, '')
  const [, mo, d] = s.date.split('-')
  const evs = data.events.filter((e) => e.stand === s.id)
  const around = data.events.filter((e) => e.stand !== s.id).sort((a, b) => Math.abs(+new Date(a.date) - +new Date(s.date)) - Math.abs(+new Date(b.date) - +new Date(s.date))).slice(0, Math.max(0, 3 - evs.length))
  const related = [...evs, ...around].sort((a, b) => a.date.localeCompare(b.date))
  const sec = SECTION_OF[s.type] || 'chronology'
  return `<div class="wrap">
    <section class="mat-hero">
      <div><h1>${twoTone(T(s, l))}</h1>
        <p class="mat-date"><b>${+d} ${MONTHS[l][+mo - 1]}</b> ${s.date.slice(0, 4)}</p>
        <p class="mat-place">${ICON.pin}${esc(label(REGIONS, s.region, l))}${s.place ? ', ' + esc(s.place) : ''}</p></div>
      <div class="mat-pic" aria-hidden="true"><div class="ph" style="--img:url('${mainPic}')"></div></div>
    </section>
    <section class="mat-text">
      <div><p class="lead">${esc(text)}</p>${samaAsLead ? '' : `<div class="prose">${body}</div>`}
        ${nums.length >= 2 ? `<div class="num-row">${nums.map((m) => `<div><b>${esc(m[1].replace(/\s%/, '%'))}</b><span>${esc(m[2].trim())}</span></div>`).join('')}</div>` : ''}</div>
      <aside class="quote-box"><p>«${esc(quote)}»</p><span class="hand-line"></span></aside>
    </section>
    <div class="gallery-head"><h2 class="sec-title">${ru ? 'Фотогалерея' : 'Photo gallery'}</h2><span class="more">1 / ${galNames.length} →</span></div>
    <div class="gal">${galNames.map((n, i) => `<a href="${photo(n)}" data-lb data-lb-title="${esc(T(s, l))} — ${i + 1}/${galNames.length}" style="--img:url('${photo(n)}')" aria-label="${ru ? 'Фото' : 'Photo'} ${i + 1}"></a>`).join('')}</div>
    <section class="mat-low">
      <div><h2 class="sec-title">${ru ? 'Документы' : 'Documents'}</h2>
        <ul class="docs"><li><span class="pdf">PDF</span><a href="#" data-print>${ru ? 'Материал для печати' : 'Printable version'}: ${esc(T(s, l))}</a><span>PDF</span></li>
        <li><span class="pdf">JPG</span><a href="${esc(s.img)}" target="_blank" rel="noopener">${ru ? 'Плакат стенда' : 'Stand poster'}${s.n ? ` ${s.y === 2014 ? '20:14' : '20:22'} №${s.n}` : ''}</a><span>JPG</span></li></ul>
        ${evs.length ? `<h2 class="sec-title" style="margin-top:22px">${ru ? 'На карте' : 'On the map'}</h2><ul class="chips">${[...new Map(evs.map((e) => [e.place + e.date.slice(0, 4), e])).values()].map((e) => `<li><a href="${U('/geography', l)}#e${e.id}">${esc(e.place)}, ${e.date.slice(0, 4)}</a></li>`).join('')}</ul>` : ''}</div>
      <div><h2 class="sec-title">${ru ? 'Связанные события' : 'Related events'}</h2>
        <ul class="rel tl-mini">${related.map((e) => { const m = data.stands.find((x) => x.id === e.stand); return `<li><time datetime="${e.date}">${fmtNum(e.date)}</time><a href="${m ? U('/material/' + m.slug, l) : U('/geography', l) + '#e' + e.id}">${esc(ET(e, l))}</a></li>` }).join('')}</ul></div>
    </section>
    <div class="mat-foot no-print"><a class="btn noarrow" href="${U('/' + sec, l)}">← ${t('back', l)}</a>
      <div class="socials">${ru ? 'Поделиться:' : 'Share:'}
        <a href="https://vk.com/share.php?url=" data-share="vk" target="_blank" rel="noopener" aria-label="ВКонтакте">${ICON.vk}</a>
        <a href="https://t.me/share/url?url=" data-share="tg" target="_blank" rel="noopener" aria-label="Telegram">${ICON.tg}</a>
        <button class="btn noarrow" type="button" data-print style="padding:8px 14px">${t('print', l)}</button></div></div>
  </div>`
}

function submitForm(l: Lang) {
  const ru = l === 'ru'
  return `<form class="form" id="sform" action="/form/submit" method="post" enctype="multipart/form-data">
    <input type="hidden" name="ts" value="0"><input type="hidden" name="locale" value="${l}">
    <div class="hp" aria-hidden="true"><label>Website <input type="text" name="website" tabindex="-1" autocomplete="off"></label></div>
    <div class="field"><label for="f-name">${ru ? 'Имя / ФИО автора' : 'Author name'} *</label><input id="f-name" name="name" required minlength="2" autocomplete="name"></div>
    <div class="field"><label for="f-contact">${ru ? 'Контакты (телефон или e-mail)' : 'Contacts'} *</label><input id="f-contact" name="contact" required minlength="5" autocomplete="email"></div>
    <div class="field"><label for="f-date">${ru ? 'Дата события' : 'Event date'}</label><input id="f-date" name="date" type="date"></div>
    <div class="field"><label for="f-place">${ru ? 'Место события' : 'Event place'}</label><input id="f-place" name="place"></div>
    <div class="field full"><label for="f-desc">${ru ? 'Описание материала' : 'Description'} *</label><textarea id="f-desc" name="desc" rows="6" required minlength="10"></textarea></div>
    <div class="field full"><label for="f-files">${ru ? 'Файлы: текст, фото, видео, документы' : 'Files: text, photo, video, documents'}</label><input id="f-files" name="files" type="file" multiple>
      <small>${ru ? 'Видео — до 200 МБ, PDF и архивы — до 50 МБ, не более 10 файлов.' : 'Video up to 200 MB, PDF and archives up to 50 MB, max 10 files.'}</small></div>
    <div class="full check"><input id="f-consent" type="checkbox" name="consent" required><label for="f-consent">${ru ? `Согласен(на) на обработку персональных данных в соответствии с <a href="${U('/privacy', l)}" target="_blank" rel="noopener">Политикой обработки персональных данных</a>` : `I consent to the processing of personal data under the <a href="${U('/privacy', l)}" target="_blank" rel="noopener">Personal data policy</a>`} *</label></div>
    <div class="full"><button class="btn red" type="submit">${ru ? 'Отправить на модерацию' : 'Send for moderation'}</button></div>
    <div class="full" id="sresult" role="status" aria-live="polite"></div>
  </form>`
}

function privacy(data: SiteData, l: Lang) {
  const S = data.settings
  const f = (v: string, ph: string) => (v ? esc(v) : ph)
  if (l === 'en') return `<div class="prose-page"><p>The operator of personal data is the Regional Branch of the “Movement of the First” in the Donetsk People’s Republic. E-mail: ${f(S.operatorEmail, '[to be filled in]')}.</p><p>We process data sent through the “Submit material” form only to review and publish materials, on the basis of your consent. Data is transferred over HTTPS and stored in the Russian Federation; only authorised editors have access. Rejected submissions are deleted.</p></div>`
  return `<div class="prose-page">
    <h2>1. Оператор</h2><p>Оператором персональных данных является ${f(S.operatorName, 'Региональное отделение «Движения первых» ДНР')} (далее — Оператор). Адрес: ${f(S.operatorAddress, '[заполняет Заказчик]')}. E-mail для обращений: ${f(S.operatorEmail, '[заполняет Заказчик]')}.</p>
    <h2>2. Какие данные обрабатываются</h2><p>При отправке материала через форму «Поделиться материалом»: имя или ФИО автора, контактные данные, описание материала, дата и место события, загруженные файлы. Технические данные: IP-адрес, сведения о браузере, дата и время обращения.</p>
    <h2>3. Цели обработки</h2><p>Рассмотрение и модерация присланных материалов; связь с автором; публикация материала в архиве с указанием авторства по согласию автора; защита формы от автоматизированного спама.</p>
    <h2>4. Правовое основание</h2><p>Согласие субъекта персональных данных (п. 1 ч. 1 ст. 6 Федерального закона от 27.07.2006 № 152-ФЗ «О персональных данных»), выраженное отметкой в форме перед отправкой.</p>
    <h2>5. Хранение и защита</h2><p>Данные передаются по протоколу HTTPS и хранятся на серверах в Российской Федерации. Доступ к ним имеют только уполномоченные администраторы и редакторы. Срок хранения — до достижения целей обработки или отзыва согласия, но не более ${f(S.retention, '[срок утверждает Заказчик]')}.</p>
    <h2>6. Права пользователя</h2><p>Пользователь вправе получить сведения об обработке своих данных, потребовать их уточнения, блокирования или уничтожения, а также отозвать согласие, направив запрос Оператору. Отклонённые модератором материалы и связанные с ними данные удаляются.</p></div>`
}
