import { getSiteData } from '../../../frontend/data'

// карта сайта строится из базы при каждом запросе, а не один раз при сборке
export const dynamic = 'force-dynamic'

const PAGES = ['/', '/chronology', '/sources', '/testimonies', '/geography', '/media', '/analytics', '/about', '/submit', '/privacy']

export async function GET(req: Request) {
  const base = (process.env.SITE_URL || new URL(req.url).origin).replace(/\/$/, '')
  const { stands } = await getSiteData()
  const en = (p: string) => (p === '/' ? '/en' : '/en' + p)
  const today = new Date().toISOString().slice(0, 10)
  const all = [...PAGES, ...stands.map((s) => `/material/${s.slug}`)]
  const urls = all.flatMap((p) =>
    [p, en(p)].map(
      (u) => `  <url>
    <loc>${base}${u}</loc>
    <lastmod>${today}</lastmod>
    <xhtml:link rel="alternate" hreflang="ru" href="${base}${p}"/>
    <xhtml:link rel="alternate" hreflang="en" href="${base}${en(p)}"/>
    <changefreq>${p.startsWith('/material') ? 'monthly' : 'weekly'}</changefreq>
    <priority>${p === '/' ? '1.0' : p.startsWith('/material') ? '0.6' : '0.8'}</priority>
  </url>`,
    ),
  )
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${urls.join('\n')}
</urlset>
`
  return new Response(xml, { headers: { 'content-type': 'application/xml; charset=utf-8', 'cache-control': 'public, max-age=3600' } })
}
