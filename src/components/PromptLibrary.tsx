import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useDialogLayer } from '../hooks/useDialogLayer'
import { t, useLanguage } from '../lib/i18n'
import { useStore } from '../store'
import { usePromptLibrary } from '../store/promptLibraryStore'
import { CloseIcon, SpinnerIcon } from './icons'

type PromptLibraryComponent = typeof import('./PromptLibraryModal').default

export default function PromptLibrary() {
  useLanguage()
  const open = usePromptLibrary((s) => s.open)
  const setOpen = usePromptLibrary((s) => s.setOpen)
  const privacyModeEpoch = useStore((s) => s.privacyModeEpoch)
  const mountedEpochRef = useRef(privacyModeEpoch)
  const [Library, setLibrary] = useState<PromptLibraryComponent | null>(null)
  const [failed, setFailed] = useState(false)
  const [retryTick, setRetryTick] = useState(0)
  const close = () => setOpen(false)
  const layer = useDialogLayer(close, 'app-dialogs', open && !Library)

  const handleRetry = () => {
    setFailed(false)
    setRetryTick((tick) => tick + 1)
  }

  // 切换隐私模式时自动关闭弹窗，兼容按 key 重新挂载与原地更新两种场景。
  useEffect(() => {
    if (mountedEpochRef.current !== privacyModeEpoch) {
      mountedEpochRef.current = privacyModeEpoch
      setOpen(false)
    }
    return () => {
      if (useStore.getState().privacyModeEpoch !== mountedEpochRef.current) {
        usePromptLibrary.getState().setOpen(false)
      }
    }
  }, [privacyModeEpoch, setOpen])

  useEffect(() => {
    if (!open || Library || failed) return
    let cancelled = false
    import('./PromptLibraryModal')
      .then((module) => {
        if (!cancelled) setLibrary(() => module.default)
      })
      .catch((err) => {
        if (cancelled) return
        console.warn('提示词模板库加载失败：', err)
        setFailed(true)
      })
    return () => { cancelled = true }
  }, [open, Library, failed, retryTick])

  useEffect(() => {
    if (!open || Library || !failed) return
    const handleOnline = () => {
      setFailed(false)
      setRetryTick((tick) => tick + 1)
    }
    window.addEventListener('online', handleOnline)
    return () => window.removeEventListener('online', handleOnline)
  }, [open, Library, failed])

  // 保留弹窗实例，让筛选条件和滚动位置在重新打开时能够恢复。
  if (Library) return <Library />
  if (!open) return null

  return createPortal(
    <div className="modal-shell" data-no-drag-select onClick={close}>
      <div className="modal-backdrop" />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t('promptLibrary.title')}
        className="relative z-10 w-full max-w-sm modal-panel p-6"
        onClick={(event) => event.stopPropagation()}
      >
        <button type="button" className="modal-close absolute right-3 top-3" aria-label={t('common.close')} onClick={close}>
          <CloseIcon className="h-5 w-5" />
        </button>
        {failed ? (
          <div className="flex flex-col items-center gap-3 py-6 text-center text-sm text-fg-muted">
            <p role="alert">{t('promptLibrary.loadShellError')}</p>
            <div className="flex items-center gap-2">
              <button type="button" className="rounded-lg btn-primary px-3.5 py-1.5 text-xs font-medium" onClick={handleRetry}>{t('common.retry')}</button>
              <button type="button" className="rounded-lg btn-secondary px-3.5 py-1.5 text-xs font-medium" onClick={() => window.location.reload()}>{t('promptLibrary.refreshPage')}</button>
            </div>
          </div>
        ) : (
          <p role="status" className="flex items-center justify-center gap-2 py-6 text-sm text-fg-muted">
            <SpinnerIcon aria-hidden="true" className="h-4 w-4 animate-spin" />
            {t('promptLibrary.loadingLibrary')}
          </p>
        )}
      </div>
    </div>,
    layer,
  )
}
