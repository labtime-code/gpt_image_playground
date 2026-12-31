import type en from './locales/en/translation.json'
import type enExtensions from './locales/en/extensions.json'

declare module 'i18next' {
  interface CustomTypeOptions {
    defaultNS: 'translation'
    returnNull: false
    resources: {
      translation: typeof en & typeof enExtensions
    }
  }
}
