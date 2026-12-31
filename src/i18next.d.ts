import type en from './locales/en/translation.json'
import type enExtensions from './locales/en/extensions.json'

type MergedTranslation = {
  [K in keyof typeof en | keyof typeof enExtensions]: K extends keyof typeof en
    ? (typeof en)[K]
    : K extends keyof typeof enExtensions
      ? (typeof enExtensions)[K]
      : never
}

declare module 'i18next' {
  interface CustomTypeOptions {
    defaultNS: 'translation'
    returnNull: false
    resources: {
      translation: MergedTranslation
    }
  }
}
