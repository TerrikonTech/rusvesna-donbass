import { getMaterialHtml } from '../../../../../frontend/data'

// Полный текст материала для перехода между страницами без перезагрузки
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const html = await getMaterialHtml(id)
  if (!html) return Response.json({ error: 'not found' }, { status: 404 })
  return Response.json(html, { headers: { 'cache-control': 'public, max-age=60' } })
}
