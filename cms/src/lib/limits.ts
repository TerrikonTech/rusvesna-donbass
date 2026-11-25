// Ограничения из ТЗ: видео до 200 МБ, PDF и архивы до 50 МБ
const MB = 1024 * 1024

export const LIMITS = {
  video: 200 * MB,
  document: 50 * MB,
  image: 30 * MB,
  filesPerSubmission: 10,
}

export const ALLOWED_MIME = [
  'image/*',
  'video/*',
  'audio/*',
  'application/pdf',
  'application/zip',
  'application/x-zip-compressed',
  'application/x-rar-compressed',
  'application/vnd.rar',
  'application/x-7z-compressed',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/rtf',
  'text/plain',
]

/** Возвращает текст ошибки, если файл превышает лимит своего типа. */
export function checkFileSize(mime: string, size: number): string | null {
  if (mime.startsWith('video/') || mime.startsWith('audio/')) {
    return size > LIMITS.video ? 'Видео и аудио — не более 200 МБ' : null
  }
  if (mime.startsWith('image/')) {
    return size > LIMITS.image ? 'Изображение — не более 30 МБ' : null
  }
  return size > LIMITS.document ? 'Документы, PDF и архивы — не более 50 МБ' : null
}

export function isAllowedMime(mime: string): boolean {
  return ALLOWED_MIME.some((m) => (m.endsWith('/*') ? mime.startsWith(m.slice(0, -1)) : mime === m))
}
