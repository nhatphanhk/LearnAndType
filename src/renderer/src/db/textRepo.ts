/** Câu & đoạn văn: đồng bộ bộ soạn sẵn, bài tự nhập, ghi lượt luyện + lịch ôn. */
import { db } from './schema'
import { applyGrade, emptySrs, type GradeResult } from '@/core/srs'
import { buildUserText, hashString, textSetEntities, type TextSetFile, type UserTextInput } from '@/core/texts'
import type { Grade } from 'ts-fsrs'
import type { SrsAlgorithm, TextAttempt, TextItem, TextMode, TextProgress } from '@/types'

export const TEXTS_META_KEY = 'textsBuild'

/**
 * Ghi các bộ câu / đoạn văn soạn sẵn vào IndexedDB khi nội dung đổi (so mã băm).
 * Bài bị bỏ khỏi bộ thì xoá cùng tiến độ; bài giữ id thì giữ tiến độ.
 */
export async function syncBuiltinTexts(
  sets: readonly TextSetFile[],
  now = Date.now(),
  build: string | number = hashString(JSON.stringify(sets))
): Promise<boolean> {
  const current = await db.meta.get(TEXTS_META_KEY)
  if (current?.value === build) return false
  const items = sets.flatMap((s) => textSetEntities(s, now))
  await db.transaction('rw', [db.texts, db.textProgress, db.meta], async () => {
    const keep = new Set(items.map((t) => t.id))
    const old = await db.texts.filter((t) => t.isBuiltIn).primaryKeys()
    const removed = old.filter((id) => !keep.has(id))
    await db.texts.bulkDelete(removed)
    await db.textProgress.bulkDelete(removed)
    const existing = new Map((await db.texts.bulkGet(items.map((t) => t.id))).flatMap((t) => (t ? [[t.id, t]] : [])))
    await db.texts.bulkPut(items.map((t) => ({ ...t, createdAt: existing.get(t.id)?.createdAt ?? t.createdAt })))
    await db.meta.put({ key: TEXTS_META_KEY, value: build })
  })
  return true
}

/** Lưu bài tự nhập; trả về id. */
export async function addUserText(input: UserTextInput, now = Date.now()): Promise<string> {
  const item = buildUserText(input, `my:${crypto.randomUUID()}`, now)
  if (!item) throw new Error('Chưa có câu tiếng Anh nào.')
  await db.texts.add(item)
  return item.id
}

/** Sửa bài tự nhập (tách câu lại; giữ tiến độ). */
export async function updateUserText(id: string, input: UserTextInput): Promise<void> {
  const old = await db.texts.get(id)
  if (!old || old.isBuiltIn) throw new Error('Không sửa được bài có sẵn.')
  const item = buildUserText(input, id, old.createdAt)
  if (!item) throw new Error('Chưa có câu tiếng Anh nào.')
  await db.texts.put(item)
}

export async function deleteUserText(id: string): Promise<void> {
  await db.transaction('rw', [db.texts, db.textProgress, db.textAttempts], async () => {
    const old = await db.texts.get(id)
    if (!old || old.isBuiltIn) return
    await db.texts.delete(id)
    await db.textProgress.delete(id)
    await db.textAttempts.where('textId').equals(id).delete()
  })
}

export function newTextProgress(textId: string, now: number): TextProgress {
  return { ...emptySrs(now), textId, bestAccuracy: 0, modesDone: [] }
}

export interface TextAttemptInput {
  sessionId: number
  text: TextItem
  mode: TextMode
  index: number
  accuracy: number
  correct: boolean
  durationMs: number
  answer?: string
  wrongWords?: string[]
}

/** Ghi một lượt (một câu / một câu hỏi) — không đổi lịch ôn. */
export async function recordTextAttempt(input: TextAttemptInput, now = Date.now()): Promise<void> {
  const a: TextAttempt = {
    sessionId: input.sessionId,
    textId: input.text.id,
    mode: input.mode,
    index: input.index,
    accuracy: Math.round(input.accuracy),
    correct: input.correct,
    durationMs: Math.round(input.durationMs),
    ...(input.answer ? { answer: input.answer } : {}),
    ...(input.wrongWords?.length ? { wrongWords: input.wrongWords } : {}),
    at: now
  }
  await db.textAttempts.add(a)
}

/** Kết thúc một bài: cập nhật lịch ôn theo điểm tổng của bài. */
export async function finishText(
  textId: string,
  mode: TextMode,
  accuracy: number,
  grade: Grade,
  algorithm: SrsAlgorithm,
  now = Date.now()
): Promise<GradeResult<TextProgress>> {
  return db.transaction('rw', [db.textProgress], async () => {
    const prev = (await db.textProgress.get(textId)) ?? newTextProgress(textId, now)
    const res = applyGrade(prev, grade, now, algorithm)
    const progress: TextProgress = {
      ...res.progress,
      bestAccuracy: Math.max(prev.bestAccuracy, Math.round(accuracy)),
      modesDone: [...new Set([...prev.modesDone, mode])]
    }
    await db.textProgress.put(progress)
    return { ...res, progress }
  })
}

/** Xoá phiên luyện câu không có lượt nào (thoát ngay). */
export async function discardTextSessionIfEmpty(id: number): Promise<boolean> {
  const count = await db.textAttempts.where('sessionId').equals(id).count()
  if (count > 0) return false
  await db.sessions.delete(id)
  return true
}

/** Số bài đọc đã học và đến hạn ôn. */
export async function dueTextCount(now = Date.now()): Promise<number> {
  return db.textProgress
    .where('nextReviewAt')
    .belowOrEqual(now)
    .filter((p) => p.box > 0)
    .count()
}
