import { APIError, type CollectionConfig } from 'payload'

import { isAdmin, isStaff } from '../lib/access'
import { ALLOWED_MIME, checkFileSize } from '../lib/limits'
import { bumpCache } from '../lib/cache'

// Публичная медиатека: плакаты, фото, видео, документы, прикреплённые к материалам
export const Media: CollectionConfig = {
  slug: 'media',
  labels: { singular: 'Файл', plural: 'Медиатека' },
  admin: { group: 'Контент', defaultColumns: ['filename', 'alt', 'mimeType', 'filesize'] },
  access: { read: () => true, create: isStaff, update: isStaff, delete: isAdmin },
  upload: {
    staticDir: 'uploads/media',
    mimeTypes: ALLOWED_MIME,
    imageSizes: [
      { name: 'thumb', width: 400, formatOptions: { format: 'webp', options: { quality: 78 } } },
      { name: 'card', width: 900, formatOptions: { format: 'webp', options: { quality: 80 } } },
      { name: 'full', width: 1800, formatOptions: { format: 'webp', options: { quality: 82 } } },
    ],
    adminThumbnail: 'thumb',
    focalPoint: true,
  },
  hooks: {
    beforeChange: [
      ({ req }) => {
        const f = req.file
        if (!f) return
        const err = checkFileSize(f.mimetype, f.size)
        if (err) throw new APIError(err, 413)
      },
    ],
    afterChange: [() => bumpCache()],
    afterDelete: [() => bumpCache()],
  },
  fields: [
    { name: 'alt', label: 'Подпись / alt', type: 'text', localized: true },
    { name: 'credit', label: 'Автор / источник', type: 'text' },
  ],
}
