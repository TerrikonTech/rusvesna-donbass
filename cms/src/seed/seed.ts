// Первичное наполнение из прототипа: 32 стенда «20:14»/«20:22», 53 события карты, тестовые учётные записи.
// Запуск: npm run seed   (повторный запуск ничего не дублирует; SEED_FORCE=1 — пересоздать материалы и события)
import 'dotenv/config'

import path from 'path'
import { getPayload } from 'payload'
import { fileURLToPath } from 'url'

import config from '../payload.config'
import { paragraphsToLexical } from '../lib/lexical'
import { EVENTS, STANDS } from './legacy-data.js'

const dirname = path.dirname(fileURLToPath(import.meta.url))
const POSTERS = path.resolve(dirname, '../../public')

const payload = await getPayload({ config })

async function ensureUser(email: string | undefined, password: string | undefined, role: 'admin' | 'editor', name: string) {
  if (!email || !password) return payload.logger.warn(`SEED_${role.toUpperCase()}_EMAIL/PASSWORD не заданы — пропускаю`)
  const found = await payload.find({ collection: 'users', where: { email: { equals: email } }, limit: 1 })
  if (found.totalDocs) return payload.logger.info(`Пользователь ${email} уже есть`)
  await payload.create({ collection: 'users', data: { email, password, role, name } })
  payload.logger.info(`Создан ${role}: ${email} (пароль — в .env)`)
}

await ensureUser(process.env.SEED_ADMIN_EMAIL, process.env.SEED_ADMIN_PASSWORD, 'admin', 'Администратор')
await ensureUser(process.env.SEED_EDITOR_EMAIL, process.env.SEED_EDITOR_PASSWORD, 'editor', 'Редактор')

const existing = await payload.count({ collection: 'materials' })
if (existing.totalDocs && !process.env.SEED_FORCE) {
  payload.logger.info(`Материалов уже ${existing.totalDocs} — наполнение пропущено (SEED_FORCE=1 чтобы пересоздать)`)
  process.exit(0)
}
if (process.env.SEED_FORCE) {
  await payload.delete({ collection: 'events', where: { id: { exists: true } } })
  await payload.delete({ collection: 'materials', where: { id: { exists: true } } })
}

const idByStand = new Map<string, number>()
for (const s of STANDS as Array<Record<string, any>>) {
  const poster = await payload.create({
    collection: 'media',
    data: { alt: s.t, credit: 'Выставка «20:14», РО «Движение первых» ДНР' },
    filePath: path.join(POSTERS, s.img),
  })
  const doc = await payload.create({
    collection: 'materials',
    locale: 'ru',
    data: {
      title: s.t,
      slug: s.slug,
      type: s.type,
      date: s.date,
      region: s.region,
      excerpt: s.text,
      body: paragraphsToLexical(s.text),
      poster: poster.id,
      stand: { year: String(s.y) as '2014' | '2022', number: s.n },
      source: 'Тексты стендов выставки «20:14» / «20:22»',
      _status: 'published',
    },
  })
  // английские заголовки — в локаль en того же документа
  if (s.tEn) await payload.update({ collection: 'materials', id: doc.id, locale: 'en', data: { title: s.tEn, _status: 'published' } })
  idByStand.set(s.id, Number(doc.id))
  payload.logger.info(`Материал: ${s.t}`)
}

for (const e of EVENTS as Array<Record<string, any>>) {
  await payload.create({
    collection: 'events',
    locale: 'ru',
    data: { title: e.t, date: e.date, place: e.place, region: e.region, lat: e.lat, lon: e.lon, material: idByStand.get(e.stand) },
  })
}
payload.logger.info(`Готово: ${STANDS.length} материалов, ${EVENTS.length} событий`)
process.exit(0)
