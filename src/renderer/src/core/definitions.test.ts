import { describe, expect, it } from 'vitest'
import { hasDefinition, maskTerm } from './definitions'

describe('definitions', () => {
  it('hasDefinition', () => {
    expect(hasDefinition({ definitionEn: ' a pet ' })).toBe(true)
    expect(hasDefinition({ definitionEn: '  ' })).toBe(false)
    expect(hasDefinition({})).toBe(false)
  })
  it('che từ đang học và các dạng của nó', () => {
    expect(maskTerm('to schedule something; a schedule', 'schedule')).toBe('to ___ something; a ___')
    expect(maskTerm('Things that are delivered.', 'deliver')).toBe('Things that are ___.')
    expect(maskTerm('a small animal', 'cat')).toBe('a small animal')
    expect(maskTerm('category', 'cat')).toBe('category')
  })
  it('che cả cụm thành ngữ', () => {
    expect(maskTerm('If you break the ice, you relax people.', 'break the ice')).toBe('If you ___, you relax people.')
    expect(maskTerm('to break something', 'break the ice')).toBe('to break something')
  })
})
