# VISUALIZE-SR — Data Dictionary & Authoring Guide

This is the **contract** for the data layer. Read it fully before adding or editing
data — whether you are a human curator or an automated update routine.

The graph is built from four YAML files in `data/`. Each file is a **YAML list of
entities**. Entities reference each other **by `id`**; the build step
(`npm run build:data`) turns those references into graph edges and **fails the
build** if anything is malformed or a reference doesn't resolve.

```
data/applicationAreas.yaml   surgical specialties / clinical domains   (area-*)
data/platforms.yaml          robotic systems, instruments, digital,    (sys-* instr-* dig-* proc-*)
                              named procedures
data/companies.yaml          organizations                             (co-*)
data/trials.yaml              clinical studies                         (trial-*)
```

JSON Schemas in `schema/*.schema.json` are the machine-checked source of truth for
field names, types, and allowed values. This document explains them in prose.

---

## ID conventions

IDs are stable, lowercase, kebab-case, and **prefixed by type**. The prefix is
load-bearing — the build validates it.

| Entity | Prefix | Example |
|---|---|---|
| Application area | `area-` | `area-urology` |
| Robotic system | `sys-` | `sys-da-vinci-5` |
| Instrument / accessory | `instr-` | `instr-endowrist-vessel-sealer` |
| Digital / software | `dig-` | `dig-my-intuitive` |
| Procedure | `proc-` | `proc-robotic-radical-prostatectomy` |
| Company | `co-` | `co-intuitive-surgical` |
| Trial / study | `trial-` | `trial-safety-ras` |

**Never change an existing `id`** — references break. To rename a display name,
edit `name`, not `id`.

---

## The `curation` block (required on every entity)

```yaml
curation:
  status: curated        # "curated" (human-reviewed) | "draft" (auto-suggested)
  lastUpdated: 2026-06-22 # ISO date (YYYY-MM-DD)
  sources:               # optional but strongly encouraged: URLs or "PMID:#######"
    - "https://www.fda.gov/..."
  notes: "..."           # optional free text (e.g. what to verify)
```

- **An automated routine must only create entities with `status: draft`** and must
  not flip anything to `curated`. Promotion to `curated` is a human action.
- Drafts render with a dashed outline and can be hidden with the "Show drafts"
  filter, so unreviewed data is always visually distinct.
- Always set `lastUpdated` to the date of the edit and add `sources`.

---

## The `pulse` field (optional, on every entity type)

`pulse` is a **0–10 newsworthiness score** (10 = the most recent/heaviest coverage,
0 or absent = unscored / quiet). It is a top-level field — a sibling of `curation`,
not inside it — and is allowed on application areas, platforms, companies, and
trials.

```yaml
pulse: 8   # number, 0–10; out-of-range values are clamped at build time
```

What it drives: in the graph, **label font size scales with `pulse`**, so the
hottest topics stay legible when zoomed out and quieter ones reveal as you zoom in.
It does **not** affect validation, edges, or filtering.

How to score it (rough guide):

| Pulse | Meaning |
|---|---|
| 8–10 | Front-of-mind now: a recent clearance/approval, a pivotal readout, an acquisition, a launch, or active controversy |
| 5–7 | Established and clinically active, still frequently discussed |
| 2–4 | Background / mature standard of care |
| 0–1 (or omit) | Historical or low-attention |

`pulse` is meant to be **refreshed on a cadence** — it reflects attention *now*, so
the update routine should re-score existing entities as the news cycle moves, not
just set it once. Lower a score when a topic goes quiet; raise it on fresh news.
Keep scores **relative to each other** so the graph reads sensibly.

---

## The `timeline` block (optional, platforms and trials only)

`timeline` drives the Timeline view. It is allowed on **platforms** and
**trials**. Do **not** add it to companies; organizations are context nodes, not
dated events. Application areas also do not get timeline dates.

```yaml
timeline:
  date: "2024-04-01"       # ISO date used for placement
  precision: month         # "day" | "month" | "year"
  dateBasis: fda-clearance # see allowed values below
  event: "FDA 510(k) clearance for general surgery indications"
  source: "https://..."    # optional but preferred
  notes: "..."             # optional uncertainty / assumption note
```

Allowed `dateBasis` values:

| Value | Use |
|---|---|
| `fda-clearance` | FDA 510(k) clearance — the most common pathway for surgical robotic systems/instruments |
| `fda-approval` | FDA PMA approval or De Novo authorization (rarer for robotics than clearance) |
| `ce-mark` | European CE mark / CE certification (incl. UKCA where relevant) |
| `other-regulatory-approval` | A non-US, non-EU national regulatory authorization (e.g. Japan PMDA, China NMPA) — this is a global industry, and many platforms launch first outside the US/EU |
| `availability-announcement` | A news or company announcement of general availability when the clearance/approval date cannot be verified |
| `trial-start` | Clinical study start date, preferably from ClinicalTrials.gov |

**Most surgical robotic systems and instruments reach market via FDA 510(k)
clearance, not PMA approval** — use `fda-clearance` unless you have specifically
verified a PMA/De Novo pathway. Do not default to `fda-approval` out of habit.

