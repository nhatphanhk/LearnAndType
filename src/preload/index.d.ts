export {}

declare global {
  interface Window {
    api?: {
      getVersion: () => Promise<string>
      getUpdateState: () => Promise<{
        phase: 'disabled' | 'idle' | 'checking' | 'current' | 'available' | 'downloading' | 'ready' | 'failed' | 'installing'
        version?: string
        percent?: number
      }>
      checkUpdate: () => Promise<void>
      downloadUpdate: () => Promise<void>
      installUpdate: () => Promise<void>
      platform: string
      focus: (route?: string) => Promise<void>
      setCloseToTray: (value: boolean) => Promise<void>
      setReminder: (value: { enabled: boolean; time: string }) => Promise<void>
      setLaunchAtLogin: (value: boolean) => Promise<boolean>
      onNavigate: (cb: (route: string) => void) => () => void
      setQuickShortcut: (accel: string) => Promise<boolean>
      getQuickText: () => Promise<string>
      hideQuick: () => Promise<void>
      openMainFromQuick: (route?: string) => Promise<void>
      onQuickText: (cb: (text: string) => void) => () => void
    }
  }
}
