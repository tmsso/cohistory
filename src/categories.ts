import { categoryColors } from './theme'
import { t, type Localized } from './i18n'
import { P31_CATEGORY } from './adapters/p31'

export type Category =
  | 'war'
  | 'revolution'
  | 'politics'
  | 'treaty'
  | 'disaster'
  | 'science'
  | 'religion'
  | 'exploration'
  | 'economy'
  | 'general'

export const CATEGORIES: Category[] = [
  'war',
  'revolution',
  'politics',
  'treaty',
  'disaster',
  'science',
  'religion',
  'exploration',
  'economy',
  'general',
]

export const categoryLabel = (c: Category): string => t(`cat_${c}`)

export function categoryColor(c: Category): string {
  return categoryColors[c] ?? categoryColors.general
}

// Title-keyword inference — the working fallback. Order = priority.
// Extend freely; one entry per category keeps it readable.
const RULES: [RegExp, Category][] = [
  [/\b(war|battle|siege|invasion|campaign|conflict|annex|conquest|blockade)\b/i, 'war'],
  [/\b(revolution|uprising|revolt|insurrection|coup|rebellion|mutiny|barricade)\b/i, 'revolution'],
  [/\b(treaty|peace|congress|accord|alliance|armistice|convention|partition)\b/i, 'treaty'],
  [/\b(elect|election|president|parliament|assembly|republic|constitution|abdicat|accede|accession|governor|chancellor|minister|reform act|suffrage|crown|throne|regent|monarch)\b/i, 'politics'],
  [/\b(plague|famine|earthquake|fire|flood|epidemic|cholera|eruption|drought|disaster|hurricane)\b/i, 'disaster'],
  [/\b(discover|university|theory|invent|telescope|opera|symphony|novel|academy|painting|exhibition)\b/i, 'science'],
  [/\b(church|pope|papal|religio|cathedral|synod|reformation|crusade|bishop)\b/i, 'religion'],
  [/\b(expedition|voyage|explor|landing|colony|colonis|settle|frontier)\b/i, 'exploration'],
  [/\b(trade|bank|market|tariff|gold rush|economic|company|railway|canal|currency)\b/i, 'economy'],
]

export function inferCategory(title: string): Category {
  for (const [re, cat] of RULES) if (re.test(title)) return cat
  return 'general'
}

/** Wikidata `instance of` (P31) class → category, or null if it is not in the table. */
export function categoryFromP31(p31?: string): Category | null {
  return (p31 && P31_CATEGORY.get(p31)) || null
}

const inferred = new Map<string, Category>()

/** Explicit category (hand-set, or from Wikidata at import) → title inference. */
export function resolveCategory(e: { category?: Category; title: Localized }): Category {
  if (e.category) return e.category
  // The keyword rules are English. Cached: this runs for every event on every frame.
  const title = typeof e.title === 'string' ? e.title : (e.title.en ?? '')
  let category = inferred.get(title)
  if (!category) inferred.set(title, (category = inferCategory(title)))
  return category
}
