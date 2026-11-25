import { renderClassic } from '../../../classic/render'
import { renderPage } from '../../../frontend/render'

// Все страницы сайта (/, /sources, /material/…, /en/…) отдаются готовым HTML.
// /classic/… — версия строго по ТЗ без 3D (src/classic/render.ts).
// /admin и /api обслуживает Payload — у этих маршрутов приоритет выше.
export async function GET(req: Request) {
  const url = new URL(req.url)
  const isClassic = url.pathname === '/classic' || url.pathname.startsWith('/classic/')
  const { status, html } = await (isClassic ? renderClassic(url, url.origin) : renderPage(url, url.origin))
  return new Response(html, {
    status,
    headers: {
      'content-type': 'text/html; charset=utf-8',
      'cache-control': 'public, max-age=0, s-maxage=60, stale-while-revalidate=300',
    },
  })
}
