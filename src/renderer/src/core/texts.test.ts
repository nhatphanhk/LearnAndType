import { describe, expect, it } from 'vitest'
import { Rating } from 'ts-fsrs'
import { buildUserText, isTextSetFile, textSetEntities, type TextSetFile } from './texts'
import { applyGrade, emptySrs, gradeForAccuracy } from './srs'

const DISK = import.meta.glob<unknown>('../data/texts/*.json', { eager: true, import: 'default' })
const loadTextSetsFromDisk = (): { file: string; data: unknown }[] => Object.entries(DISK).map(([file, data]) => ({ file, data }))

const SET: TextSetFile = {
  app: 'LearnAndType-texts',
  id: 'demo',
  name: 'Demo',
  tags: ['demo'],
  items: [
    { id: 's1', en: 'See you later.', vi: 'Hẹn gặp lại.', cefr: 'a1' },
    {
      id: 'p1',
      title: 'A short story',
      s: [
        ['I woke up early.', 'Tôi dậy sớm.'],
        ['Then I went for a run.', 'Rồi tôi đi chạy.']
      ],
      questions: [
        { q: 'What did I do?', options: ['Slept', 'Ran'], answer: 1 },
        { q: 'Bad', options: ['Only one'], answer: 0 }
      ]
    },
    { id: 'bad' }
  ]
}

describe('textSetEntities', () => {
  it('chuyển câu lẻ và đoạn văn, bỏ mục lỗi', () => {
    const items = textSetEntities(SET, 1000)
    expect(items.map((t) => [t.id, t.kind])).toEqual([
      ['demo:s1', 'sentence'],
      ['demo:p1', 'passage']
    ])
    expect(items[0].cefr).toBe('A1')
    expect(items[0].title).toBe('See you later.')
    expect(items[1].en).toBe('I woke up early. Then I went for a run.')
    expect(items[1].vi).toBe('Tôi dậy sớm. Rồi tôi đi chạy.')
    expect(items[1].questions).toHaveLength(1)
    expect(items[1].tags).toEqual(['demo'])
  })
})

describe('buildUserText', () => {
  it('tách câu, ghép bản dịch theo câu', () => {
    const t = buildUserText({ en: 'Hello there. How are you?', vi: ['Xin chào.', ''] }, 'my:1', 5)!
    expect(t.kind).toBe('passage')
    expect(t.sentences).toEqual([{ en: 'Hello there.', vi: 'Xin chào.' }, { en: 'How are you?' }])
    expect(t.vi).toBeUndefined()
    expect(t.setId).toBe('mine')
    expect(buildUserText({ en: '   ' }, 'x', 0)).toBeNull()
  })
})

describe('applyGrade (bài đọc)', () => {
  const now = new Date(2026, 0, 10, 9).getTime()
  it('lần đầu: học mới và lên lịch', () => {
    const r = applyGrade({ ...emptySrs(now), id: 'x' }, Rating.Good, now)
    expect(r.learned).toBe(true)
    expect(r.progress.box).toBeGreaterThan(0)
    expect(r.progress.nextReviewAt).toBeGreaterThan(now)
    expect(r.progress.id).toBe('x')
  })
  it('chưa đến hạn: chỉ ghi nhận; Again thì ôn lại sớm', () => {
    const first = applyGrade(emptySrs(now), Rating.Easy, now).progress
    const again = applyGrade(first, Rating.Good, now + 1000)
    expect(again.progress.nextReviewAt).toBe(first.nextReviewAt)
    expect(again.progress.correct).toBe(2)
    const fail = applyGrade(first, Rating.Again, now + 1000)
    expect(fail.progress.wrong).toBe(1)
    expect(fail.progress.nextReviewAt).toBeLessThanOrEqual(first.nextReviewAt)
  })
  it('Leitner', () => {
    const r = applyGrade(emptySrs(now), Rating.Good, now, 'leitner')
    expect(r.progress.box).toBe(1)
  })
  it('gradeForAccuracy', () => {
    expect(gradeForAccuracy(50)).toBe(Rating.Again)
    expect(gradeForAccuracy(90)).toBe(Rating.Hard)
    expect(gradeForAccuracy(99)).toBe(Rating.Good)
    expect(gradeForAccuracy(100)).toBe(Rating.Easy)
    expect(gradeForAccuracy(100, true)).toBe(Rating.Hard)
  })
})

describe('bộ bài soạn sẵn', () => {
  it('mọi file JSON hợp lệ, id không trùng, câu hỏi có đáp án đúng', () => {
    const sets = loadTextSetsFromDisk()
    expect(sets.length).toBeGreaterThan(0)
    const ids = new Set<string>()
    for (const { file, data } of sets) {
      expect(isTextSetFile(data), file).toBe(true)
      const set = data as TextSetFile
      const items = textSetEntities(set, 0)
      expect(items.length, file).toBe(set.items.length)
      for (const t of items) {
        expect(ids.has(t.id), t.id).toBe(false)
        ids.add(t.id)
        expect(t.id, t.id).toBe(t.id.toLowerCase())
        expect(t.sentences.every((s) => s.vi), `${t.id} thiếu bản dịch`).toBe(true)
      }
      for (const it of set.items)
        for (const q of it.questions ?? []) expect(q.answer < q.options.length && q.options.length >= 3, `${set.id}:${it.id}`).toBe(true)
    }
  })
})
