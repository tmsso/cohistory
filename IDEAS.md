# cohistory — Idea Repository

Everything considered but **not scheduled** in [ROADMAP.md](ROADMAP.md) — because a
weaker version was requested and a stronger one chosen, because it conflicts with a
stated architectural constraint, because it needs a prerequisite that doesn't exist
yet, or because it was actively rejected. Rejected ideas say so, with the criticism
recorded rather than the idea silently dropped.

## Deferred — revisit when the unblock condition is met

- **Full Wikipedia article ingestion (beyond Wikidata labels).** Richer per-event
  descriptions and images than Wikidata's terse labels — genuinely better
  selection-card content. Not scheduled: Wikipedia prose is CC-BY-SA (visible
  attribution + share-alike on reuse), unlike the CC0 Wikidata path the roadmap
  commits to. Unblock: after Batch 10, gated on building an attribution UI and a
  deliberate call on how excerpts are displayed and cached.

- **Automatic "smart" lane split** by category or date range (auto-split "Habsburg
  Empire" into Politics/Military/Culture). Less tedious than Batch 6's manual
  multi-select, but it needs category data to already be trustworthy (P31 mapping
  quality from Batch 10) plus a subjective heuristic for "what's a good split." Ship
  manual first; revisit once post-Wikidata category quality can be trusted.

- **Multi-document library / switcher** — save and switch between named timelines
  ("My Japan deep-dive" vs. "Family history"). Interesting once lane composition +
  import genuinely produce divergent timelines. Deliberately kept out of Batch 2
  (one active autosaved doc) to avoid over-building storage/UI before there's evidence
  anyone wants more than one evolving timeline. Revisit after Batch 11 ships.

- **Full-text search across events** ("find everything mentioning 'railway'"). Cheap
  to build, and genuinely valuable once Wikidata import makes datasets too large to
  scan visually. Not its own batch because it's small enough to fold into Batch 5's
  navigation UI or Batch 11's search sheet — flagged here so it isn't dropped.

- **Event reliability / disputed-date indicators.** Honest and interesting, but
  reliably sourcing "is this contested" is harder than Wikidata structurally supports
  today (inconsistent use of ranks/qualifiers for disputed claims). Parked until the
  adapter is mature and there's a concrete plan for surfacing actual data-level
  disagreement rather than guessing at it.

- **Cross-lane causal/relationship connectors.** DESIGN.md §8 open question; staged in
  the roadmap horizon behind the time cursor. Narratively valuable, but connector-line
  LOD and crossing clutter on a 390px canvas are a large rendering problem; the
  time-cursor summary panel can express "caused by" as list entries first.

- **A richer bundled default dataset** (a few hundred curated events instead of ~22).
  The full version of this idea — baking "top 5,000 world events" into the bundle to
  remove WDQS reliance — is rejected below, but a modest curated expansion of the demo
  is reasonable and can fold into any batch that needs denser test data (3, 7, 14).

- **Hungarian history starter pack.** A curated Hungarian-focused dataset (the 1848
  demo already gestures at it) as a selectable starting timeline alongside the world
  demo. Content work, not engineering; natural companion to Batch 12, and a
  differentiator no global competitor will bother with. Needs an editorial pass by
  someone who knows the material — i.e., the owner.

- **Shareable views: PNG snapshot export and view-state permalinks.** Canvas makes PNG
  export nearly free (`canvas.toBlob`), and encoding `{ppy, panX, cursor year}` in the
  URL hash makes "look at 1848 across Europe" linkable with zero backend — the doc
  itself doesn't fit in a URL, but views of the bundled/imported datasets do. Cheap,
  on-architecture, good top-of-funnel. Not scheduled only because it earns its keep
  after the explorer is worth showing off — candidate to fold into Batch 8 or 14.

- **"On this day / anniversary" surfacing.** On open, a quiet "175 years ago this
  week: …" chip pointing into the timeline. Cheap once datasets are dense; playful
  without being lecturing. Needs Batch 10/11 dataset density to hit often enough to
  feel magical rather than repetitive.

- **Voice narration / audio-tour mode**, museum-installation-style, reading the
  time-cursor summary aloud while scrubbing. Not blocked by the no-backend rule (Web
  Speech API is on-device), but the payoff for solo phone use vs. a kiosk crowd is
  unclear. Worth a small spike against Batch 7's summary panel if appetite appears.

- **Zoom-triggered "story mode"** — auto-playing guided pan through a curated
  sequence, Ken Burns / Timeline-JS style. Could reuse the existing `animateView`
  tween cheaply, but authoring good sequences per dataset is a content burden that
  turns cohistory into a presentation tool (Timeline JS's actual product) — a
  different shape than the "explore anything" wedge. Tiny experiment later, not a batch.

- **Depth-of-zoom easter eggs / playful copy**, in the spirit of xkcd's timeline
  comics. Fun, cheap, low-risk — but it's copywriting, not engineering, and lands
  better once the app's voice is settled post-onboarding. Ad hoc pass, not a batch.

## Rejected — criticism recorded

- **Runtime machine translation of event content.** Would auto-translate any imported
  or authored event into Hungarian on demand. Rejected: it reintroduces a runtime
  backend dependency (API keys, cost, rate limits) into an architecture explicitly
  built without one, and MT is weakest exactly on historical proper nouns and titles —
  the content where accuracy matters most. Wikidata's free multilingual labels
  (Batch 12) cover the high-importance events that actually survive zoom-out.

- **Shared/global leaderboard for Play mode.** Requires accounts and a backend,
  directly conflicting with DESIGN.md's non-goals. Unblock only via a deliberate
  product decision to add a thin backend — a real scope change that must not happen as
  a side effect of a gamification batch. Local streaks/badges deliver most of the
  motivational value.

- **Social/visible-to-others emoji reactions** on the annotation layer. Same
  account/backend conflict as the leaderboard, and it silently changes Batch 9's
  privacy model (personal, private) into something else entirely.

- **Bundling a large pre-fetched Wikidata dataset** ("top 5,000 world events" in the
  deployed bundle) to eliminate WDQS reliability risk. Rejected: bloats the
  single-lightweight-bundle goal, creates a staleness/curation burden, and mostly
  duplicates what persistence (Batch 2) + on-demand caching (Batch 10) already solve
  incrementally. The salvageable kernel is the modest curated-demo expansion, deferred
  above.

- **Map view / geospatial layer.** Already a DESIGN.md non-goal ("Running Reality owns
  that metaphor") — recorded so it isn't silently forgotten. The criticism stands: a
  map competes with, rather than complements, lanes-as-regions, and drags in
  projection + geocoding for every event. Rejected unless a future pivot deliberately
  wants a hybrid.

- **Collaborative/shared timelines (multi-user).** Real value (classrooms), but it's a
  different product — accounts, sync, conflict resolution, a backend. Not rejected on
  merit; rejected as an incremental batch. Would need a dedicated architecture
  decision.

- **AI-generated "what if" / counterfactual annotations.** Rejected outright:
  speculative content dressed as history, in an app whose entire value proposition is
  trustworthy structured data. Even carefully labeled, it erodes the trust the rest of
  the product is building. Don't build it.

- **Deep-time / Big History scale** (ChronoZoom-style geological/cosmological ranges).
  Interesting differentiation, but the time math (`BASE_YEAR`, linear `ppy`, clamped
  zoom in `lib/scale.ts`) assumes human-history-scale linear time; billions of years
  need a logarithmic axis — a v2 architecture fork, not an incremental change.

- **Continuous-data overlays** (OurWorldInData-style population/GDP curves beside the
  lanes). Interesting cross-pollination, but continuous series are a different
  visualization type than discrete dated events — different data model, axis
  semantics, and rendering. A considered-but-different-product idea.
