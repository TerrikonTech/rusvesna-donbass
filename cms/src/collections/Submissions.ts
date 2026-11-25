import type { CollectionConfig } from 'payload'

import { isAdmin, isStaff } from '../lib/access'
import { paragraphsToLexical } from '../lib/lexical'

// Пользовательские материалы из формы «Прислать материал».
// Создаются только через /form/submit (с антиспамом), руками в админке — нельзя.
export const Submissions: CollectionConfig = {
  slug: 'submissions',
  labels: { singular: 'Заявка', plural: 'Заявки на модерацию' },
  admin: {
    group: 'Модерация',
    useAsTitle: 'name',
    defaultColumns: ['name', 'status', 'eventPlace', 'eventDate', 'createdAt'],
    listSearchableFields: ['name', 'contact', 'description', 'eventPlace'],
  },
  access: { create: () => false, read: isStaff, update: isStaff, delete: isAdmin },
  defaultSort: '-createdAt',
  hooks: {
    afterChange: [
      async ({ doc, previousDoc, req, operation }) => {
        if (operation !== 'update' || doc.status === previousDoc?.status) return doc
        const fileIds = (doc.files || []).map((f: { id: number | string } | number | string) => (typeof f === 'object' ? f.id : f))

        // Одобрено → черновик материала-свидетельства, который редактор доработает и опубликует
        if (doc.status === 'approved' && !doc.material) {
          const material = await req.payload.create({
            collection: 'materials',
            req,
            draft: true,
            locale: 'ru',
            data: {
              title: `Свидетельство: ${doc.name}`,
              type: 'witness',
              date: doc.eventDate || new Date().toISOString(),
              region: 'other',
              place: doc.eventPlace,
              excerpt: String(doc.description).slice(0, 380),
              body: paragraphsToLexical(String(doc.description)),
              witness: { author: doc.name, quote: String(doc.description).slice(0, 300) },
              source: `Прислано пользователем ${new Date(doc.createdAt).toLocaleDateString('ru-RU')}`,
              fromSubmission: doc.id,
              _status: 'draft',
            },
          })
          await req.payload.update({ collection: 'submissions', id: doc.id, req, data: { material: material.id }, context: { skip: true } })
        }

        // Отклонено → удаляем присланные файлы (так обещает политика ПДн)
        if (doc.status === 'rejected' && fileIds.length) {
          await req.payload.delete({ collection: 'submission-files', where: { id: { in: fileIds } }, req, overrideAccess: true })
          await req.payload.update({ collection: 'submissions', id: doc.id, req, data: { files: [] }, context: { skip: true } })
        }
        return doc
      },
    ],
  },
  fields: [
    {
      name: 'status',
      label: 'Статус',
      type: 'select',
      required: true,
      defaultValue: 'new',
      index: true,
      admin: { position: 'sidebar', description: '«Одобрено» создаёт черновик материала; «Отклонено» удаляет файлы' },
      options: [
        { label: 'Новая', value: 'new' },
        { label: 'На проверке', value: 'review' },
        { label: 'Одобрено', value: 'approved' },
        { label: 'Отклонено', value: 'rejected' },
      ],
    },
    { name: 'moderatorNote', label: 'Комментарий модератора', type: 'textarea', admin: { position: 'sidebar' } },
    { name: 'material', label: 'Созданный материал', type: 'relationship', relationTo: 'materials', admin: { position: 'sidebar', readOnly: true } },
    {
      type: 'row',
      fields: [
        { name: 'name', label: 'Имя / ФИО автора', type: 'text', required: true, admin: { readOnly: true, width: '50%' } },
        { name: 'contact', label: 'Контакты', type: 'text', required: true, admin: { readOnly: true, width: '50%' } },
      ],
    },
    {
      type: 'row',
      fields: [
        { name: 'eventDate', label: 'Дата события', type: 'date', admin: { readOnly: true, width: '50%', date: { displayFormat: 'dd.MM.yyyy' } } },
        { name: 'eventPlace', label: 'Место события', type: 'text', admin: { readOnly: true, width: '50%' } },
      ],
    },
    { name: 'description', label: 'Описание материала', type: 'textarea', required: true, admin: { readOnly: true } },
    { name: 'files', label: 'Файлы', type: 'upload', relationTo: 'submission-files', hasMany: true, admin: { readOnly: true } },
    {
      name: 'meta',
      label: 'Служебное',
      type: 'group',
      admin: { readOnly: true },
      fields: [
        { name: 'consent', label: 'Согласие на обработку ПДн', type: 'checkbox' },
        { name: 'consentAt', label: 'Время согласия', type: 'date', admin: { date: { pickerAppearance: 'dayAndTime' } } },
        { name: 'locale', label: 'Язык формы', type: 'text' },
        { name: 'ip', label: 'IP', type: 'text' },
        { name: 'userAgent', label: 'Браузер', type: 'text' },
      ],
    },
  ],
}
