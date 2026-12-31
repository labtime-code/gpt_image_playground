import { getAppBase } from './appBase'
import { isIOS, isTauri } from './platform'

export type BrowserNotificationPermission = NotificationPermission | 'unsupported'
export type BrowserNotificationPermissionResult =
  | { ok: true }
  | { ok: false; reason: 'unsupported' | 'insecure' | 'denied' | 'default' | 'error'; error?: unknown }
export type BrowserNotificationReadiness =
  | { ok: true }
  | { ok: false; reason: 'unsupported' | 'insecure' | 'denied' | 'default' }

const SW_READY_TIMEOUT_MS = 2500

function getNotificationConstructor() {
  if (typeof window === 'undefined' || !('Notification' in window)) return null
  return window.Notification
}

function isSecureNotificationContext() {
  return typeof window !== 'undefined' && window.isSecureContext
}

function isStandalonePwa() {
  if (typeof window === 'undefined') return false
  const nav = window.navigator as Navigator & { standalone?: boolean }
  const standaloneDisplay = typeof window.matchMedia === 'function'
    && window.matchMedia('(display-mode: standalone)').matches
  return standaloneDisplay || nav.standalone === true
}

/** iOS / iPadOS 浏览器仅在通过「添加到主屏幕」以独立 PWA 打开后才暴露 Notification API */
export function isIOSNotificationPwaRequired(): boolean {
  return isIOS && !isTauri && !isStandalonePwa() && !getNotificationConstructor()
}

function getDefaultNotificationIcon() {
  try {
    return new URL('pwa-icon.svg', getAppBase()).href
  } catch {
    return undefined
  }
}

function normalizeNotificationOptions(options?: NotificationOptions): NotificationOptions {
  const icon = options?.icon ?? getDefaultNotificationIcon()
  return {
    tag: 'task-completion',
    requireInteraction: false,
    ...(icon ? { icon } : {}),
    ...options,
  }
}

function requestPermissionCompat(NotificationConstructor: typeof Notification): Promise<NotificationPermission> {
  return new Promise<NotificationPermission>((resolve, reject) => {
    let settled = false
    const finish = (permission: NotificationPermission) => {
      if (settled) return
      settled = true
      resolve(permission)
    }
    try {
      const maybePromise = NotificationConstructor.requestPermission((permission) => {
        finish(permission)
      })
      if (maybePromise && typeof maybePromise.then === 'function') {
        maybePromise.then(finish, (err) => {
          if (settled) return
          settled = true
          reject(err)
        })
      }
    } catch (err) {
      if (!settled) {
        settled = true
        reject(err)
      }
    }
  })
}

function hasServiceWorkerSupport(): boolean {
  return !isTauri && typeof navigator !== 'undefined' && 'serviceWorker' in navigator
}

async function getActiveServiceWorkerRegistration(): Promise<ServiceWorkerRegistration | null> {
  if (!hasServiceWorkerSupport()) return null
  const sw = navigator.serviceWorker
  try {
    let registration = await sw.getRegistration(getAppBase()) ?? await sw.getRegistration()
    if (!registration && import.meta.env.PROD && isSecureNotificationContext()) {
      registration = await sw.register(`${getAppBase()}sw.js`)
    }
    if (!registration) return null
    if (registration.active) return registration
    // 仅在已有注册实例时限时等待激活，避免无 Service Worker 时无限挂起
    const ready = await Promise.race<ServiceWorkerRegistration | null>([
      sw.ready.catch(() => null),
      new Promise<null>((resolve) => setTimeout(() => resolve(null), SW_READY_TIMEOUT_MS)),
    ])
    return ready?.active ? ready : registration.active ? registration : null
  } catch {
    return null
  }
}

async function showServiceWorkerNotification(title: string, options: NotificationOptions): Promise<boolean> {
  const registration = await getActiveServiceWorkerRegistration()
  if (!registration || typeof registration.showNotification !== 'function') return false
  try {
    const existingData = typeof options.data === 'object' && options.data !== null
      ? options.data as Record<string, unknown>
      : {}
    await registration.showNotification(title, {
      ...options,
      data: {
        ...existingData,
        url: typeof window !== 'undefined' ? window.location.href : undefined,
      },
    })
    return true
  } catch {
    return false
  }
}

export function getBrowserNotificationReadiness(): BrowserNotificationReadiness {
  const NotificationConstructor = getNotificationConstructor()
  if (!NotificationConstructor) return { ok: false, reason: 'unsupported' }
  if (!isSecureNotificationContext()) return { ok: false, reason: 'insecure' }
  if (NotificationConstructor.permission === 'granted') return { ok: true }
  return { ok: false, reason: NotificationConstructor.permission }
}

export async function requestBrowserNotificationPermission(): Promise<BrowserNotificationPermissionResult> {
  const readiness = getBrowserNotificationReadiness()
  if (readiness.ok || readiness.reason !== 'default') return readiness

  try {
    const permission = await requestPermissionCompat(window.Notification)
    if (permission === 'granted') return { ok: true }
    if (permission === 'denied') return { ok: false, reason: 'denied' }
    return { ok: false, reason: 'default' }
  } catch (error) {
    return { ok: false, reason: 'error', error }
  }
}

export function showBrowserNotification(title: string, options?: NotificationOptions): boolean {
  const NotificationConstructor = getNotificationConstructor()
  if (!NotificationConstructor || !isSecureNotificationContext() || NotificationConstructor.permission !== 'granted') return false

  const normalized = normalizeNotificationOptions(options)
  try {
    const notification = new NotificationConstructor(title, normalized)
    notification.onclick = () => {
      window.focus()
      notification.close()
    }
    return true
  } catch {
    // Android Chrome 与 iOS PWA 禁止直接调用 new Notification，改走 Service Worker 兜底
    if (!hasServiceWorkerSupport()) return false
    void showServiceWorkerNotification(title, normalized)
    return true
  }
}

/** 异步发送通知并返回真实投递结果，供交互式测试按钮确认移动端 Service Worker 投递是否成功 */
export async function showBrowserNotificationAsync(title: string, options?: NotificationOptions): Promise<boolean> {
  const NotificationConstructor = getNotificationConstructor()
  if (!NotificationConstructor || !isSecureNotificationContext() || NotificationConstructor.permission !== 'granted') return false

  const normalized = normalizeNotificationOptions(options)
  try {
    const notification = new NotificationConstructor(title, normalized)
    notification.onclick = () => {
      window.focus()
      notification.close()
    }
    return true
  } catch {
    return showServiceWorkerNotification(title, normalized)
  }
}
