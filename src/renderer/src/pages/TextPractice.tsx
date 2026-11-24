import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router-dom'
import { Rating, type Grade } from 'ts-fsrs'
import { db } from '@/db/schema'
import { discardTextSessionIfEmpty, finishText, recordTextAttempt } from '@/db/textRepo'
import { saveSessionStats, startSession } from '@/db/repo'
import { diffWords, makePassageCloze, nextWordHint, type DiffOp, type DiffResult } from '@/core/textDiff'
import { gradeForAccuracy } from '@/core/srs'
import { calcWpm, charsEqual, normalize } from '@/core/typing'
import { countWords } from '@/core/sentences'
import { speak, stopSpeaking } from '@/hooks/useSpeech'
import { sfx } from '@/hooks/sfx'
import { useSettings } from '@/store/settingsStore'
import { QuickNoteModal } from '@/components/NoteLinks'
import { Badge, Button, Card, Kbd, StatTile, cx, inputCls } from '@/components/ui'
import { TEXT_MODES } from './Texts'
import type { TextItem, TextMode } from '@/types'

interface LaunchState {
  mode: TextMode
  ids: string[]
}

/** Kết quả một bài sau khi luyện xong. */
interface TextResult {
  text: TextItem
  accuracy: number
  grade: Grade
  wrongWords: string[]
}

const GRADE_LABEL: Record<number, { text: string; tone: 'rose' | 'amber' | 'indigo' | 'emerald' }> = {
  [Rating.Again]: { text: 'Chưa được', tone: 'rose' },
  [Rating.Hard]: { text: 'Khó', tone: 'amber' },
  [Rating.Good]: { text: 'Được', tone: 'indigo' },
  [Rating.Easy]: { text: 'Dễ', tone: 'emerald' }
}

export default function TextPractice(): ReactNode {
  const location = useLocation()
  const st = location.state as LaunchState | null
  const [loaded, setLoaded] = useState<{ key: string; texts: TextItem[] } | null>(null)
  useEffect(() => {
    if (!st?.ids?.length) return
    void db.texts.bulkGet(st.ids).then((list) => setLoaded({ key: location.key, texts: list.filter((t): t is TextItem => !!t) }))
  }, [location.key])
  if (!st?.ids?.length) return <Navigate to="/reading" replace />
  // "Luyện lại" điều hướng tới chính trang này → location.key đổi → phiên mới
  if (!loaded || loaded.key !== location.key) return null
  if (!loaded.texts.length) return <Navigate to="/reading" replace />
  return <Session key={location.key} mode={st.mode} texts={loaded.texts} />
}

/* =============================== Phiên luyện =============================== */

