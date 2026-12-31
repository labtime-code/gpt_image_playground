export type CompletionSoundKind = 'success' | 'failure'
export type CompletionSoundPreset = 'chime' | 'bell' | 'chord' | 'pulse'

export const COMPLETION_SOUND_PRESETS: readonly CompletionSoundPreset[] = ['chime', 'bell', 'chord', 'pulse']

export function isCompletionSoundPreset(value: unknown): value is CompletionSoundPreset {
  return typeof value === 'string' && (COMPLETION_SOUND_PRESETS as readonly string[]).includes(value)
}

interface NoteSpec {
  frequency: number
  startOffset: number
  sustain: number
  duration: number
  gain: number
  type: OscillatorType
}

const SUCCESS_PRESETS: Record<CompletionSoundPreset, readonly NoteSpec[]> = {
  // 清脆三连音：上行大三和弦分解 + 泛音点亮，辨识度高且不刺耳
  chime: [
    { frequency: 1046.5, startOffset: 0, sustain: 0.055, duration: 0.24, gain: 0.34, type: 'triangle' },
    { frequency: 2093, startOffset: 0, sustain: 0.025, duration: 0.16, gain: 0.12, type: 'sine' },
    { frequency: 1318.51, startOffset: 0.12, sustain: 0.055, duration: 0.24, gain: 0.36, type: 'triangle' },
    { frequency: 2637.02, startOffset: 0.12, sustain: 0.025, duration: 0.16, gain: 0.12, type: 'sine' },
    { frequency: 1567.98, startOffset: 0.24, sustain: 0.09, duration: 0.42, gain: 0.4, type: 'triangle' },
    { frequency: 3135.96, startOffset: 0.24, sustain: 0.045, duration: 0.28, gain: 0.14, type: 'sine' },
  ],
  // 明亮双铃：带八度泛音的共振双响，嘈杂环境中仍清晰可闻
  bell: [
    { frequency: 1174.66, startOffset: 0, sustain: 0.08, duration: 0.42, gain: 0.38, type: 'sine' },
    { frequency: 2349.32, startOffset: 0, sustain: 0.04, duration: 0.26, gain: 0.18, type: 'triangle' },
    { frequency: 1760, startOffset: 0.19, sustain: 0.11, duration: 0.56, gain: 0.42, type: 'sine' },
    { frequency: 3520, startOffset: 0.19, sustain: 0.055, duration: 0.32, gain: 0.16, type: 'triangle' },
  ],
  // 温暖和弦：饱满的大三和弦铺底与高音收尾
  chord: [
    { frequency: 523.25, startOffset: 0, sustain: 0.16, duration: 0.56, gain: 0.28, type: 'triangle' },
    { frequency: 659.25, startOffset: 0.04, sustain: 0.16, duration: 0.54, gain: 0.28, type: 'triangle' },
    { frequency: 783.99, startOffset: 0.08, sustain: 0.18, duration: 0.56, gain: 0.3, type: 'sine' },
    { frequency: 1046.5, startOffset: 0.12, sustain: 0.2, duration: 0.62, gain: 0.34, type: 'sine' },
    { frequency: 1567.98, startOffset: 0.16, sustain: 0.12, duration: 0.46, gain: 0.18, type: 'sine' },
  ],
  // 高感知双响：紧凑双节拍提示，适合后台批量出图时强提醒
  pulse: [
    { frequency: 987.77, startOffset: 0, sustain: 0.045, duration: 0.16, gain: 0.38, type: 'triangle' },
    { frequency: 1975.53, startOffset: 0, sustain: 0.02, duration: 0.11, gain: 0.16, type: 'sine' },
    { frequency: 1318.51, startOffset: 0.11, sustain: 0.065, duration: 0.22, gain: 0.42, type: 'triangle' },
    { frequency: 2637.02, startOffset: 0.11, sustain: 0.03, duration: 0.14, gain: 0.16, type: 'sine' },
    { frequency: 987.77, startOffset: 0.34, sustain: 0.045, duration: 0.16, gain: 0.38, type: 'triangle' },
    { frequency: 1318.51, startOffset: 0.45, sustain: 0.095, duration: 0.32, gain: 0.44, type: 'triangle' },
    { frequency: 2637.02, startOffset: 0.45, sustain: 0.045, duration: 0.2, gain: 0.18, type: 'sine' },
  ],
}

