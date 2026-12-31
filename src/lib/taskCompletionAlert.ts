import {
  getBrowserNotificationReadiness,
  isIOSNotificationPwaRequired,
  requestBrowserNotificationPermission,
  showBrowserNotificationAsync,
  type BrowserNotificationPermissionResult,
} from './browserNotification'
import { playCompletionSound, unlockCompletionSound, type CompletionSoundPreset } from './completionSound'
import { t } from './i18n'
import { isTauri } from './platform'
import { useCompletionAlert } from '../store/completionAlertStore'

type ShowToastFn = (message: string, type?: 'info' | 'success' | 'warning' | 'error') => void

export type TaskCompletionAlertOutcome = 'image-success' | 'failure' | 'none'

/** 按实际出图结果触发本机提示音：实际出图播完成音，失败播失败音，未出图或纯文本静默 */
export function triggerTaskCompletionAlert(
  tag = 'task-completion',
  outcome?: TaskCompletionAlertOutcome,
) {
  const alertState = useCompletionAlert.getState()
  if (!alertState.soundEnabled) return
  const resolved: TaskCompletionAlertOutcome = outcome ?? (tag === 'task-failure' ? 'failure' : 'image-success')
  if (resolved === 'none') return
  playCompletionSound(resolved === 'failure' ? 'failure' : 'success', alertState.soundPreset)
}

export function showBrowserNotificationPermissionToast(
  result: Exclude<BrowserNotificationPermissionResult, { ok: true }>,
  showToast: ShowToastFn,
) {
  if (result.reason === 'unsupported') {
    if (isIOSNotificationPwaRequired()) {
      showToast(t('completionAlert.permissionIosPwa'), 'info')
      return
    }
    showToast(
      isTauri
        ? t('generalSettingsTab.systemNotificationsAreUnavailableHere')
        : t('generalSettingsTab.thisBrowserDoesNotSupportSystemNotifications'),
      'error',
    )
    return
  }
  if (result.reason === 'insecure') {
    showToast(t('generalSettingsTab.systemNotificationsRequireHttpsOrLocalhost'), 'error')
    return
  }
  if (result.reason === 'denied') {
    showToast(
      isTauri
        ? t('generalSettingsTab.notificationsAreBlockedAllowThisAppIn')
        : t('generalSettingsTab.notificationsAreBlockedAllowThemInThis'),
      'error',
    )
    return
  }
  showToast(t('generalSettingsTab.systemNotificationsWereNotEnabled'), 'info')
}

export async function toggleBrowserTaskNotification(
  currentEnabled: boolean,
  onCommit: (enabled: boolean) => void,
  showToast: ShowToastFn,
) {
  if (currentEnabled) {
    onCommit(false)
    return
  }
  const result = await requestBrowserNotificationPermission()
  if (result.ok) {
    onCommit(true)
    showToast(t('generalSettingsTab.taskNotificationsEnabled'), 'success')
    return
  }
  showBrowserNotificationPermissionToast(result, showToast)
}

export function previewCompletionSound(showToast: ShowToastFn, preset?: CompletionSoundPreset) {
  unlockCompletionSound()
  const activePreset = preset ?? useCompletionAlert.getState().soundPreset
  if (!playCompletionSound('success', activePreset)) {
    showToast(t('completionAlert.soundUnavailableToast'), 'error')
  }
}

export async function sendTestTaskNotification(showToast: ShowToastFn) {
  const readiness = getBrowserNotificationReadiness()
  if (!readiness.ok) {
    showBrowserNotificationPermissionToast(readiness, showToast)
    return
  }
  const sent = await showBrowserNotificationAsync(t('completionAlert.testNotificationTitle'), {
    body: t('completionAlert.testNotificationBody'),
    tag: 'task-completion-test',
  })
  if (sent) {
    showToast(t('completionAlert.testNotificationSent'), 'success')
    return
  }
  showToast(t('completionAlert.testNotificationFailed'), 'error')
}
