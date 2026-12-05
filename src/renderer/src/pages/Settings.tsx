import { useEffect, useState, type ReactNode } from 'react'
import { exportBackup, importBackup, isBackupFile, resetProgress } from '@/db/repo'
import { DEFAULT_SETTINGS, useSettings, type ThemeSetting } from '@/store/settingsStore'
import { formatAccelerator, toAccelerator } from '@/core/quick'
import { speak, speechSupported, useEnglishVoices } from '@/hooks/useSpeech'
import { toast } from '@/components/Toast'
import { Button, Card, Field, PageHeader, Toggle, cx, inputCls } from '@/components/ui'
import { dateStamp, downloadText, pickFile } from '@/download'
import { geminiErrorMessage, testGeminiKey } from '@/core/gemini'
import { db } from '@/db/schema'
import { useLiveQuery } from 'dexie-react-hooks'

function UpdateSettings(): ReactNode {
  const api = window.api
  const [status, setStatus] = useState<Awaited<ReturnType<NonNullable<Window['api']>['getUpdateState']>>>()
  useEffect(() => {
    if (!api) return
    let active = true
    const refresh = (): void => {
      void api.getUpdateState().then((next) => { if (active) setStatus(next) }).catch(() => undefined)
    }
    refresh()
    const timer = window.setInterval(refresh, 1000)
    return () => { active = false; window.clearInterval(timer) }
  }, [api])
  if (!api || !status) return null
  const labels = {
    disabled: 'Có thể cập nhật từ bản Windows đã cài.',
    idle: 'Sẵn sàng kiểm tra phiên bản mới.',
    checking: 'Đang kiểm tra…',
    current: 'Bạn đang dùng phiên bản mới nhất.',
    available: `Có phiên bản ${status.version}.`,
    downloading: `Đang tải bản cập nhật… ${Math.round(status.percent ?? 0)}%`,
    ready: `Phiên bản ${status.version} đã tải xong.`,
    failed: 'Không thể cập nhật. Kiểm tra kết nối rồi thử lại.',
    installing: 'Đang mở trình cài đặt…'
  }
  return (
    <Card className="mt-6">
      <h2 className="font-semibold">Cập nhật ứng dụng</h2>
      <p role="status" className="my-2 text-sm text-slate-500">{labels[status.phase]}</p>
      {['idle', 'current', 'failed'].includes(status.phase) && <Button onClick={() => void api.checkUpdate()}>Kiểm tra cập nhật</Button>}
      {status.phase === 'available' && <Button onClick={() => void api.downloadUpdate()}>Tải bản cập nhật</Button>}
      {status.phase === 'ready' && (
        <Button onClick={() => {
          if (window.confirm('Cài đặt sẽ đóng LearnAndType. Hãy lưu bài đang làm trước khi tiếp tục.')) void api.installUpdate()
        }}>Khởi động lại để cài</Button>
      )}
    </Card>
  )
}

const THEMES: { value: ThemeSetting; label: string }[] = [
  { value: 'system', label: '🖥️ Theo hệ thống' },
  { value: 'light', label: '☀️ Sáng' },
  { value: 'dark', label: '🌙 Tối' }
]

function AiSettings(): ReactNode {
  const apiKey = useSettings((s) => s.geminiApiKey)
  const set = useSettings((s) => s.set)
  const [draft, setDraft] = useState(apiKey)
  const [show, setShow] = useState(false)
  const [testing, setTesting] = useState(false)

  useEffect(() => setDraft(apiKey), [apiKey])

  const save = (): void => {
    set({ geminiApiKey: draft.trim() })
    toast.success(draft.trim() ? 'Đã lưu Gemini API key.' : 'Đã xóa Gemini API key.')
  }

  const test = async (): Promise<void> => {
    setTesting(true)
    try {
      await testGeminiKey(draft)
      set({ geminiApiKey: draft.trim() })
      toast.success('Key hoạt động — đã lưu.')
    } catch (e) {
      toast.error(geminiErrorMessage(e))
    } finally {
      setTesting(false)
    }
  }

  return (
    <Card className="mt-6">
      <h2 className="font-semibold">🤖 Phân loại bằng AI (Gemini)</h2>
      <p className="mt-1 text-sm text-slate-500">
        Khi bạn bấm Phân loại bằng AI, app gửi những từ chưa đoán được chủ đề cho Gemini (từ tiếng Anh, nghĩa tiếng Việt và
        tên các chủ đề) để chọn chủ đề phù hợp. Key chỉ lưu trên máy này và không nằm trong file sao lưu. Lấy key miễn phí tại
        Google AI Studio.
      </p>
      <Field label="Gemini API key">
        <div className="flex flex-wrap gap-2">
          <input
            className={cx(inputCls, 'min-w-64 flex-1 font-mono')}
            type={show ? 'text' : 'password'}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="Dán API key…"
            autoComplete="off"
            spellCheck={false}
            aria-label="Gemini API key"
          />
          <Button onClick={() => setShow((v) => !v)}>{show ? '🙈 Ẩn' : '👁️ Hiện'}</Button>
          <Button variant="primary" disabled={draft.trim() === apiKey} onClick={save}>
            Lưu
          </Button>
          <Button disabled={!draft.trim() || testing} onClick={() => void test()}>
            {testing ? 'Đang kiểm tra…' : 'Kiểm tra key'}
          </Button>
        </div>
      </Field>
    </Card>
  )
}

