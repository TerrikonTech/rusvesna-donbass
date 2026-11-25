// Простейший кэш данных сайта в памяти процесса: сбрасывается любым изменением в CMS
let version = 0
const store = new Map<string, { v: number; at: number; value: unknown }>()
const TTL = 5 * 60 * 1000

export const bumpCache = () => {
  version++
}

export async function cached<T>(key: string, load: () => Promise<T>): Promise<T> {
  const hit = store.get(key)
  if (hit && hit.v === version && Date.now() - hit.at < TTL) return hit.value as T
  const value = await load()
  store.set(key, { v: version, at: Date.now(), value })
  return value
}
