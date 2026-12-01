import { useEffect, useState, useSyncExternalStore } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '@/db/schema'
import type { Attempt, Session, Topic, Word, WordProgress } from '@/types'

export function useTopics(): Topic[] | undefined {
  return useLiveQuery(() => db.topics.orderBy('order').toArray(), [])
}

export function useTopic(id: string | undefined): Topic | null | undefined {
  return useLiveQuery(async () => (id ? ((await db.topics.get(id)) ?? null) : null), [id])
}

export function useWords(topicId?: string): Word[] | undefined {
  return useLiveQuery(
    () => (topicId ? db.words.where('topicId').equals(topicId).sortBy('createdAt') : db.words.toArray()),
    [topicId]
  )
}

export function useProgressMap(): Map<string, WordProgress> | undefined {
  return useLiveQuery(async () => new Map((await db.progress.toArray()).map((p) => [p.wordId, p])), [])
}

export function useSessions(): Session[] | undefined {
  return useLiveQuery(() => db.sessions.orderBy('startedAt').toArray(), [])
}

/* Đồng hồ dùng chung mỗi phút: một setInterval cho mọi component thay vì mỗi hook một cái. */
let sharedNow = Date.now()
const nowListeners = new Set<() => void>()
let nowTimer: ReturnType<typeof setInterval> | null = null

function subscribeNow(cb: () => void): () => void {
  nowListeners.add(cb)
  if (!nowTimer) {
    sharedNow = Date.now()
    nowTimer = setInterval(() => {
      sharedNow = Date.now()
      for (const l of nowListeners) l()
    }, 60_000)
  }
  return () => {
    nowListeners.delete(cb)
    if (nowListeners.size === 0 && nowTimer) {
      clearInterval(nowTimer)
      nowTimer = null
    }
  }
}

const getSharedNow = (): number => sharedNow

/** Thời điểm hiện tại, cập nhật định kỳ để số liệu "đến hạn" luôn đúng. */
export function useNow(intervalMs = 60_000): number {
  const shared = useSyncExternalStore(subscribeNow, getSharedNow)
  const custom = useCustomNow(intervalMs === 60_000 ? 0 : intervalMs)
  return intervalMs === 60_000 ? shared : custom
}

function useCustomNow(intervalMs: number): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (!intervalMs) return
    const t = setInterval(() => setNow(Date.now()), intervalMs)
    return () => clearInterval(t)
  }, [intervalMs])
  return now
}

/** Nhóm từ theo chủ đề. */
export function groupByTopic(words: readonly Word[]): Map<string, Word[]> {
  const m = new Map<string, Word[]>()
  for (const w of words) {
    const list = m.get(w.topicId)
    if (list) list.push(w)
    else m.set(w.topicId, [w])
  }
  return m
}

/** Các lượt gõ từ thời điểm `since` (ms) trở đi. */
export function useAttemptsSince(since: number): Attempt[] | undefined {
  return useLiveQuery(() => db.attempts.where('at').aboveOrEqual(since).toArray(), [since])
}

/** Giá trị trong bảng meta (cập nhật trực tiếp). `undefined` khi đang tải. */
export function useMeta<T>(key: string, fallback: T): T | undefined {
  return useLiveQuery(async () => {
    const row = await db.meta.get(key)
    return row === undefined ? fallback : (row.value as T)
  }, [key])
}
