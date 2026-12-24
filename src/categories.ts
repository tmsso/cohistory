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
  | 'art'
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
  'art',
  'religion',
  'exploration',
  'economy',
  'general',
]

export const categoryLabel = (c: Category): string => t(`cat_${c}`)

export function categoryColor(c: Category): string {
  return categoryColors[c] ?? categoryColors.general
}

// Title-keyword inference, the working fallback. Order = priority. A trailing *
// marks a stem: "annex*" also matches "annexed" and "annexation".
const RULES: [RegExp, Category][] = (
  [
    ['war|wars|battle|siege|invasion|campaign|conflict|annex*|conque*|blockade', 'war'],
    ['revolution*|uprising|revolt|insurrection|coup|rebellion|mutiny|barricade*', 'revolution'],
    ['treaty|peace|congress|accord|alliance|armistice|convention|partition', 'treaty'],
    ['elect|elected|election*|president|parliament|assembly|republic|constitution*|abdicat*|accede*|accession|governor|chancellor|minister|reform act|suffrage|crown*|throne|regent|monarch*', 'politics'],
    ['plague|famine|earthquake|fire|flood*|epidemic|cholera|eruption|drought|disaster|hurricane', 'disaster'],
    ['opera|symphony|novel|poem|poet|painting|painter|sculpt*|composer|ballet|art|architect*|literature', 'art'],
    ['discover*|university|theory|invent*|telescope|academy|exhibition', 'science'],
    ['church|pope|papal|religio*|cathedral|synod|reformation|crusade*|bishop', 'religion'],
    ['expedition|voyage|explor*|landing|colony|coloni*|settle*|frontier', 'exploration'],
    ['trade|bank|market|tariff|gold rush|economic|company|railway|canal|currency', 'economy'],
  ] as const
).map(([words, category]) => [new RegExp(`\\b(${words.replaceAll('*', '\\w*')})\\b`, 'i'), category])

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
