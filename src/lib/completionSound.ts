export type CompletionSoundKind = 'success' | 'failure'

interface NoteSpec {
  frequency: number
  startOffset: number
  duration: number
  gain: number
  type: OscillatorType
}

const SUCCESS_NOTES: readonly NoteSpec[] = [
  { frequency: 880, startOffset: 0, duration: 0.16, gain: 0.12, type: 'triangle' },
  { frequency: 1174.66, startOffset: 0.11, duration: 0.28, gain: 0.14, type: 'sine' },
]

const FAILURE_NOTES: readonly NoteSpec[] = [
  { frequency: 587.33, startOffset: 0, duration: 0.16, gain: 0.1, type: 'triangle' },
  { frequency: 440, startOffset: 0.12, duration: 0.24, gain: 0.1, type: 'sine' },
]

type AudioContextCtor = typeof AudioContext

let sharedContext: AudioContext | null = null
let sharedCtor: AudioContextCtor | null = null

function getAudioContextConstructor(): AudioContextCtor | null {
  if (typeof window === 'undefined') return null
  const win = window as Window & { AudioContext?: AudioContextCtor; webkitAudioContext?: AudioContextCtor }
  return win.AudioContext ?? win.webkitAudioContext ?? null
}

function getAudioContext(): AudioContext | null {
  const Ctor = getAudioContextConstructor()
  if (!Ctor) return null
  if (sharedContext && sharedContext.state !== 'closed' && sharedCtor === Ctor) {
    return sharedContext
  }
  try {
    sharedContext = new Ctor()
    sharedCtor = Ctor
    return sharedContext
  } catch {
    return null
  }
}

function scheduleNotes(ctx: AudioContext, notes: readonly NoteSpec[]) {
  const baseTime = ctx.currentTime + 0.01
  for (const note of notes) {
    const osc = ctx.createOscillator()
    const gainNode = ctx.createGain()
    const start = baseTime + note.startOffset
    const end = start + note.duration

    osc.type = note.type
    osc.frequency.setValueAtTime(note.frequency, start)

    // 快速起音后平滑指数衰减，避免起止处爆音。
    gainNode.gain.setValueAtTime(0.0001, start)
    gainNode.gain.linearRampToValueAtTime(note.gain, start + 0.015)
    gainNode.gain.exponentialRampToValueAtTime(0.0001, end)

    osc.connect(gainNode)
    gainNode.connect(ctx.destination)
    osc.start(start)
    osc.stop(end + 0.02)
  }
}

/** 在用户交互期间唤醒音频上下文，确保异步生图完成后能正常发声 */
export function unlockCompletionSound(): boolean {
  const ctx = getAudioContext()
  if (!ctx) return false
  if (ctx.state === 'suspended') {
    void ctx.resume().catch(() => {})
  }
  return true
}

function isAudioContextRunning(ctx: AudioContext): boolean {
  return ctx.state === 'running'
}

/** 注册首轮交互解锁监听；上下文进入 running 后自动移除监听 */
export function installCompletionSoundUnlock(): () => void {
  if (typeof window === 'undefined') return () => {}

  const handleInteraction = () => {
    const ctx = getAudioContext()
    if (!ctx) return
    if (ctx.state === 'suspended') {
      void ctx.resume().then(() => {
        if (isAudioContextRunning(ctx)) cleanup()
      }).catch(() => {})
      return
    }
    if (isAudioContextRunning(ctx)) cleanup()
  }

  const cleanup = () => {
    window.removeEventListener('pointerdown', handleInteraction)
    window.removeEventListener('keydown', handleInteraction)
  }

  window.addEventListener('pointerdown', handleInteraction, { passive: true })
  window.addEventListener('keydown', handleInteraction, { passive: true })
  return cleanup
}

/** 使用 Web Audio 合成并播放简短提示音，不依赖外部音频文件 */
export function playCompletionSound(kind: CompletionSoundKind = 'success'): boolean {
  const ctx = getAudioContext()
  if (!ctx) return false

  const notes = kind === 'failure' ? FAILURE_NOTES : SUCCESS_NOTES
  try {
    if (ctx.state === 'suspended') {
      void ctx.resume().then(() => {
        if (isAudioContextRunning(ctx)) scheduleNotes(ctx, notes)
      }).catch(() => {})
      return true
    }
    scheduleNotes(ctx, notes)
    return true
  } catch {
    return false
  }
}

export function resetCompletionSoundContext() {
  sharedContext = null
  sharedCtor = null
}
