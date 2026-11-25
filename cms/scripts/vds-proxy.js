// Публичная точка показа сайта на NL-VDS: http://31.77.76.226:8814 → обратный SSH-туннель → ПК Олега :3000.
// Тяжёлое и неизменяемое (картинки, плитки карты, шрифты, скрипты сборки) кэшируется здесь, на диске VDS:
// через медленный туннель идёт только первый запрос, дальше всё отдаётся прямо из дата-центра.
// Запуск на VDS:  systemd-run --unit rv-proxy --property=Restart=always node /opt/rv-proxy/vds-proxy.js
// Остановка:      systemctl stop rv-proxy        Сброс кэша: rm -rf /opt/rv-proxy/cache
const http = require('http')
const fs = require('fs')
const path = require('path')
const crypto = require('crypto')
const zlib = require('zlib')

const PORT = 8814
const UPSTREAM = { host: '127.0.0.1', port: 18300 } // сюда ssh -R пробрасывает локальный Next.js
const CACHE_DIR = '/opt/rv-proxy/cache'

// что кэшируем и на сколько (секунды). Файлы медиатеки и плитки не меняются — храним «навсегда».
const RULES = [
  [/^\/api\/media\/file\//, 365 * 86400],
  [/^\/rv-tiles\//, 365 * 86400],
  [/^\/_next\/static\//, 365 * 86400],
  [/^\/assets\//, 86400],
  [/^\/(css|js)\//, 120], // их ещё правят — держим недолго
  [/^\/favicon\.svg$/, 86400],
  [/^\/rv-api\/material\//, 300],
  // страницы сайта — на минуту (правки из CMS появляются с задержкой до 60 с); админку, API и форму не кэшируем
  [/^\/(?!admin|api\/|form\/|rv-api\/)/, 60],
]
const ttlFor = (url) => (RULES.find(([re]) => re.test(url.split('?')[0])) || [])[1]
const keyFor = (url) => crypto.createHash('sha1').update(url).digest('hex')

fs.mkdirSync(CACHE_DIR, { recursive: true })

function fromCache(url, ttl) {
  const base = path.join(CACHE_DIR, keyFor(url))
  try {
    const meta = JSON.parse(fs.readFileSync(base + '.json', 'utf8'))
    // устаревшее не выбрасываем: отдаём сразу, а свежую копию тянем в фоне (stale-while-revalidate)
    return { meta, body: fs.readFileSync(base + '.bin'), stale: Date.now() - meta.at > ttl * 1000 }
  } catch {
    return null
  }
}

function toCache(url, status, headers, body) {
  const base = path.join(CACHE_DIR, keyFor(url))
  const keep = {}
  for (const h of ['content-type', 'content-encoding', 'last-modified', 'etag']) if (headers[h]) keep[h] = headers[h]
  fs.writeFile(base + '.bin', body, () => fs.writeFile(base + '.json', JSON.stringify({ at: Date.now(), status, headers: keep }), () => {}))
}

// Плитки карты, рельеф и шрифты VDS берёт сама у источников — не через туннель (то же, что /rv-tiles в Next).
let omtTemplate = null
async function tileUpstream(url) {
  const m = url.split('?')[0].match(/^\/rv-tiles\/(omt|dem|fonts)\/(.+)$/)
  if (!m) return null
  const [, kind, rest] = m
  const p = rest.split('/')
  if (kind === 'omt' && p.length === 3) {
    if (!omtTemplate || Date.now() - omtTemplate.at > 86400000) {
      const tj = await (await fetch('https://tiles.openfreemap.org/planet')).json()
      omtTemplate = { url: tj.tiles[0], at: Date.now() }
    }
    return { src: omtTemplate.url.replace('{z}', p[0]).replace('{x}', p[1]).replace('{y}', p[2].replace('.pbf', '')), gz: true, type: 'application/x-protobuf' }
  }
  if (kind === 'dem' && p.length === 3) return { src: `https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${rest}`, gz: false, type: 'image/png' }
  if (kind === 'fonts' && p.length === 2) return { src: `https://tiles.openfreemap.org/fonts/${p[0]}/${p[1]}`, gz: true, type: 'application/x-protobuf' }
  return null
}

async function serveTile(req, res, t) {
  const r = await fetch(t.src).catch(() => null)
  if (!r || r.status === 204 || r.status === 404) {
    res.writeHead(204, { 'cache-control': 'public, max-age=86400' })
    return res.end()
  }
  if (!r.ok) return fail(res)
  let body = Buffer.from(await r.arrayBuffer())
  const headers = { 'content-type': t.type }
  if (t.gz) { body = zlib.gzipSync(body, { level: 6 }); headers['content-encoding'] = 'gzip' }
  toCache(req.url, 200, headers, body)
  res.writeHead(200, { ...headers, 'cache-control': 'public, max-age=86400', 'content-length': body.length, 'x-rv-cache': 'MISS-DIRECT' })
  res.end(body)
}

// фоновое обновление устаревшей копии (по одному запросу на адрес)
const refreshing = new Set()
function refresh(url) {
  if (refreshing.has(url)) return
  refreshing.add(url)
  const done = () => refreshing.delete(url)
  if (url.startsWith('/rv-tiles/')) return tileUpstream(url).then((t) => t && fetch(t.src)).finally(done).catch(done)
  const up = http.request({ ...UPSTREAM, method: 'GET', path: url, headers: { 'accept-encoding': 'gzip' } }, (r) => {
    const chunks = []
    r.on('data', (c) => chunks.push(c))
    r.on('end', () => { if (r.statusCode === 200) toCache(url, 200, r.headers, Buffer.concat(chunks)); done() })
    r.on('error', done)
  })
  up.setTimeout(60000, () => up.destroy())
  up.on('error', done)
  up.end()
}

function fail(res) {
  if (!res.headersSent) res.writeHead(502, { 'content-type': 'text/html; charset=utf-8' })
  res.end('<h1 style="font-family:sans-serif">Сайт временно недоступен — сервер переподключается, обновите страницу через минуту.</h1>')
}

// Порт 8815 — отдельная ссылка на версию без 3D: адреса страниц получают префикс /classic,
// а общие файлы (картинки, плитки, API, форма) идут как есть.
const CLASSIC_PORT = 8815
const SHARED = /^\/(classic(\/|$)|api\/|admin|_next\/|assets\/|css\/|js\/|rv-tiles\/|rv-api\/|form\/|favicon|sitemap|robots)/
const toClassic = (url) => (SHARED.test(url) ? url : '/classic' + (url === '/' ? '' : url))

function handle(req, res) {
    const ttl = req.method === 'GET' ? ttlFor(req.url) : undefined
    const headers = { ...req.headers, 'x-forwarded-for': req.socket.remoteAddress }

    if (ttl) {
      const hit = fromCache(req.url, ttl)
      if (hit) {
        res.writeHead(hit.meta.status, { ...hit.meta.headers, 'cache-control': `public, max-age=${Math.min(ttl, 86400)}`, 'x-rv-cache': hit.stale ? 'STALE' : 'HIT' })
        res.end(hit.body)
        if (hit.stale) refresh(req.url)
        return
      }
      if (req.url.startsWith('/rv-tiles/')) {
        return tileUpstream(req.url).then((t) => (t ? serveTile(req, res, t) : fail(res))).catch(() => fail(res))
      }
      // в кэш кладём сжатый вариант, браузеры его принимают
      headers['accept-encoding'] = 'gzip'
    }

    const up = http.request({ ...UPSTREAM, method: req.method, path: req.url, headers }, (r) => {
      if (!ttl || r.statusCode !== 200) {
        res.writeHead(r.statusCode, r.headers)
        return r.pipe(res)
      }
      const chunks = []
      r.on('data', (c) => chunks.push(c))
      r.on('end', () => {
        const body = Buffer.concat(chunks)
        toCache(req.url, r.statusCode, r.headers, body)
        const out = { ...r.headers, 'cache-control': `public, max-age=${Math.min(ttl, 86400)}`, 'x-rv-cache': 'MISS' }
        delete out['transfer-encoding']
        out['content-length'] = body.length
        res.writeHead(r.statusCode, out)
        res.end(body)
      })
      r.on('error', () => fail(res))
    })
    up.setTimeout(120000, () => up.destroy())
    up.on('error', () => fail(res))
    req.pipe(up)
}

http.createServer(handle).listen(PORT, '0.0.0.0', () => console.log('rv-proxy on', PORT))
http
  .createServer((req, res) => {
    req.url = toClassic(req.url)
    handle(req, res)
  })
  .listen(CLASSIC_PORT, '0.0.0.0', () => console.log('rv-proxy (classic) on', CLASSIC_PORT))
