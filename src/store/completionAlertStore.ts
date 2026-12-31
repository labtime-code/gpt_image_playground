import { create } from 'zustand'
import { isCompletionSoundPreset, type CompletionSoundPreset } from '../lib/completionSound'
import { readLocal, writeLocal } from '../lib/localRecord'

const SOUND_ENABLED_KEY = 'playground-task-completion-sound'
const SOUND_PRESET_KEY = 'playground-task-completion-sound-preset'

function readSavedSoundEnabled(): boolean {
  const value = readLocal(SOUND_ENABLED_KEY)
  if (value === 'false') return false
  if (value === 'true') return true
  return true
}

function readSavedSoundPreset(): CompletionSoundPreset {
  const value = readLocal(SOUND_PRESET_KEY)
  return isCompletionSoundPreset(value) ? value : 'chime'
}

interface CompletionAlertState {
  soundEnabled: boolean
  soundPreset: CompletionSoundPreset
  setSoundEnabled: (enabled: boolean) => void
  setSoundPreset: (preset: CompletionSoundPreset) => void
}

// 提示音开关与音色仅作用于本机，独立存储以保持与上游设置结构和云同步基线兼容。
export const useCompletionAlert = create<CompletionAlertState>((set) => ({
  soundEnabled: readSavedSoundEnabled(),
  soundPreset: readSavedSoundPreset(),
  setSoundEnabled: (soundEnabled) => {
    writeLocal(SOUND_ENABLED_KEY, soundEnabled ? 'true' : 'false')
    set({ soundEnabled })
  },
  setSoundPreset: (preset) => {
    const soundPreset = isCompletionSoundPreset(preset) ? preset : 'chime'
    writeLocal(SOUND_PRESET_KEY, soundPreset)
    set({ soundPreset })
  },
}))