function GoalSettings(): ReactNode {
  const s = useSettings()
  const numberInput = (value: number, onChange: (v: number) => void, max: number, label: string): ReactNode => (
    <input
      type="number"
      min={0}
      max={max}
      value={value}
      aria-label={label}
      onChange={(e) => onChange(Math.max(0, Math.min(max, Math.round(Number(e.target.value) || 0))))}
      className={cx(inputCls, 'w-24 text-right tabular-nums')}
    />
  )
  const testNotification = (): void => {
    if (typeof Notification === 'undefined') {
      toast.error('Hệ thống không hỗ trợ thông báo.')
      return
    }
    const n = new Notification('LearnAndType: tới giờ học rồi! ⌨️', { body: 'Đây là thông báo thử.' })
    n.onclick = () => void window.api?.focus()
  }
  const isDesktop = !!window.api

  return (
    <Card className="mt-6">
      <h2 className="font-semibold">🎯 Mục tiêu & nhắc học</h2>
      <div className="divide-y divide-slate-100 dark:divide-slate-800">
        <div className="flex items-center justify-between gap-4 py-3">
          <span>
            <span className="block font-medium">Số lượt gõ mỗi ngày</span>
            <span className="block text-sm text-slate-500">Mỗi từ gõ trong một phiên tính là 1 lượt. 0 = không đặt.</span>
          </span>
          {numberInput(s.dailyGoalWords, (v) => s.set({ dailyGoalWords: v }), 500, 'Số lượt gõ mỗi ngày')}
        </div>
        <div className="flex items-center justify-between gap-4 py-3">
          <span>
            <span className="block font-medium">Số phút gõ mỗi ngày</span>
            <span className="block text-sm text-slate-500">Chỉ tính thời gian đang gõ. 0 = không đặt.</span>
          </span>
          {numberInput(s.dailyGoalMinutes, (v) => s.set({ dailyGoalMinutes: v }), 240, 'Số phút gõ mỗi ngày')}
        </div>
        <Toggle
          checked={s.reminderEnabled}
          onChange={(v) => s.set({ reminderEnabled: v })}
          label="Nhắc học hằng ngày"
          description="Gửi thông báo Windows một lần mỗi ngày nếu tới giờ mà chưa đạt mục tiêu. App cần đang chạy (có thể ẩn dưới khay)."
        />
        {s.reminderEnabled && (
          <div className="flex items-center justify-between gap-4 py-3">
            <span className="font-medium">Giờ nhắc</span>
            <div className="flex items-center gap-2">
              <input
                type="time"
                value={s.reminderTime}
                onChange={(e) => e.target.value && s.set({ reminderTime: e.target.value })}
                className={cx(inputCls, 'w-32')}
                aria-label="Giờ nhắc"
              />
              <Button onClick={testNotification}>Gửi thử</Button>
            </div>
          </div>
        )}
        {isDesktop && (
          <>
            <Toggle
              checked={s.closeToTray}
              onChange={(v) => s.set({ closeToTray: v })}
              label="Thu xuống khay khi đóng cửa sổ"
              description="App tiếp tục chạy ẩn để nhắc học. Thoát hẳn bằng menu của biểu tượng dưới khay."
            />
            <Toggle
              checked={s.launchAtLogin}
              onChange={(v) => {
                s.set({ launchAtLogin: v, ...(v ? { closeToTray: true } : {}) })
                void window.api?.setLaunchAtLogin(v).then((ok) => {
                  if (v && !ok) toast.info('Chỉ có tác dụng ở bản đã cài đặt (không áp dụng khi chạy dev).')
                })
              }}
              label="Khởi động cùng Windows"
              description="Chạy ẩn dưới khay khi đăng nhập để không bỏ lỡ giờ nhắc."
            />
          </>
        )}
      </div>
    </Card>
  )
}

