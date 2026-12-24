// Only one tab at a time may own the saved timeline; with two, the last one to
// save would silently erase the other's edits. The newest tab wins.

const LOCK = 'cohistory:owner'
/** A tab the system has frozen cannot answer, so waiting for it must end. */
const HANDOVER_MS = 1500

/**
 * Become the owning tab. Any earlier owner is first asked to step aside, which it
 * does after writing its last edits; read the saved timeline only after this resolves.
 *
 * `stepAside` runs in this tab when a newer one asks for the timeline. The Web Locks
 * API (a lock shared by all tabs of a site) lets go by itself if a tab crashes.
 */
export async function claimTimeline(stepAside: () => Promise<void>, lost: () => void): Promise<void> {
  if (!navigator.locks || !window.BroadcastChannel) return // old browser: as before
  let release: (() => void) | undefined

  const hold = (options: LockOptions) =>
    new Promise<void>((granted, refused) => {
      let held = false
      navigator.locks
        .request(LOCK, options, () => {
          held = true
          granted()
          return new Promise<void>((resolve) => (release = resolve))
        })
        // After being granted, a rejection means another tab took the lock by force.
        .catch((e: unknown) => (held ? lost() : refused(e as Error)))
    })

  const channel = new BroadcastChannel(LOCK)
  channel.onmessage = () => {
    if (!release) return
    const letGo = release
    release = undefined
    void stepAside().finally(letGo)
  }
  channel.postMessage('handover')
  try {
    await hold({ signal: AbortSignal.timeout(HANDOVER_MS) })
  } catch {
    await hold({ steal: true })
  }
}
