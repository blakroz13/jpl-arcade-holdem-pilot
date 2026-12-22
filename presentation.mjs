import { publishedMonologues, publishedPortraits, publishedTemplates } from './published-content.mjs'
import { mountLore } from './lore-panel.mjs'

export const presentation = {
  portraits: publishedPortraits, monologues: publishedMonologues, templates: publishedTemplates,
  preview: false, mountLore
}
