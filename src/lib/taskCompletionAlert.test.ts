// @vitest-environment jsdom

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import * as completionSound from './completionSound'
import {
  requestBrowserNotificationPermission,
  showBrowserNotification,
  showBrowserNotificationAsync,
} from './browserNotification'
import { triggerTaskCompletionAlert } from './taskCompletionAlert'
import { useCompletionAlert } from '../store/completionAlertStore'
import { useStore } from '../store'
import { showTaskCompletionNotification } from '../store/helpers'

describe('taskCompletionAlert & browserNotification', () => {
  const initialStoreState = useStore.getState()

  beforeEach(() => {
    useCompletionAlert.getState().setSoundEnabled(true)
    useCompletionAlert.getState().setSoundPreset('chime')
  })

  afterEach(() => {
    useCompletionAlert.getState().setSoundEnabled(true)
    useCompletionAlert.getState().setSoundPreset('chime')
    useStore.setState(initialStoreState, true)
    delete (navigator as { serviceWorker?: unknown }).serviceWorker
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
    localStorage.clear()
  })

  it('plays active sound preset or stays silent according to actual image outcome', () => {
    const playSpy = vi.spyOn(completionSound, 'playCompletionSound').mockReturnValue(true)
    useCompletionAlert.getState().setSoundPreset('pulse')

    triggerTaskCompletionAlert('task-completion', 'image-success')
    expect(playSpy).toHaveBeenLastCalledWith('success', 'pulse')

    triggerTaskCompletionAlert('task-completion', 'failure')
    expect(playSpy).toHaveBeenLastCalledWith('failure', 'pulse')

    triggerTaskCompletionAlert('task-completion', 'none')
    expect(playSpy).toHaveBeenCalledTimes(2)

    useCompletionAlert.getState().setSoundEnabled(false)
    triggerTaskCompletionAlert('task-completion', 'image-success')
    expect(playSpy).toHaveBeenCalledTimes(2)
  })

  it('plays completion sound even when browser notification setting is off, and skips sound for none outcome', () => {
    const playSpy = vi.spyOn(completionSound, 'playCompletionSound').mockReturnValue(true)
    useStore.setState({
      settings: { ...useStore.getState().settings, taskCompletionNotification: false },
    })

    showTaskCompletionNotification('图像生成完成', '已完成 1 张图像。', 'task-completion', 'image-success')
    expect(playSpy).toHaveBeenCalledWith('success', 'chime')

    showTaskCompletionNotification('Agent 已回复', '回复完成。', 'task-completion', 'none')
    expect(playSpy).toHaveBeenCalledTimes(1)
  })

  it('creates browser notification with default app icon when permission is granted', () => {
    const instances: FakeNotification[] = []
    class FakeNotification {
      static permission: NotificationPermission = 'granted'
      title: string
      options?: NotificationOptions
      close = vi.fn()
      onclick: (() => void) | null = null
      constructor(title: string, options?: NotificationOptions) {
        this.title = title
        this.options = options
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

  it('falls back to ServiceWorkerRegistration.showNotification when Notification constructor throws on mobile', async () => {
    class MobileThrowingNotification {
      static permission: NotificationPermission = 'granted'
      constructor() {
        throw new TypeError('Illegal constructor')
      }
    }
    const showNotification = vi.fn(async () => {})
    const getRegistration = vi.fn(async () => ({
      active: {},
      showNotification,
    }))
    vi.stubGlobal('Notification', MobileThrowingNotification)
    vi.stubGlobal('isSecureContext', true)
    Object.defineProperty(navigator, 'serviceWorker', {
      configurable: true,
      value: {
        getRegistration,
        ready: Promise.resolve({ active: {}, showNotification }),
      },
    })

    const sent = await showBrowserNotificationAsync('图像生成完成', { body: '移动端兜底测试' })
    expect(sent).toBe(true)
    expect(showNotification).toHaveBeenCalledWith(
      '图像生成完成',
      expect.objectContaining({
        body: '移动端兜底测试',
        tag: 'task-completion',
      }),
    )
  })

  it('supports callback-based Notification.requestPermission in older Safari', async () => {
    class LegacySafariNotification {
      static permission: NotificationPermission = 'default'
      static requestPermission = vi.fn((cb?: NotificationPermissionCallback) => {
        cb?.('granted')
        return undefined as unknown as Promise<NotificationPermission>
      })
    }
    vi.stubGlobal('Notification', LegacySafariNotification)
    vi.stubGlobal('isSecureContext', true)

    const result = await requestBrowserNotificationPermission()
    expect(result).toEqual({ ok: true })
  })
})
