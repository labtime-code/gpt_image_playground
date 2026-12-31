// @vitest-environment jsdom

import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import * as completionSound from '../lib/completionSound'
import * as browserNotification from '../lib/browserNotification'
import { useStore } from '../store'
import { useCompletionAlert } from '../store/completionAlertStore'
import { CompletionAlertHeaderButton } from './CompletionAlertControls'

describe('CompletionAlertHeaderButton', () => {
  let host: HTMLDivElement
  let root: Root
  const initialStore = useStore.getState()

  beforeEach(() => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
    useCompletionAlert.getState().setSoundEnabled(true)
    useCompletionAlert.getState().setSoundPreset('chime')
    useStore.setState({
      settings: { ...initialStore.settings, taskCompletionNotification: false },
      toast: null,
    })
    host = document.createElement('div')
    document.body.appendChild(host)
    root = createRoot(host)
  })

  afterEach(() => {
    act(() => root.unmount())
    host.remove()
    useCompletionAlert.getState().setSoundEnabled(true)
    useCompletionAlert.getState().setSoundPreset('chime')
    useStore.setState(initialStore, true)
    localStorage.clear()
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  it('opens the popover, switches sound presets, and toggles async browser notifications', async () => {
    const playSpy = vi.spyOn(completionSound, 'playCompletionSound').mockReturnValue(true)
    vi.spyOn(completionSound, 'unlockCompletionSound').mockReturnValue(true)
    vi.spyOn(browserNotification, 'getBrowserNotificationReadiness').mockReturnValue({ ok: true })
    vi.spyOn(browserNotification, 'requestBrowserNotificationPermission').mockResolvedValue({ ok: true })
    const notifySpy = vi.spyOn(browserNotification, 'showBrowserNotificationAsync').mockResolvedValue(true)

    act(() => {
      root.render(<CompletionAlertHeaderButton />)
    })

    const trigger = host.querySelector<HTMLButtonElement>('button[aria-label="完成提醒设置"]')!
    act(() => trigger.click())

    const dialog = host.querySelector('[role="dialog"]')!
    expect(dialog).not.toBeNull()

    const soundTestBtn = Array.from(dialog.querySelectorAll('button')).find((b) => b.textContent === '试听')!
    act(() => soundTestBtn.click())
    expect(playSpy).toHaveBeenCalledWith('success', 'chime')

    const bellPresetBtn = Array.from(dialog.querySelectorAll<HTMLButtonElement>('button[role="radio"]')).find((b) => b.textContent === '明亮双铃')!
    act(() => bellPresetBtn.click())
    expect(useCompletionAlert.getState().soundPreset).toBe('bell')
    expect(playSpy).toHaveBeenLastCalledWith('success', 'bell')

    const soundSwitch = dialog.querySelector<HTMLButtonElement>('button[role="switch"][aria-label="完成提示音"]')!
    expect(soundSwitch.getAttribute('aria-checked')).toBe('true')
    act(() => soundSwitch.click())
    expect(useCompletionAlert.getState().soundEnabled).toBe(false)

    const browserSwitch = dialog.querySelector<HTMLButtonElement>('button[role="switch"][aria-label="浏览器通知"]')!
    await act(async () => {
      browserSwitch.click()
      await Promise.resolve()
    })
    expect(useStore.getState().settings.taskCompletionNotification).toBe(true)

    const notifyTestBtn = Array.from(dialog.querySelectorAll('button')).find((b) => b.textContent === '测试通知')!
    await act(async () => {
      notifyTestBtn.click()
      await Promise.resolve()
    })
    expect(notifySpy).toHaveBeenCalledWith('生图完成提醒测试', expect.objectContaining({ tag: 'task-completion-test' }))
  })
})