function Session({ mode, texts }: { mode: TextMode; texts: TextItem[] }): ReactNode {
  const navigate = useNavigate()
  const algorithm = useSettings((s) => s.srsAlgorithm)
  const [sessionId, setSessionId] = useState<number | null>(null)
  const [textIdx, setTextIdx] = useState(0)
  const [results, setResults] = useState<TextResult[]>([])
  const [finished, setFinished] = useState(false)
  const stats = useRef({ startedAt: Date.now(), activeMs: 0, chars: 0, steps: 0, correct: 0, keystrokes: 0 })

  useEffect(() => {
    let id: number | null = null
    void startSession('text', null).then((sid) => {
      id = sid
      setSessionId(sid)
    })
    return () => {
      stopSpeaking()
      if (id !== null) void discardTextSessionIfEmpty(id)
    }
  }, [])

  const saveStats = async (done: TextResult[]): Promise<void> => {
    if (sessionId === null) return
    const s = stats.current
    const acc = done.length ? Math.round(done.reduce((a, r) => a + r.accuracy, 0) / done.length) : 100
    await saveSessionStats(sessionId, {
      endedAt: Date.now(),
      activeMs: s.activeMs,
      wordsTotal: s.steps,
      wordsCorrect: s.correct,
      keystrokes: s.keystrokes,
      correctKeystrokes: Math.round((s.keystrokes * acc) / 100),
      wpm: calcWpm(s.chars, s.activeMs),
      accuracy: acc,
      newWordsLearned: 0,
      promoted: 0
    })
  }

  const onTextDone = async (r: Omit<TextResult, 'text'>): Promise<void> => {
    const text = texts[textIdx]
    await finishText(text.id, mode, r.accuracy, r.grade, algorithm)
    const next = [...results, { ...r, text }]
    setResults(next)
    await saveStats(next)
    if (textIdx + 1 < texts.length) setTextIdx(textIdx + 1)
    else {
      sfx.done()
      setFinished(true)
    }
  }

  const quit = async (): Promise<void> => {
    stopSpeaking()
    await saveStats(results)
    if (results.length) setFinished(true)
    else navigate('/reading')
  }

  if (sessionId === null) return null
  if (finished) return <Summary mode={mode} results={results} texts={texts} />

  const text = texts[textIdx]
  const info = TEXT_MODES.find((m) => m.mode === mode)!
  const common = { key: `${text.id}-${textIdx}`, text, sessionId, stats: stats.current, onDone: onTextDone }

  return (
    <div className="flex h-full flex-col">
      <header className="flex items-center gap-4 border-b border-slate-200 bg-white px-6 py-3 dark:border-slate-800 dark:bg-slate-900">
        <Button variant="ghost" size="sm" onClick={() => void quit()} title="Thoát (Esc)">
          ✕ Thoát
        </Button>
        <div className="font-semibold">
          <span className="emoji mr-1.5">{info.icon}</span>
          {info.title}
        </div>
        <div className="min-w-0 flex-1 truncate text-sm text-slate-500">
          {[texts.length > 1 && `Bài ${textIdx + 1}/${texts.length}`, text.kind === 'passage' && text.title].filter(Boolean).join(' · ')}
        </div>
        {text.cefr && <Badge tone="indigo">{text.cefr}</Badge>}
      </header>
      <div className="flex-1 overflow-y-auto px-6 py-8">
        <div className="mx-auto max-w-3xl">
          {mode === 'reading' ? <ReadingRunner {...common} /> : <SentenceRunner {...common} mode={mode} onQuit={() => void quit()} />}
        </div>
      </div>
    </div>
  )
}

interface RunnerProps {
  text: TextItem
  sessionId: number
  stats: { activeMs: number; chars: number; steps: number; correct: number; keystrokes: number }
  onDone: (r: Omit<TextResult, 'text'>) => Promise<void>
}

/* ===================== Nghe – chép / Gõ chép / Dịch (theo câu) ===================== */

/** Tô màu kết quả so sánh từng từ. */
export function DiffView({ ops }: { ops: DiffOp[] }): ReactNode {
  return (
    <div className="text-lg leading-loose">
      {ops.map((o, i) => {
        if (o.type === 'ok')
          return (
            <span key={i} className="text-emerald-700 dark:text-emerald-400">
              {o.text}{' '}
            </span>
          )
        if (o.type === 'missing')
          return (
            <span key={i} className="rounded bg-amber-100 px-1 text-amber-800 dark:bg-amber-950 dark:text-amber-300" title="Thiếu từ này">
              {o.expected}
              {'  '}
            </span>
          )
        if (o.type === 'extra')
          return (
            <span key={i} className="text-rose-500 line-through" title="Thừa">
              {o.got}{' '}
            </span>
          )
        return (
          <span key={i} title={`Bạn gõ “${o.got}”`}>
            <span className="text-rose-500 line-through">{o.got}</span>{' '}
            <span className="rounded bg-emerald-100 px-1 font-semibold text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">{o.expected}</span>{' '}
          </span>
        )
      })}
    </div>
  )
}

/** Hiện câu mẫu, tô màu ký tự theo phần đã gõ (chế độ Gõ chép). */
function CopyTarget({ target, typed }: { target: string; typed: string }): ReactNode {
  const cells: ReactNode[] = []
  for (let i = 0; i < target.length; i++) {
    const c = typed[i]
    const state = c === undefined ? 'pending' : charsEqual(target[i], c) ? 'ok' : 'bad'
    cells.push(
      <span
        key={i}
        className={cx(
          state === 'ok' && 'text-emerald-600 dark:text-emerald-400',
          state === 'bad' && 'rounded-sm bg-rose-200 text-rose-700 dark:bg-rose-900 dark:text-rose-200',
          state === 'pending' && 'text-slate-500 dark:text-slate-400',
          i === typed.length && 'border-b-2 border-indigo-500'
        )}
      >
        {target[i]}
      </span>
    )
  }
  return <div className="font-mono text-xl leading-relaxed whitespace-pre-wrap">{cells}</div>
}

