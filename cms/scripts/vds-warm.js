// Прогрев кэша прокси на VDS: все файлы медиатеки (во всех размерах), плитки карты региона, статика.
// Запуск на VDS: node /opt/rv-proxy/vds-warm.js
const BASE = 'http://127.0.0.1:8814'
const BBOX = { w: 29.4, s: 44.2, e: 40.6, n: 50.8 }

const lon2x = (lon, z) => Math.floor(((lon + 180) / 360) * 2 ** z)
const lat2y = (lat, z) => { const r = (lat * Math.PI) / 180; return Math.floor(((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * 2 ** z) }

;(async () => {
  const urls = ['/css/style.css', '/js/app.js', '/js/data.js', '/js/scene.js', '/js/map.js', '/assets/regions.json',
    '/assets/brand/logo-2014.png', '/assets/brand/bg-archive.jpg', '/assets/brand/stands-boulevard.jpg', '/favicon.svg']
  for (const f of ['Noto%20Sans%20Regular', 'Noto%20Sans%20Bold']) for (const r of ['0-255', '1024-1279']) urls.push(`/rv-tiles/fonts/${f}/${r}.pbf`)

  const media = await (await fetch(BASE + '/api/media?limit=1000&depth=0&pagination=false')).json()
  // сначала то, что видно сразу (карточки и 3D), потом превью; оригиналы на сайте не показываются
  for (const m of media.docs) if (m.sizes?.card?.url) urls.push(m.sizes.card.url)
  for (const m of media.docs) if (m.sizes?.thumb?.url) urls.push(m.sizes.thumb.url)
  for (let z = 4; z <= 10; z++)
    for (let x = lon2x(BBOX.w, z); x <= lon2x(BBOX.e, z); x++)
      for (let y = lat2y(BBOX.n, z); y <= lat2y(BBOX.s, z); y++) {
        urls.push(`/rv-tiles/omt/${z}/${x}/${y}.pbf`)
        if (z <= 9) urls.push(`/rv-tiles/dem/${z}/${x}/${y}.png`)
      }

  const queue = urls.map((u) => (u.startsWith('http') ? new URL(u).pathname : u))
  let done = 0, miss = 0, fail = 0
  await Promise.all(Array.from({ length: 10 }, async () => {
    for (let u = queue.shift(); u; u = queue.shift()) {
      try {
        const r = await fetch(BASE + u, { headers: { 'accept-encoding': 'gzip' } })
        await r.arrayBuffer()
        if (r.headers.get('x-rv-cache') === 'MISS') miss++
        if (r.status >= 500) fail++
      } catch { fail++ }
      if (++done % 300 === 0) console.log(`${done}/${urls.length}`)
    }
  }))
  console.log(`Готово: ${done} файлов, скачано через туннель ${miss}, ошибок ${fail}`)
})()
