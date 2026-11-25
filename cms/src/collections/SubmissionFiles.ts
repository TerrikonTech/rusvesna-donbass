import type { CollectionConfig } from 'payload'

import { isAdmin, isStaff } from '../lib/access'
import { ALLOWED_MIME } from '../lib/limits'

// Файлы из пользовательских заявок. Закрыты от посетителей: скачать может только редакция.
export const SubmissionFiles: CollectionConfig = {
  slug: 'submission-files',
  labels: { singular: 'Файл заявки', plural: 'Файлы заявок' },
  admin: { group: 'Модерация', defaultColumns: ['filename', 'mimeType', 'filesize', 'createdAt'] },
  access: { read: isStaff, create: isStaff, update: isStaff, delete: isAdmin },
  upload: {
    staticDir: 'uploads/submissions',
    mimeTypes: ALLOWED_MIME,
    imageSizes: [{ name: 'thumb', width: 400, formatOptions: { format: 'webp' } }],
    adminThumbnail: 'thumb',
  },
  fields: [],
}
