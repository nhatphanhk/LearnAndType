/** Thêm / sửa bài câu – đoạn văn do người dùng dán vào. */
import { useMemo, useState, type ReactNode } from 'react'
import { splitSentences } from '@/core/sentences'
import { CEFR_LEVELS } from '@/core/packs'
import { parseTags } from '@/core/notes'
import { translateVi } from '@/core/lookup'
import { addUserText, updateUserText } from '@/db/textRepo'
import { toast } from './Toast'
import { Button, Field, cx, inputCls } from './ui'
import type { Cefr, TextItem, TextQuestion } from '@/types'

const VI_SPLIT = /\n+/

export function TextImport({
  initial,
  onDone,
  onCancel
}: {
  initial?: TextItem
  onDone: (id: string) => void
  onCancel: () => void
}): ReactNode {
  const [title, setTitle] = useState(initial?.title ?? '')
  const [en, setEn] = useState(initial ? initial.sentences.map((s) => s.en).join('\n') : '')
  const [vi, setVi] = useState<string[]>(initial ? initial.sentences.map((s) => s.vi ?? '') : [])
  const [cefr, setCefr] = useState<Cefr | ''>(initial?.cefr ?? '')
  const [tags, setTags] = useState((initial?.tags ?? []).join(', '))
  const [questions, setQuestions] = useState<TextQuestion[]>(initial?.questions ?? [])
  const [busy, setBusy] = useState<'' | 'translate' | 'save'>('')
  const [bulkVi, setBulkVi] = useState('')

  const sentences = useMemo(() => splitSentences(en), [en])

  const setViAt = (i: number, v: string): void => {
    const next = [...vi]
    next[i] = v
    setVi(next)
  }

  /** Dán cả bản dịch (mỗi câu một dòng, hoặc cả đoạn) → chia theo câu. */
  const applyBulkVi = (): void => {
    const lines = bulkVi.split(VI_SPLIT).map((s) => s.trim()).filter(Boolean)
    const parts = lines.length >= sentences.length ? lines : splitSentences(bulkVi)
    setVi(sentences.map((_, i) => parts[i] ?? vi[i] ?? ''))
    setBulkVi('')
  }

  const autoTranslate = async (): Promise<void> => {
    setBusy('translate')
    try {
      const next = [...vi]
      let failed = 0
      for (let i = 0; i < sentences.length; i++) {
        if (next[i]?.trim()) continue
        try {
          next[i] = await translateVi(sentences[i], { allowSame: false })
          setVi([...next])
        } catch {
          failed++
        }
      }
      if (failed) toast.error(`Không dịch được ${failed} câu (mất mạng hoặc hết hạn mức dịch miễn phí hôm nay).`)
      else toast.success('Đã dịch tự động — nên đọc lại để sửa cho tự nhiên.')
    } finally {
      setBusy('')
    }
  }

  const save = async (): Promise<void> => {
    if (!sentences.length) {
      toast.error('Hãy dán ít nhất một câu tiếng Anh.')
      return
    }
    setBusy('save')
    try {
      const input = {
        title,
        en: sentences.join('\n'),
        vi: sentences.map((_, i) => vi[i]),
        ...(cefr ? { cefr } : {}),
        tags: parseTags(tags),
        questions: questions.filter((q) => q.q.trim() && q.options.filter((o) => o.trim()).length >= 2)
      }
      if (initial) {
        await updateUserText(initial.id, input)
        onDone(initial.id)
      } else {
        onDone(await addUserText(input))
      }
    } catch (e) {
      toast.error(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy('')
    }
  }

  const setQ = (i: number, patch: Partial<TextQuestion>): void =>
    setQuestions(questions.map((q, k) => (k === i ? { ...q, ...patch } : q)))

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_120px_1fr]">
        <Field label="Tiêu đề (tuỳ chọn)">
          <input className={inputCls} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="VD: Email xin nghỉ phép" />
        </Field>
        <Field label="Cấp độ">
          <select className={inputCls} value={cefr} onChange={(e) => setCefr(e.target.value as Cefr | '')}>
            <option value="">—</option>
            {CEFR_LEVELS.map((l) => (
              <option key={l}>{l}</option>
            ))}
          </select>
        </Field>
        <Field label="Tag">
          <input className={inputCls} value={tags} onChange={(e) => setTags(e.target.value)} placeholder="email, công việc" />
        </Field>
      </div>

      <Field
        label="Văn bản tiếng Anh"
        hint="Dán một câu hoặc cả đoạn văn (bài báo, transcript, email…). App tự tách thành từng câu để chép chính tả / dịch."
      >
        <textarea
          className={`${inputCls} min-h-32`}
          value={en}
          onChange={(e) => setEn(e.target.value)}
          placeholder="I started a new job last week. Everyone has been very friendly…"
          autoFocus
        />
      </Field>

      {sentences.length > 0 && (
        <div>
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <span className="text-sm font-medium">
              {sentences.length} câu · Bản dịch tiếng Việt <span className="font-normal text-slate-500">(cần cho chế độ Dịch Việt → Anh)</span>
            </span>
            <Button size="sm" onClick={() => void autoTranslate()} disabled={!!busy}>
              {busy === 'translate' ? 'Đang dịch…' : '🌐 Dịch tự động câu còn trống'}
            </Button>
          </div>
          <ol className="max-h-72 space-y-2 overflow-y-auto pr-1">
            {sentences.map((s, i) => (
              <li key={`${i}-${s}`} className="rounded-lg bg-slate-50 p-2.5 dark:bg-slate-800/60">
                <div className="text-sm">
                  <span className="mr-1 text-slate-400">{i + 1}.</span>
                  {s}
                </div>
                <input
                  className={cx(inputCls, 'mt-1.5')}
                  value={vi[i] ?? ''}
                  onChange={(e) => setViAt(i, e.target.value)}
                  placeholder="Bản dịch…"
                  aria-label={`Bản dịch câu ${i + 1}`}
                />
              </li>
            ))}
          </ol>
          <details className="mt-2 text-sm">
            <summary className="cursor-pointer text-slate-500">Dán cả bản dịch một lần</summary>
            <textarea
              className={`${inputCls} mt-2 min-h-20`}
              value={bulkVi}
              onChange={(e) => setBulkVi(e.target.value)}
              placeholder="Mỗi câu một dòng (hoặc cả đoạn — app tự tách)"
            />
            <Button size="sm" className="mt-1" onClick={applyBulkVi} disabled={!bulkVi.trim()}>
              Chia vào từng câu
            </Button>
          </details>
        </div>
      )}

      <details open={questions.length > 0}>
        <summary className="cursor-pointer text-sm font-medium">Câu hỏi đọc hiểu (tuỳ chọn) — {questions.length}</summary>
        <div className="mt-2 space-y-3">
          {questions.map((q, i) => (
            <div key={i} className="rounded-lg p-3 ring-1 ring-slate-200 dark:ring-slate-700">
              <div className="flex gap-2">
                <input className={inputCls} value={q.q} onChange={(e) => setQ(i, { q: e.target.value })} placeholder="Câu hỏi" />
                <Button size="sm" variant="ghost" onClick={() => setQuestions(questions.filter((_, k) => k !== i))} title="Xoá câu hỏi">
                  ✕
                </Button>
              </div>
              <div className="mt-2 grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                {q.options.map((o, k) => (
                  <label key={k} className="flex items-center gap-2">
                    <input
                      type="radio"
                      name={`q${i}`}
                      checked={q.answer === k}
                      onChange={() => setQ(i, { answer: k })}
                      title="Đáp án đúng"
                    />
                    <input
                      className={inputCls}
                      value={o}
                      onChange={(e) => setQ(i, { options: q.options.map((x, j) => (j === k ? e.target.value : x)) })}
                      placeholder={`Phương án ${String.fromCharCode(65 + k)}`}
                    />
                  </label>
                ))}
              </div>
            </div>
          ))}
          <Button size="sm" onClick={() => setQuestions([...questions, { q: '', options: ['', '', '', ''], answer: 0 }])}>
            ＋ Thêm câu hỏi
          </Button>
        </div>
      </details>

      <div className="flex justify-end gap-2">
        <Button onClick={onCancel}>Huỷ</Button>
        <Button variant="primary" onClick={() => void save()} disabled={!!busy || !sentences.length}>
          {initial ? 'Lưu thay đổi' : `Lưu bài (${sentences.length} câu)`}
        </Button>
      </div>
    </div>
  )
}
