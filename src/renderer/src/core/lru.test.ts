import { describe, expect, it } from 'vitest'
import { LruMap } from './lru'

describe('LruMap', () => {
  it('bỏ mục dùng lâu nhất khi vượt giới hạn', () => {
    const m = new LruMap<string, number>(2)
    m.set('a', 1).set('b', 2)
    expect(m.get('a')).toBe(1) // a mới dùng → b là cũ nhất
    m.set('c', 3)
    expect(m.has('b')).toBe(false)
    expect(m.get('a')).toBe(1)
    expect(m.get('c')).toBe(3)
    expect(m.size).toBe(2)
  })

  it('giữ được giá trị null', () => {
    const m = new LruMap<string, null>(1)
    m.set('x', null)
    expect(m.has('x')).toBe(true)
    expect(m.get('x')).toBeNull()
  })
})