const FAILURE_NOTES: readonly NoteSpec[] = [
  { frequency: 587.33, startOffset: 0, sustain: 0.075, duration: 0.22, gain: 0.34, type: 'triangle' },
  { frequency: 293.66, startOffset: 0, sustain: 0.06, duration: 0.2, gain: 0.2, type: 'sine' },
  { frequency: 415.3, startOffset: 0.19, sustain: 0.11, duration: 0.38, gain: 0.36, type: 'triangle' },
  { frequency: 207.65, startOffset: 0.19, sustain: 0.09, duration: 0.34, gain: 0.22, type: 'sine' },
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

function createOutputStage(ctx: AudioContext): AudioNode {
  const masterGain = ctx.createGain()
  masterGain.gain.setValueAtTime(0.9, ctx.currentTime)
  if (typeof ctx.createDynamicsCompressor === 'function') {
    // 软压限提升整体响度感知，同时避免多谐波叠加产生削波失真
    const compressor = ctx.createDynamicsCompressor()
    compressor.threshold.setValueAtTime(-12, ctx.currentTime)
    compressor.knee.setValueAtTime(16, ctx.currentTime)
    compressor.ratio.setValueAtTime(4, ctx.currentTime)
    compressor.attack.setValueAtTime(0.003, ctx.currentTime)
    compressor.release.setValueAtTime(0.15, ctx.currentTime)
    masterGain.connect(compressor)
    compressor.connect(ctx.destination)
    return masterGain
  }
  masterGain.connect(ctx.destination)
  return masterGain
}

function scheduleNotes(ctx: AudioContext, notes: readonly NoteSpec[]) {
  const baseTime = ctx.currentTime + 0.01
  const output = createOutputStage(ctx)
  for (const note of notes) {
    const osc = ctx.createOscillator()
    const gainNode = ctx.createGain()
    const start = baseTime + note.startOffset
    const attackEnd = start + 0.012
    const sustainEnd = Math.min(start + note.duration - 0.02, attackEnd + note.sustain)
    const end = start + note.duration

    osc.type = note.type
    osc.frequency.setValueAtTime(note.frequency, start)

    // 快速起音、短保持后平滑衰减，兼顾响度感知与听感柔和
    gainNode.gain.setValueAtTime(0.0001, start)
    gainNode.gain.linearRampToValueAtTime(note.gain, attackEnd)
    gainNode.gain.setValueAtTime(note.gain * 0.92, sustainEnd)
    gainNode.gain.exponentialRampToValueAtTime(0.0001, end)

    osc.connect(gainNode)
    gainNode.connect(output)
    osc.start(start)
    osc.stop(end + 0.02)
  }
}

function isAudioContextRunning(ctx: AudioContext): boolean {
  return ctx.state === 'running'
}

function isAudioContextResumable(ctx: AudioContext): boolean {
  // 兼容 iOS Safari 后台切回时可能出现的 interrupted 状态
  return ctx.state !== 'running' && ctx.state !== 'closed'
}

/** 在用户交互期间唤醒音频上下文，确保异步生图完成后能正常发声 */
export function unlockCompletionSound(): boolean {
  const ctx = getAudioContext()
  if (!ctx) return false
  if (isAudioContextResumable(ctx)) {
    void ctx.resume().catch(() => {})
  }
  return true
}

/** 注册首轮交互解锁监听；上下文进入 running 后自动移除监听 */
export function installCompletionSoundUnlock(): () => void {
  if (typeof window === 'undefined') return () => {}

  const handleInteraction = () => {
    const ctx = getAudioContext()
    if (!ctx) return
    if (isAudioContextResumable(ctx)) {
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
export function playCompletionSound(
  kind: CompletionSoundKind = 'success',
  preset: CompletionSoundPreset = 'chime',
): boolean {
  const ctx = getAudioContext()
  if (!ctx) return false

  const resolvedPreset = isCompletionSoundPreset(preset) ? preset : 'chime'
  const notes = kind === 'failure' ? FAILURE_NOTES : SUCCESS_PRESETS[resolvedPreset]
  try {
    if (isAudioContextResumable(ctx)) {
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
