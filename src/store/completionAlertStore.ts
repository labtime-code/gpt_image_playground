import { create } from 'zustand'
import { readLocal, writeLocal } from '../lib/localRecord'

const SOUND_ENABLED_KEY = 'playground-task-completion-sound'

function readSavedSoundEnabled(): boolean {
  const value = readLocal(SOUND_ENABLED_KEY)
  if (value === 'false') return false
  if (value === 'true') return true
  return true
}

interface CompletionAlertState {
  soundEnabled: boolean
  setSoundEnabled: (enabled: boolean) => void
}

// 提示音开关仅作用于本机，独立存储以保持与上游设置结构和云同步基线兼容。
export const useCompletionAlert = create<CompletionAlertState>((set) => ({
  soundEnabled: readSavedSoundEnabled(),
  setSoundEnabled: (soundEnabled) => {
    writeLocal(SOUND_ENABLED_KEY, soundEnabled ? 'true' : 'false')
    set({ soundEnabled })
  },
}))
