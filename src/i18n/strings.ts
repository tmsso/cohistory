// UI strings. Hungarian arrives with Batch 12; until then every new string goes
// through here so adding a locale is a dictionary, not a hunt through components.

export const en = {
  loading: 'Loading your timeline…',
  menu: 'Menu',
  close: 'Close',
  dismiss: 'Dismiss',
  exportJson: 'Export timeline',
  exportHint: 'Save lanes, events and view as a JSON file',
  importJson: 'Import timeline',
  importHint: 'Replace the current timeline from a JSON file',
  imported: 'Imported “{title}”',
  importNotJson: 'Import failed: that file is not valid JSON.',
  importNewer: 'Import failed: the file was made by a newer version of cohistory.',
  importInvalid: 'Import failed: {detail}. Your timeline is unchanged.',
  storedInvalid: 'Your saved timeline could not be read. A copy was kept; showing the demo instead.',
  saveFailed: 'This browser is not letting cohistory save. Export your timeline to keep it.',
} as const

export type StringKey = keyof typeof en
export type Params = Record<string, string | number>
