# cohistory — Development Roadmap

> Companion to [DESIGN.md](DESIGN.md) (which remains the source of truth for the data
> model and architecture). This file supersedes DESIGN.md §7's phase list as the
> sequencing plan. Rejected/unscheduled ideas live in [IDEAS.md](IDEAS.md).
>
> Every batch ships through the standing validation loop: `tsc` + `vite build` + lint
> green → unit tests (Vitest) and browser tests (`npm run test:e2e`) → screenshots read and judged
> at 390px (primary) and 1280px → commit, push, owner review.

## Where we are

cohistory is a phone-first, offline-capable static SPA (Vite + React 19 + TS + Zustand +
Tailwind v4, Canvas render layer + DOM overlay, no backend). Shipped so far:

- **Phase 1 (static skeleton)** — axis, fixed lanes, hard-coded events.
- **Phase 2 (horizontal zoom + LOD)** — pixels-per-year scale, importance threshold
  with soft fade (`lib/scale.ts`), label collapse/overlap avoidance (`render/draw.ts`).
- **Phase 3 (lane editing)**, minus undo — add/rename/remove/drag-reorder lanes,
  category system (color + canvas glyphs + keyword inference + Wikidata P31 stub),
  dark design-token theme, the 1848 demo dataset.

- **Batches 1–14** — see the status note under each batch. Batches 2 and 4–14 were built in
  one long run on 2026-12-24, as a stack of pull requests with CI.
- **Batch 15** — own events, data safety and hosting setup (2026-12-25).

Known gaps:

- **Not verified on real devices:** PWA installation, iOS Safari, and the 60 fps target for
  the time cursor were only checked in a headless desktop browser. The cases to try are in
  [docs/manual-tests/phone-pass.md](docs/manual-tests/phone-pass.md).
- **Not hosted yet.** The configuration is in the repository; the owner still has to connect it.
- **On an iPhone, Safari deletes the timeline after seven days without a visit**, unless the app is
  on the home screen. The installed app does not see the timeline made in Safari.
- **Replacing the whole timeline can be undone for only five seconds**, or until the next edit.
- **Categories are guessed from English titles only.** A Hungarian title becomes "General"
  unless a category is picked in the form.
- **Wikidata is best effort.** Imports take roughly 5–20 s and depend on a free public service.
- **`user-scalable=no` stays**, by decision; the in-app text-size setting is the alternative.

## Target state

**v1 target (end of Batches 1–13):** a phone-first timeline explorer where a user can
drill any lane into sub-lanes and back; have edits survive a reload and round-trip as
JSON; zoom, pan, jump-to-year and skim a density minimap without hunting for controls;
pull a real lane of events for any place/topic straight from Wikidata and merge it with
their own; drop a personal emoji/note on any event; ask "what was going on in 1823" and
get a real per-lane answer; and do all of this one-handed at 390px, installed to a home
screen, entirely offline after first load — in Hungarian or English.

**Beyond v1 (Batch 14 + horizon):** a playful game mode built on the same timeline,
Android packaging, and cross-lane connectors — sequenced after v1 because their quality
depends on v1's dataset scale and interaction surface.

Everything here respects the standing architecture decisions: Canvas+DOM split, Zustand,
no runtime backend, offline-first, Wikidata behind a clean adapter interface. Where a
requirement pushes against those constraints (Wikidata rate limits vs. no backend;
machine translation vs. no backend; leaderboards vs. no accounts) it is flagged inline
rather than quietly designed around.

---

## Batch 1 — Vertical drill-down *(absorbs DESIGN.md Phase 4)*

> **Status: shipped (July 2026)**, with two deliberate deviations: the expanded
> parent is represented by a slim vertical rail along the group's left edge
> (collapse tap target + rotated title + "add sub-lane" at its foot) rather than
> a header row, so children rows stay canvas-aligned without spending a full row
> on the parent; and lanes with children show the expand chevron *instead of*
> the remove ✕ — deleting a whole subtree in one tap is too destructive before
> Batch 4's undo, so a parent must be emptied (or its children removed) first.
> Verified by `e2e/drilldown.spec.ts`.

