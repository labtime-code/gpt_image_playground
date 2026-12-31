import type { PromptTemplate } from './promptTemplates'
import {
  PROMPT_TEMPLATE_CATEGORY_LABELS_EN,
  PROMPT_TEMPLATE_SUBCATEGORY_LABELS_EN,
} from './promptTemplateCategories'

export type PromptTemplateMeta = Omit<PromptTemplate, 'prompt' | 'tips' | 'imageAlt'>
export type PromptPackItem = [string, string[]]

export interface PromptCatalogSearchProgress {
  loaded: number
  total: number
  failed: number
  done: boolean
}

const PROMPT_CATALOG_PACK_SIZE = 100

const rawPackModules = import.meta.glob('./promptLibraryData/packs/*.json')
const defaultPackLoaders: Array<() => Promise<PromptPackItem[]>> = Object.entries(rawPackModules)
  .sort(([a], [b]) => Number(a.match(/(\d+)\.json$/)?.[1] ?? 0) - Number(b.match(/(\d+)\.json$/)?.[1] ?? 0))
  .map(([, loader]) => () => loader().then((mod) => (mod as { default: PromptPackItem[] }).default))

function normalizeQuery(text: string) {
  return text.normalize('NFKC').toLowerCase().trim().replace(/\s+/g, ' ')
}

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  if (signal?.aborted) return Promise.resolve()
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort)
      resolve()
    }, ms)
    const onAbort = () => {
      clearTimeout(timer)
      resolve()
    }
    signal?.addEventListener('abort', onAbort, { once: true })
  })
}

