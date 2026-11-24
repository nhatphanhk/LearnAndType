import { useMemo, type ReactNode } from 'react'
import { marked } from 'marked'
import DOMPurify from 'dompurify'
import { wikiToHtml } from '@/core/notes'
import { cx } from './ui'

marked.setOptions({ gfm: true, breaks: true })

/** Dựng Markdown an toàn (DOMPurify) + liên kết [[...]] thành thẻ có `data-link`. */
export function renderMarkdown(body: string): string {
  const html = marked.parse(wikiToHtml(body), { async: false })
  return DOMPurify.sanitize(html, { ADD_ATTR: ['data-link', 'target'] })
}

/**
 * Hiển thị Markdown của ghi chú. Bấm liên kết nội bộ → `onLink(key)` (VD "w:deadline");
 * liên kết web mở bằng trình duyệt ngoài (Electron chặn điều hướng trong app).
 */
export function Markdown({
  body,
  onLink,
  className
}: {
  body: string
  onLink?: (key: string) => void
  className?: string
}): ReactNode {
  const html = useMemo(() => renderMarkdown(body), [body])
  return (
    <div
      className={cx('md', className)}
      onClick={(e) => {
        const a = (e.target as HTMLElement).closest('a')
        if (!a) return
        const key = a.getAttribute('data-link')
        if (key) {
          e.preventDefault()
          onLink?.(key)
          return
        }
        const href = a.getAttribute('href') ?? ''
        if (/^https?:/i.test(href)) {
          e.preventDefault()
          window.open(href, '_blank')
        }
      }}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  )
}