**Goal:** a lane can expand into child sub-lanes sharing the parent's time axis, and
collapse back, without losing view state.

**Work:**
- `store/timelineStore.ts`: `expandedLaneIds`, `expandLane(id)` / `collapseLane(id)`;
  extend `addLane` to accept an optional `parentId` so "add sub-lane" can target a parent.
- `render/geometry.ts`: `computeLaneRows` becomes expansion-aware — an expanded lane's
  row is replaced by its children's rows (by `order`); events authored against a child
  `laneId` render in the child row; collapsed, a subtree's events roll up and render
  pooled in the parent's single row.
- `components/LaneHeaders.tsx`: chevron affordance (only on lanes that have children),
  indent styling for child rows, an "add sub-lane" entry point while expanded.
- `data/demo1848.ts`: make "Habsburg Empire" a real 2-level example — e.g. "Vienna
  Court" (Metternich flees, Franz Joseph accedes) and "Hungary" (Hungarian Revolution) —
  a genuine worked example, not a synthetic stub.

**Acceptance:** expanding Habsburg replaces its row with the child rows in order;
collapsing restores the pooled row with no layout jump and no change to `ppy`/`panX`;
lanes without children never show the chevron; child lanes can be created from an
expanded parent.

**Size:** L. Keep row height fixed per lane in this batch (children add rows, not
variable-height rows) — variable height is Batch 3's problem; don't conflate them.

---

## Batch 2 — Persistence & import/export *(absorbs Phase 5)*

> **Status: shipped (December 2026)**, with one addition: a last-moment copy in `localStorage`, because browsers abort
> IndexedDB writes that start while a page unloads. A save that cannot be read is kept aside
> rather than overwritten.

**Goal:** the user's timeline (lanes, events, view state) survives a reload; JSON
export/import works.

**Work:**
- Use `idb-keyval` (~600B) rather than hand-rolling an IndexedDB wrapper.
- `lib/persistence.ts` (new): load/save a **versioned envelope**
  `{ schemaVersion, doc, view: { ppy, panX, expandedLaneIds } }`, not a bare
  `Timeline` — a schema version now avoids painful migrations later (drill-down,
  annotations, i18n titles all touch the shape).
- `store/timelineStore.ts`: load on boot (short loading state, target <150ms);
  debounced autosave (~500ms) on any doc/view mutation.
- Export via `Blob` + `<a download>`; import via file picker → parse → validate with a
  small manual schema guard (don't pull in zod for ~6 fields) → replace doc only on
  success, visible error toast on failure — never silently corrupt the working doc.
- **Out of scope:** multiple saved/named timelines. One active autosaved doc is enough
  until lane composition (Batches 6/11) gives people a reason to want more — see IDEAS.md.

**Acceptance:** reload preserves lanes/events/view exactly; export→import round-trips
the doc; malformed import is rejected with a visible message; first-ever load falls back
to `demo1848` stamped `schemaVersion: 1`.

**Size:** M/L (the care is in validation/migration, not the IDB calls).

---

## Batch 3 — Overlap-safe lane packing *(new; implements the unbuilt half of DESIGN.md §5)*

> **Status: shipped early (July 2026 design pass), with two deliberate deviations.**
> Packing runs in year space over *all* events (zoom-independent, so lane heights
> never jump while panning) rather than recomputing per visible window; and when a
> lane holds both kinds, points get a dedicated top sub-row above the span rows.
> Lane rows also now stretch to fill the viewport (sub-row unit clamped 48–84px),
> which absorbed the "dead space below the lanes" complaint. Headers track the same
> row geometry. Revisit visible-window recompute only if imported datasets make
> global depth wasteful.

**Goal:** overlapping spans within a lane stack onto sub-rows instead of drawing on top
of each other. Not in the owner's theme list explicitly, but load-bearing: **merge
(Batch 6) is close to unusable without it**, and the current demo already has an
uncaught overlap (France: Second Republic vs. June Days).

**Work:**
- `render/geometry.ts`: greedy interval packing per lane — assign each span the lowest
  sub-row that doesn't collide, for the currently visible window (exactly what
  DESIGN.md §5 prescribes). Point events keep the lane's primary row.
