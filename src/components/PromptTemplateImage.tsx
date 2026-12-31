import { useEffect, useRef, useState, type ImgHTMLAttributes } from 'react'
import { useNearViewport } from '../hooks/useNearViewport'
import { t, useLanguage } from '../lib/i18n'

interface PromptTemplateImageProps extends ImgHTMLAttributes<HTMLImageElement> {
  retryable?: boolean
}

export function PromptTemplateImage({ src, alt, className, retryable = false, ...props }: PromptTemplateImageProps) {
  useLanguage()
  const [state, setState] = useState({ src, attempt: 0, retryCount: 0 })
  const attempt = state.src === src ? state.attempt : 0
  const retryCount = state.src === src ? state.retryCount : 0
  const match = src?.match(/^https:\/\/cdn\.jsdmirror\.com\/gh\/([^/]+\/[^@]+)@([^/]+)\/(.+)$/)
  const fallback = match ? `https://raw.githubusercontent.com/${match[1]}/${match[2]}/${match[3]}` : undefined
  const currentSrc = attempt === 0 ? src : attempt === 1 ? fallback : undefined

  const triggerRetry = () => {
    setState({ src, attempt: 0, retryCount: retryCount + 1 })
  }

  useEffect(() => {
    if (currentSrc || !src) return
    const handleOnline = () => {
      setState((prev) => ({
        src,
        attempt: 0,
        retryCount: (prev.src === src ? prev.retryCount : 0) + 1,
      }))
    }
    window.addEventListener('online', handleOnline)
    return () => window.removeEventListener('online', handleOnline)
  }, [currentSrc, src])

  if (!currentSrc) {
    if (!retryable) {
      return (
        <div role="status" className={`flex min-h-24 items-center justify-center rounded-2xl bg-zinc-100 p-4 text-center text-xs text-zinc-500 dark:bg-zinc-900 dark:text-zinc-400 ${className ?? ''}`}>
          {t('promptLibrary.imageLoadError')}
        </div>
      )
    }
    return (
      <div
        role="status"
        onClick={(event) => event.stopPropagation()}
        className={`flex min-h-36 flex-col items-center justify-center gap-2.5 rounded-2xl bg-zinc-100 p-5 text-center text-xs text-zinc-500 dark:bg-zinc-900 dark:text-zinc-400 ${className ?? ''}`}
      >
        <span>{t('promptLibrary.imageLoadError')}</span>
        <button
          type="button"
          onClick={(event) => {
            event.stopPropagation()
            triggerRetry()
          }}
          className="rounded-xl border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 shadow-sm transition hover:border-emerald-300 hover:text-emerald-700 dark:border-white/10 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:text-emerald-300"
        >
          {t('common.retry')}
        </button>
      </div>
    )
  }

  return (
    <img
      key={`${currentSrc}#${retryCount}`}
      {...props}
      src={currentSrc}
      alt={alt ?? ''}
      className={className}
      referrerPolicy="no-referrer"
      onError={() => setState({ src, attempt: attempt + 1, retryCount })}
    />
  )
}

export function NearViewportImage({
  src,
  alt,
  className = '',
}: {
  src?: string
  alt?: string
  className?: string
}) {
  useLanguage()
  const ref = useRef<HTMLDivElement>(null)
  const near = useNearViewport(ref)
  const [loadedSrc, setLoadedSrc] = useState<string | null>(null)

  if (!src) {
    return (
      <div className={`flex items-center justify-center rounded-2xl border border-dashed border-zinc-300 bg-zinc-50 text-xs text-zinc-400 dark:border-white/[0.08] dark:bg-white/[0.03] dark:text-zinc-500 ${className}`}>
        {t('promptLibrary.noExampleImage')}
      </div>
    )
  }

  const loaded = loadedSrc === src

  return (
    <div
      ref={ref}
      className={`relative overflow-hidden bg-zinc-100 dark:bg-zinc-900 ${className}`}
    >
      {!loaded && <div className="absolute inset-0 animate-pulse bg-zinc-200/60 dark:bg-white/[0.05]" aria-hidden="true" />}
      {near && (
        <PromptTemplateImage
          src={src}
          alt={alt ?? ''}
          loading="lazy"
          decoding="async"
          fetchPriority="low"
          onLoad={() => setLoadedSrc(src)}
          className={`block h-full w-full object-cover transition-opacity duration-300 motion-reduce:transition-none ${loaded ? 'opacity-100' : 'opacity-0'}`}
        />
      )}
    </div>
  )
}
