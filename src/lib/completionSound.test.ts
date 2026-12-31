// @vitest-environment jsdom

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  COMPLETION_SOUND_PRESETS,
  installCompletionSoundUnlock,
  playCompletionSound,
  resetCompletionSoundContext,
} from './completionSound'

function createOscillatorMock() {
  return {
    type: 'sine' as OscillatorType,
    frequency: { setValueAtTime: vi.fn() },
    connect: vi.fn(),
    start: vi.fn(),
    stop: vi.fn(),
  }
}

function createFakeAudioContext(initialState: AudioContextState = 'running', withCompressor = true) {
  const oscillators: Array<ReturnType<typeof createOscillatorMock>> = []
  const compressorMock = vi.fn(() => ({
    threshold: { setValueAtTime: vi.fn() },
    knee: { setValueAtTime: vi.fn() },
    ratio: { setValueAtTime: vi.fn() },
    attack: { setValueAtTime: vi.fn() },
    release: { setValueAtTime: vi.fn() },
    connect: vi.fn(),
  }))

  class FakeAudioContext {
    state: AudioContextState = initialState
    currentTime = 1
    destination = {}
    resume = vi.fn(async () => {
      this.state = 'running'
    })

    createOscillator = vi.fn(() => {
      const osc = createOscillatorMock()
      oscillators.push(osc)
      return osc
    })

    createGain = vi.fn(() => ({
      gain: {
        setValueAtTime: vi.fn(),
        linearRampToValueAtTime: vi.fn(),
        exponentialRampToValueAtTime: vi.fn(),
      },
      connect: vi.fn(),
    }))

    createDynamicsCompressor = withCompressor ? compressorMock : undefined
  }

  return { FakeAudioContext, oscillators, createDynamicsCompressor: compressorMock }
}

describe('completionSound', () => {
  beforeEach(() => {
    resetCompletionSoundContext()
  })

  afterEach(() => {
    resetCompletionSoundContext()
    vi.unstubAllGlobals()
  })

  it('returns false safely when Web Audio API is unavailable', () => {
    vi.stubGlobal('AudioContext', undefined)
    vi.stubGlobal('webkitAudioContext', undefined)
    expect(playCompletionSound('success')).toBe(false)
  })

  it('synthesizes distinct harmonic chimes across all presets and failure tone', () => {
    const { FakeAudioContext, oscillators, createDynamicsCompressor } = createFakeAudioContext('running')
    vi.stubGlobal('AudioContext', FakeAudioContext)

    const counts: number[] = []
    for (const preset of COMPLETION_SOUND_PRESETS) {
      const before = oscillators.length
      expect(playCompletionSound('success', preset)).toBe(true)
      counts.push(oscillators.length - before)
    }
    expect(counts).toEqual([6, 4, 5, 7])
    expect(createDynamicsCompressor).toHaveBeenCalledTimes(COMPLETION_SOUND_PRESETS.length)

    const beforeFailure = oscillators.length
    expect(playCompletionSound('failure')).toBe(true)
    expect(oscillators.length - beforeFailure).toBe(4)
    expect(oscillators[beforeFailure].frequency.setValueAtTime).toHaveBeenCalledWith(587.33, expect.any(Number))
  })

  it('falls back cleanly when createDynamicsCompressor is absent', () => {
    const { FakeAudioContext, oscillators } = createFakeAudioContext('running', false)
    vi.stubGlobal('AudioContext', FakeAudioContext)

    expect(playCompletionSound('success', 'bell')).toBe(true)
    expect(oscillators).toHaveLength(4)
  })

  it('resumes a suspended AudioContext before scheduling notes', async () => {
    const { FakeAudioContext, oscillators } = createFakeAudioContext('suspended')
    vi.stubGlobal('AudioContext', FakeAudioContext)

    expect(playCompletionSound('success', 'chime')).toBe(true)
    await Promise.resolve()
    expect(oscillators).toHaveLength(6)
  })

  it('unlocks AudioContext on first user gesture and cleans up listeners', async () => {
    const { FakeAudioContext } = createFakeAudioContext('suspended')
    vi.stubGlobal('AudioContext', FakeAudioContext)

    const cleanup = installCompletionSoundUnlock()
    window.dispatchEvent(new Event('pointerdown'))
    await Promise.resolve()
    cleanup()
    expect(playCompletionSound('success')).toBe(true)
  })
})
