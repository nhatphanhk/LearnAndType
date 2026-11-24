/** Thành phần dùng chung cho Ghi chú: mở liên kết [[...]], ghi chú liên quan, ghi chú nhanh. */
import { useEffect, useState, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '@/db/schema'
import { createNote } from '@/db/noteRepo'
import { excerpt, linkKey, parseTags, splitKey } from '@/core/notes'
import { speak } from '@/hooks/useSpeech'
import { posLabel } from '@/labels'
import { toast } from './Toast'
import { Badge, Button, Field, Modal, inputCls } from './ui'
import type { Note, Word } from '@/types'

/** Ghi chú có liên kết tới một trong các khoá (VD ["w:deadline"]). */
export function RelatedNotes({ keys, title = 'Ghi chú liên quan' }: { keys: string[]; title?: string }): ReactNode {
  const notes = useLiveQuery(
    async (): Promise<Note[]> => (keys.length ? db.notes.where('links').anyOf(keys).toArray() : []),
    [keys.join('|')]
  )
  if (!notes?.length) return null
  const unique = [...new Map(notes.map((n) => [n.id, n])).values()]
  return (
    <div className="mt-4">
      <div className="mb-2 text-sm font-semibold text-slate-600 dark:text-slate-300">🗒️ {title}</div>
      <ul className="space-y-1.5">
        {unique.map((n) => (
          <li key={n.id}>
            <Link
              to={`/notes/${n.id}`}
              className="block rounded-lg px-3 py-2 ring-1 ring-slate-200 hover:bg-slate-50 dark:ring-slate-800 dark:hover:bg-slate-800"
            >
              <div className="font-medium">{n.title}</div>
              <div className="truncate text-xs text-slate-500">{excerpt(n.body, 100)}</div>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  )
}

/** Thẻ từ vựng gọn khi bấm [[từ]] trong ghi chú. */
function WordPeek({ value, onClose }: { value: string; onClose: () => void }): ReactNode {
  const words = useLiveQuery(() => db.words.where('word').equalsIgnoreCase(value).toArray(), [value])
  const navigate = useNavigate()
  if (!words) return null
  const w: Word | undefined = words[0]
  return (
    <Modal open title={`Từ: ${value}`} onClose={onClose} wide>
      {w ? (
        <div>
          <div className="flex items-center gap-3">
            <div className="text-2xl font-bold">{w.word}</div>
            <button type="button" className="emoji cursor-pointer text-xl" onClick={() => speak(w.word)} title="Nghe">
              🔊
            </button>
          </div>
          <div className="text-sm text-slate-500">
            {w.ipa} {w.partOfSpeech && <i>· {posLabel(w.partOfSpeech)}</i>} {w.cefr && <Badge tone="indigo">{w.cefr}</Badge>}
          </div>
          <div className="mt-2 text-lg">{w.meaningVi}</div>
          {w.example && (
            <div className="mt-3 rounded-xl bg-slate-50 px-4 py-3 dark:bg-slate-800/60">
              <div>{w.example}</div>
              {w.exampleVi && <div className="text-sm text-slate-500">{w.exampleVi}</div>}
            </div>
          )}
          {!!w.synonyms?.length && <div className="mt-2 text-sm">Đồng nghĩa: {w.synonyms.join(', ')}</div>}
          {!!w.collocations?.length && <div className="mt-1 text-sm">Collocation: {w.collocations.join('; ')}</div>}
          <RelatedNotes keys={[linkKey('w', w.word)]} />
          <div className="mt-4 flex justify-end">
            <Button onClick={() => navigate(`/topics/${w.topicId}`)}>Mở chủ đề</Button>
          </div>
        </div>
      ) : (
        <div className="text-slate-500">
          “{value}” chưa có trong kho từ vựng. Bạn có thể thêm ở trang <b>Từ vựng của tôi</b> hoặc tra bằng phím tắt tra nhanh.
          <RelatedNotes keys={[linkKey('w', value)]} />
        </div>
      )}
    </Modal>
  )
}

/** Trả về hàm xử lý khoá liên kết + phần tử modal cần render. */
export function useNoteLinkHandler(): { onLink: (key: string) => void; element: ReactNode } {
  const navigate = useNavigate()
  const [word, setWord] = useState<string | null>(null)
  const onLink = (key: string): void => {
    const k = splitKey(key)
    if (!k) return
    if (k.kind === 'w') setWord(k.value)
    else if (k.kind === 't') navigate(`/reading?text=${encodeURIComponent(k.value)}`)
    else {
      void db.notes
        .filter((n) => n.title.trim().toLowerCase() === k.value)
        .first()
        .then((n) => {
          if (n) navigate(`/notes/${n.id}`)
          else toast.info(`Chưa có ghi chú “${k.value}”.`)
        })
    }
  }
  return { onLink, element: word ? <WordPeek value={word} onClose={() => setWord(null)} /> : null }
}

/** Modal tạo ghi chú nhanh (điền sẵn tiêu đề / nội dung). */
export function QuickNoteModal({
  open,
  onClose,
  title: initialTitle,
  body: initialBody,
  tags: initialTags = []
}: {
  open: boolean
  onClose: () => void
  title: string
  body: string
  tags?: string[]
}): ReactNode {
  const [title, setTitle] = useState(initialTitle)
  const [body, setBody] = useState(initialBody)
  const [tags, setTags] = useState(initialTags.join(', '))
  useEffect(() => {
    if (!open) return
    setTitle(initialTitle)
    setBody(initialBody)
    setTags(initialTags.join(', '))
  }, [open])

  const save = async (): Promise<void> => {
    await createNote({ title, body, tags: parseTags(tags) })
    toast.success('Đã lưu ghi chú.')
    onClose()
  }

  return (
    <Modal open={open} title="Ghi chú nhanh" onClose={onClose} wide>
      <div className="space-y-3" onKeyDown={(e) => e.stopPropagation()}>
        <Field label="Tiêu đề">
          <input className={inputCls} value={title} onChange={(e) => setTitle(e.target.value)} autoFocus />
        </Field>
        <Field label="Nội dung (Markdown)" hint="Liên kết từ vựng: [[từ]] · ghi chú khác: [[note:Tiêu đề]]">
          <textarea
            className={`${inputCls} min-h-40 font-mono`}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && e.ctrlKey) void save()
            }}
          />
        </Field>
        <Field label="Tag" hint="Cách nhau bởi dấu phẩy">
          <input className={inputCls} value={tags} onChange={(e) => setTags(e.target.value)} />
        </Field>
        <div className="flex justify-end gap-2">
          <Button onClick={onClose}>Huỷ</Button>
          <Button variant="primary" onClick={() => void save()}>
            Lưu (Ctrl+Enter)
          </Button>
        </div>
      </div>
    </Modal>
  )
}
