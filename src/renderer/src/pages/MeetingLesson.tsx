import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { Button, Card, PageHeader, inputCls } from '@/components/ui'
import { db } from '@/db/schema'
import { speak, stopSpeaking, useEnglishVoices } from '@/hooks/useSpeech'

const voicemail = 'Hi, this is Maya. Our Thursday meeting has moved from ten in the morning to two thirty in the afternoon. Please reply to confirm.'
const email = 'Hi Alex, a client call overlaps with our original meeting time. Let’s meet at 2:30 p.m. on Thursday instead. Please confirm that the new time works for you. Thanks, Maya.'
const steps = [
  { title: 'Nghe', prompt: 'Gõ lại cụm chỉ giờ họp mới bằng tiếng Anh.', answer: 'two thirty in the afternoon' },
  { title: 'Đọc', prompt: 'Vì sao Maya đổi lịch?', options: ['Phòng họp đã được đặt.', 'Trùng giờ gọi với khách hàng.', 'Alex xin nghỉ.'], answer: 'Trùng giờ gọi với khách hàng.' },
  { title: 'Viết', prompt: 'Viết tin nhắn tiếng Anh cho Maya để xác nhận bạn có thể họp lúc 2:30 chiều thứ Năm.' }
]

function normalizeAnswer(value: string): string {
  return value.trim().toLowerCase().replace(/[.!?]+$/, '').replace(/[-\s]+/g, ' ')
}

export default function MeetingLesson(): React.JSX.Element {
  const progress = useLiveQuery(async () => (await db.meta.get('meeting-lesson:v1'))?.value as Record<number, string> | undefined)
  const voices = useEnglishVoices()
  const voice = voices.find((item) => item.localService)
  const [selectedStep, setStep] = useState<number>()
  const [draft, setDraft] = useState('')
  const [review, setReview] = useState<string>()
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState(false)
  const unfinished = steps.findIndex((_, index) => !progress?.[index])
  const step = selectedStep ?? (unfinished === -1 ? 0 : unfinished)
  const current = steps[step]

  useEffect(() => stopSpeaking, [step])

  async function submit(): Promise<void> {
    const answer = draft.trim()
    if (!answer || saving) return
    setStep(step)
    setSaving(true)
    setError(false)
    try {
      await db.transaction('rw', db.meta, async () => {
        const saved = await db.meta.get('meeting-lesson:v1')
        await db.meta.put({ key: 'meeting-lesson:v1', value: { ...(saved?.value as Record<number, string>), [step]: answer } })
      })
      setReview(answer)
    } catch {
      setError(true)
    } finally {
      setSaving(false)
    }
  }

  function openStep(index: number): void {
    setStep(index)
    setDraft(progress?.[index] ?? '')
    setReview(undefined)
    setError(false)
  }

  return (
    <div className="max-w-3xl">
      <Link className="text-sm text-indigo-600 dark:text-indigo-300" to="/reading">← Câu &amp; đoạn văn</Link>
      <PageHeader title="Đổi lịch họp" subtitle="Nghe lời nhắn, đọc email và trả lời Maya." />
      <nav aria-label="Kỹ năng" className="mb-4 flex flex-wrap gap-2">
        {steps.map(({ title }, index) => (
          <Button key={title} disabled={saving} aria-current={step === index ? 'step' : undefined}
            variant={step === index ? 'primary' : 'secondary'} onClick={() => openStep(index)}>
            {title}{progress?.[index] ? ' ✓' : ''}
          </Button>
        ))}
      </nav>
      <Card className="space-y-4">
        <h2 className="text-lg font-semibold">{current.title}</h2>
        {step === 0 && (
          <>
            <Button disabled={!voice} onClick={() => voice && speak(voicemail, { voiceURI: voice.voiceURI })}>Nghe lời nhắn</Button>
            {!voice && <p className="text-sm">Cài giọng đọc tiếng Anh trên Windows để nghe bài này.</p>}
          </>
        )}
        {step === 1 && <blockquote lang="en">{email}</blockquote>}
        <form className="space-y-3" onSubmit={(event) => { event.preventDefault(); void submit() }}>
          <fieldset className="space-y-2" disabled={saving}>
            <legend id="meeting-prompt" className="font-medium">{current.prompt}</legend>
            {current.options ? current.options.map((option) => (
              <label className="flex gap-2" key={option}>
                <input type="radio" name="meeting-reason" checked={draft === option} onChange={() => { setDraft(option); setReview(undefined) }} />
                {option}
              </label>
            )) : (
              <textarea aria-labelledby="meeting-prompt" lang="en" className={inputCls}
                rows={step === 2 ? 4 : 2} value={draft} onChange={(event) => { setDraft(event.target.value); setReview(undefined) }} />
            )}
          </fieldset>
          <Button type="submit" variant="primary" disabled={!draft.trim() || saving}>{saving ? 'Đang lưu…' : 'Nộp bài'}</Button>
        </form>
        {error && <p role="alert">Không lưu được bài. Hãy thử lại.</p>}
        {review && (
          <div role="status" className="space-y-2 rounded-lg bg-slate-100 p-4 dark:bg-slate-800">
            {current.answer && <p>{normalizeAnswer(review) === normalizeAnswer(current.answer) ? 'Chính xác.' : `Đáp án mẫu: ${current.answer}`}</p>}
            {step === 0 && <p lang="en">{voicemail}</p>}
            {step === 1 && <p lang="en">“A client call overlaps with our original meeting time.”</p>}
            {step === 2 && (
              <>
                {!/[.!?]$/.test(review) && <p>Kiểm tra dấu câu ở cuối tin nhắn.</p>}
                {!/\bthursday\b/i.test(review) && <p>Kiểm tra xem bạn đã ghi rõ ngày họp chưa.</p>}
                {!/\b(?:2[.:]30|14:30|two[ -]thirty|half past two)\b/i.test(review) && <p>Kiểm tra xem tin nhắn đã nêu giờ họp mới chưa.</p>}
                <p>Đối chiếu lời xác nhận tham dự và thời điểm 2:30 chiều thứ Năm với câu mẫu.</p>
                <p lang="en">Hi Maya, Thursday at 2:30 p.m. works for me. See you then!</p>
              </>
            )}
          </div>
        )}
        {review && step < steps.length - 1 && <Button onClick={() => openStep(step + 1)}>Tiếp tục</Button>}
      </Card>
    </div>
  )
}
