import type { Access, FieldAccess } from 'payload'

type Role = 'admin' | 'editor'
const roleOf = (user: unknown): Role | undefined => (user as { role?: Role } | null)?.role

export const isAdmin: Access = ({ req }) => roleOf(req.user) === 'admin'
export const isStaff: Access = ({ req }) => !!roleOf(req.user)
export const isAdminField: FieldAccess = ({ req }) => roleOf(req.user) === 'admin'

/** Админ — всё; остальные — только свою запись. */
export const isAdminOrSelf: Access = ({ req }) => {
  if (roleOf(req.user) === 'admin') return true
  return req.user ? { id: { equals: req.user.id } } : false
}

/** Сотрудники видят черновики, посетители — только опубликованное. */
export const publishedOrStaff: Access = ({ req }) => {
  if (roleOf(req.user)) return true
  return { _status: { equals: 'published' } }
}
