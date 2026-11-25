export function GET(req: Request) {
  const base = (process.env.SITE_URL || new URL(req.url).origin).replace(/\/$/, '')
  const body = `User-agent: *
Allow: /
Disallow: /admin
Disallow: /api/
Disallow: /rv-api/
Disallow: /form/
Disallow: /search
Disallow: /en/search

User-agent: Yandex
Allow: /
Disallow: /admin
Disallow: /api/
Disallow: /rv-api/
Disallow: /form/
Disallow: /search
Disallow: /en/search
Clean-param: q /search

Sitemap: ${base}/sitemap.xml
`
  return new Response(body, { headers: { 'content-type': 'text/plain; charset=utf-8' } })
}
