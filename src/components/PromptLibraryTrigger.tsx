import { dismissAllTooltips } from '../lib/tooltipDismiss'
import { t, useLanguage } from '../lib/i18n'
import { usePromptLibrary } from '../store/promptLibraryStore'
import { TooltipButton } from './TooltipButton'

function PromptBookIcon({ className = 'w-5 h-5' }: { className?: string }) {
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
      <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
      <path d="M4 4.5A2.5 2.5 0 0 1 6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5z" />
      <path d="M8 7h8" />
      <path d="M8 11h6" />
    </svg>
  )
}

export function PromptLibraryHeaderButton() {
  useLanguage()
  const setOpen = usePromptLibrary((s) => s.setOpen)

  return (
    <TooltipButton
      tooltip={t('promptLibrary.title')}
      onClick={() => {
        dismissAllTooltips()
        setOpen(true)
      }}
      className="flex items-center gap-1.5 rounded-lg sm:rounded-xl border border-emerald-700/15 bg-emerald-700/[0.07] p-1.5 sm:px-2 sm:py-2 md:px-2.5 text-emerald-900 transition-colors hover:bg-emerald-700/[0.11] dark:border-emerald-300/15 dark:bg-emerald-300/[0.08] dark:text-emerald-100 dark:hover:bg-emerald-300/[0.12]"
    >
      <PromptBookIcon className="w-5 h-5 text-fg-secondary" />
      <span className="hidden text-xs font-medium md:inline">{t('promptLibrary.shortLabel')}</span>
    </TooltipButton>
  )
}

export function PromptLibraryEmptyCard() {
  useLanguage()
  const setOpen = usePromptLibrary((s) => s.setOpen)

  return (
    <button
      type="button"
      onClick={() => setOpen(true)}
      className="group mx-auto mt-5 flex w-full max-w-xl items-center justify-between gap-3 rounded-2xl border border-emerald-200/80 bg-white/90 px-4 py-3 text-left shadow-[0_12px_30px_rgba(15,23,42,0.06)] transition hover:-translate-y-0.5 hover:border-emerald-300 hover:shadow-[0_16px_36px_rgba(16,185,129,0.14)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/40 dark:border-emerald-400/10 dark:bg-white/[0.04] dark:hover:border-emerald-300/20 dark:hover:bg-white/[0.06] sm:px-5"
    >
      <div className="flex min-w-0 items-center gap-3">
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-700 transition group-hover:bg-emerald-100 dark:bg-emerald-400/10 dark:text-emerald-300 dark:group-hover:bg-emerald-400/15">
          <PromptBookIcon className="h-5 w-5" />
        </div>
        <div className="min-w-0">
          <div className="text-sm font-semibold text-gray-900 dark:text-gray-100">{t('promptLibrary.title')}</div>
          <div className="mt-1 text-xs leading-relaxed text-gray-500 dark:text-gray-400">
            {t('promptLibrary.emptyCardDesc')}
          </div>
        </div>
      </div>
      <div className="shrink-0 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-semibold text-white shadow-sm shadow-emerald-600/20 transition group-hover:bg-emerald-700 dark:bg-emerald-400 dark:text-emerald-950 dark:group-hover:bg-emerald-300">
        {t('common.open')}
      </div>
    </button>
  )
}
