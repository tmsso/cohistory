import { describe, expect, it } from 'vitest'
import { CATEGORIES, categoryColor, categoryLabel, inferCategory } from './categories'
import { demo1848 } from './data/demo1848'
import { dataExtent } from './lib/scale'
import { P31_CATEGORY } from './adapters/p31'

describe('categories', () => {
  it('recognises word stems, and only whole words otherwise', () => {
    const cases = {
      'Annexation of the Punjab': 'war', 'Louis-Philippe abdicates': 'politics', 'Franz Joseph I accedes': 'politics',
      'Louis-Napoléon elected President': 'politics', 'Discovery of oxygen': 'science', 'Colonisation of Algeria': 'exploration',
      'Warsaw': 'general', 'Partisans': 'general', 'Artillery': 'general', 'A new opera': 'art', 'Battle of Sedan': 'war',
      'First War of Independence': 'war', 'Vienna Uprising': 'revolution',
    }
    for (const [title, category] of Object.entries(cases)) expect(inferCategory(title), title).toBe(category)
  })
  it('gives every category its own colour and label', () => {
    expect(new Set(CATEGORIES.map(categoryColor)).size).toBe(CATEGORIES.length)
    expect(new Set(CATEGORIES.map(categoryLabel)).size).toBe(CATEGORIES.length)
  })
  it('lists each Wikidata class once', () => {
    expect(P31_CATEGORY.get('Q968159')).toBe('art')
  })
})

describe('demo', () => {
  it('mixes politics and culture on one lane', () => {
    const cats = demo1848.events.filter((e) => e.laneId === 'lane_britain').map((e) => e.category)
    expect(cats).toContain('art')
    expect(cats).toContain('politics')
  })
  it('is not stretched by lifetimes', () => {
    const extent = dataExtent(demo1848)!
    expect(extent.min).toBeGreaterThanOrEqual(1845)
    const poet = demo1848.events.filter((e) => e.id === 'ev_hu_petofi')
    expect(Math.floor(dataExtent({ ...demo1848, events: poet })!.min)).toBe(1823)
  })
})
