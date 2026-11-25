import { renderClassic } from '../../../classic/render'

// Публичная демонстрационная версия использует только классический рендер без 3D.
// /admin и /api обслуживает Payload — у этих маршрутов приоритет выше.
export async function GET(req: Request) {
  const url = new URL(req.url)
  const { status, html } = await renderClassic(url, url.origin)
  return new Response(html, {
    status,
    headers: {
      'content-type': 'text/html; charset=utf-8',
      'cache-control': 'public, max-age=0, s-maxage=60, stale-while-revalidate=300',
    },
  })
}
