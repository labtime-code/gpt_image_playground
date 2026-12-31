import { describe, expect, it } from 'vitest'
import zhCNExtensions from './zh-CN/extensions.json'
import enExtensions from './en/extensions.json'

type LocaleTree = Record<string, unknown>

const PLURAL_SUFFIX_RE = /_(zero|one|two|few|many|other)$/
const INTERPOLATION_RE = /\{\{\s*([^},\s]+)\s*(?:,[^}]*)?\}\}/g
const CJK_RE = /[\u4e00-\u9fff\u3000-\u303f\uff00-\uffef]/
const DISALLOWED_VOID_TAG_RE = /<\/?(area|base|col|embed|hr|img|input|link|meta|param|source|track|wbr)\b[^>]*>/gi

function flattenLocale(tree: LocaleTree, prefix = ''): Map<string, string> {
  const entries = new Map<string, string>()
  for (const [key, value] of Object.entries(tree)) {
    const fullKey = prefix ? `${prefix}.${key}` : key
    if (typeof value === 'string') {
      entries.set(fullKey, value)
    } else if (value && typeof value === 'object' && !Array.isArray(value)) {
      for (const [childKey, childValue] of flattenLocale(value as LocaleTree, fullKey)) {
        entries.set(childKey, childValue)
      }
    }
  }
  return entries
}

function toBaseKey(key: string) {
  return key.replace(PLURAL_SUFFIX_RE, '')
}

function extractVariables(text: string): Set<string> {
  const vars = new Set<string>()
  for (const match of text.matchAll(INTERPOLATION_RE)) vars.add(match[1])
  return vars
}

describe('extension locale consistency', () => {
  const zhEntries = flattenLocale(zhCNExtensions)
  const enEntries = flattenLocale(enExtensions)

  it('keeps zh-CN and en extension keys aligned including plural suffixes', () => {
    const zhBaseKeys = new Set(Array.from(zhEntries.keys(), toBaseKey))
    const enBaseKeys = new Set(Array.from(enEntries.keys(), toBaseKey))

    expect(Array.from(zhBaseKeys).filter((key) => !enBaseKeys.has(key))).toEqual([])
    expect(Array.from(enBaseKeys).filter((key) => !zhBaseKeys.has(key))).toEqual([])

    const enPluralBases = new Set(
      Array.from(enEntries.keys())
        .filter((key) => PLURAL_SUFFIX_RE.test(key))
        .map(toBaseKey),
    )
    const incompletePlurals = Array.from(enPluralBases).filter(
      (base) => !enEntries.has(`${base}_one`) || !enEntries.has(`${base}_other`),
    )
    expect(incompletePlurals).toEqual([])
  })

  it('matches interpolation variables between zh-CN and en extension entries', () => {
    const mismatches: string[] = []
    for (const [enKey, enValue] of enEntries) {
      const isPlural = PLURAL_SUFFIX_RE.test(enKey)
      const baseKey = toBaseKey(enKey)
      const zhValue = zhEntries.get(enKey) ?? zhEntries.get(baseKey)
      if (zhValue === undefined) continue

      const zhVars = extractVariables(zhValue)
      const enVars = extractVariables(enValue)
      if (isPlural) {
        zhVars.delete('count')
        enVars.delete('count')
      }
      if (Array.from(zhVars).sort().join(',') !== Array.from(enVars).sort().join(',')) {
        mismatches.push(`${enKey}`)
      }
    }
    expect(mismatches).toEqual([])
  })

  it('does not contain unexpected CJK characters in en extension locale', () => {
    const unexpected = Array.from(enEntries.entries())
      .filter(([, value]) => CJK_RE.test(value))
      .map(([key, value]) => `${key}: ${value}`)
    expect(unexpected).toEqual([])
  })

  it('does not use disallowed HTML void tags in extension locales', () => {
    const violations: string[] = []
    for (const [locale, entries] of [['zh-CN', zhEntries], ['en', enEntries]] as const) {
      for (const [key, value] of entries) {
        const matches = Array.from(value.matchAll(DISALLOWED_VOID_TAG_RE), (match) => match[0])
        if (matches.length) violations.push(`${locale}:${key} -> ${matches.join(', ')}`)
      }
    }
    expect(violations).toEqual([])
  })
})
