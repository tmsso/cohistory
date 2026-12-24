// Wikidata "instance of" (P31) classes that count as historical events, mapped to
// categories. Doubles as the import filter: asking for "anything in France with a
// date" times out, while starting from these classes answers in seconds.
// IDs were looked up on wikidata.org, not guessed; each line names its classes.

import type { Category } from '../categories'

const TABLE: Partial<Record<Category, string>> = {
  // war, battle, siege, civil war, military operation, military campaign, naval battle,
  // invasion, conflict, armed conflict, bombardment, war of succession, world war, proxy war
  war: 'Q198 Q178561 Q188055 Q8465 Q645883 Q831663 Q1261499 Q467011 Q180684 Q350604 Q678146 Q1348385 Q103495 Q864113',
  // revolution, rebellion, coup d'état, revolt, riot, peasant revolt, mutiny, protest
  revolution: 'Q10931 Q124734 Q45382 Q6107280 Q124757 Q13427116 Q511866 Q273120',
  // election, general election, presidential election, legislative election, referendum,
  // assassination, coronation, abdication, historical period, historical country,
  // political crisis, political scandal
  politics: 'Q40231 Q1076105 Q858439 Q2618461 Q43109 Q3882219 Q209715 Q207549 Q11514315 Q3024240 Q3002772 Q934744',
  // treaty, peace treaty, bilateral treaty, armistice, peace conference, congress, alliance
  treaty: 'Q131569 Q625298 Q9557810 Q107706 Q7157512 Q2495862 Q878249',
  // earthquake, famine, epidemic, pandemic, flood, volcanic eruption, conflagration,
  // city fire, disaster, natural disaster, massacre, shipwrecking, tropical cyclone
  disaster: 'Q7944 Q168247 Q44512 Q12184 Q8068 Q7692360 Q168983 Q838718 Q3839081 Q8065 Q3199915 Q906512 Q8092',
  // world's fair
  science: 'Q172754',
  // art movement, cultural movement, literary movement, art exhibition, music festival, premiere
  art: 'Q968159 Q2198855 Q3326717 Q667276 Q868557 Q204854',
  // ecumenical council, synod, conclave
  religion: 'Q51645 Q111161 Q186431',
  // expedition, colonization
  exploration: 'Q2401485 Q815962',
  // economic crisis, financial crisis, stock market crash, strike, gold rush
  economy: 'Q290178 Q114380 Q1020018 Q49776 Q273182',
  // historical event, occurrence
  general: 'Q13418847 Q1190554',
}

export const P31_CATEGORY: ReadonlyMap<string, Category> = new Map(
  Object.entries(TABLE).flatMap(([category, ids]) =>
    ids.split(' ').map((id) => [id, category as Category] as const),
  ),
)

export const EVENT_CLASSES = [...P31_CATEGORY.keys()]
