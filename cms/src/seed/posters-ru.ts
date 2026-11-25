// Русские макеты стендов из «Презентация макеты 2014.pdf» вместо испанской (аргентинской) версии.
// Плакаты лежат в RU_POSTERS как 2014_01.jpg … 2022_16.jpg в порядке стендов выставки.
// Запуск: npm run payload run src/seed/posters-ru.ts   (повторный запуск безопасен)
import 'dotenv/config'

import path from 'path'
import { getPayload } from 'payload'

import config from '../payload.config'
import { paragraphsToLexical } from '../lib/lexical'

const RU_POSTERS = process.env.RU_POSTERS || 'D:/CLAUDE_FILES/rv-src/posters-ru'
const file = (year: string, n: number) => path.join(RU_POSTERS, `${year}_${String(n).padStart(2, '0')}.jpg`)

const payload = await getPayload({ config })

// В прототипе стенды 20:14 нумеровались иначе: «20:14» и «2014 — год русского Донбасса» — это один стенд №1,
// а стенда «АТО» (№9) не было. Настоящий номер стенда по прежнему номеру:
const real2014 = (n: number) => (n <= 2 ? 1 : n <= 9 ? n - 1 : n)

const { docs } = await payload.find({ collection: 'materials', limit: 500, depth: 0, pagination: false, draft: true })

// новый файл на каждый материал (у стендов №1 общий плакат, а имена файлов в медиатеке уникальны),
// старый испанский плакат удаляем
async function setPoster(materialId: number, posterId: unknown, filePath: string, alt: string) {
  const old = typeof posterId === 'number' ? await payload.findByID({ collection: 'media', id: posterId, disableErrors: true }) : null
  if (old?.filename?.startsWith(path.basename(filePath, '.jpg'))) return // уже русский
  const m = await payload.create({ collection: 'media', filePath, data: { alt, credit: 'Выставка «20:14», РО «Движение первых» ДНР' } })
  await payload.update({ collection: 'materials', id: materialId, data: { poster: m.id } })
  if (old) await payload.delete({ collection: 'media', id: old.id })
}

for (const m of docs) {
  const year = m.stand?.year
  // исходный номер из прототипа хранится в адресе (2014-08-…): так повторный запуск не сдвинет номер дважды
  const num = Number(m.slug?.slice(5, 7)) || m.stand?.number
  if (!year || !num || m.slug === '2014-09-ato-tochka-nevozvrata') continue

  // 16-й стенд «20:22» в русской версии — «Молодёжь»; аргентинскую замену выносим отдельным материалом
  if (year === '2022' && num === 16 && m.slug?.startsWith('2022-16-argentina')) {
    const arg = await payload.create({
      collection: 'media',
      filePath: path.resolve('public/assets/posters/p2022_16.jpg'),
      data: { alt: 'Аргентина и ДНР: начало международного сотрудничества (испанская версия стенда)' },
    })
    await payload.create({
      collection: 'materials',
      locale: 'ru',
      data: {
        title: 'Аргентина и ДНР: начало международного сотрудничества',
        type: 'analysis',
        date: '2026-09-17',
        region: 'dnr',
        excerpt: m.excerpt as string,
        body: paragraphsToLexical(String(m.excerpt || '')),
        poster: arg.id,
        source: 'Стенд для выставки «20:14» в Аргентине (испанская версия)',
        _status: 'published',
      },
    })
    const youth =
      'Донецкая Народная Республика — это не просто край угля, терриконов и испытаний, связанных с постоянными обстрелами. Это земля, где, несмотря на все трудности, живёт дух созидания, надежды и молодёжных инициатив.\n' +
      'С осени 2022 года молодёжная политика ДНР перешла на новый уровень — от отдельных мероприятий к комплексной, стратегически выстроенной системе, нацеленной на раскрытие потенциала молодого поколения и его интеграцию в социально-экономическое развитие Республики.\n' +
      'Был принят закон «О молодёжной политике» № 415-IIНС от 20.09.2022, а также создано Министерство молодёжной политики (Указ Главы от 29.09.2022 № 693).\n' +
      '«В мире трудно отыскать более сознательную, инициативную и неравнодушную молодёжь, чем у нас в Донбассе», — Глава ДНР Денис Пушилин.'
    await payload.update({
      collection: 'materials',
      id: m.id,
      locale: 'ru',
      data: { title: 'Молодёжь и новые возможности', slug: '2022-16-molodyozh-i-novye-vozmozhnosti', type: 'media', date: '2022-09-29', excerpt: youth.split('\n')[1], body: paragraphsToLexical(youth), _status: 'published' },
    })
    await payload.update({ collection: 'materials', id: m.id, locale: 'en', data: { title: 'Youth and new opportunities', _status: 'published' } })
    // событие про меморандум с Аргентиной теперь ведёт на отдельный материал
    const argMat = await payload.find({ collection: 'materials', where: { slug: { like: 'argentina' } }, limit: 1 })
    if (argMat.docs[0]) await payload.update({ collection: 'events', where: { title: { like: 'Аргентин' } }, data: { material: argMat.docs[0].id } })
  }

  const realNum = year === '2014' ? real2014(num) : num
  await setPoster(m.id as number, m.poster, file(year, realNum), String(m.title))
  if (realNum !== m.stand?.number) await payload.update({ collection: 'materials', id: m.id, data: { stand: { year, number: realNum } } })
  payload.logger.info(`${year} №${realNum}: ${m.title}`)
}

// Стенд №9 «АТО: точка невозврата» — в прототипе его не было
const ato = await payload.find({ collection: 'materials', where: { slug: { equals: '2014-09-ato-tochka-nevozvrata' } }, limit: 1 })
if (!ato.totalDocs) {
  const text =
    '13 апреля 2014 года, в условиях политической нестабильности и беззакония, Александр Турчинов, исполняющий обязанности главы Украины, объявил о начале так называемой «антитеррористической операции» в Донбассе. Однако за этой формулировкой скрывалась не борьба с терроризмом, а жестокая военная агрессия против собственного народа, против мирных граждан, которые всего лишь стремились к справедливости и защите своих прав.\n' +
    'Согласно статье 17 Конституции Украины, «Вооружённые Силы Украины и другие военные формирования никем не могут быть использованы для ограничения прав и свобод граждан». Это положение подразумевает, что использование вооружённых сил должно быть строго регламентировано и не может нарушать права граждан.'
  const poster = await payload.create({ collection: 'media', filePath: file('2014', 9), data: { alt: 'АТО: точка невозврата' } })
  const doc = await payload.create({
    collection: 'materials',
    locale: 'ru',
    data: {
      title: 'АТО: точка невозврата',
      slug: '2014-09-ato-tochka-nevozvrata',
      type: 'chronicle',
      date: '2014-04-13',
      region: 'dnr',
      place: 'Славянск',
      excerpt: 'Александр Турчинов объявил о начале так называемой «антитеррористической операции» в Донбассе. За этой формулировкой скрывалась военная агрессия против собственного народа.',
      body: paragraphsToLexical(text),
      poster: poster.id,
      stand: { year: '2014', number: 9 },
      source: 'Тексты стендов выставки «20:14»',
      _status: 'published',
    },
  })
  await payload.update({ collection: 'materials', id: doc.id, locale: 'en', data: { title: 'ATO: the point of no return', _status: 'published' } })
  await payload.update({ collection: 'events', where: { title: { like: 'АТО' } }, data: { material: doc.id } })
  payload.logger.info('Добавлен стенд №9 «АТО: точка невозврата»')
}

payload.logger.info('Готово: плакаты заменены на русские')
process.exit(0)