Platform timeline rule: use the earliest verified FDA clearance/approval or CE mark
for the specific product/platform represented by the entity. If there are multiple
clearances (e.g. indication expansions across specialties), use the earliest
marketing authorization for the product or product lineage captured by the entity.
If the date is uncertain, use the date when general availability in the US or
Europe was announced in a credible news/company source, set `dateBasis:
availability-announcement`, and explain that assumption in `notes`.

Trial timeline rule: use the date when the study started. Prefer the
ClinicalTrials.gov `startDateStruct.date` and put the study URL in `source`. If
only a month or year is available, store the first day of that month/year in
`date`, set `precision` to `month` or `year`, and do not imply day-level accuracy.

The Timeline view hides entities without `timeline.date`, so missing or uncertain
dates should be omitted rather than guessed.

---

## Application areas (`data/applicationAreas.yaml`)

| Field | Req | Notes |
|---|---|---|
| `id` | ✓ | `area-…` |
| `type` | ✓ | literal `applicationArea` |
| `name` | ✓ | display name |
| `abbreviation` | | e.g. `TORS`, `TKA` |
| `category` | ✓ | grouping for filters; reuse an existing value (see below) |
| `anatomy` | | list of structures/targets, e.g. `["prostate", "pelvic lymph nodes"]` |
| `description` | | 1–2 sentences |
| `pulse` | | 0–10 news-attention score (see above) |
| `curation` | ✓ | see above |

**Recommended `category` vocabulary** (keep consistent — new values fragment the
filters): `Soft tissue / general surgery`, `Urologic & gynecologic surgery`,
`Cardiothoracic & structural heart`, `Neurosurgery & spine`,
`Orthopedic & musculoskeletal`, `Endoscopic, endoluminal & vascular access`,
`Head & neck (ENT)`.

---

## Platforms (`data/platforms.yaml`)

Robotic systems, instrument/accessory systems, digital/AI/software systems, and
named robotic-assisted procedures all live here, discriminated by `platformType`.

| Field | Req | Notes |
|---|---|---|
| `id` | ✓ | prefix MUST match `platformType` (`sys`→system, `instr`→instrument, `dig`→digital, `proc`→procedure) |
| `type` | ✓ | literal `platform` |
| `platformType` | ✓ | `system` \| `instrument` \| `digital` \| `procedure` |
| `subtype` | | class, e.g. `Multiport robotic system`, `Single-port robotic system`, `Robotic bronchoscopy platform`, `Stapling/instrument system`, `Surgical data & analytics platform` |
| `name` | ✓ | brand name, e.g. `da Vinci 5`, `Hugo RAS`, `Monarch Platform` |
| `company` | | a `co-…` id; omit for generic/unbranded procedures |
| `usedIn` | ✓ | non-empty list of `area-…` ids |
| `regulatoryStatus` | ✓ | `approved` \| `investigational` \| `discontinued` (coarse, for filtering) |
| `regulatoryDetail` | | free text specifics, e.g. `FDA 510(k) cleared 2024 for general surgery; not yet cleared for cardiothoracic` |
| `mechanism` | | how it works |
| `description` | | optional extra context |
| `links` | | list of `{label, url}` info links (see "Links" below) |
| `timeline` | | placement date for first FDA clearance/approval, CE mark, or verified availability announcement |
| `pulse` | | 0–10 news-attention score (see above) |
| `curation` | ✓ | see above |

Use `regulatoryStatus: approved` for any product that has reached market via **FDA
clearance or approval, or CE mark** (don't reserve it only for PMA approval — most
robotic systems are cleared, not approved, and that nuance belongs in
`regulatoryDetail`/`timeline.dateBasis`). Use `investigational` for
investigational-only / IDE-stage / first-in-human-only systems.

---

## Companies (`data/companies.yaml`)

| Field | Req | Notes |
|---|---|---|
| `id` | ✓ | `co-…` |
| `type` | ✓ | literal `company` |
| `name` | ✓ | |
| `ticker` | | e.g. `ISRG` |
| `hq` | | city, region, country |
| `website` | | must be a full `https://…` URL |
| `description` | | note acquisitions/ownership here |
| `pulse` | | 0–10 news-attention score (see above) |
| `curation` | ✓ | see above |

---

## Trials (`data/trials.yaml`)

