import { describe, expect, it, vi } from 'vitest'
import { BUILT_IN_PROMPT_TEMPLATES } from './promptTemplates'
import {
  PROMPT_TEMPLATE_CATEGORIES,
  PROMPT_TEMPLATE_CATEGORY_LABELS_EN,
  PROMPT_TEMPLATE_SUBCATEGORIES,
  PROMPT_TEMPLATE_SUBCATEGORY_LABELS_EN,
} from './promptTemplateCategories'
import {
  createPromptCatalog,
  getCachedTemplateDetails,
  loadPromptCatalogMeta,
  loadTemplateDetails,
  searchCatalogTemplates,
  type PromptTemplateMeta,
} from './promptLibraryCatalog'

describe('promptLibraryCatalog', () => {
  it('loads lightweight metadata for every built-in template without prompt text', async () => {
    const metas = await loadPromptCatalogMeta()
    expect(metas.length).toBe(BUILT_IN_PROMPT_TEMPLATES.length)
    for (let i = 0; i < metas.length; i++) {
      const meta = metas[i]
      const source = BUILT_IN_PROMPT_TEMPLATES[i]
      expect('prompt' in meta).toBe(false)
      expect(meta).toMatchObject({
        id: source.id,
        title: source.title,
        category: source.category,
        subcategory: source.subcategory,
        description: source.description,
        imageUrl: source.imageUrl,
      })
    }
  })

  it('serves exact prompt and tips content from lazy packs for every template', async () => {
    const metas = await loadPromptCatalogMeta()
    await Promise.all(metas.map((meta) => loadTemplateDetails(meta.id)))

    for (let i = 0; i < BUILT_IN_PROMPT_TEMPLATES.length; i++) {
      const source = BUILT_IN_PROMPT_TEMPLATES[i]
      expect(getCachedTemplateDetails(source.id)).toEqual({ prompt: source.prompt, tips: source.tips })
    }
  })

  it('searches with title priority, full-width normalization and prompt body matching', async () => {
    const metas = await loadPromptCatalogMeta()
    await Promise.all(metas.map((meta) => loadTemplateDetails(meta.id)))

    const fullWidth = searchCatalogTemplates(metas, 'ＲＡＷ').map((m) => m.id)
    const ascii = searchCatalogTemplates(metas, 'raw').map((m) => m.id)
    expect(fullWidth).toEqual(ascii)
    expect(fullWidth.length).toBeGreaterThan(0)

    const exactTarget = metas.find((m) => m.title === '2026 波士顿春季城市海报') ?? metas[5]
    const exactResults = searchCatalogTemplates(metas, exactTarget.title)
    expect(exactResults[0]?.id).toBe(exactTarget.id)
  })

  it('provides exhaustive English taxonomy labels and matches English taxonomy queries', async () => {
    expect(Object.keys(PROMPT_TEMPLATE_CATEGORY_LABELS_EN).sort()).toEqual([...PROMPT_TEMPLATE_CATEGORIES].sort())
    expect(Object.keys(PROMPT_TEMPLATE_SUBCATEGORY_LABELS_EN).sort()).toEqual([...PROMPT_TEMPLATE_SUBCATEGORIES].sort())
    for (const label of [...Object.values(PROMPT_TEMPLATE_CATEGORY_LABELS_EN), ...Object.values(PROMPT_TEMPLATE_SUBCATEGORY_LABELS_EN)]) {
      expect(label).not.toMatch(/[一-鿿]/)
    }

    const metas = await loadPromptCatalogMeta()
    expect(searchCatalogTemplates(metas, 'poster').length).toBeGreaterThan(0)
    expect(searchCatalogTemplates(metas, 'portrait').length).toBeGreaterThan(0)
  })

  it('recovers after transient meta or pack failures and loads packs strictly on demand', async () => {
    const sampleMetas: PromptTemplateMeta[] = [
      {
        id: 't-1',
        title: '模板一',
        category: '海报与排版',
        subcategory: '活动海报',
        description: '描述一',
        tags: ['海报'],
        recommendedSize: '1024x1024',
        source: 'test',
      },
      {
        id: 't-2',
        title: '模板二',
        category: '海报与排版',
        subcategory: '活动海报',
        description: '描述二',
        tags: ['品牌'],
        recommendedSize: '1024x1024',
        source: 'test',
      },
    ]
    let metaAttempts = 0
    let pack0Attempts = 0
    const pack0 = vi.fn(async () => {
      pack0Attempts += 1
      if (pack0Attempts === 1) throw new Error('offline')
      return [['正文一', ['技巧一']]] as Array<[string, string[]]>
    })
    const pack1 = vi.fn(async () => [['正文二关键词', []]] as Array<[string, string[]]>)

    const catalog = createPromptCatalog({
      loadMeta: async () => {
        metaAttempts += 1
        if (metaAttempts === 1) throw new Error('meta offline')
        return sampleMetas
      },
      packLoaders: [pack0, pack1],
      packSize: 1,
      workerDelayMs: 0,
    })

    await expect(catalog.loadPromptCatalogMeta()).rejects.toThrow('meta offline')
    const loadedMetas = await catalog.loadPromptCatalogMeta()
    expect(loadedMetas).toHaveLength(2)
    expect(pack0).not.toHaveBeenCalled()
    expect(pack1).not.toHaveBeenCalled()

    await expect(catalog.loadTemplateDetails('t-1')).rejects.toThrow('offline')
    const details1 = await catalog.loadTemplateDetails('t-1')
    expect(details1).toEqual({ prompt: '正文一', tips: ['技巧一'] })
    expect(pack1).not.toHaveBeenCalled()
    expect(catalog.getPackProgress()).toEqual({ loaded: 1, total: 2 })

    const controller = new AbortController()
    controller.abort()
    const aborted = await catalog.loadPromptPacksForSearch({ signal: controller.signal })
    expect(aborted.done).toBe(false)
    expect(pack1).not.toHaveBeenCalled()

    const completed = await catalog.loadPromptPacksForSearch()
    expect(completed).toEqual({ loaded: 2, total: 2, failed: 0, done: true })
    expect(catalog.searchCatalogTemplates(loadedMetas, '正文二关键词').map((m) => m.id)).toEqual(['t-2'])
  })
})
