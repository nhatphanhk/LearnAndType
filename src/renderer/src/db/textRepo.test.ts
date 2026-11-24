import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { Rating } from 'ts-fsrs'
import { db } from './schema'
import { addUserText, deleteUserText, discardTextSessionIfEmpty, finishText, recordTextAttempt, syncBuiltinTexts } from './textRepo'
import { backlinks, createNote, ensureSampleNotes, notesToMarkdown, updateNote } from './noteRepo'
import { exportBackup, importBackup, resetProgress, startSession } from './repo'
import type { TextSetFile } from '@/core/texts'

const NOW = new Date(2026, 10, 24, 10).getTime()

const set = (items: TextSetFile['items']): TextSetFile => ({ app: 'LearnAndType-texts', id: 'demo', name: 'Demo', items })

beforeEach(async () => {
  await db.delete()
  await db.open()
})

describe('syncBuiltinTexts', () => {
  it('ghi bộ có sẵn, chỉ cập nhật khi nội dung đổi, giữ tiến độ của bài còn lại', async () => {
    const v1 = set([
      { id: 'a', en: 'One.', vi: 'Một.' },
      { id: 'b', en: 'Two.', vi: 'Hai.' }
    ])
    expect(await syncBuiltinTexts([v1], NOW)).toBe(true)
    expect(await syncBuiltinTexts([v1], NOW)).toBe(false)
    await finishText('demo:a', 'dictation', 100, Rating.Good, 'fsrs', NOW)
    await finishText('demo:b', 'dictation', 100, Rating.Good, 'fsrs', NOW)
    const v2 = set([{ id: 'a', en: 'One!', vi: 'Một!' }])
    expect(await syncBuiltinTexts([v2], NOW + 1)).toBe(true)
    expect((await db.texts.toArray()).map((t) => [t.id, t.en])).toEqual([['demo:a', 'One!']])
    expect(await db.textProgress.get('demo:a')).toBeDefined()
    expect(await db.textProgress.get('demo:b')).toBeUndefined()
  })
})

describe('bài tự nhập + lượt luyện', () => {
  it('thêm, chấm, xoá', async () => {
    const id = await addUserText({ en: 'Hello there. See you soon.', vi: ['Xin chào.', 'Hẹn gặp lại.'] }, NOW)
    const text = (await db.texts.get(id))!
    expect(text.kind).toBe('passage')
    const sid = await startSession('text', null, NOW)
    await recordTextAttempt({ sessionId: sid, text, mode: 'dictation', index: 0, accuracy: 100, correct: true, durationMs: 3000 }, NOW)
    const res = await finishText(id, 'dictation', 95, Rating.Hard, 'fsrs', NOW)
    expect(res.learned).toBe(true)
    expect(res.progress.bestAccuracy).toBe(95)
    expect(res.progress.modesDone).toEqual(['dictation'])
    expect(await discardTextSessionIfEmpty(sid)).toBe(false)
    await deleteUserText(id)
    expect(await db.texts.count()).toBe(0)
    expect(await db.textProgress.count()).toBe(0)
    expect(await db.textAttempts.count()).toBe(0)
  })

  it('xoá phiên trống', async () => {
    const sid = await startSession('text', null, NOW)
    expect(await discardTextSessionIfEmpty(sid)).toBe(true)
    expect(await db.sessions.count()).toBe(0)
  })
})

describe('ghi chú', () => {
  it('lưu liên kết, tìm ghi chú trỏ tới từ', async () => {
    const id = await createNote({ title: 'Deadline', body: 'Dùng [[deadline]] với meet.' }, NOW)
    expect((await backlinks('w:deadline')).map((n) => n.id)).toEqual([id])
    await updateNote(id, { body: 'Không còn liên kết' }, NOW + 1)
    expect(await backlinks('w:deadline')).toEqual([])
    const n = (await db.notes.get(id))!
    expect(n.updatedAt).toBe(NOW + 1)
    expect(notesToMarkdown([n])).toBe('# Deadline\n\nKhông còn liên kết\n')
  })

  it('sổ tay mẫu chỉ cài một lần', async () => {
    await ensureSampleNotes([{ title: 'A', body: '[[x]]' }], NOW)
    await db.notes.clear()
    await ensureSampleNotes([{ title: 'A', body: '[[x]]' }], NOW)
    expect(await db.notes.count()).toBe(0)
  })
})

describe('sao lưu', () => {
  it('gồm bài tự nhập, tiến độ bài, ghi chú; bài có sẵn không xuất', async () => {
    await syncBuiltinTexts([set([{ id: 'a', en: 'One.', vi: 'Một.' }])], NOW)
    const my = await addUserText({ en: 'Mine.' }, NOW)
    await finishText(my, 'copy', 100, Rating.Easy, 'fsrs', NOW)
    await createNote({ title: 'N', body: 'b' }, NOW)
    const backup = await exportBackup(NOW)
    expect(backup.texts?.map((t) => t.id)).toEqual([my])
    expect(backup.textProgress).toHaveLength(1)
    expect(backup.notes).toHaveLength(1)

    await db.notes.clear()
    await deleteUserText(my)
    await importBackup(JSON.parse(JSON.stringify(backup)))
    expect(await db.texts.count()).toBe(2)
    expect(await db.textProgress.get(my)).toBeDefined()
    expect(await db.notes.count()).toBe(1)

    await resetProgress()
    expect(await db.textProgress.count()).toBe(0)
    expect(await db.notes.count()).toBe(1)
  })
})
