import config from '@payload-config'
import { getPayload } from 'payload'

import { cached } from '../lib/cache'

type Loc = { ru?: string | null; en?: string | null } | string | null | undefined
const ru = (v: Loc) => (typeof v === 'string' ? v : v?.ru || v?.en || '')
const en = (v: Loc) => (typeof v === 'string' ? '' : v?.en || '')

type MediaDoc = { filename?: string | null; url?: string | null; sizes?: Record<string, { url?: string | null }> } | null | undefined
const img = (m: MediaDoc | number | string) => {
  if (typeof m !== 'object' || !m) return ''
  const filename = m.filename === 'p2014_1-1.jpg' ? 'p2014_1.jpg' : m.filename
  if (filename && /^p20(?:14|22)_\d+(?:-\d+)?\.jpg$/.test(filename)) return `/assets/posters/${filename}`
  return m.sizes?.card?.url || m.url || ''
}

export type SiteStand = {
  id: string; slug: string; y: number; n: number; t: string; tEn: string; type: string; date: string
  region: string; place: string; text: string; textEn: string; img: string; idx: number
}
export type SiteEvent = {
  id: number; dbId: string; date: string; t: string; tEn: string; place: string; region: string
  lat: number; lon: number; stand: string; d: string
}
export type SiteData = {
  stands: SiteStand[]
  events: SiteEvent[]
  testimonies: { who: string; where: string; q: string; qEn: string; slug: string }[]
  settings: { operatorName: string; operatorAddress: string; operatorEmail: string; retention: string; policyDate: string }
}

export const getPayloadClient = () => getPayload({ config })

/** Всё опубликованное содержимое сайта одним объектом (кэшируется до первого изменения в CMS). */
export const getSiteData = () =>
  cached<SiteData>('site', async () => {
    const payload = await getPayloadClient()
    const [mats, evs, settings] = await Promise.all([
      payload.find({ collection: 'materials', locale: 'all', depth: 1, limit: 2000, sort: 'date', where: { _status: { equals: 'published' } }, pagination: false }),
      payload.find({ collection: 'events', locale: 'all', depth: 0, limit: 2000, sort: 'date', pagination: false }),
      payload.findGlobal({ slug: 'settings', locale: 'ru' }),
    ])

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const stands: SiteStand[] = mats.docs.map((m: any, i) => {
      const year = new Date(m.date).getFullYear()
      return {
        id: String(m.id),
        slug: m.slug,
        y: Number(m.stand?.year) || (year < 2022 ? 2014 : 2022),
        n: m.stand?.number || i + 1,
        t: ru(m.title),
        tEn: en(m.title),
        type: m.type,
        date: String(m.date).slice(0, 10),
        region: m.region,
        place: ru(m.place),
        text: ru(m.excerpt),
        textEn: en(m.excerpt),
        img: img(m.poster) || '/assets/posters/p2014_1.jpg',
        idx: i,
      }
    })
    const known = new Set(stands.map((s) => s.id))

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const events: SiteEvent[] = evs.docs.map((e: any, i) => {
      const mid = e.material ? String(typeof e.material === 'object' ? e.material.id : e.material) : ''
      return {
        id: i, dbId: String(e.id), date: String(e.date).slice(0, 10), t: ru(e.title), tEn: en(e.title),
        place: ru(e.place), region: e.region, lat: e.lat, lon: e.lon, stand: known.has(mid) ? mid : '', d: ru(e.description),
      }
    })

    const testimonies = mats.docs
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      .filter((m: any) => m.type === 'witness' && ru(m.witness?.quote))
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      .map((m: any) => ({ who: [m.witness?.author, ru(m.witness?.role)].filter(Boolean).join(', '), where: ru(m.place), q: ru(m.witness.quote), qEn: en(m.witness.quote), slug: m.slug }))

    return {
      stands,
      events,
      testimonies,
      settings: {
        operatorName: settings.operatorName || '',
        operatorAddress: settings.operatorAddress || '',
        operatorEmail: settings.operatorEmail || '',
        retention: settings.retention || '',
        policyDate: settings.policyDate ? String(settings.policyDate).slice(0, 10) : '',
      },
    }
  })

/** Полный текст материала в HTML на обоих языках. */
export const getMaterialHtml = (id: string) =>
  cached(`html:${id}`, async () => {
    const { convertLexicalToHTML } = await import('@payloadcms/richtext-lexical/html')
    const payload = await getPayloadClient()
    const doc = await payload.findByID({ collection: 'materials', id, locale: 'all', depth: 0, disableErrors: true })
    if (!doc || doc._status !== 'published') return null
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const body = doc.body as any
    const toHtml = (d: unknown) => (d && typeof d === 'object' && 'root' in d ? convertLexicalToHTML({ data: d as never }) : '')
    return { ru: toHtml(body?.ru ?? body), en: toHtml(body?.en) }
  })
