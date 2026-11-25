import fs from 'fs/promises'
import path from 'path'
import { gunzipSync, gzipSync } from 'zlib'

// Плитки карты, рельеф и шрифты подписей отдаём со своего сервера.
// Первый запрос идёт к источнику, ответ кладём в кэш на диске — дальше всё отдаётся локально,
// сайт не зависит от скорости OpenFreeMap и Amazon S3 у посетителя.
//   /rv-tiles/omt/{z}/{x}/{y}.pbf         — векторная подложка OpenFreeMap (OpenMapTiles)
//   /rv-tiles/dem/{z}/{x}/{y}.png         — рельеф (terrarium, AWS Open Data)
//   /rv-tiles/fonts/{fontstack}/{range}.pbf — шрифты подписей

// turbopackIgnore: кэш — данные на диске, а не часть сборки (иначе сборщик тянет все файлы плиток)
const CACHE_DIR = path.resolve(/* turbopackIgnore: true */ process.cwd(), 'uploads/tile-cache')
const OMT_TILEJSON = 'https://tiles.openfreemap.org/planet'
let omtTemplate: { url: string; at: number } | null = null

async function omtUrl(z: string, x: string, y: string) {
  // OpenFreeMap меняет версию набора плиток; берём актуальный шаблон из tilejson раз в сутки
  if (!omtTemplate || Date.now() - omtTemplate.at > 24 * 3600 * 1000) {
    const tj = await (await fetch(OMT_TILEJSON)).json()
    omtTemplate = { url: tj.tiles[0], at: Date.now() }
  }
  return omtTemplate.url.replace('{z}', z).replace('{x}', x).replace('{y}', y)
}

const TYPES: Record<string, string> = { pbf: 'application/x-protobuf', png: 'image/png' }
const valid = (s: string) => /^[\w .,+-]+$/.test(s)

// векторные плитки и шрифты храним и отдаём сжатыми gzip: они ужимаются в 3–4 раза
// (Next сам не сжимает application/x-protobuf); PNG рельефа уже сжат
const GZIP = new Set(['omt', 'fonts'])

function respond(buf: Uint8Array, gz: boolean, acceptsGzip: boolean, headers: Record<string, string>) {
  if (!gz) return new Response(new Uint8Array(buf), { headers })
  if (acceptsGzip) return new Response(new Uint8Array(buf), { headers: { ...headers, 'content-encoding': 'gzip', vary: 'accept-encoding' } })
  return new Response(new Uint8Array(gunzipSync(buf)), { headers })
}

export async function GET(req: Request, { params }: { params: Promise<{ path: string[] }> }) {
  const acceptsGzip = /\bgzip\b/.test(req.headers.get('accept-encoding') || '')
  const parts = (await params).path.map(decodeURIComponent)
  if (!parts.every(valid)) return new Response('bad path', { status: 400 })
  const [kind, ...rest] = parts
  const file = rest[rest.length - 1] || ''
  const ext = file.split('.').pop() || ''

  let upstream: string
  if (kind === 'omt' && rest.length === 3) upstream = await omtUrl(rest[0], rest[1], file.replace('.pbf', ''))
  else if (kind === 'dem' && rest.length === 3) upstream = `https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${rest[0]}/${rest[1]}/${file}`
  else if (kind === 'fonts' && rest.length === 2) upstream = `https://tiles.openfreemap.org/fonts/${encodeURIComponent(rest[0])}/${file}`
  else return new Response('not found', { status: 404 })

  const gz = GZIP.has(kind)
  const rawFile = path.join(CACHE_DIR, kind, ...rest)
  const cacheFile = gz ? rawFile + '.gz' : rawFile
  const headers: Record<string, string> = {
    'content-type': TYPES[ext] || 'application/octet-stream',
    'cache-control': 'public, max-age=2592000, immutable',
    'access-control-allow-origin': '*',
  }

  try {
    return respond(await fs.readFile(cacheFile), gz, acceptsGzip, headers)
  } catch {
    /* сжатой копии нет */
  }
  if (gz) {
    // плитка, закэшированная до появления сжатия: сжимаем один раз и сохраняем рядом
    try {
      const packed = gzipSync(await fs.readFile(rawFile), { level: 6 })
      await fs.writeFile(cacheFile, packed).catch(() => {})
      return respond(packed, gz, acceptsGzip, headers)
    } catch {
      /* в кэше нет — идём к источнику */
    }
  }

  const r = await fetch(upstream).catch(() => null)
  // пустая плитка (море, край карты) — нормальная ситуация, отдаём пустой ответ
  if (!r || r.status === 204 || r.status === 404) return new Response(null, { status: 204, headers })
  if (!r.ok) return new Response('upstream error', { status: 502 })
  const raw = new Uint8Array(await r.arrayBuffer())
  const stored = gz ? new Uint8Array(gzipSync(raw, { level: 6 })) : raw
  await fs.mkdir(path.dirname(cacheFile), { recursive: true }).catch(() => {})
  await fs.writeFile(cacheFile, stored).catch(() => {})
  return respond(stored, gz, acceptsGzip, headers)
}
