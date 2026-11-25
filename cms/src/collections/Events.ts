import type { CollectionConfig } from 'payload'

import { isAdmin, isStaff } from '../lib/access'
import { bumpCache } from '../lib/cache'
import { REGION_OPTIONS } from '../lib/options'

// Объекты интерактивной карты
export const Events: CollectionConfig = {
  slug: 'events',
  labels: { singular: 'Событие', plural: 'События на карте' },
  admin: { group: 'Контент', useAsTitle: 'title', defaultColumns: ['title', 'date', 'place', 'region', 'material'] },
  access: { read: () => true, create: isStaff, update: isStaff, delete: isAdmin },
  defaultSort: 'date',
  hooks: { afterChange: [() => bumpCache()], afterDelete: [() => bumpCache()] },
  fields: [
    { name: 'title', label: 'Название', type: 'text', required: true, localized: true },
    {
      type: 'row',
      fields: [
        { name: 'date', label: 'Дата', type: 'date', required: true, admin: { width: '50%', date: { displayFormat: 'dd.MM.yyyy' } } },
        { name: 'region', label: 'Территория', type: 'select', required: true, options: REGION_OPTIONS, admin: { width: '50%' } },
      ],
    },
    { name: 'place', label: 'Место', type: 'text', required: true, localized: true },
    {
      type: 'row',
      fields: [
        { name: 'lat', label: 'Широта', type: 'number', required: true, min: 40, max: 56, admin: { width: '50%', step: 0.0001 } },
        { name: 'lon', label: 'Долгота', type: 'number', required: true, min: 25, max: 45, admin: { width: '50%', step: 0.0001 } },
      ],
    },
    { name: 'description', label: 'Краткое описание', type: 'textarea', localized: true },
    { name: 'material', label: 'Связанный материал', type: 'relationship', relationTo: 'materials' },
  ],
}