- Lane row height becomes `max(1, maxConcurrentDepth) × subRowHeight`, computed from
  the *visible* window (recompute on pan/zoom) so lanes don't reserve permanent height
  for overlaps that only exist in some other century.
- `LaneHeaders.tsx` / `TimelineView.tsx`: header row heights track the same per-lane
  dynamic heights so headers and canvas stay pixel-aligned.

**Acceptance:** two overlapping spans render on distinct sub-rows at any zoom where both
are visible; a lane with no overlaps keeps today's single-row height (no regression for
the common case); headers and canvas stay aligned.

**Size:** S/M.

---

## Batch 4 — Onboarding, undo, motion polish *(Phase 6 subset; UX uplift)*

> **Status: shipped (December 2026)**, as specified. Undo restores the whole previous document, and is withdrawn once another edit is made.

**Goal:** first use is legible without reading anything; nothing pops harshly;
destructive actions are recoverable.

**Work:**
- `components/Onboarding.tsx` (new): dismissible first-run overlay with three cues
  (pinch/scroll to zoom, drag to pan, long-press a lane title to reorder), gated on a
  `localStorage` flag, positioned near the controls it describes, dismissible in one
  tap or after ~6s. Retire the always-on 11px subtitle in `App.tsx` — don't run both.
- `components/UndoSnackbar.tsx` (new) + a `lastRemoved` buffer in the store: removing a
  lane shows "Removed '<title>' · Undo" for ~5s; undo restores the lane and its events
  at their original position. (The Phase 3 leftover.)
- Motion: extend the existing tween (`TimelineCanvas.tsx`'s `animateView`, currently
  double-tap-only) to `fitTo()` (currently an instant jump), lane add/remove (row
  fade/slide), and the selection card mount/unmount. Hand-rolled CSS transitions via a
  small presence hook — no Framer Motion; these need eased enter/exit, not spring physics.
- A real loading skeleton for Batch 2's boot gap.
- `SelectionCard.tsx`: a "Learn more ↗" link per event — Wikipedia search URL built
  from the event title (`en.wikipedia.org/w/index.php?search=…`), falling back to a
  Google search link. Pure URL construction, no fetch, no licensing questions; Batch 10
  upgrades it to the exact article + a one-sentence teaser.

**Acceptance:** onboarding shows once per browser unless reset; lane deletion is
undoable within 5s; `fitTo`, lane add/remove, and selection card animate; onboarding
text passes 4.5:1 contrast on the dark theme; every event's card links out to a
relevant resource in a new tab.

**Size:** M.

---

## Batch 5 — Navigation: minimap, jump-to-year *(Phase 6 subset)*

> **Status: shipped (December 2026)**, as specified. The year field has a CE/BCE switch, because phone number pads have no minus key.

**Goal:** get anywhere in the timeline without blind panning.

**Work:**
- `components/JumpToYear.tsx` (new): compact numeric input (negative years = BCE) wired
  to a `jumpToYear(year)` store action that centers the target year at the current
  `ppy`, animated via Batch 4's tween.
- `components/Minimap.tsx` (new): thin (~32px) strip showing an event-density histogram
  across the full authored range, with a draggable viewport rectangle; tap-to-jump,
  drag-to-pan.
- `render/geometry.ts`: density-histogram helper — bucket events by year, weight by
  **count**, not importance (count is more honest about "how much is here";
  importance-weighting would just reproduce the LOD signal).
- Placement of jump/fit/minimap must be one-hand-reachable at 390px — designed together
  with Batch 8's thumb-zone audit, not bolted onto the existing top header.

**Acceptance:** entering "1789" animates to center 1789 at the current zoom within
~300ms; the minimap visibly distinguishes dense vs. sparse regions and dragging it pans
live; all controls reachable one-handed at 390px.

**Size:** M.

---

## Batch 6 — Lane composition: duplicate / split / merge *(theme: dynamic lanes, part A)*

> **Status: shipped (December 2026)**, as specified. All lane actions moved into one sheet, opened by tapping the lane's name.

**Goal:** the user can reshape their own lane set without losing data.

**Work:**
- **Duplicate:** copy a lane + its events with fresh ids, inserted after the original —
  a cheap safety net before attempting a merge/split.
