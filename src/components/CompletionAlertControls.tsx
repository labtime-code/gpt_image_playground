import { useEffect, useRef, useState } from 'react'
import { getBrowserNotificationReadiness, requestBrowserNotificationPermission } from '../lib/browserNotification'
import { t, useLanguage } from '../lib/i18n'
import { isTauri } from '../lib/platform'
import {
  previewCompletionSound,
  sendTestTaskNotification,
  showBrowserNotificationPermissionToast,
  toggleBrowserTaskNotification,
} from '../lib/taskCompletionAlert'
import { dismissAllTooltips } from '../lib/tooltipDismiss'
import { useStore } from '../store'
import { useCompletionAlert } from '../store/completionAlertStore'
import { SETTING_ACTION_BUTTON_CLASS, SettingRow } from './settings/settingFields'
import { Switch } from './Switch'
import { TooltipButton } from './TooltipButton'

function BellIcon({ className = 'w-5 h-5' }: { className?: string }) {
  return (
    <svg
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      viewBox="0 0 24 24"
    >
      <path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" />
      <path d="M13.73 21a2 2 0 0 1-3.46 0" />
    </svg>
  )
}

export function CompletionAlertHeaderButton() {
  useLanguage()
  const soundEnabled = useCompletionAlert((s) => s.soundEnabled)
  const setSoundEnabled = useCompletionAlert((s) => s.setSoundEnabled)
  const notificationEnabled = useStore((s) => s.settings.taskCompletionNotification)
  const setSettings = useStore((s) => s.setSettings)
  const showToast = useStore((s) => s.showToast)
  const privacyModeEpoch = useStore((s) => s.privacyModeEpoch)
  const [open, setOpen] = useState(false)
  const [permissionTick, setPermissionTick] = useState(0)
  const [popupEpoch, setPopupEpoch] = useState(privacyModeEpoch)
  const wrapperRef = useRef<HTMLDivElement>(null)

  if (popupEpoch !== privacyModeEpoch) {
    setPopupEpoch(privacyModeEpoch)
    setOpen(false)
  }

  useEffect(() => {
    if (!open) return
    const handlePointerDown = (event: MouseEvent | TouchEvent) => {
      if (wrapperRef.current?.contains(event.target as Node)) return
      setOpen(false)
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', handlePointerDown)
    document.addEventListener('touchstart', handlePointerDown)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('mousedown', handlePointerDown)
      document.removeEventListener('touchstart', handlePointerDown)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [open])

  // permissionTick 触发重新读取当前浏览器通知权限状态
  void permissionTick
  const readiness = getBrowserNotificationReadiness()
  const hasActiveAlert = soundEnabled || (notificationEnabled && readiness.ok)

  const handleToggleNotification = async () => {
    await toggleBrowserTaskNotification(
      notificationEnabled,
      (enabled) => setSettings({ taskCompletionNotification: enabled }),
      showToast,
    )
    setPermissionTick((tick) => tick + 1)
  }

  const handleAuthorize = async () => {
    const result = await requestBrowserNotificationPermission()
    setPermissionTick((tick) => tick + 1)
    if (result.ok) {
      setSettings({ taskCompletionNotification: true })
      showToast(t('generalSettingsTab.taskNotificationsEnabled'), 'success')
      return
    }
    showBrowserNotificationPermissionToast(result, showToast)
  }

  const notificationLabel = isTauri
    ? t('completionAlert.systemNotificationLabel')
    : t('completionAlert.browserNotificationLabel')
  const notificationDesc = isTauri
    ? t('completionAlert.systemNotificationDesc')
    : t('completionAlert.browserNotificationDesc')

  return (
    <div ref={wrapperRef} className="relative">
      <TooltipButton
        tooltip={t('completionAlert.headerTooltip')}
        ariaLabel={t('completionAlert.headerTooltip')}
        onClick={() => {
          dismissAllTooltips()
          setPermissionTick((tick) => tick + 1)
          setOpen((prev) => !prev)
        }}
        className={`relative p-2 rounded-lg transition-colors ${open ? 'bg-fill text-fg' : 'hover:bg-fill text-fg-secondary'}`}
      >
        <BellIcon className="w-5 h-5" />
        {hasActiveAlert && (
          <span
            aria-hidden="true"
            className="absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full bg-emerald-500"
          />
        )}
      </TooltipButton>

      {open && (
        <div
          role="dialog"
          aria-label={t('completionAlert.headerTitle')}
          className="absolute right-0 top-full z-50 mt-2 w-72 max-w-[calc(100vw-1rem)] sm:w-80 rounded-2xl border border-edge bg-popover p-4 shadow-float"
        >
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-fg">{t('completionAlert.headerTitle')}</h3>
          </div>

          <div className="space-y-4">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-medium text-fg">{t('completionAlert.soundLabel')}</span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => previewCompletionSound(showToast)}
                    className="rounded-lg border border-line px-2 py-1 text-xs font-medium text-fg-secondary transition-colors hover:bg-fill hover:text-fg"
                  >
                    {t('completionAlert.testSound')}
                  </button>
                  <Switch
                    checked={soundEnabled}
                    onChange={(checked) => {
                      setSoundEnabled(checked)
                      showToast(
                        checked ? t('completionAlert.soundEnabledToast') : t('completionAlert.soundDisabledToast'),
                        'info',
                      )
                    }}
                    label={t('completionAlert.soundLabel')}
                  />
                </div>
              </div>
              <p className="text-xs leading-relaxed text-fg-muted">{t('completionAlert.soundDesc')}</p>
            </div>

            <div className="border-t border-line pt-3 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-medium text-fg">{notificationLabel}</span>
                <div className="flex items-center gap-2">
                  {notificationEnabled && readiness.ok && (
                    <button
                      type="button"
                      onClick={() => sendTestTaskNotification(showToast)}
                      className="rounded-lg border border-line px-2 py-1 text-xs font-medium text-fg-secondary transition-colors hover:bg-fill hover:text-fg"
                    >
                      {t('completionAlert.testNotification')}
                    </button>
                  )}
                  <Switch
                    checked={notificationEnabled}
                    onChange={() => { void handleToggleNotification() }}
                    label={notificationLabel}
                  />
                </div>
              </div>
              <p className="text-xs leading-relaxed text-fg-muted">{notificationDesc}</p>

              {!readiness.ok && readiness.reason === 'default' && notificationEnabled && (
                <div className="mt-2 flex items-center justify-between gap-2 rounded-xl bg-fill px-2.5 py-2 text-xs text-fg-secondary">
                  <span>{t('completionAlert.permissionDefaultHint')}</span>
                  <button
                    type="button"
                    onClick={() => { void handleAuthorize() }}
                    className="shrink-0 rounded-lg btn-primary px-2.5 py-1 text-xs font-medium"
                  >
                    {t('completionAlert.authorize')}
                  </button>
                </div>
              )}
              {!readiness.ok && readiness.reason === 'denied' && (
                <p className="text-xs leading-relaxed text-amber-600 dark:text-amber-400">
                  {t('completionAlert.permissionBlocked')}
                </p>
              )}
              {!readiness.ok && readiness.reason === 'insecure' && (
                <p className="text-xs leading-relaxed text-fg-faint">
                  {t('completionAlert.permissionInsecure')}
                </p>
              )}
              {!readiness.ok && readiness.reason === 'unsupported' && (
                <p className="text-xs leading-relaxed text-fg-faint">
                  {t('completionAlert.permissionUnsupported')}
                </p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export function CompletionAlertSettings({ notificationEnabled }: { notificationEnabled: boolean }) {
  useLanguage()
  const soundEnabled = useCompletionAlert((s) => s.soundEnabled)
  const setSoundEnabled = useCompletionAlert((s) => s.setSoundEnabled)
  const showToast = useStore((s) => s.showToast)
  const readiness = getBrowserNotificationReadiness()

  return (
    <>
      <SettingRow
        label={t('completionAlert.soundLabel')}
        control={(
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={() => previewCompletionSound(showToast)}
              className={SETTING_ACTION_BUTTON_CLASS}
            >
              {t('completionAlert.testSound')}
            </button>
            <Switch
              checked={soundEnabled}
              onChange={(checked) => setSoundEnabled(checked)}
              label={t('completionAlert.soundLabel')}
            />
          </div>
        )}
        description={t('completionAlert.soundDesc')}
      />
      {notificationEnabled && readiness.ok && (
        <div className="flex justify-end">
          <button
            type="button"
            onClick={() => sendTestTaskNotification(showToast)}
            className={SETTING_ACTION_BUTTON_CLASS}
          >
            {t('completionAlert.testNotification')}
          </button>
        </div>
      )}
    </>
  )
}
