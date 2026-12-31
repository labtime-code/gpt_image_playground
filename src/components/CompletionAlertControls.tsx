import { useEffect, useRef, useState } from 'react'
import {
  getBrowserNotificationReadiness,
  isIOSNotificationPwaRequired,
  requestBrowserNotificationPermission,
} from '../lib/browserNotification'
import {
  COMPLETION_SOUND_PRESETS,
  unlockCompletionSound,
  type CompletionSoundPreset,
} from '../lib/completionSound'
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

const PRESET_LABEL_KEYS: Record<CompletionSoundPreset, 'completionAlert.presetChime' | 'completionAlert.presetBell' | 'completionAlert.presetChord' | 'completionAlert.presetPulse'> = {
  chime: 'completionAlert.presetChime',
  bell: 'completionAlert.presetBell',
  chord: 'completionAlert.presetChord',
  pulse: 'completionAlert.presetPulse',
}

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

function SoundPresetPicker({
  value,
  onSelect,
}: {
  value: CompletionSoundPreset
  onSelect: (preset: CompletionSoundPreset) => void
}) {
  return (
    <div role="radiogroup" aria-label={t('completionAlert.soundPresetLabel')} className="grid grid-cols-2 gap-1.5">
      {COMPLETION_SOUND_PRESETS.map((preset) => {
        const active = value === preset
        return (
          <button
            key={preset}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onSelect(preset)}
            className={`rounded-xl px-2.5 py-1.5 text-xs font-medium transition-colors active:scale-[0.98] ${
              active
                ? 'bg-blue-500/[0.12] text-tone-blue ring-1 ring-blue-500/35 dark:bg-blue-400/15'
                : 'bg-fill-subtle text-fg-secondary hover:bg-fill hover:text-fg'
            }`}
          >
            {t(PRESET_LABEL_KEYS[preset])}
          </button>
        )
      })}
    </div>
  )
}

