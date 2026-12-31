// @vitest-environment jsdom

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  installCompletionSoundUnlock,
  playCompletionSound,
  resetCompletionSoundContext,
} from './completionSound'

function createFakeAudioContext(initialState: AudioContextState = 'running') {
  const oscillators: Array<{
    type: OscillatorType
    frequency: { setValueAtTime: ReturnType<typeof vi.fn> }
    connect: ReturnType<typeof vi.fn>
    start: ReturnType<typeof vi.fn>
    stop: ReturnType<typeof vi.fn>
  }> = []

  class FakeAudioContext {
    state: AudioContextState = initialState
    currentTime = 1
    destination = {}
    resume = vi.fn(async () => {
      this.state = 'running'
    })

    createOscillator = vi.fn(() => {
      const osc = {
        type: 'sine' as OscillatorType,
        frequency: { setValueAtTime: vi.fn() },
        connect: vi.fn(),
        start: vi.fn(),
        stop: vi.fn(),
      }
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
  }

  return { FakeAudioContext, oscillators }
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

  it('synthesizes distinct two-note chimes for success and failure', () => {
    const { FakeAudioContext, oscillators } = createFakeAudioContext('running')
    vi.stubGlobal('AudioContext', FakeAudioContext)

    expect(playCompletionSound('success')).toBe(true)
    expect(oscillators).toHaveLength(2)
    expect(oscillators[0].frequency.setValueAtTime).toHaveBeenCalledWith(880, expect.any(Number))
    expect(oscillators[1].frequency.setValueAtTime).toHaveBeenCalledWith(1174.66, expect.any(Number))

    expect(playCompletionSound('failure')).toBe(true)
    expect(oscillators).toHaveLength(4)
    expect(oscillators[2].frequency.setValueAtTime).toHaveBeenCalledWith(587.33, expect.any(Number))
    expect(oscillators[3].frequency.setValueAtTime).toHaveBeenCalledWith(440, expect.any(Number))
  })

  it('resumes a suspended AudioContext before scheduling notes', async () => {
    const { FakeAudioContext, oscillators } = createFakeAudioContext('suspended')
    vi.stubGlobal('AudioContext', FakeAudioContext)

    expect(playCompletionSound('success')).toBe(true)
    await Promise.resolve()
    expect(oscillators).toHaveLength(2)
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
