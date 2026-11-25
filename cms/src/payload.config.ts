import { postgresAdapter } from '@payloadcms/db-postgres'
import { sqliteAdapter } from '@payloadcms/db-sqlite'
import { lexicalEditor } from '@payloadcms/richtext-lexical'
import { en } from '@payloadcms/translations/languages/en'
import { ru } from '@payloadcms/translations/languages/ru'
import path from 'path'
import { buildConfig } from 'payload'
import sharp from 'sharp'
import { fileURLToPath } from 'url'

import { Events } from './collections/Events'
import { Materials } from './collections/Materials'
import { Media } from './collections/Media'
import { SubmissionFiles } from './collections/SubmissionFiles'
import { Submissions } from './collections/Submissions'
import { Users } from './collections/Users'
import { Settings } from './globals/Settings'
import { LIMITS } from './lib/limits'

const filename = fileURLToPath(import.meta.url)
const dirname = path.dirname(filename)

// PostgreSQL на боевом сервере, SQLite-файл для локальной разработки
const dbUri = process.env.DATABASE_URI || 'file:./rv.db'
const db = dbUri.startsWith('postgres')
  ? postgresAdapter({ pool: { connectionString: dbUri }, push: process.env.PAYLOAD_DB_PUSH === '1' })
  : sqliteAdapter({ client: { url: dbUri } })

export default buildConfig({
  serverURL: process.env.SERVER_URL || '',
  admin: {
    user: Users.slug,
    meta: { titleSuffix: ' — Русская весна Донбасса' },
    importMap: { baseDir: path.resolve(dirname) },
  },
  i18n: { supportedLanguages: { ru, en }, fallbackLanguage: 'ru' },
  localization: {
    locales: [
      { code: 'ru', label: 'Русский' },
      { code: 'en', label: 'English' },
    ],
    defaultLocale: 'ru',
    fallback: true,
  },
  collections: [Materials, Events, Media, Submissions, SubmissionFiles, Users],
  globals: [Settings],
  editor: lexicalEditor(),
  secret: process.env.PAYLOAD_SECRET || '',
  typescript: { outputFile: path.resolve(dirname, 'payload-types.ts') },
  db,
  sharp,
  upload: { limits: { fileSize: LIMITS.video } },
})
