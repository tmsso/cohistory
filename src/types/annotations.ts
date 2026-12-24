/** The user's own mark on an event. Separate from the event's category glyph. */
export interface Annotation {
  eventId: string
  emoji?: string
  note?: string
  /** ISO timestamp */
  createdAt: string
}

export type Annotations = Record<string, Annotation>

/**
 * A short fixed set rather than the system keyboard: quicker to pick from, and
 * every one is old enough to exist in all current emoji fonts.
 */
export const EMOJI = [
  '⭐', '❤️', '😮', '😢', '😡', '😂', '🤔',
  '💡', '❓', '❗', '📌', '📖', '✅', '👀',
] as const

export const MAX_NOTE = 280
