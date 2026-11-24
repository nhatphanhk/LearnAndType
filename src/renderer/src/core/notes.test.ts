import { describe, expect, it } from 'vitest'
import { excerpt, matchesQuery, noteLinks, parseTags, parseWikiLinks, splitKey, wikiToHtml } from './notes'

describe('parseWikiLinks', () => {
  it('nhận các loại liên kết', () => {
    const links = parseWikiLinks('Xem [[Deadline]], [[take off|cất cánh]], [[note:Thì hiện tại]] và [[text:daily:s01]].')
    expect(links.map((l) => [l.kind, l.target, l.label, l.key])).toEqual([
      ['w', 'Deadline', 'Deadline', 'w:deadline'],
      ['w', 'take off', 'cất cánh', 'w:take off'],
      ['n', 'Thì hiện tại', 'Thì hiện tại', 'n:thì hiện tại'],
      ['t', 'daily:s01', 'daily:s01', 't:daily:s01']
    ])
  })

  it('noteLinks không trùng', () => {
    expect(noteLinks('[[a]] [[A]] [[b]]')).toEqual(['w:a', 'w:b'])
  })
})

describe('wikiToHtml', () => {
  it('đổi liên kết thành thẻ a, bỏ qua khối mã và thoát HTML', () => {
    const html = wikiToHtml('[[x<y]] `[[code]]`')
    expect(html).toContain('data-link="w:x&lt;y"')
    expect(html).toContain('>x&lt;y</a>')
    expect(html).toContain('`[[code]]`')
  })
})

describe('tiện ích', () => {
  it('splitKey', () => {
    expect(splitKey('n:thì')).toEqual({ kind: 'n', value: 'thì' })
    expect(splitKey('bad')).toBeNull()
  })
  it('parseTags', () => {
    expect(parseTags('Ngữ pháp, #thì; ngữ pháp')).toEqual(['ngữ pháp', 'thì'])
  })
  it('matchesQuery không dấu', () => {
    const n = { title: 'Câu điều kiện', body: 'If I were you…', tags: ['ngữ pháp'] }
    expect(matchesQuery(n, 'dieu kien')).toBe(true)
    expect(matchesQuery(n, 'ngu phap were')).toBe(true)
    expect(matchesQuery(n, 'bị động')).toBe(false)
  })
  it('excerpt bỏ cú pháp', () => {
    expect(excerpt('## Tiêu đề\n- **đậm** [[deadline|hạn chót]]')).toBe('Tiêu đề đậm hạn chót')
  })
})
