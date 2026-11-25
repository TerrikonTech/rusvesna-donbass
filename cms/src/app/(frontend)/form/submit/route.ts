import { getPayloadClient } from '../../../../frontend/data'
import { checkFileSize, isAllowedMime, LIMITS } from '../../../../lib/limits'

// Приём материалов из формы «Прислать материал».
// Защита от спама: скрытое поле-ловушка, минимальное время заполнения, лимит заявок с IP,
// при наличии ключа — Яндекс SmartCaptcha. Всё сохраняется со статусом «Новая» на модерацию.

const hits = new Map<string, number[]>()
const WINDOW = 10 * 60 * 1000
const MAX_PER_WINDOW = 5

function rateLimited(ip: string) {
  const now = Date.now()
  const list = (hits.get(ip) || []).filter((t) => now - t < WINDOW)
  list.push(now)
  hits.set(ip, list)
  return list.length > MAX_PER_WINDOW
}

async function captchaOk(token: string, ip: string) {
  const key = process.env.SMARTCAPTCHA_SERVER_KEY
  if (!key) return true
  if (!token) return false
  try {
    const r = await fetch(`https://smartcaptcha.yandexcloud.net/validate?secret=${encodeURIComponent(key)}&token=${encodeURIComponent(token)}&ip=${encodeURIComponent(ip)}`)
    return (await r.json()).status === 'ok'
  } catch {
    return false
  }
}

const fail = (error: string, status = 400) => Response.json({ ok: false, error }, { status })
const str = (v: FormDataEntryValue | null, max: number) => String(v ?? '').trim().slice(0, max)

export async function POST(req: Request) {
  const ip = (req.headers.get('x-forwarded-for') || '').split(',')[0].trim() || req.headers.get('x-real-ip') || 'local'
  if (rateLimited(ip)) return fail('Слишком много отправок. Попробуйте через 10 минут.', 429)

  let form: FormData
  try {
    form = await req.formData()
  } catch {
    return fail('Не удалось прочитать форму')
  }

  // ловушка: это поле скрыто от людей, его заполняют только боты — притворяемся, что всё хорошо
  if (str(form.get('website'), 200)) return Response.json({ ok: true })
  const startedAt = Number(form.get('ts') || 0)
  if (!startedAt || Date.now() - startedAt < 3000) return fail('Форма отправлена слишком быстро. Попробуйте ещё раз.')
  if (!(await captchaOk(str(form.get('smart-token'), 2000), ip))) return fail('Подтвердите, что вы не робот.')

  const name = str(form.get('name'), 200)
  const contact = str(form.get('contact'), 200)
  const description = str(form.get('desc'), 10000)
  const eventPlace = str(form.get('place'), 200)
  const eventDate = str(form.get('date'), 10)
  const locale = str(form.get('locale'), 2) === 'en' ? 'en' : 'ru'
  if (form.get('consent') !== 'on') return fail('Нужно согласие на обработку персональных данных.')
  if (name.length < 2 || contact.length < 5 || description.length < 10) return fail('Заполните имя, контакты и описание материала.')

  const files = form.getAll('files').filter((f): f is File => typeof f === 'object' && f !== null && 'arrayBuffer' in f && f.size > 0)
  if (files.length > LIMITS.filesPerSubmission) return fail(`Не более ${LIMITS.filesPerSubmission} файлов в одной заявке.`)
  for (const f of files) {
    const mime = f.type || 'application/octet-stream'
    if (!isAllowedMime(mime)) return fail(`Файл «${f.name}»: такой формат не принимается.`)
    const err = checkFileSize(mime, f.size)
    if (err) return fail(`Файл «${f.name}»: ${err}.`, 413)
  }

  const payload = await getPayloadClient()
  const fileIds: number[] = []
  try {
    for (const f of files) {
      const doc = await payload.create({
        collection: 'submission-files',
        overrideAccess: true,
        data: {},
        file: { data: Buffer.from(await f.arrayBuffer()), mimetype: f.type || 'application/octet-stream', name: f.name, size: f.size },
      })
      fileIds.push(Number(doc.id))
    }
    await payload.create({
      collection: 'submissions',
      overrideAccess: true,
      data: {
        status: 'new',
        name,
        contact,
        description,
        eventPlace,
        eventDate: /^\d{4}-\d{2}-\d{2}$/.test(eventDate) ? eventDate : undefined,
        files: fileIds,
        meta: { consent: true, consentAt: new Date().toISOString(), locale, ip, userAgent: str(req.headers.get('user-agent'), 300) },
      },
    })
  } catch (e) {
    // не оставляем «осиротевшие» файлы, если заявка не сохранилась
    if (fileIds.length) await payload.delete({ collection: 'submission-files', where: { id: { in: fileIds } }, overrideAccess: true }).catch(() => {})
    payload.logger.error(e)
    return fail('Не удалось сохранить заявку. Попробуйте позже.', 500)
  }
  return Response.json({ ok: true })
}