export function CompletionAlertHeaderButton() {
  useLanguage()
  const soundEnabled = useCompletionAlert((s) => s.soundEnabled)
  const soundPreset = useCompletionAlert((s) => s.soundPreset)
  const setSoundEnabled = useCompletionAlert((s) => s.setSoundEnabled)
  const setSoundPreset = useCompletionAlert((s) => s.setSoundPreset)
  const notificationEnabled = useStore((s) => s.settings.taskCompletionNotification)
  const setSettings = useStore((s) => s.setSettings)
  const showToast = useStore((s) => s.showToast)
  const privacyModeEpoch = useStore((s) => s.privacyModeEpoch)
  const [open, setOpen] = useState(false)
  const [testingNotification, setTestingNotification] = useState(false)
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
  const iosPwaRequired = !readiness.ok && readiness.reason === 'unsupported' && isIOSNotificationPwaRequired()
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

  const handleSelectPreset = (preset: CompletionSoundPreset) => {
    setSoundPreset(preset)
    previewCompletionSound(showToast, preset)
  }

  const handleSendTestNotification = async () => {
    if (testingNotification) return
    setTestingNotification(true)
    try {
      await sendTestTaskNotification(showToast)
    } finally {
      setTestingNotification(false)
      setPermissionTick((tick) => tick + 1)
    }
  }

  const notificationLabel = isTauri
    ? t('completionAlert.systemNotificationLabel')
    : t('completionAlert.browserNotificationLabel')
  const notificationDesc = isTauri
    ? t('completionAlert.systemNotificationDesc')
    : t('completionAlert.browserNotificationDesc')

  return (
    <div ref={wrapperRef} className="relative shrink-0">
      <TooltipButton
        tooltip={t('completionAlert.headerTooltip')}
        ariaLabel={t('completionAlert.headerTooltip')}
        onClick={() => {
          dismissAllTooltips()
          setPermissionTick((tick) => tick + 1)
          setOpen((prev) => !prev)
        }}
        className={`relative p-1.5 sm:p-2 rounded-lg transition-colors ${open ? 'bg-fill text-fg' : 'hover:bg-fill text-fg-secondary'}`}
      >
        <BellIcon className="w-5 h-5" />
        {hasActiveAlert && (
          <span
            aria-hidden="true"
            className="absolute right-1 top-1 sm:right-1.5 sm:top-1.5 h-1.5 w-1.5 rounded-full bg-emerald-500"
          />
        )}
      </TooltipButton>

      {open && (
        <div
          role="dialog"
          aria-label={t('completionAlert.headerTitle')}
          className="fixed left-[max(0.75rem,var(--safe-area-left))] right-[max(0.75rem,var(--safe-area-right))] top-[calc(max(0.5rem,var(--safe-area-top))+3.75rem)] z-50 max-h-[calc(100dvh-max(0.5rem,var(--safe-area-top))-var(--safe-area-bottom)-4.75rem)] overflow-y-auto overscroll-contain rounded-2xl popover-panel animate-dropdown-down p-4 sm:absolute sm:left-auto sm:right-0 sm:top-full sm:mt-2 sm:w-80"
        >
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-fg">{t('completionAlert.headerTitle')}</h3>
          </div>

          <div className="space-y-4">
            <div className="space-y-2.5">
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
                      if (checked) unlockCompletionSound()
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
              <div className="space-y-1.5">
                <div className="text-[11px] font-medium text-fg-muted">{t('completionAlert.soundPresetLabel')}</div>
                <SoundPresetPicker value={soundPreset} onSelect={handleSelectPreset} />
              </div>
            </div>

            <div className="border-t border-line pt-3 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-medium text-fg">{notificationLabel}</span>
                <div className="flex items-center gap-2">
                  {notificationEnabled && readiness.ok && (
                    <button
                      type="button"
                      disabled={testingNotification}
                      onClick={() => { void handleSendTestNotification() }}
                      className="rounded-lg border border-line px-2 py-1 text-xs font-medium text-fg-secondary transition-colors hover:bg-fill hover:text-fg disabled:opacity-50"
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

              {!readiness.ok && readiness.reason === 'default' && (
                <div className="flex items-center justify-between gap-2 rounded-xl bg-fill px-2.5 py-2 text-xs text-fg-secondary">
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
                <p className="text-xs leading-relaxed text-amber-600 dark:text-amber-400">
                  {t('completionAlert.permissionInsecure')}
                </p>
              )}
              {iosPwaRequired && (
                <p className="text-xs leading-relaxed text-fg-muted">
                  {t('completionAlert.permissionIosPwa')}
                </p>
              )}
              {!readiness.ok && readiness.reason === 'unsupported' && !iosPwaRequired && (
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
  const soundPreset = useCompletionAlert((s) => s.soundPreset)
  const setSoundEnabled = useCompletionAlert((s) => s.setSoundEnabled)
  const setSoundPreset = useCompletionAlert((s) => s.setSoundPreset)
  const showToast = useStore((s) => s.showToast)
  const readiness = getBrowserNotificationReadiness()

  const handleSelectPreset = (preset: CompletionSoundPreset) => {
    setSoundPreset(preset)
    previewCompletionSound(showToast, preset)
  }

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
              onChange={(checked) => {
                if (checked) unlockCompletionSound()
                setSoundEnabled(checked)
              }}
              label={t('completionAlert.soundLabel')}
            />
          </div>
        )}
        description={t('completionAlert.soundDesc')}
      />
      <div className="space-y-1.5">
        <div className="text-xs font-medium text-fg-secondary">{t('completionAlert.soundPresetLabel')}</div>
        <SoundPresetPicker value={soundPreset} onSelect={handleSelectPreset} />
      </div>
      {notificationEnabled && readiness.ok && (
        <div className="flex justify-end">
          <button
            type="button"
            onClick={() => { void sendTestTaskNotification(showToast) }}
            className={SETTING_ACTION_BUTTON_CLASS}
          >
            {t('completionAlert.testNotification')}
          </button>
        </div>
      )}
    </>
  )
}
