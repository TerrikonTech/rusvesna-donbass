import type { CollectionConfig } from 'payload'

import { isAdmin, isStaff, publishedOrStaff } from '../lib/access'
import { bumpCache } from '../lib/cache'
import { REGION_OPTIONS, TYPE_OPTIONS } from '../lib/options'
import { slugify } from '../lib/slug'

export const Materials: CollectionConfig = {
  slug: 'materials',
  labels: { singular: 'Материал', plural: 'Материалы' },
  admin: {
    group: 'Контент',
    useAsTitle: 'title',
    defaultColumns: ['title', 'type', 'date', 'region', '_status', 'updatedAt'],
    listSearchableFields: ['title', 'slug', 'excerpt'],
    preview: (doc) => (doc?.slug ? `/material/${doc.slug}` : null),
  },
  versions: { drafts: true, maxPerDoc: 30 },
  access: { read: publishedOrStaff, create: isStaff, update: isStaff, delete: isAdmin },
  defaultSort: 'date',
  hooks: {
    beforeValidate: [
      // адрес собираем из даты и русского заголовка, если редактор его не задал
      ({ data, req }) => {
        if (!data || data.slug) return data
        const title = typeof data.title === 'string' ? data.title : data.title?.ru
        if (title && (!req.locale || req.locale === 'ru')) {
          const prefix = data.stand?.year && data.stand?.number ? `${data.stand.year}-${String(data.stand.number).padStart(2, '0')}-` : ''
          data.slug = prefix + slugify(title)
        }
        return data
      },
    ],
    afterChange: [() => bumpCache()],
    afterDelete: [() => bumpCache()],
  },
  fields: [
    { name: 'title', label: 'Заголовок', type: 'text', required: true, localized: true },
    {
      type: 'row',
      fields: [
        { name: 'type', label: 'Тип', type: 'select', required: true, defaultValue: 'chronicle', options: TYPE_OPTIONS, admin: { width: '33%' } },
        { name: 'date', label: 'Дата события', type: 'date', required: true, admin: { width: '33%', date: { displayFormat: 'dd.MM.yyyy' } } },
        { name: 'region', label: 'Территория', type: 'select', required: true, defaultValue: 'dnr', options: REGION_OPTIONS, admin: { width: '33%' } },
      ],
    },
    { name: 'place', label: 'Населённый пункт / место', type: 'text', localized: true },
    { name: 'excerpt', label: 'Краткое описание (для карточек и Description)', type: 'textarea', localized: true, maxLength: 400 },
    { name: 'body', label: 'Текст материала', type: 'richText', localized: true },
    { name: 'poster', label: 'Обложка / плакат', type: 'upload', relationTo: 'media' },
    { name: 'gallery', label: 'Фото и видео', type: 'upload', relationTo: 'media', hasMany: true },
    { name: 'attachments', label: 'Документы (PDF, архивы)', type: 'upload', relationTo: 'media', hasMany: true },
    {
      name: 'witness',
      label: 'Свидетельство',
      type: 'group',
      admin: { condition: (d) => d?.type === 'witness' },
      fields: [
        { name: 'author', label: 'Автор (ФИО)', type: 'text' },
        { name: 'role', label: 'Кто он (участник, житель…)', type: 'text', localized: true },
        { name: 'quote', label: 'Цитата для раздела «Свидетельства»', type: 'textarea', localized: true },
      ],
    },
    { name: 'source', label: 'Источник / авторство', type: 'text', localized: true },
    { name: 'related', label: 'Связанные материалы', type: 'relationship', relationTo: 'materials', hasMany: true },
    { name: 'events', label: 'События на карте', type: 'join', collection: 'events', on: 'material' },
    // служебное
    { name: 'slug', label: 'Адрес (/material/…)', type: 'text', unique: true, index: true, admin: { position: 'sidebar', description: 'Заполняется автоматически из заголовка' } },
    {
      name: 'stand',
      label: 'Стенд выставки',
      type: 'group',
      admin: { position: 'sidebar' },
      fields: [
        { name: 'year', label: 'Блок', type: 'select', options: [{ label: '20:14', value: '2014' }, { label: '20:22', value: '2022' }] },
        { name: 'number', label: '№ стенда', type: 'number', min: 1, max: 99 },
      ],
    },
    { name: 'fromSubmission', label: 'Из заявки', type: 'relationship', relationTo: 'submissions', admin: { position: 'sidebar', readOnly: true } },
  ],
}
