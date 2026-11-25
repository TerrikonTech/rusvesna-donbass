// Прогрев кэша карты для региона (ДНР, ЛНР, Крым, Херсон, Запорожье, Харьков, Одесса).
// Запуск при работающем сервере: node scripts/warm-tiles.mjs [http://localhost:3000]
const BASE = process.argv[2] || 'http://localhost:3000'
const BBOX = { w: 29.4, s: 44.2, e: 40.6, n: 50.8 }
const FONTS = ['Noto Sans Regular', 'Noto Sans Bold']
const RANGES = ['0-255', '1024-1279'] // латиница и кириллица

const lon2x = (lon, z) => Math.floor(((lon + 180) / 360) * 2 ** z)
const lat2y = (lat, z) => {
  const r = (lat * Math.PI) / 180
  return Math.floor(((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * 2 ** z)
}

const urls = []
for (const f of FONTS) for (const r of RANGES) urls.push(`/rv-tiles/fonts/${encodeURIComponent(f)}/${r}.pbf`)
for (let z = 4; z <= 10; z++) {
  for (let x = lon2x(BBOX.w, z); x <= lon2x(BBOX.e, z); x++) {
    for (let y = lat2y(BBOX.n, z); y <= lat2y(BBOX.s, z); y++) {
      urls.push(`/rv-tiles/omt/${z}/${x}/${y}.pbf`)
      if (z <= 9) urls.push(`/rv-tiles/dem/${z}/${x}/${y}.png`)
    }
  }
}

let done = 0, failed = 0
const queue = [...urls]
await Promise.all(
  Array.from({ length: 12 }, async () => {
    for (let u = queue.shift(); u; u = queue.shift()) {
      const r = await fetch(BASE + u).catch(() => null)
      if (!r || r.status >= 500) failed++
      done++
      if (done % 200 === 0) console.log(`${done}/${urls.length}`)
    }
  }),
)
console.log(`Готово: ${done} запросов, ошибок ${failed}`)