function QuickLookupSettings(): ReactNode {
  const enabled = useSettings((s) => s.quickLookupEnabled)
  const shortcut = useSettings((s) => s.quickLookupShortcut)
  const set = useSettings((s) => s.set)
  const [recording, setRecording] = useState(false)
  if (!window.api) return null

  const onKeyDown = async (e: React.KeyboardEvent): Promise<void> => {
    e.preventDefault()
    if (e.key === 'Escape') {
      setRecording(false)
      return
    }
    const accel = toAccelerator(e)
    if (!accel) return
    setRecording(false)
    const ok = await window.api?.setQuickShortcut(accel)
    if (ok) {
      set({ quickLookupShortcut: accel, quickLookupEnabled: true })
      toast.success(`Đã đặt phím tắt ${formatAccelerator(accel)}.`)
    } else {
      // Đăng ký lại phím cũ
      void window.api?.setQuickShortcut(enabled ? shortcut : '')
      toast.error(`${formatAccelerator(accel)} đang được ứng dụng khác dùng. Hãy chọn tổ hợp khác.`)
    }
  }

  return (
    <Card className="mt-6">
      <h2 className="font-semibold">🔎 Tra nhanh toàn cục</h2>
      <p className="mt-1 text-sm text-slate-500">
        Ở bất kỳ ứng dụng nào: bôi đen một từ tiếng Anh, nhấn <b>Ctrl + C</b>, rồi nhấn phím tắt bên dưới. Cửa sổ nhỏ hiện nghĩa,
        phiên âm và cho thêm từ vào chủ đề ngay. App cần đang chạy (có thể ẩn dưới khay).
      </p>
      <div className="divide-y divide-slate-100 dark:divide-slate-800">
        <Toggle checked={enabled} onChange={(v) => set({ quickLookupEnabled: v })} label="Bật phím tắt tra nhanh" />
        <div className="flex items-center justify-between gap-4 py-3">
          <span className="font-medium">Phím tắt</span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setRecording(true)}
              onKeyDown={(e) => recording && void onKeyDown(e)}
              onBlur={() => setRecording(false)}
              className={cx(
                inputCls,
                'w-56 cursor-pointer text-center font-mono',
                recording && 'border-indigo-500 ring-2 ring-indigo-500/20'
              )}
            >
              {recording ? 'Nhấn tổ hợp phím…' : formatAccelerator(shortcut)}
            </button>
            {shortcut !== DEFAULT_SETTINGS.quickLookupShortcut && (
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  set({ quickLookupShortcut: DEFAULT_SETTINGS.quickLookupShortcut })
                }}
              >
                Mặc định
              </Button>
            )}
          </div>
        </div>
      </div>
    </Card>
  )
}

