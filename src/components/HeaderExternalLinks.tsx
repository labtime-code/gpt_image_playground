import { useEffect, useRef, useState } from 'react'
import { useTooltip } from '../hooks/useTooltip'
import { t, useLanguage } from '../lib/i18n'
import { dismissAllTooltips } from '../lib/tooltipDismiss'
import { useStore } from '../store'
import { ExternalLinkIcon } from './icons'
import { TooltipButton } from './TooltipButton'
import ViewportTooltip from './ViewportTooltip'

interface ExternalToolItem {
  title: string
  href: string
  icon: string
}

const EXTERNAL_TOOL_LINKS: readonly ExternalToolItem[] = [
  {
    title: '提示词图库',
    href: 'https://prompt.doingfb.com',
    icon: 'https://prompt.doingfb.com/icons/Favicon.png',
  },
  {
    title: 'AI绘图提示词大全',
    href: 'https://ai.codefather.cn/painting',
    icon: 'https://favicon.im/ai.codefather.cn',
  },
  {
    title: 'AI提示语案例合集',
    href: 'https://goodcase.ai',
    icon: 'https://favicon.im/goodcase.ai',
  },
  {
    title: '图像优化',
    href: 'https://zh.recompressor.com',
    icon: 'https://favicon.im/zh.recompressor.com',
  },
  {
    title: 'AI图片溯源',
    href: 'https://aigctrace.com',
    icon: 'https://aigctrace.com/apple-touch-icon.png',
  },
  {
    title: '移除AI水印',
    href: 'https://raiw.cc/zh/',
    icon: 'https://favicon.im/raiw.cc',
  },
]

function AppsGridIcon({ className = 'w-5 h-5' }: { className?: string }) {
  return (
    <svg
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      viewBox="0 0 24 24"
      aria-hidden="true"
    >
      <rect x="3" y="3" width="7" height="7" rx="1.5" />
      <rect x="14" y="3" width="7" height="7" rx="1.5" />
      <rect x="3" y="14" width="7" height="7" rx="1.5" />
      <rect x="14" y="14" width="7" height="7" rx="1.5" />
    </svg>
  )
}

function SiteFavicon({ src, alt }: { src: string; alt: string }) {
  const [failed, setFailed] = useState(false)
  if (failed) {
    return (
      <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-sm bg-fill text-fg-muted">
        <ExternalLinkIcon className="h-3.5 w-3.5" />
      </span>
    )
  }
  return (
    <img
      src={src}
      alt={alt}
      loading="lazy"
      decoding="async"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className="h-5 w-5 shrink-0 rounded-sm object-contain"
    />
  )
}

function DesktopExternalLink({ item }: { item: ExternalToolItem }) {
  const tooltip = useTooltip()
  return (
    <span className="relative inline-flex shrink-0" {...tooltip.handlers}>
      <a
        href={item.href}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={item.title}
        onClick={() => dismissAllTooltips()}
        className="flex items-center justify-center rounded-lg p-1.5 transition-colors hover:bg-fill"
      >
        <SiteFavicon src={item.icon} alt={item.title} />
      </a>
      <ViewportTooltip {...tooltip.tooltipProps} className="whitespace-nowrap">
        {item.title}
      </ViewportTooltip>
    </span>
  )
}

export function HeaderExternalLinks({ compact = false }: { compact?: boolean }) {
  useLanguage()
  const privacyModeEpoch = useStore((s) => s.privacyModeEpoch)
  const [open, setOpen] = useState(false)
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

  return (
    <>
      {!compact && (
        <div className="hidden xl:flex items-center gap-0.5 shrink-0">
          {EXTERNAL_TOOL_LINKS.map((item) => (
            <DesktopExternalLink key={item.href} item={item} />
          ))}
        </div>
      )}

      <div ref={wrapperRef} className={compact ? 'relative shrink-0' : 'relative shrink-0 xl:hidden'}>
        <TooltipButton
          tooltip={t('headerTools.buttonTooltip')}
          ariaLabel={t('headerTools.buttonTooltip')}
          onClick={() => {
            dismissAllTooltips()
            setOpen((prev) => !prev)
          }}
          className={`p-1.5 sm:p-2 rounded-lg transition-colors ${open ? 'bg-fill text-fg' : 'hover:bg-fill text-fg-secondary'}`}
        >
          <AppsGridIcon className="w-5 h-5" />
        </TooltipButton>

        {open && (
          <div
            role="dialog"
            aria-label={t('headerTools.menuTitle')}
            className="fixed left-[max(0.75rem,var(--safe-area-left))] right-[max(0.75rem,var(--safe-area-right))] top-[calc(max(0.5rem,var(--safe-area-top))+3.75rem)] z-50 max-h-[calc(100dvh-max(0.5rem,var(--safe-area-top))-var(--safe-area-bottom)-4.75rem)] overflow-y-auto overscroll-contain rounded-2xl popover-panel animate-dropdown-down p-3 sm:absolute sm:left-auto sm:right-0 sm:top-full sm:mt-2 sm:w-72"
          >
            <div className="mb-2.5 flex items-center justify-between px-1">
              <h3 className="text-xs font-semibold text-fg-muted">{t('headerTools.menuTitle')}</h3>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {EXTERNAL_TOOL_LINKS.map((item) => (
                <a
                  key={item.href}
                  href={item.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => setOpen(false)}
                  className="flex min-w-0 items-center gap-2 rounded-xl bg-fill-subtle px-2.5 py-2.5 text-xs font-medium text-fg-body transition hover:bg-fill active:scale-[0.98]"
                >
                  <SiteFavicon src={item.icon} alt={item.title} />
                  <span className="min-w-0 flex-1 truncate">{item.title}</span>
                </a>
              ))}
            </div>
          </div>
        )}
      </div>
    </>
  )
}