| Field | Req | Notes |
|---|---|---|
| `id` | ✓ | `trial-…` |
| `type` | ✓ | literal `trial` |
| `name` | ✓ | acronym or short study name |
| `nctId` | | `NCT########` (exactly 3 letters + 8 digits). **Only add if verified** — a wrong NCT deep-links to the wrong study |
| `phase` | | free text, e.g. `Pivotal`, `IDE study`, `First-in-human`, `Registry` |
| `status` | | `recruiting` \| `active` \| `completed` \| `terminated` \| `unknown` |
| `applicationAreas` | ✓ | non-empty list of `area-…` ids |
| `platforms` | ✓ | non-empty list of platform ids |
| `enrollment` | | integer |
| `year` | | integer (key readout / publication year) |
| `primaryEndpoint` | | |
| `outcomeSummary` | | 1 sentence on the result |
| `resultStatus` | ✓ | `positive` \| `mixed` \| `negative` \| `ongoing` \| `terminated` |
| `references` | | list of URLs or `PMID:#######` (a ClinicalTrials.gov search link is a fine fallback) |
| `links` | | list of `{label, url}` outcome-summary links, NOT ClinicalTrials.gov (see "Links" below) |
| `timeline` | | study start date (`dateBasis: trial-start`) |
| `pulse` | | 0–10 news-attention score (see above) |
| `curation` | ✓ | see above |

Note: the platform↔trial and applicationArea↔trial links are recorded **only on
the trial** (`platforms`, `applicationAreas`). Do not add a reciprocal list on
platforms or application areas — the app derives the reverse direction
automatically.

---

## Links (`links` on platforms and trials)

Optional list of labeled external links shown in the detail panel's **More info**
section. Each item is `{ label, url }` (the `url` must be a full `https://…`).

```yaml
links:
  - label: "Product page"
    url: "https://www.example.com/products/foo"
```

- **Platforms (systems/instruments especially):** the **product page on the
  maker's site** if it exists; otherwise a reputable third-party source (journal
  article, trade-press site, or clinical source). Digital/software and generic
  procedures may link a company overview or a society statement.
- **Trials:** a source that **summarizes the outcomes other than
  ClinicalTrials.gov** (the primary journal article, a trade-press write-up, or a
  conference/society presentation). Leave the ClinicalTrials.gov deep-link to be
  handled automatically from `nctId`.
- The panel **always also shows a PubMed search link** generated from the entity
  name (a verifiable fallback), so an entity is never link-less. Only add `links`
  when you have a *specific, verified* URL — never invent one (same rule as
  `nctId`).

---

## How references become edges

The build derives directed edges from these fields (and only these):

| Edge | From → To | Source field |
|---|---|---|
| `used_in` | platform → applicationArea | `platform.usedIn[]` |
| `made_by` | platform → company | `platform.company` |
| `evaluates` | trial → platform | `trial.platforms[]` |
| `studies` | trial → applicationArea | `trial.applicationAreas[]` |

---

## Recipe: adding a new entity

1. Pick the right file and a unique, prefixed `id`.
2. Fill required fields; reuse existing `category`/`subtype` values where possible.
3. Reference other entities by `id` — **create the referenced entity first** if it
   doesn't exist (e.g. add the company before the platform that points to it).
4. Set `curation.status: draft`, `curation.lastUpdated: <today>`, and add
   `sources`.
5. Run `npm run build:data` and fix any reported errors.

## Recipe: adding a trial readout for an existing platform

1. Add a `trial-…` entity with `platforms: [<existing-id>]` and the relevant
   `applicationAreas`.
2. Set `resultStatus` and a one-line `outcomeSummary`.
3. If the readout changes regulatory status, update the platform's
   `regulatoryStatus`/`regulatoryDetail` — but if you are an automated routine,
   leave the platform `status: curated` untouched and instead add a
   `curation.notes` flag describing the suggested change for human review.

---

## Validation: `npm run build:data`

Runs all checks and writes `public/graph.json`. Common errors:

- `… must be string / must be equal to one of the allowed values` — a field has
  the wrong type or an out-of-enum value.
- `… references unknown id "X"` — a referenced entity doesn't exist (create it).
- `… references "X" which is a <type>, expected <type>` — reference points at the
  wrong entity type.
- `Duplicate id: X` — two entities share an id.
- `platform "X" has prefix "…-" but platformType "…"` — id prefix and
  `platformType` disagree.

A green run prints node/edge/draft counts. The build must be green before commit.

---

## Hard rules for an automated update routine

1. Only **add** entities or **append** fields; never delete curated entities.
2. New/changed entities you author get `curation.status: draft`.
3. Every draft must include at least one `sources` URL.
4. Never invent `nctId`s or enum values; if unsure, omit the optional field.
5. Reuse existing `category`/`subtype` vocabulary; don't coin near-duplicates.
6. Set/refresh `pulse` (0–10) on new entities and re-score existing ones to match
   the current news cycle — raise it on fresh coverage, lower it as topics go quiet.
   `pulse` is the one field you may update on a `curated` entity without flipping it
   to `draft` (it is a presentation signal, not a clinical claim). Keep scores
   relative and clamp to 0–10.
7. Add `timeline` to new platforms and trials when a date is verifiable. Use the
   platform and trial rules above (default to `fda-clearance` over `fda-approval`
   for robotic systems/instruments unless PMA/De Novo is specifically verified).
   Never add `timeline` to companies. If the date is uncertain, omit it unless you
   have a credible availability announcement and can explain the assumption in
   `timeline.notes`.
8. Run `npm run build:data` and resolve all errors before finishing.
9. Summarize what you added/changed (ids + why) for the human curator.
