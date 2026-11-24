import { describe, expect, it } from 'vitest'
import { diffWords, makePassageCloze, nextWordHint } from './textDiff'

describe('diffWords', () => {
  it('khớp hoàn toàn, bỏ qua hoa/thường và dấu câu', () => {
    const r = diffWords('Could you say that again?', 'could you say that again')
    expect(r.accuracy).toBe(100)
    expect(r.ops.every((o) => o.type === 'ok')).toBe(true)
    expect(r.wrongWords).toEqual([])
  })

  it('đánh dấu từ sai, thiếu, thừa', () => {
    const r = diffWords('She has worked here for five years.', 'She have worked here five year')
    expect(r.ops).toEqual([
      { type: 'ok', text: 'She' },
      { type: 'wrong', expected: 'has', got: 'have' },
      { type: 'ok', text: 'worked' },
      { type: 'ok', text: 'here' },
      { type: 'missing', expected: 'for' },
      { type: 'ok', text: 'five' },
      { type: 'wrong', expected: 'years.', got: 'year' }
    ])
    expect(r.okCount).toBe(4)
    expect(r.total).toBe(7)
    expect(r.wrongWords).toEqual(['has>have', 'for>', 'years>year'])
  })

  it('từ thừa làm giảm độ chính xác', () => {
    const r = diffWords('I like tea', 'I really like tea')
    expect(r.ops[1]).toEqual({ type: 'extra', got: 'really' })
    expect(r.accuracy).toBe(75)
  })

  it('thống nhất dấu nháy cong', () => {
    expect(diffWords("I don't know", 'I don’t know').accuracy).toBe(100)
  })

  it('câu trống', () => {
    expect(diffWords('Hello there', '').accuracy).toBe(0)
  })
})

describe('nextWordHint', () => {
  it('trả về từ đầu tiên chưa khớp', () => {
    expect(nextWordHint('I started a new job', 'I started')).toBe('a')
    expect(nextWordHint('I started a new job', 'I stared')).toBe('started')
    expect(nextWordHint('I started', 'I started')).toBe('')
  })
})

describe('makePassageCloze', () => {
  it('ẩn một số từ nội dung, ghép lại đúng văn bản gốc', () => {
    const text = 'The company announced a significant increase in quarterly revenue, driven by strong international demand.'
    const parts = makePassageCloze(text)
    const blanks = parts.filter((p) => p.type === 'blank')
    expect(blanks.length).toBeGreaterThan(0)
    const rebuilt = parts.map((p) => (p.type === 'text' ? p.text : p.answer)).join('')
    expect(rebuilt).toBe(text)
    // Không ẩn từ viết hoa / từ ngắn
    expect(blanks.every((b) => b.type === 'blank' && b.answer.length >= 4 && b.answer === b.answer.toLowerCase())).toBe(true)
  })
})
