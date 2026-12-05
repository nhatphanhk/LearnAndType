import { app, ipcMain, Notification } from 'electron'
import updater from 'electron-updater'

const { autoUpdater } = updater
type UpdateState = {
  phase: 'disabled' | 'idle' | 'checking' | 'current' | 'available' | 'downloading' | 'ready' | 'failed' | 'installing'
  version?: string
  percent?: number
}

export function registerUpdates(beforeInstall: () => void, openSettings: () => void): void {
  const enabled = app.isPackaged && process.platform === 'win32'
  let state: UpdateState = { phase: enabled ? 'idle' : 'disabled' }
  let announced: string | undefined
  let notification: Notification | undefined

  const fail = (): void => {
    state = { phase: 'failed' }
  }
  const check = async (): Promise<void> => {
    if (!enabled || !['idle', 'current', 'failed', 'available'].includes(state.phase)) return
    state = { phase: 'checking' }
    try {
      await autoUpdater.checkForUpdates()
    } catch {
      fail()
    }
  }

  if (enabled) {
    autoUpdater.autoDownload = false
    autoUpdater.autoInstallOnAppQuit = false
    autoUpdater.allowPrerelease = false
    autoUpdater.on('update-available', ({ version }) => {
      state = { phase: 'available', version }
      if (version === announced || !Notification.isSupported()) return
      announced = version
      notification = new Notification({
        title: 'LearnAndType có phiên bản mới',
        body: `Mở Cài đặt để tải phiên bản ${version}.`
      })
      notification.on('click', openSettings)
      notification.show()
    })
    autoUpdater.on('update-not-available', () => { state = { phase: 'current' } })
    autoUpdater.on('download-progress', ({ percent }) => { state = { ...state, percent } })
    autoUpdater.on('update-downloaded', ({ version }) => { state = { phase: 'ready', version } })
    autoUpdater.on('error', fail)
    void check()
  }

  ipcMain.handle('updates:state', () => state)
  ipcMain.handle('updates:check', check)
  ipcMain.handle('updates:download', async () => {
    if (state.phase !== 'available') return
    state = { ...state, phase: 'downloading', percent: 0 }
    try {
      await autoUpdater.downloadUpdate()
    } catch {
      fail()
    }
  })
  ipcMain.handle('updates:install', () => {
    if (state.phase !== 'ready') return
    state = { ...state, phase: 'installing' }
    beforeInstall()
    autoUpdater.quitAndInstall(false, true)
  })
}
