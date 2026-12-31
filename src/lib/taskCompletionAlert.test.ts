// @vitest-environment jsdom

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import * as completionSound from './completionSound'
import { showBrowserNotification } from './browserNotification'
import { triggerTaskCompletionAlert } from './taskCompletionAlert'
import { useCompletionAlert } from '../store/completionAlertStore'
import { useStore } from '../store'
import { showTaskCompletionNotification } from '../store/helpers'

describe('taskCompletionAlert & browserNotification', () => {
  const initialStoreState = useStore.getState()

  beforeEach(() => {
    useCompletionAlert.getState().setSoundEnabled(true)
  })

  afterEach(() => {
    useCompletionAlert.getState().setSoundEnabled(true)
    useStore.setState(initialStoreState, true)
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
    localStorage.clear()
  })

  it('plays success or failure sound according to alert tag when sound is enabled', () => {
    const playSpy = vi.spyOn(completionSound, 'playCompletionSound').mockReturnValue(true)

    triggerTaskCompletionAlert('task-completion')
    expect(playSpy).toHaveBeenLastCalledWith('success')

    triggerTaskCompletionAlert('task-failure')
    expect(playSpy).toHaveBeenLastCalledWith('failure')

    useCompletionAlert.getState().setSoundEnabled(false)
    triggerTaskCompletionAlert('task-completion')
    expect(playSpy).toHaveBeenCalledTimes(2)
  })

  it('plays completion sound even when browser notification setting is off', () => {
    const playSpy = vi.spyOn(completionSound, 'playCompletionSound').mockReturnValue(true)
    useStore.setState({
      settings: { ...useStore.getState().settings, taskCompletionNotification: false },
    })

    showTaskCompletionNotification('图像生成完成', '已完成 1 张图像。')
    expect(playSpy).toHaveBeenCalledWith('success')
  })

  it('creates browser notification with default app icon when permission is granted', () => {
    const instances: Array<{ title: string; options?: NotificationOptions; close: ReturnType<typeof vi.fn>; onclick: (() => void) | null }> = []
    class FakeNotification {
      static permission: NotificationPermission = 'granted'
      close = vi.fn()
      onclick: (() => void) | null = null
      constructor(public title: string, public options?: NotificationOptions) {
        instances.push(this)
      }
    }
    vi.stubGlobal('Notification', FakeNotification)
    vi.stubGlobal('isSecureContext', true)

    expect(showBrowserNotification('图像生成完成', { body: '生成完成（1 张）。' })).toBe(true)
    expect(instances).toHaveLength(1)
    expect(instances[0].title).toBe('图像生成完成')
    expect(instances[0].options?.body).toBe('生成完成（1 张）。')
    expect(instances[0].options?.icon).toMatch(/pwa-icon\.svg$/)
  })
})