export default function SettingsPage(): ReactNode {
  const s = useSettings()
  const voices = useEnglishVoices()
  const [version, setVersion] = useState('')

  useEffect(() => {
    window.api
      ?.getVersion()
      .then(setVersion)
      .catch(() => undefined)
  }, [])

  const lastBackup = useLiveQuery(async () => (await db.meta.get('last-backup'))?.value as number | undefined)
  const recoveryAvailable = useLiveQuery(async () => Boolean(await db.meta.get('before-restore')))
  const [backupBusy, setBackupBusy] = useState(false)

  const createBackup = async () => {
    const { srsAlgorithm, dailyGoalWords, dailyGoalMinutes } = useSettings.getState()
    return { ...await exportBackup(), learningSettings: { srsAlgorithm, dailyGoalWords, dailyGoalMinutes } }
  }

  const onExport = async (): Promise<void> => {
    setBackupBusy(true)
    try {
      const data = await createBackup()
      downloadText(`learnandtype-backup-${dateStamp()}.json`, JSON.stringify(data), 'application/json')
      await db.meta.put({ key: 'last-backup', value: data.exportedAt })
      toast.success('Đã tạo file sao lưu.')
    } catch {
      toast.error('Không tạo được bản sao lưu.')
    } finally {
      setBackupBusy(false)
    }
  }

  const onImport = async (): Promise<void> => {
    setBackupBusy(true)
    try {
      const file = await pickFile('.json,application/json')
      if (!file) return
      const data: unknown = JSON.parse(await file.text())
      if (!isBackupFile(data)) throw new Error('File không phải bản sao lưu của LearnAndType.')
      if (
        !window.confirm(
          `Bản sao lưu ngày ${new Date(data.exportedAt).toLocaleString('vi-VN')}. Khôi phục sẽ thay thế dữ liệu học hiện tại. Tiếp tục?`
        )
      )
        return
      await importBackup(data, await createBackup())
      if (data.learningSettings) {
        const { srsAlgorithm, dailyGoalWords, dailyGoalMinutes } = data.learningSettings
        useSettings.getState().set({ srsAlgorithm, dailyGoalWords, dailyGoalMinutes })
      }
      toast.success('Đã khôi phục dữ liệu.')
    } catch (e) {
      toast.error(`Không khôi phục được: ${e instanceof Error ? e.message : String(e)}`)
    } finally {
      setBackupBusy(false)
    }
  }

  const exportRecovery = async (): Promise<void> => {
    const recovery = await db.meta.get('before-restore')
    if (recovery) downloadText(`learnandtype-before-restore-${dateStamp()}.json`, JSON.stringify(recovery.value), 'application/json')
  }

  const onReset = async (): Promise<void> => {
    if (!window.confirm('Xóa toàn bộ tiến độ học, lịch sử phiên và thống kê? Chủ đề và từ vựng vẫn được giữ lại.')) return
    await resetProgress()
    toast.success('Đã đặt lại tiến độ học.')
  }

  return (
    <div className="max-w-3xl">
      <PageHeader title="Cài đặt" subtitle="Tùy chỉnh cách luyện gõ, phát âm và quản lý dữ liệu." />

      <Card>
        <h2 className="mb-2 font-semibold">Giao diện</h2>
        <div className="flex flex-wrap gap-2">
          {THEMES.map((t) => (
            <button
              key={t.value}
              type="button"
              onClick={() => s.set({ theme: t.value })}
              className={cx(
                'cursor-pointer rounded-lg px-4 py-2 text-sm font-medium ring-1 transition-colors',
                s.theme === t.value
                  ? 'bg-indigo-600 text-white ring-indigo-600'
                  : 'ring-slate-200 hover:bg-slate-50 dark:ring-slate-700 dark:hover:bg-slate-800'
              )}
            >
              {t.label}
            </button>
          ))}
        </div>
      </Card>

      <Card className="mt-6">
        <h2 className="font-semibold">Luyện gõ</h2>
        <div className="divide-y divide-slate-100 dark:divide-slate-800">
          <div className="flex items-center justify-between gap-4 py-3">
            <span>
              <span className="block font-medium">Số từ mỗi bài học</span>
              <span className="block text-sm text-slate-500">Số từ mới trong một Bài học hoặc một phiên luyện tập.</span>
            </span>
            <div className="flex items-center gap-3">
              <input
                type="range"
                min={5}
                max={20}
                value={s.lessonSize}
                onChange={(e) => s.set({ lessonSize: Number(e.target.value) })}
                className="accent-indigo-600"
              />
              <span className="w-8 text-right font-semibold tabular-nums">{s.lessonSize}</span>
            </div>
          </div>
          <Toggle
            checked={s.autoAdvance}
            onChange={(v) => s.set({ autoAdvance: v })}
            label="Tự chuyển sang từ tiếp theo"
            description="Khi gõ đúng, tự sang từ mới mà không cần nhấn Enter."
          />
          <Toggle
            checked={s.hideLength}
            onChange={(v) => s.set({ hideLength: v })}
            label="Ẩn độ dài từ"
            description="Ở chế độ Nhớ / Nghe / Điền câu, không hiện số ô chữ (khó hơn)."
          />
          <Toggle
            checked={s.caseSensitive}
            onChange={(v) => s.set({ caseSensitive: v })}
            label="Phân biệt chữ hoa / thường"
            description="Mặc định 'Cat' và 'cat' được tính là giống nhau."
          />
          <Toggle
            checked={s.soundEffects}
            onChange={(v) => s.set({ soundEffects: v })}
            label="Âm thanh đúng / sai"
          />
          <div className="flex items-center justify-between gap-4 py-3">
            <span>
              <span className="block font-medium">Thuật toán ôn tập</span>
              <span className="block text-sm text-slate-500">
                {s.srsAlgorithm === 'fsrs'
                  ? 'FSRS: mỗi từ có lịch ôn riêng theo độ khó, số lỗi và tốc độ gõ của bạn.'
                  : 'Leitner: 5 hộp cố định 1 → 3 → 7 → 14 → 30 ngày.'}
              </span>
            </span>
            <select
              className={cx(inputCls, 'w-48')}
              value={s.srsAlgorithm}
              onChange={(e) => s.set({ srsAlgorithm: e.target.value === 'leitner' ? 'leitner' : 'fsrs' })}
              aria-label="Thuật toán ôn tập"
            >
              <option value="fsrs">FSRS (thông minh)</option>
              <option value="leitner">Leitner (5 hộp)</option>
            </select>
          </div>
        </div>
      </Card>

      <GoalSettings />

      <QuickLookupSettings />

      <Card className="mt-6">
        <h2 className="font-semibold">Phát âm</h2>
        {!speechSupported() ? (
          <p className="mt-2 text-sm text-slate-500">Hệ thống không hỗ trợ đọc văn bản.</p>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            <Toggle
              checked={s.autoSpeak}
              onChange={(v) => s.set({ autoSpeak: v })}
              label="Tự động phát âm"
              description="Đọc từ khi bắt đầu chép và khi hiện đáp án."
            />
            <div className="grid grid-cols-1 gap-4 py-3 sm:grid-cols-2">
              <Field
                label="Giọng đọc"
                hint={voices.length === 0 ? 'Không tìm thấy giọng tiếng Anh. Cài thêm trong Settings › Time & language › Speech của Windows.' : undefined}
              >
                <select
                  className={inputCls}
                  value={s.voiceURI ?? ''}
                  onChange={(e) => s.set({ voiceURI: e.target.value || null })}
                >
                  <option value="">Mặc định (en-US)</option>
                  {voices.map((v) => (
                    <option key={v.voiceURI} value={v.voiceURI}>
                      {v.name} ({v.lang})
                    </option>
                  ))}
                </select>
              </Field>
              <Field label={`Tốc độ đọc: ${s.speechRate.toFixed(1)}×`}>
                <input
                  type="range"
                  min={0.5}
                  max={1.4}
                  step={0.1}
                  value={s.speechRate}
                  onChange={(e) => s.set({ speechRate: Number(e.target.value) })}
                  className="mt-2 w-full accent-indigo-600"
                />
              </Field>
            </div>
            <div className="py-3">
              <Button onClick={() => speak('Hello! Welcome to Learn and Type.')}>🔊 Nghe thử</Button>
            </div>
          </div>
        )}
      </Card>

      <AiSettings />
      <UpdateSettings />

      <Card className="mt-6">
        <h2 className="font-semibold">Dữ liệu</h2>
        <p className="mt-1 text-sm text-slate-500">
          Tiến độ được lưu trên máy này. Hãy sao lưu định kỳ hoặc khi chuyển sang máy khác.
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          <Button disabled={backupBusy} onClick={() => void onExport()}>⬇️ Sao lưu dữ liệu (.json)</Button>
          <Button disabled={backupBusy} onClick={() => void onImport()}>⬆️ Khôi phục từ file</Button>
          {recoveryAvailable && <Button disabled={backupBusy} onClick={() => void exportRecovery()}>Tải bản sao trước khi khôi phục</Button>}
          <Button variant="danger" onClick={() => void onReset()}>
            Đặt lại tiến độ học
          </Button>
        </div>
        {lastBackup && <p className="mt-2 text-sm text-slate-500">Sao lưu gần nhất: {new Date(lastBackup).toLocaleString('vi-VN')}</p>}
      </Card>

      <div className="mt-6 flex items-center justify-between text-sm text-slate-500">
        <span>LearnAndType {version && `v${version}`}</span>
        <Button variant="ghost" size="sm" onClick={() => s.reset()}>
          Khôi phục cài đặt mặc định
        </Button>
      </div>
    </div>
  )
}
