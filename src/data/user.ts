import { signal } from '@preact/signals'
import type { Card } from './fsrs'

/**
 * Dữ liệu học của người dùng: giữ trong bộ nhớ để đọc nhanh, ghi xuống IndexedDB.
 * Bản web, PWA trên iPhone và app Android dùng chung mã này nên file sao lưu chuyển qua lại được.
 */

export interface ReviewLog { id?: number; cardKey: string; rating: number; reviewedAt: number; day: string; stateBefore: number; scheduledDays: number }
export interface CustomWord { id: number; word: string; pron: string; meaning: string; note: string; createdAt: number }
export interface LessonProgress { level: number; lesson: number; completedAt: number; bestScore: number }
export interface Flag { key: string; value: number }

const DB_NAME = 'hoctienghan-user'
const STORES = ['cards', 'logs', 'custom', 'lessons', 'flags'] as const
type StoreName = (typeof STORES)[number]

export const cards = new Map<string, Card>()
export let logs: ReviewLog[] = []
export const customs = new Map<number, CustomWord>()
export const lessons = new Map<string, LessonProgress>()
export const flags = new Map<string, number>()

/** Tăng mỗi khi dữ liệu học đổi — các màn hình đọc signal này để vẽ lại. */
export const userVersion = signal(0)
/** false nếu trình duyệt không cho lưu (chế độ ẩn danh…): tiến độ chỉ còn trong phiên này. */
export const persistent = signal(true)

let idb: IDBDatabase | null = null

const lessonKey = (level: number, lesson: number) => `${level}:${lesson}`
const bump = () => { userVersion.value++ }

function req<T>(r: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    r.onsuccess = () => resolve(r.result)
    r.onerror = () => reject(r.error)
  })
}

function openIdb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const r = indexedDB.open(DB_NAME, 1)
    r.onupgradeneeded = () => {
      const d = r.result
      d.createObjectStore('cards', { keyPath: 'key' })
      d.createObjectStore('logs', { keyPath: 'id', autoIncrement: true })
      d.createObjectStore('custom', { keyPath: 'id' })
      d.createObjectStore('lessons', { keyPath: ['level', 'lesson'] })
      d.createObjectStore('flags', { keyPath: 'key' })
    }
    r.onsuccess = () => resolve(r.result)
    r.onerror = () => reject(r.error)
  })
}

export async function openUser() {
  try {
    idb = await openIdb()
    const tx = idb.transaction([...STORES], 'readonly')
    const [c, l, cu, le, f] = await Promise.all(STORES.map((s) => req(tx.objectStore(s).getAll())))
    ;(c as Card[]).forEach((x) => cards.set(x.key, x))
    logs = l as ReviewLog[]
    ;(cu as CustomWord[]).forEach((x) => customs.set(x.id, x))
    ;(le as LessonProgress[]).forEach((x) => lessons.set(lessonKey(x.level, x.lesson), x))
    ;(f as Flag[]).forEach((x) => flags.set(x.key, x.value))
    // Xin trình duyệt giữ dữ liệu lâu dài (không tự xoá khi thiếu dung lượng).
    navigator.storage?.persist?.().catch(() => {})
  } catch {
    idb = null
    persistent.value = false
  }
  bump()
}

function write(store: StoreName, op: (s: IDBObjectStore) => void) {
  if (!idb) return
  try {
    const tx = idb.transaction(store, 'readwrite')
    op(tx.objectStore(store))
  } catch {
    persistent.value = false
  }
}

// ---------------------------------------------------------------- thẻ ôn tập

export function putCard(card: Card) {
  cards.set(card.key, card)
  write('cards', (s) => s.put(card))
  bump()
}

export function deleteCard(key: string) {
  cards.delete(key)
  write('cards', (s) => s.delete(key))
  bump()
}

export function addLog(log: ReviewLog) {
  const entry = { ...log }
  logs.push(entry)
  if (idb) {
    try {
      const tx = idb.transaction('logs', 'readwrite')
      tx.objectStore('logs').add(entry).onsuccess = (e) => { entry.id = (e.target as IDBRequest<number>).result }
    } catch { persistent.value = false }
  }
  bump()
}

/** Xoá lần ôn gần nhất của một thẻ (Hoàn tác). */
export function removeLastLog(key: string) {
  for (let i = logs.length - 1; i >= 0; i--) {
    if (logs[i].cardKey !== key) continue
    const [log] = logs.splice(i, 1)
    if (log.id !== undefined) write('logs', (s) => s.delete(log.id!))
    break
  }
  bump()
}

// ---------------------------------------------------------------- từ tự thêm

export function insertCustom(w: Omit<CustomWord, 'id'>): number {
  const id = Math.max(0, ...customs.keys()) + 1
  const word = { ...w, id }
  customs.set(id, word)
  write('custom', (s) => s.put(word))
  bump()
  return id
}

export function deleteCustom(id: number) {
  customs.delete(id)
  write('custom', (s) => s.delete(id))
  bump()
}

// ---------------------------------------------------------------- bài học, cờ

export function getLesson(level: number, lesson: number) { return lessons.get(lessonKey(level, lesson)) }

export function putLesson(p: LessonProgress) {
  lessons.set(lessonKey(p.level, p.lesson), p)
  write('lessons', (s) => s.put(p))
  bump()
}

/** Thay toàn bộ tiến độ bài học (khi giáo trình được xếp lại). */
export function replaceLessons(list: LessonProgress[]) {
  lessons.clear()
  list.forEach((p) => lessons.set(lessonKey(p.level, p.lesson), p))
  write('lessons', (s) => { s.clear(); list.forEach((p) => s.put(p)) })
  bump()
}

export function setFlag(key: string, value = Date.now()) {
  flags.set(key, value)
  write('flags', (s) => s.put({ key, value }))
  bump()
}

// ---------------------------------------------------------------- khôi phục

export async function replaceAll(data: { cards: Card[]; logs: ReviewLog[]; custom: CustomWord[]; lessons: LessonProgress[]; flags: Flag[] }) {
  cards.clear(); customs.clear(); lessons.clear(); flags.clear()
  data.cards.forEach((x) => cards.set(x.key, x))
  logs = data.logs.map((x) => ({ ...x }))
  data.custom.forEach((x) => customs.set(x.id, x))
  data.lessons.forEach((x) => lessons.set(lessonKey(x.level, x.lesson), x))
  data.flags.forEach((x) => flags.set(x.key, x.value))
  if (idb) {
    const tx = idb.transaction([...STORES], 'readwrite')
    STORES.forEach((s) => tx.objectStore(s).clear())
    data.cards.forEach((x) => tx.objectStore('cards').put(x))
    logs.forEach((x) => { delete x.id; tx.objectStore('logs').add(x) })
    data.custom.forEach((x) => tx.objectStore('custom').put(x))
    data.lessons.forEach((x) => tx.objectStore('lessons').put(x))
    data.flags.forEach((x) => tx.objectStore('flags').put(x))
    await new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve()
      tx.onerror = () => reject(tx.error)
    })
  }
  bump()
}