export function createPromptCatalog({
  loadMeta,
  packLoaders,
  packSize = PROMPT_CATALOG_PACK_SIZE,
  workerDelayMs = 24,
}: {
  loadMeta: () => Promise<PromptTemplateMeta[]>
  packLoaders: ReadonlyArray<() => Promise<PromptPackItem[]>>
  packSize?: number
  workerDelayMs?: number
}) {
  let metaPromise: Promise<PromptTemplateMeta[]> | null = null
  let metaList: PromptTemplateMeta[] = []
  const indexById = new Map<string, number>()
  const loadedPacks = new Set<number>()
  const packPromises = new Map<number, Promise<void>>()
  const detailsCache = new Map<string, { prompt: string; tips: string[] }>()
  const promptLowerCache = new Map<string, string>()
  const metaHaystackCache = new WeakMap<PromptTemplateMeta, string>()

  function getMetaHaystack(meta: PromptTemplateMeta) {
    let haystack = metaHaystackCache.get(meta)
    if (!haystack) {
      const enLabels = `${PROMPT_TEMPLATE_CATEGORY_LABELS_EN[meta.category] ?? ''} ${PROMPT_TEMPLATE_SUBCATEGORY_LABELS_EN[meta.subcategory] ?? ''}`
      haystack = normalizeQuery([meta.title, meta.category, meta.subcategory, enLabels, meta.description, meta.tags.join(' '), meta.source].join(' '))
      metaHaystackCache.set(meta, haystack)
    }
    return haystack
  }

  function loadPromptCatalogMeta(): Promise<PromptTemplateMeta[]> {
    if (!metaPromise) {
      metaPromise = loadMeta()
        .then((list) => {
          metaList = list
          indexById.clear()
          metaList.forEach((meta, idx) => indexById.set(meta.id, idx))
          return metaList
        })
        .catch((err) => {
          // 清理失败的 Promise，允许断网恢复或点击重试后重新请求
          metaPromise = null
          throw err
        })
    }
    return metaPromise
  }

  function getCachedTemplateDetails(id: string) {
    return detailsCache.get(id)
  }

  function getPackProgress() {
    return { loaded: loadedPacks.size, total: packLoaders.length }
  }

  function loadPack(packIndex: number): Promise<void> {
    if (loadedPacks.has(packIndex)) return Promise.resolve()
    const cached = packPromises.get(packIndex)
    if (cached) return cached

    const loader = packLoaders[packIndex]
    if (!loader) return Promise.reject(new Error(`提示词分包不存在：${packIndex}`))

    const promise = Promise.all([loader(), loadPromptCatalogMeta()])
      .then(([items]) => {
        const start = packIndex * packSize
        items.forEach(([prompt, tips], offset) => {
          const meta = metaList[start + offset]
          if (!meta) return
          detailsCache.set(meta.id, { prompt, tips })
          promptLowerCache.set(meta.id, normalizeQuery(prompt))
        })
        loadedPacks.add(packIndex)
      })
      .catch((err) => {
        // 清理失败缓存，使后续点击模板或重试搜索可以重新发起请求
        packPromises.delete(packIndex)
        throw err
      })
    packPromises.set(packIndex, promise)
    return promise
  }

  async function loadTemplateDetails(id: string): Promise<{ prompt: string; tips: string[] }> {
    await loadPromptCatalogMeta()
    const idx = indexById.get(id)
    if (idx === undefined) return { prompt: '', tips: [] }
    await loadPack(Math.floor(idx / packSize))
    return detailsCache.get(id) ?? { prompt: '', tips: [] }
  }

  async function loadPromptPacksForSearch(options?: {
    signal?: AbortSignal
    onProgress?: (progress: PromptCatalogSearchProgress) => void
  }): Promise<PromptCatalogSearchProgress> {
    const signal = options?.signal
    const onProgress = options?.onProgress
    const total = packLoaders.length
    const queue: number[] = []
    for (let i = 0; i < total; i++) {
      if (!loadedPacks.has(i)) queue.push(i)
    }

    if (queue.length === 0) {
      const doneProgress: PromptCatalogSearchProgress = { loaded: loadedPacks.size, total, failed: 0, done: true }
      onProgress?.(doneProgress)
      return doneProgress
    }

    let failed = 0
    let lastNotify = 0
    const emit = (done: boolean, force = false) => {
      if (signal?.aborted) return
      const now = Date.now()
      if (!force && !done && now - lastNotify < 180) return
      lastNotify = now
      onProgress?.({ loaded: loadedPacks.size, total, failed, done })
    }

    emit(false, true)

    const worker = async () => {
      while (queue.length > 0 && !signal?.aborted) {
        const packIndex = queue.shift()
        if (packIndex === undefined) break
        if (loadedPacks.has(packIndex)) continue
        try {
          await loadPack(packIndex)
        } catch (err) {
          failed += 1
          console.warn('按需加载提示词分包失败：', err)
        }
        emit(false)
        if (workerDelayMs > 0 && queue.length > 0 && !signal?.aborted) {
          await sleep(workerDelayMs, signal)
        }
      }
    }

    const concurrency = Math.min(2, queue.length)
    await Promise.all(Array.from({ length: concurrency }, () => worker()))

    const finalProgress: PromptCatalogSearchProgress = {
      loaded: loadedPacks.size,
      total,
      failed,
      done: !signal?.aborted,
    }
    emit(true, true)
    return finalProgress
  }

  function searchCatalogTemplates(templates: PromptTemplateMeta[], query: string): PromptTemplateMeta[] {
    const normalizedQuery = normalizeQuery(query)
    if (!normalizedQuery) return templates

    const terms = normalizedQuery.split(' ')
    const titleMatches: PromptTemplateMeta[] = []
    const otherMatches: PromptTemplateMeta[] = []

    for (const meta of templates) {
      const title = normalizeQuery(meta.title)
      if (terms.every((term) => title.includes(term))) {
        if (title === normalizedQuery) titleMatches.unshift(meta)
        else titleMatches.push(meta)
        continue
      }
      if (terms.every((term) => getMetaHaystack(meta).includes(term))) {
        otherMatches.push(meta)
        continue
      }
      const promptLower = promptLowerCache.get(meta.id)
      if (promptLower && terms.every((term) => promptLower.includes(term))) {
        otherMatches.push(meta)
      }
    }
    return [...titleMatches, ...otherMatches]
  }

  return {
    loadPromptCatalogMeta,
    getCachedTemplateDetails,
    getPackProgress,
    loadTemplateDetails,
    loadPromptPacksForSearch,
    searchCatalogTemplates,
  }
}

const defaultCatalog = createPromptCatalog({
  loadMeta: () => import('./promptLibraryData/meta.json').then((mod) => mod.default as PromptTemplateMeta[]),
  packLoaders: defaultPackLoaders,
})

export const loadPromptCatalogMeta = defaultCatalog.loadPromptCatalogMeta
export const getCachedTemplateDetails = defaultCatalog.getCachedTemplateDetails
export const getPromptCatalogPackProgress = defaultCatalog.getPackProgress
export const loadTemplateDetails = defaultCatalog.loadTemplateDetails
export const loadPromptPacksForSearch = defaultCatalog.loadPromptPacksForSearch
export const searchCatalogTemplates = defaultCatalog.searchCatalogTemplates

export function warmPromptCatalog(onUpdate?: () => void) {
  void loadPromptPacksForSearch({ onProgress: () => onUpdate?.() })
}