- **Split:** MVP is manual multi-select — pick a lane, checkbox-select events to move
  into a new lane. **Not** an automatic category/date split; that needs trustworthy
  category data first (see IDEAS.md, "smart split").
- **Merge**, with explicit semantics rather than an implicit guess:
  - The user picks which title/kind survives (default: the lower-`order` lane's).
  - All events from both lanes get `laneId` reassigned to the survivor. Merge does
    **not** reorder or deduplicate — display order is purely time-driven; the thing
    merge actually stresses is *vertical* packing, which is why **Batch 3 is a hard
    prerequisite**.
  - The losing lane is removed; its children (post drill-down) reparent to the survivor.

**Acceptance:** merging two lanes with overlapping spans renders both correctly packed
(this visually verifies Batch 3 solved the problem it was built for); split partitions
by explicit selection with no silent drops; duplicate produces identical events under
new ids.

**Size:** M.

---

## Batch 7 — Point-of-time analysis: the time cursor *(signature feature)*

> **Status: shipped (December 2026)**, as specified, except that the 60 fps target was not measured on a phone.

**Goal:** pick a year — say 1823 — and see what happened and what was *in progress*,
per lane, in a readable summary.

**Design decisions made explicit:**
- **Interaction:** a dedicated "Compare a year" mode toggle, not an overload of
  tap-to-select. In this mode, tapping/dragging the canvas places a vertical cursor;
  toggling again exits. Reusing single-tap for two meanings (select vs. place cursor)
  would be genuinely ambiguous; a mode is more legible and is exactly what Batch 4's
  onboarding cues should teach.
- **Precision:** snap to whole years for v1 (matches the precision of most data).
  Day-level precision at high zoom is a plausible stretch, not in scope.
- **Rendering:** a full-height vertical line in `render/draw.ts` with a draggable handle
  at the axis so the cursor can be **scrubbed live** — this doubles as the scrubbing UX
  from the UX-uplift theme: one build, two wins.
- **Summary panel:** a bottom sheet (visually consistent with `SelectionCard`), grouped
  by lane, splitting each lane into "happened in Y" (points dated Y, spans
  starting/ending in Y) vs. "in progress" (spans where `start < Y < end`), and
  explicitly listing lanes with nothing recorded rather than omitting them. Tapping an
  entry jumps to/selects that event.
- **Performance:** per-year lookup is a linear scan — fine at hundreds-to-low-thousands
  of events. Note, don't build: an interval index becomes worth it once Wikidata import
  pushes datasets into the tens of thousands.

**Acceptance:** toggling the mode and tapping places a cursor and opens the summary;
dragging the handle updates the summary live at 60fps on the current dataset;
"happened" vs. "in progress" are correctly bucketed per lane, including empty lanes;
works across expanded/collapsed drill-down state; exiting fully restores normal
interaction.

**Size:** L.

---

## Batch 8 — Touch ergonomics & PWA installability *(theme: phone-friendly)*

> **Status: shipped (December 2026)**, except for the checks that need a real device: Lighthouse, and installing
> on Android and iOS. `user-scalable=no` was kept and a text-size setting added, as recommended here.

**Goal:** comfortable one-handed at 390px; installable as a home-screen app that works
offline.

**Concrete findings to fix (audited, not hypothetical):**
- ~~Touch targets under 44px~~ — **done early (July 2026 design pass)**: header
  buttons are 44px; lane handle/remove stretch the full row height (width still
  bounded by the 124px header column — acceptable).
- Thumb reach: primary actions live in the top header / top-left column — a long reach
  one-handed. `SelectionCard` is already correctly bottom-anchored; extend that pattern
  by moving frequent actions to a bottom action bar rather than the top toolbar.
- Safe areas: no `env(safe-area-inset-*)` anywhere; `SelectionCard`'s `bottom-3` risks
  sitting under the iOS home-indicator bar. Add safe-area padding.
- Viewport: `App.tsx` already uses `min-h-dvh` correctly — no action, just don't regress.
- **Flag, don't silently fix:** `user-scalable=no` suppresses the browser's competing
  pinch gesture (defensible) but is a WCAG 1.4.4/1.4.10 miss. Recommendation: keep it,
  and add an in-app text-size setting as the accessibility escape hatch.
- PWA: `public/manifest.json` (name, 192/512 icons, `display: standalone`, dark theme
  colors), service worker via `vite-plugin-pwa` (Workbox precaching — hand-rolled SWs
  are a classic source of stale-cache bugs), apple-touch-icon + iOS meta.

**Acceptance:** Lighthouse installability passes; installs and launches standalone on
Android Chrome and iOS Safari; fully usable offline after first load (app shell from
SW, user doc from Batch 2's IndexedDB); all interactive elements ≥44×44px; no content
under safe areas.

**Size:** M. Substantially de-risks the Android-packaging horizon item — a passing PWA
is most of what a TWA wrapper needs.

---

## Batch 9 — Personal annotation layer *(theme: emoji-like annotation)*

> **Status: shipped (December 2026)**, as specified, with 14 emoji and notes of up to 280 characters.

**Goal:** users mark up events for themselves — distinct from, and layered on top of,
the fixed category-glyph taxonomy.

**Work:**
- `types/annotations.ts` (new): `Annotation { eventId, emoji?, note?, createdAt }`,
  sparse, persisted in Batch 2's envelope (`annotations` field) so it travels through
  export/import — annotations are part of "the user's view."
- Rendering: a small badge at a marker's **corner** in `render/draw.ts` — a distinct
  visual language from the category glyph (which sits at the marker's center) so the
  two are never confused.
- UI: attach from `SelectionCard` — a curated set of ~12–16 emoji plus an optional
  short free-text note, not the full OS emoji keyboard. Deliberate: consistent, fast,
  and sidesteps cross-platform color-emoji rendering differences on Canvas. Do a small
  rendering spike to confirm `fillText` handles the chosen set cleanly before building
  the picker UI.

**Acceptance:** attach/remove an emoji + note from the selection card in one tap each;
annotated markers are visually distinct from category glyphs; annotations round-trip
through export/import; annotation logic never touches `resolveCategory`/`tierOf`/
importance paths.

**Size:** S/M.

---

## Batch 10 — Wikidata adapter v1: read path *(absorbs Phase 7; theme: auto-sourcing)*

> **Status: shipped (December 2026)**, with these deviations. (1) The query starts from about 60 event types,
> because asking for anything linked to a country timed out every time; events of other types are
> not found. (2) `P131` is not used, for the same reason; `P276`, `P710` and `P361` are. (3) The
> importance formula combines fame with rank inside the import, because the one below made all
> famous events look alike. (4) Importance needed per zoom level now follows a curve that also
> suits ranges of centuries. `scripts/check-wikidata.mjs` runs the query against the live service.

**Goal:** a clean, cached, offline-tolerant adapter that turns a Wikidata place/topic +
date range into real events — the foundation Batch 11's UX sits on.

**Work:**
- `adapters/types.ts` (new): a `Source` interface
  (`fetchEvents(query) => Promise<TimelineEvent[]>`) so CSV/Sheets adapters can plug in
  later per DESIGN.md §6 — Wikidata is the first implementation, not the only one.
- `adapters/wikidata.ts` (new): SPARQL against `query.wikidata.org`, parameterized by
  QID + year range, pulling `P585`/`P580`+`P582` (point/span dates), `P17`/`P131`
  (location relevance), `wikibase:sitelinks` (importance seed), `P31` (category), and
  multilingual labels via `SERVICE wikibase:label`. Cap results (top ~150 by sitelinks)
  with "load more" pagination, never one unbounded query.
- Importance mapping: `importance = clamp(20 + 15·log2(sitelinks+1), 0, 100)`,
  documented in code — log-scale because sitelink counts are heavily skewed.
- `categories.ts`: flesh out `categoryFromP31` with a real table for the ~20–30 most
  common P31 values in historical data, falling back to keyword inference.
- Caching: reuse Batch 2's persistence layer keyed by `(QID, range)`, cache-first with
  an explicit refresh action — never block the UI on a live query.
- **Flag:** with no backend, every browser calls WDQS directly — no shared API key, and
  browsers can't reliably set the custom `User-Agent` WDQS asks bots to use. Workable
  (Histropedia does the same), but it makes WDQS a **best-effort enrichment source, not
  a load-bearing dependency** — the caching + graceful-degradation design exists
  specifically to absorb WDQS being slow, throttled, or down.
- **Licensing, resolved for v1:** Wikidata data only (labels, descriptions, dates —
  CC0); add a "Data: Wikidata contributors" credit on an About screen as good practice.
  **Do not** pull Wikipedia prose in this batch — CC-BY-SA attribution + share-alike is
  a separate, deliberate decision (see IDEAS.md).
- Upgrade Batch 4's "Learn more" link: events with a `sourceRef` link straight to their
  Wikipedia article (sitelink) and show the one-sentence Wikidata *description* (CC0)
  as a teaser on the selection card; title-search/Google stays as the fallback for
  hand-authored events. A richer teaser (Wikipedia extract) is CC-BY-SA — deliberately
  deferred, see IDEAS.md.
- Validate end-to-end with two smoke-test QIDs (e.g. France, Japan); user-facing search
  is Batch 11's job — this batch proves the pipeline.

**Acceptance:** adapter output type-checks as plain `TimelineEvent[]` (plus an optional
`sourceRef` provenance field); repeated calls for the same `(QID, range)` hit cache with
zero network; a timed-out/malformed query degrades to an empty result + visible error,
never a crash or spinner; category mapping covers the top P31 values in both smoke tests.

**Size:** L.

---

## Batch 11 — "Add a lane from a source" *(themes: auto-sourcing + dynamic lanes, part B)*

> **Status: shipped (December 2026)**, as specified, plus "Get more events" for lanes with over 150 results.
> Updating a lane never removes events that Wikidata has since dropped.

**Goal:** the actual user-facing request — "give me a lane for Japan 1600–1900."

**Work:**
- A search sheet: free-text entity search via Wikidata's `wbsearchentities` API (a
  separate, also CORS-enabled endpoint) with a disambiguation list + a year-range
  input, then the Batch 10 adapter with the resolved QID.
- Result: a new lane (kind inferred from entity type — `region` for a place, `theme`
  otherwise), populated with imported events, loading skeleton during fetch, undoable
  via Batch 4's snackbar, autosaved via Batch 2.
- Merge-on-reimport: if a lane already exists for the same QID with an overlapping
  range, offer merge-into-existing (reusing Batch 6's merge primitive) with QID-based
  dedup so refreshing never duplicates events.

**Acceptance:** searching "Japan" + 1600–1900 shows disambiguation and produces a
populated lane; re-running the same import updates rather than duplicates; imported
lanes remain fully usable offline, with a clear "no connection" message only on a
genuinely new fetch.

**Size:** M/L.

---

## Batch 12 — i18n infrastructure + Hungarian UI *(theme: Hungarian)*

> **Status: shipped (December 2026)**, before Batches 10 and 11, so that imports store both languages from the
> start. The detail inside an import error message is still English only.

**Goal:** the chrome is fully bilingual; event *content* translation is scoped
honestly, not promised.

**Work:**
- The string surface is small (~30–50 strings). A hand-rolled `i18n/strings.ts`
  dictionary (`en`/`hu`) + a `useT()` hook is the right size — **not** react-i18next;
  a full framework is disproportionate at this volume. Revisit only if plural/ICU
  needs actually appear.
- Locale switcher persisted in localStorage, defaulting from `navigator.language` with
  English fallback.
- `lib/time.ts`: locale-aware era conventions (Hungarian: "i. e." / "i. sz.", not
  "BCE/AD").
- **Event content translation — analyzed, not assumed:**
  - Wikidata labels *are* multilingual for free (`SERVICE wikibase:label "hu,en"`).
    Hungarian coverage is strong for high-sitelink entities and thin for minor ones —
    which conveniently aligns with LOD: the events that survive zoom-out are exactly
    the ones most likely to have Hungarian labels.
  - **Do now (cheap today, expensive to retrofit):** widen `Event.title` to
    `string | Partial<Record<Locale, string>>` with a `resolveTitle(event, locale)`
    helper mirroring `resolveCategory`.
  - **Don't do:** hand-translating demo content or building a translation-review
    workflow speculatively; and **reject** runtime machine translation outright — it
    would be the first runtime backend dependency in an architecture built to have
    none, and MT is weakest exactly on historical proper nouns (recorded in IDEAS.md).

**Acceptance:** all UI chrome switches en/hu at runtime and persists; era formatting
respects locale; the widened title type doesn't break string-only demo data; a
Hungarian-locale Wikidata import shows Hungarian labels where available with clean
English fallback, never a blank.

**Size:** M.

---

## Batch 13 — Cultural layer *(theme: cultural references)*

> **Status: shipped (December 2026)**, with one deviation: the optional `subject` field (`person` or `work`) was
> added at once, because a glyph cannot be chosen without it. Lifetimes are drawn hollow and do not
> stretch the fitted view. Individual people and works cannot be imported from Wikidata yet.

**Goal:** artists' lifespans, artworks/books, buildings become first-class content
inside the existing category + lane model — no new model required.

**Work:**
- Model fit, decided explicitly: a person's lifespan is a `SpanEvent` (birth→death); a
  building's construction/demolition and a book's publication fit span/point as-is.
  No new event kind.
- **Culture is a category, not a mandatory dedicated lane.** Let it live inside region
  lanes alongside wars/politics — "what was painted while this war was fought" is a
  *stronger* expression of the app's wedge than a culture silo — while users can still
  create a dedicated "Architecture"/"Literature" theme lane via the existing add-lane
  flow.
- Taxonomy: today's `science` is labeled "Science & culture" — already a conflation.
  Split it: keep `science` for science/invention; add an `art` category (visual art,
  architecture, music, literature) — one enum value, one color, one glyph, one keyword
  rule, matching the code's "extend freely" comment.
- Visual disambiguation: a person's 50-year lifespan must not read as "50 years of
  war." Start with glyph differentiation alone (portrait / building / book); only add a
  `subject: 'event' | 'person' | 'work'` field later if glyphs prove insufficient.
- Demo content: extend `demo1848.ts` with a thematically synchronous cultural
  cross-section — e.g. the Communist Manifesto (Feb 1848) beside the revolutions it
  commented on — proving the context value without waiting on Wikidata.
- Extend `categoryFromP31` (from Batch 10) to route common cultural P31 values.

**Acceptance:** the new category renders with a distinct color/glyph consistent with
the matched-chroma palette; at least one lane mixes political and cultural events on
one axis; lifespan spans are distinguishable from conflict spans at a glance.

**Size:** M.

---

## Batch 14 — Play mode: gamification MVP *(later phase; theme: gamification)*

> **Status: shipped (December 2026)**, in a first version with *Guess the year* and *Which came first?* Year labels
> stay visible while guessing; otherwise nobody could aim for the exact year. Records are kept in
> `localStorage`. *What else was happening?* and *Fill the gap* are still open.

**Goal:** a playful game layer that uses the timeline itself as the board — behind a
hard **Explore / Play mode switch** so game mechanics never bleed into serious browsing.

**Why it's sequenced last:** with ~22 demo events, a guessing game gets repetitive in
minutes. Game quality is bounded by dataset size and variety, so it genuinely needs
Batches 10/11 (Wikidata import) shipped first — this is a dependency, not procrastination.

**Games (MVP picks two; the rest staged):**
- *Guess the year*: an event is shown (category glyph visible, axis labels hidden); the
  user places a guess on the timeline itself by scrubbing (reusing Batch 7's cursor).
  Threshold scoring exactly as specified: within a century → a pat on the shoulder
  (encouraging copy, no points), within a decade → points, exact year → trophy + a
  small celebratory moment.
- *Parallel lives*: "which came first?" / "were these simultaneous?" between two events
  from *different lanes* — the game that exercises cohistory's actual differentiator
  (cross-lane simultaneity) rather than generic trivia.
- *What else was happening?*: given a year the user just learned, pick which of 3–4
  candidate events was in progress that year in another lane — the game version of the
  Batch 7 time cursor.
- *Fill the gap* (staged): a lane's span is hidden; snap the right candidate span back
  into place — teaches duration intuition using the span visual language itself.
- Tone: playful, never lecturing — celebratory copy over explanatory copy; a wrong
  answer shows the real answer on the timeline and moves on, no lectures.
- **Constraint flag:** local streaks/badges only (IndexedDB). No shared leaderboard —
  that needs accounts/backend, which conflicts with the stated non-goal. Don't let
  gamification quietly reintroduce a backend.

**Acceptance:** mode switch fully isolates game UI from explore state (exiting Play
restores the exact prior view); guess-the-year scores by the three thresholds; scoring
feedback is animated and readable at 390px; game state persists locally.

**Size:** L.

---

## Batch 15 — Your own events, on safe ground

> **Status: built (December 2026)**; hosting is configured but not connected yet.

**Goal:** people can put their own history on the timeline without fear of losing it.

- **Data safety:** one tab owns the timeline and the newest wins; a crash screen offers
  export; the browser is asked not to evict the data after the first edit.
- **Hosting:** Cloudflare Workers, files only, with security headers and link previews.
- **Events:** add, edit and delete from a form, with undo.
- **Starting empty**, and naming the timeline.
- **Search** by name or description.

Decisions:

- **Hosting on Cloudflare, not Vercel.** Saves and installed apps are tied to the web address,
  so the host should be one there is no reason to leave: static files are free without a
  traffic limit, and use is not restricted to non-commercial projects.
- **A hand edit beats Wikidata.** An edited event is left alone by updates, and a deleted one
  does not come back. There is no "back to the original" yet; importing the lane anew gives it.
- **No canvas gesture for adding.** Tap, double tap and drag are taken, and telling them apart
  has already caused bugs.
- **Importance in three steps** (major, normal, detail) instead of 0–100.
- **A typed title belongs to every language;** editing an imported one changes the language in use.

---

## Dependency / sequencing note

```
1 Drill-down ─┐
2 Persistence ┼─→ 3 Packing ─→ 6 Merge/split/duplicate ─┐
              │                                          │
              └─→ 4 Onboarding/undo ─→ 5 Navigation ─────┼─→ 7 Time cursor
                                                          │
9 Annotations (needs 2) ─────────────────────────────────┤
8 Touch/PWA (independent; can be pulled forward) ────────┤
                                                          │
10 Wikidata adapter (needs 2) ─→ 11 Add-from-source (needs 6, 10) ─→ 13 Cultural layer
12 i18n (independent; 10/11 benefit from it)              │
                                        14 Play mode (needs 7, 10/11) ←┘
```

Hard blockers worth restating:
- **Batch 3 (packing) before Batch 6 (merge):** merging without packing visibly breaks
  on the very case merge exists to enable.
- **Batch 2 (persistence) before Batch 9 (annotations)** and before Batch 10's caching
  means anything.
- **Batch 10 before Batch 11**, and ideally before Batch 13 (the P31 table powers
  cultural auto-categorization), though Batch 13's hand-authored half can ship anytime.
- **Batch 7 (time cursor)** needs only 1 and 3 (stable per-lane geometry) — it can move
  earlier if the owner wants the signature feature sooner; it sits after Batch 5 because
  cursor-drag and jump-to-year share interaction surface and are cheaper designed together.
- **Batch 8 (touch/PWA)** is independent and a strong candidate to pull forward given
  the standing "UX lacks intuitive traits" criticism.

---

## Horizon (direction agreed, not yet batched)

- **Android packaging (DESIGN.md Phase 8).** Recommend TWA over Capacitor unless a
  concrete native capability (haptics beyond the Web Vibration API, etc.) is actually
  needed — Batch 8's PWA work does most of a TWA's qualification already.
- **Cross-lane causal connectors (DESIGN.md §8 open question).** Real value ("Metternich
  flees → Vienna Uprising"), genuinely hard on a 390px canvas across zoom levels
  (connector LOD, crossing clutter). Prototype only after Batch 7 ships — the
  time-cursor summary panel can express "caused by" as list entries first, which is a
  far smaller investment than a line renderer.
- **More games** for Play mode (see Batch 14's staged list and IDEAS.md).
