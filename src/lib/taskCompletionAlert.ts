import {
  requestBrowserNotificationPermission,
  showBrowserNotification,
  type BrowserNotificationPermissionResult,
} from './browserNotification'
import { playCompletionSound, unlockCompletionSound } from './completionSound'
import { t } from './i18n'
import { isTauri } from './platform'
import { useCompletionAlert } from '../store/completionAlertStore'

type ShowToastFn = (message: string, type?: 'info' | 'success' | 'warning' | 'error') => void

/** 生图或任务完成/失败时触发本机提示音，与浏览器通知解耦 */
export function triggerTaskCompletionAlert(tag = 'task-completion') {
  if (!useCompletionAlert.getState().soundEnabled) return
  playCompletionSound(tag === 'task-failure' ? 'failure' : 'success')
}

export function showBrowserNotificationPermissionToast(
  result: Exclude<BrowserNotificationPermissionResult, { ok: true }>,
  showToast: ShowToastFn,
) {
  if (result.reason === 'unsupported') {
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

export function previewCompletionSound(showToast: ShowToastFn) {
  unlockCompletionSound()
  if (!playCompletionSound('success')) {
    showToast(t('completionAlert.soundUnavailableToast'), 'error')
  }
}

export function sendTestTaskNotification(showToast: ShowToastFn) {
  const sent = showBrowserNotification(t('completionAlert.testNotificationTitle'), {
    body: t('completionAlert.testNotificationBody'),
    tag: 'task-completion-test',
  })
  if (sent) {
    showToast(t('completionAlert.testNotificationSent'), 'success')
    return
  }
  showToast(t('completionAlert.testNotificationFailed'), 'error')
}