function SentenceRunner({ text, sessionId, stats, onDone, mode, onQuit }: RunnerProps & { mode: TextMode; onQuit: () => void }): ReactNode {
  const speechRate = useSettings((s) => s.speechRate)
  const autoAdvance = useSettings((s) => s.autoAdvance)
  // Dịch: chỉ những câu có bản dịch
  const steps = useMemo(
    () => text.sentences.map((s, i) => ({ ...s, i })).filter((s) => mode !== 'translate' || s.vi),
    [text.id, mode]
  )
  const [pos, setPos] = useState(0)
  const [typed, setTyped] = useState('')
  const [result, setResult] = useState<DiffResult | null>(null)
  const [hinted, setHinted] = useState(false)
  const [plays, setPlays] = useState(0)
  const [selfGrade, setSelfGrade] = useState<Grade | null>(null)
  const [noting, setNoting] = useState(false)
  const acc = useRef<{ accuracy: number[]; wrong: string[]; grades: Grade[]; hinted: boolean }>({ accuracy: [], wrong: [], grades: [], hinted: false })
  const startedAt = useRef(Date.now())
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const submitted = useRef(false)
  const nextRef = useRef<() => Promise<void>>(async () => {})
  const step = steps[pos]

  const play = (slow = false): void => {
    if (!step) return
    speak(step.en, { rate: slow ? Math.max(0.5, speechRate * 0.7) : speechRate })
    setPlays((n) => n + 1)
  }

  useEffect(() => {
    startedAt.current = Date.now()
    submitted.current = false
    setTyped('')
    setResult(null)
    setHinted(false)
    setSelfGrade(null)
    setPlays(0)
    inputRef.current?.focus()
    if (mode === 'dictation') {
      const t = setTimeout(() => play(), 250)
      return () => clearTimeout(t)
    }
    return undefined
  }, [pos])

  if (!step) {
    // Không có câu dùng được (VD dịch mà thiếu bản dịch)
    return (
      <Card>
        <div className="text-center text-slate-500">Bài này không có câu dùng được cho chế độ này.</div>
        <div className="mt-4 flex justify-center">
          <Button onClick={() => void onDone({ accuracy: 0, grade: Rating.Again, wrongWords: [] })}>Bỏ qua</Button>
        </div>
      </Card>
    )
  }

  const submit = async (value = typed): Promise<void> => {
    if (submitted.current || !value.trim()) return
    submitted.current = true
    const r = diffWords(step.en, value)
    const ms = Date.now() - startedAt.current
    setTyped(value)
    setResult(r)
    stats.activeMs += Math.min(ms, 5 * 60_000)
    stats.chars += value.length
    stats.keystrokes += value.length
    stats.steps += 1
    const correct = r.accuracy >= 90
    if (correct) stats.correct += 1
    acc.current.accuracy.push(r.accuracy)
    acc.current.wrong.push(...r.wrongWords)
    acc.current.hinted ||= hinted
    if (r.accuracy === 100) sfx.correct()
    else if (!correct) sfx.wrong()
    if (mode === 'dictation' || r.accuracy < 100) speak(step.en, { rate: speechRate })
    await recordTextAttempt({
      sessionId,
      text,
      mode,
      index: step.i,
      accuracy: r.accuracy,
      correct,
      durationMs: ms,
      answer: value.trim(),
      wrongWords: r.wrongWords
    })
    // Gõ chép đúng hết: tự sang câu sau
    if (mode === 'copy' && r.accuracy === 100 && autoAdvance) setTimeout(() => void nextRef.current(), 700)
  }

  const next = async (): Promise<void> => {
    if (!result) return
    if (mode === 'translate') {
      if (selfGrade === null) return
      acc.current.grades.push(selfGrade)
    }
    if (pos + 1 < steps.length) {
      setPos(pos + 1)
      return
    }
    const a = acc.current
    const avg = Math.round(a.accuracy.reduce((x, y) => x + y, 0) / Math.max(1, a.accuracy.length))
    // Dịch: điểm tự chấm (lấy trung bình, làm tròn xuống); còn lại theo độ chính xác
    const grade: Grade =
      mode === 'translate'
        ? (Math.max(Rating.Again, Math.floor(a.grades.reduce((x, y) => x + y, 0) / Math.max(1, a.grades.length))) as Grade)
        : gradeForAccuracy(avg, a.hinted)
    await onDone({ accuracy: avg, grade, wrongWords: [...new Set(a.wrong)] })
  }

  nextRef.current = next

  // Gõ chép: gõ khớp hết là tự nộp
  const onChange = (raw: string): void => {
    if (submitted.current) return
    const v = raw.replace(/\n/g, ' ')
    setTyped(v)
    if (mode === 'copy' && normalize(v) === normalize(step.en)) void submit(v)
  }

  const hint = (): void => {
    if (result) return
    const w = nextWordHint(step.en, typed)
    if (!w) return
    setHinted(true)
    const words = typed.trim() ? typed.trim().split(/\s+/) : []
    // Giữ các từ đã đúng, thay từ đang sai bằng từ gợi ý
    const keep = step.en.split(/\s+/).slice(0, words.length).filter((x, k) => normalize(x) === normalize(words[k] ?? ''))
    setTyped(`${[...keep, w].join(' ')} `)
    inputRef.current?.focus()
  }

  const onKeyDown = (e: React.KeyboardEvent): void => {
    if (e.key === 'Escape') {
      e.preventDefault()
      onQuit()
      return
    }
    if (e.ctrlKey && e.key === ' ') {
      e.preventDefault()
      play()
      return
    }
    if (e.ctrlKey && e.key === 'ArrowDown') {
      e.preventDefault()
      play(true)
      return
    }
    if (e.ctrlKey && e.key.toLowerCase() === 'n') {
      e.preventDefault()
      setNoting(true)
      return
    }
    if (e.key === 'Tab') {
      e.preventDefault()
      hint()
      return
    }
    if (result && mode === 'translate' && /^[1-4]$/.test(e.key)) {
      e.preventDefault()
      setSelfGrade(Number(e.key) as Grade)
      return
    }
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      if (result) void next()
      else void submit()
    }
  }

  const wordsDone = steps.length > 1 ? `Câu ${pos + 1}/${steps.length}` : 'Câu'

  return (
    <div onKeyDown={onKeyDown}>
      <div className="mb-3 flex items-center justify-between text-sm text-slate-500">
        <span>
          {wordsDone} · {countWords(step.en)} từ
        </span>
        <div className="h-1.5 w-48 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
          <div className="h-full bg-indigo-500 transition-all" style={{ width: `${((pos + (result ? 1 : 0)) / steps.length) * 100}%` }} />
        </div>
      </div>

      <Card className="p-6">
        {mode === 'dictation' && (
          <div className="flex flex-col items-center gap-3">
            <div className="flex gap-3">
              <Button size="lg" variant="primary" onClick={() => play()}>
                <span className="emoji">🔊</span> Nghe lại
              </Button>
              <Button size="lg" onClick={() => play(true)}>
                <span className="emoji">🐢</span> Đọc chậm
              </Button>
            </div>
            <div className="text-xs text-slate-500">Đã nghe {plays} lần</div>
            {result && <div className="mt-2 text-center text-xl">{step.en}</div>}
            {result && step.vi && <div className="text-center text-slate-500">{step.vi}</div>}
          </div>
        )}
        {mode === 'copy' && (
          <div>
            <CopyTarget target={step.en} typed={typed} />
            {step.vi && <div className="mt-3 text-slate-500">{step.vi}</div>}
          </div>
        )}
        {mode === 'translate' && (
          <div>
            <div className="text-xs font-medium tracking-wide text-slate-500 uppercase">Dịch sang tiếng Anh</div>
            <div className="mt-1 text-xl font-medium">{step.vi}</div>
            {result && (
              <div className="mt-3 rounded-xl bg-emerald-50 px-4 py-3 dark:bg-emerald-950/40">
                <div className="text-xs text-emerald-700 dark:text-emerald-400">Đáp án tham khảo (có nhiều cách dịch đúng)</div>
                <div className="mt-0.5 flex items-center gap-2 text-lg">
                  {step.en}
                  <button type="button" className="emoji cursor-pointer text-base" onClick={() => speak(step.en)} title="Nghe">
                    🔊
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        <textarea
          ref={inputRef}
          className={cx(
            inputCls,
            'mt-5 min-h-20 resize-none text-lg',
            mode === 'copy' && 'font-mono',
            result && 'bg-slate-50 dark:bg-slate-800/60'
          )}
          value={typed}
          readOnly={!!result}
          onChange={(e) => onChange(e.target.value)}
          placeholder={mode === 'dictation' ? 'Gõ câu bạn nghe được…' : mode === 'copy' ? 'Gõ lại câu phía trên…' : 'Viết câu tiếng Anh…'}
          spellCheck={false}
          autoComplete="off"
          autoFocus
          aria-label="Ô nhập câu"
        />

        {result && (
          <div className="mt-4">
            <div className="mb-1 flex items-center gap-2 text-sm">
              <span className="font-medium">Kết quả:</span>
              <Badge tone={result.accuracy === 100 ? 'emerald' : result.accuracy >= 85 ? 'amber' : 'rose'}>{result.accuracy}% đúng</Badge>
              <span className="text-slate-500">
                {result.okCount}/{result.total} từ
              </span>
            </div>
            {result.accuracy < 100 && <DiffView ops={result.ops} />}
          </div>
        )}

        {result && mode === 'translate' && (
          <div className="mt-4">
            <div className="mb-2 text-sm font-medium">Tự chấm câu dịch của bạn:</div>
            <div className="flex flex-wrap gap-2">
              {[Rating.Again, Rating.Hard, Rating.Good, Rating.Easy].map((g) => (
                <Button key={g} variant={selfGrade === g ? 'primary' : 'secondary'} onClick={() => setSelfGrade(g as Grade)}>
                  <Kbd>{g}</Kbd> {GRADE_LABEL[g].text}
                </Button>
              ))}
            </div>
          </div>
        )}
      </Card>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-sm text-slate-500">
        <div className="flex flex-wrap gap-x-4 gap-y-1">
          {!result && (
            <span>
              <Kbd>Enter</Kbd> nộp
            </span>
          )}
          {result && (
            <span>
              <Kbd>Enter</Kbd> {mode === 'translate' && selfGrade === null ? 'sau khi tự chấm' : 'câu tiếp'}
            </span>
          )}
          <span>
            <Kbd>Tab</Kbd> gợi ý từ tiếp
          </span>
          <span>
            <Kbd>Ctrl</Kbd>+<Kbd>Space</Kbd> nghe
          </span>
          {mode === 'dictation' && (
            <span>
              <Kbd>Ctrl</Kbd>+<Kbd>↓</Kbd> đọc chậm
            </span>
          )}
          <span>
            <Kbd>Ctrl</Kbd>+<Kbd>N</Kbd> ghi chú
          </span>
        </div>
        <div className="flex gap-2">
          {!result ? (
            <Button variant="primary" onClick={() => void submit()} disabled={!typed.trim()}>
              Kiểm tra
            </Button>
          ) : (
            <Button variant="primary" onClick={() => void next()} disabled={mode === 'translate' && selfGrade === null}>
              Tiếp →
            </Button>
          )}
        </div>
      </div>

      <QuickNoteModal
        open={noting}
        onClose={() => {
          setNoting(false)
          inputRef.current?.focus()
        }}
        title={`Ghi chú: ${text.kind === 'passage' ? text.title : step.en.slice(0, 40)}`}
        body={`> ${step.en}${step.vi ? `\n> _${step.vi}_` : ''}\n\nNguồn: [[text:${text.id}|${text.title}]]\n\n`}
      />
    </div>
  )
}

/* ================================ Đọc hiểu ================================ */

function ReadingRunner({ text, sessionId, stats, onDone }: RunnerProps): ReactNode {
  const [phase, setPhase] = useState<'read' | 'quiz' | 'cloze'>('read')
  const [showVi, setShowVi] = useState(false)
  const [qi, setQi] = useState(0)
  const [picked, setPicked] = useState<number | null>(null)
  const [score, setScore] = useState({ ok: 0, total: 0 })
  const [answers, setAnswers] = useState<string[]>([])
  const [checked, setChecked] = useState(false)
  const [noting, setNoting] = useState(false)
  const startedAt = useRef(Date.now())
  const questions = text.questions ?? []
  const cloze = useMemo(() => makePassageCloze(text.en), [text.id])
  const blanks = cloze.filter((p) => p.type === 'blank')

  const begin = (): void => {
    stats.activeMs += Math.min(Date.now() - startedAt.current, 10 * 60_000)
    startedAt.current = Date.now()
    setPhase(questions.length ? 'quiz' : 'cloze')
  }

  const choose = async (k: number): Promise<void> => {
    if (picked !== null) return
    const q = questions[qi]
    const ok = k === q.answer
    setPicked(k)
    setScore((s) => ({ ok: s.ok + (ok ? 1 : 0), total: s.total + 1 }))
    stats.steps += 1
    if (ok) {
      stats.correct += 1
      sfx.correct()
    } else sfx.wrong()
    await recordTextAttempt({
      sessionId,
      text,
      mode: 'reading',
      index: qi,
      accuracy: ok ? 100 : 0,
      correct: ok,
      durationMs: Date.now() - startedAt.current,
      answer: q.options[k]
    })
    startedAt.current = Date.now()
  }

  const nextQ = (): void => {
    setPicked(null)
    if (qi + 1 < questions.length) setQi(qi + 1)
    else setPhase('cloze')
  }

  const checkCloze = async (): Promise<void> => {
    if (checked) return
    setChecked(true)
    let ok = 0
    const wrong: string[] = []
    blanks.forEach((b, k) => {
      if (b.type !== 'blank') return
      if (normalize(answers[k] ?? '') === normalize(b.answer)) ok++
      else wrong.push(`${b.answer.toLowerCase()}>${normalize(answers[k] ?? '')}`)
    })
    stats.steps += blanks.length
    stats.correct += ok
    stats.activeMs += Math.min(Date.now() - startedAt.current, 10 * 60_000)
    const accuracy = blanks.length ? Math.round((ok / blanks.length) * 100) : 100
    if (accuracy === 100) sfx.correct()
    await recordTextAttempt({
      sessionId,
      text,
      mode: 'reading',
      index: questions.length,
      accuracy,
      correct: accuracy >= 80,
      durationMs: Date.now() - startedAt.current,
      wrongWords: wrong
    })
    setScore((s) => ({ ok: s.ok + ok, total: s.total + blanks.length }))
  }

  const finish = async (): Promise<void> => {
    const accuracy = score.total ? Math.round((score.ok / score.total) * 100) : 100
    const grade: Grade = accuracy < 60 ? Rating.Again : accuracy < 80 ? Rating.Hard : accuracy < 100 ? Rating.Good : Rating.Easy
    const wrong = blanks.flatMap((b, k) => (b.type === 'blank' && normalize(answers[k] ?? '') !== normalize(b.answer) ? [b.answer.toLowerCase()] : []))
    await onDone({ accuracy, grade, wrongWords: wrong })
  }

  return (
    <div>
      {phase === 'read' && (
        <Card className="p-6">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-xl font-semibold">{text.title}</h2>
            <div className="flex gap-2">
              <Button size="sm" onClick={() => speak(text.en)}>
                🔊 Nghe
              </Button>
              {text.sentences.some((s) => s.vi) && (
                <Button size="sm" onClick={() => setShowVi(!showVi)}>
                  {showVi ? 'Ẩn dịch' : 'Hiện dịch'}
                </Button>
              )}
              <Button size="sm" onClick={() => setNoting(true)}>
                🗒️
              </Button>
            </div>
          </div>
          <div className="space-y-2 text-[17px] leading-relaxed">
            {showVi ? (
              text.sentences.map((s, i) => (
                <div key={i}>
                  <div>{s.en}</div>
                  {s.vi && <div className="text-sm text-slate-500">{s.vi}</div>}
                </div>
              ))
            ) : (
              <p>{text.en}</p>
            )}
          </div>
          <div className="mt-6 flex justify-end">
            <Button variant="primary" onClick={begin}>
              {questions.length ? `Trả lời ${questions.length} câu hỏi →` : 'Làm bài điền từ →'}
            </Button>
          </div>
        </Card>
      )}

      {phase === 'quiz' && questions[qi] && (
        <Card className="p-6">
          <div className="mb-2 text-sm text-slate-500">
            Câu hỏi {qi + 1}/{questions.length}
          </div>
          <div className="text-lg font-medium">{questions[qi].q}</div>
          <div className="mt-4 grid gap-2">
            {questions[qi].options.map((o, k) => {
              const q = questions[qi]
              const state = picked === null ? 'idle' : k === q.answer ? 'right' : k === picked ? 'wrong' : 'idle'
              return (
                <button
                  key={k}
                  type="button"
                  disabled={picked !== null}
                  onClick={() => void choose(k)}
                  className={cx(
                    'flex cursor-pointer items-start gap-3 rounded-xl px-4 py-3 text-left ring-1 transition-colors disabled:cursor-default',
                    state === 'idle' && 'ring-slate-200 hover:bg-slate-50 dark:ring-slate-700 dark:hover:bg-slate-800',
                    state === 'right' && 'bg-emerald-50 ring-emerald-400 dark:bg-emerald-950',
                    state === 'wrong' && 'bg-rose-50 ring-rose-400 dark:bg-rose-950'
                  )}
                >
                  <span className="font-semibold text-slate-400">{String.fromCharCode(65 + k)}.</span>
                  <span>{o}</span>
                </button>
              )
            })}
          </div>
          {picked !== null && (
            <div className="mt-4">
              {questions[qi].explainVi && <div className="rounded-lg bg-slate-50 p-3 text-sm dark:bg-slate-800/60">💡 {questions[qi].explainVi}</div>}
              <div className="mt-3 flex justify-end">
                <Button variant="primary" onClick={nextQ} autoFocus>
                  Tiếp →
                </Button>
              </div>
            </div>
          )}
          <details className="mt-4 text-sm text-slate-500">
            <summary className="cursor-pointer">Xem lại đoạn văn</summary>
            <p className="mt-2 leading-relaxed">{text.en}</p>
          </details>
        </Card>
      )}

      {phase === 'cloze' && (
        <Card className="p-6">
          <div className="mb-3 text-sm text-slate-500">Điền từ còn thiếu ({blanks.length} chỗ trống). Gợi ý: chữ cái đầu của mỗi từ.</div>
          <div className="text-[17px] leading-[2.4]">
            {cloze.map((p, i) => {
              if (p.type === 'text') return <span key={i}>{p.text}</span>
              const val = answers[p.index] ?? ''
              const ok = checked && normalize(val) === normalize(p.answer)
              return (
                <span key={i} className="inline-flex flex-col align-baseline">
                  <input
                    className={cx(
                      'mx-0.5 rounded-md border-b-2 bg-slate-50 px-1.5 text-center outline-none dark:bg-slate-800',
                      !checked && 'border-indigo-400',
                      checked && ok && 'border-emerald-500 text-emerald-700 dark:text-emerald-400',
                      checked && !ok && 'border-rose-500 text-rose-600'
                    )}
                    style={{ width: `${Math.max(4, p.answer.length + 1)}ch` }}
                    value={val}
                    readOnly={checked}
                    placeholder={p.answer[0]}
                    aria-label={`Chỗ trống ${p.index + 1}`}
                    onChange={(e) => {
                      const next = [...answers]
                      next[p.index] = e.target.value
                      setAnswers(next)
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault()
                        if (checked) void finish()
                        else void checkCloze()
                      }
                    }}
                  />
                  {checked && !ok && <span className="text-center text-xs leading-none text-emerald-700 dark:text-emerald-400">{p.answer}</span>}
                </span>
              )
            })}
          </div>
          <div className="mt-6 flex items-center justify-between">
            <span className="text-sm text-slate-500">
              {checked && `Điểm cả bài: ${score.ok}/${score.total}`}
            </span>
            {!checked ? (
              <Button variant="primary" onClick={() => void checkCloze()}>
                Kiểm tra
              </Button>
            ) : (
              <Button variant="primary" onClick={() => void finish()}>
                Xong bài →
              </Button>
            )}
          </div>
        </Card>
      )}

      <QuickNoteModal
        open={noting}
        onClose={() => setNoting(false)}
        title={`Ghi chú: ${text.title}`}
        body={`Bài: [[text:${text.id}|${text.title}]]\n\n`}
      />
    </div>
  )
}

/* ================================ Tổng kết ================================ */

function Summary({ mode, results, texts }: { mode: TextMode; results: TextResult[]; texts: TextItem[] }): ReactNode {
  const navigate = useNavigate()
  const [noting, setNoting] = useState(false)
  const avg = results.length ? Math.round(results.reduce((a, r) => a + r.accuracy, 0) / results.length) : 0
  const wrong = [...new Set(results.flatMap((r) => r.wrongWords.map((w) => w.split('>')[0]).filter(Boolean)))]
  const info = TEXT_MODES.find((m) => m.mode === mode)!
  return (
    <div className="flex h-full items-start justify-center overflow-y-auto px-6 py-10">
      <div className="w-full max-w-2xl">
        <div className="text-center">
          <div className="emoji text-6xl">{avg >= 90 ? '🎉' : avg >= 70 ? '👍' : '💪'}</div>
          <h1 className="mt-3 text-2xl font-bold">Hoàn thành {info.title.toLowerCase()}</h1>
        </div>
        <div className="mt-6 grid grid-cols-3 gap-3">
          <StatTile label="Số bài" value={results.length} icon="📄" />
          <StatTile label="Độ chính xác" value={`${avg}%`} icon="🎯" tone={avg >= 90 ? 'emerald' : avg >= 70 ? 'amber' : 'rose'} />
          <StatTile label="Từ sai" value={wrong.length} icon="✏️" tone={wrong.length ? 'rose' : 'default'} />
        </div>
        <Card className="mt-5 p-0">
          <ul className="divide-y divide-slate-100 dark:divide-slate-800">
            {results.map((r) => (
              <li key={r.text.id} className="flex items-center gap-3 px-5 py-3">
                <div className="min-w-0 flex-1 truncate">{r.text.kind === 'passage' ? r.text.title : r.text.en}</div>
                <span className="text-sm tabular-nums">{r.accuracy}%</span>
                <Badge tone={GRADE_LABEL[r.grade].tone}>{GRADE_LABEL[r.grade].text}</Badge>
              </li>
            ))}
          </ul>
        </Card>
        {wrong.length > 0 && (
          <Card className="mt-5">
            <div className="mb-2 text-sm font-semibold">Từ cần chú ý</div>
            <div className="flex flex-wrap gap-1.5">
              {wrong.map((w) => (
                <button
                  key={w}
                  type="button"
                  onClick={() => speak(w)}
                  className="cursor-pointer rounded-full bg-rose-50 px-2.5 py-0.5 text-sm text-rose-700 hover:bg-rose-100 dark:bg-rose-950 dark:text-rose-300"
                >
                  {w}
                </button>
              ))}
            </div>
          </Card>
        )}
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <Button onClick={() => navigate('/reading')}>← Danh sách bài</Button>
          {wrong.length > 0 && <Button onClick={() => setNoting(true)}>🗒️ Ghi chú từ sai</Button>}
          <Button
            variant="primary"
            onClick={() => navigate('/reading/practice', { replace: true, state: { mode, ids: texts.map((t) => t.id), retry: Date.now() } })}
          >
            🔁 Luyện lại
          </Button>
        </div>
      </div>
      <QuickNoteModal
        open={noting}
        onClose={() => setNoting(false)}
        title={`Từ hay sai — ${new Date().toLocaleDateString('vi-VN')}`}
        tags={['lỗi sai']}
        body={`Từ gõ sai khi ${info.title.toLowerCase()}:\n\n${wrong.map((w) => `- [[${w}]]`).join('\n')}\n`}
      />
    </div>
  )
}
