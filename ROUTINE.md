# Scheduled update routine

This file holds the prompt for a periodic assistant run that keeps the data fresh.
Wire it up with `/schedule` (or any Claude Code scheduled task) at whatever cadence
you like (e.g. monthly). The routine only ever produces **drafts**; you review and
promote them.

## How the loop works

1. The routine reads `schema/DATA_DICTIONARY.md` and the existing `data/*.yaml`.
2. It researches recent developments and proposes additions/edits as `draft`
   entities with `sources`.
3. It runs `npm run build:data` and fixes any validation errors.
4. It leaves the changes (ideally on a branch / as a diff) and a summary.
5. **You** review drafts in the app (dashed nodes / "Show drafts" filter),
   correct them, and flip `curation.status` to `curated`, then redeploy.

## Prompt to schedule

> You are updating the VISUALIZE-SR dataset. Work only inside `data/*.yaml`.
>
> 1. Read `schema/DATA_DICTIONARY.md` and follow it exactly, including the
>    "Hard rules for an automated update routine".
> 2. Review the current `data/*.yaml` so you don't duplicate existing entities.
> 3. Research developments since the most recent `curation.lastUpdated` in the
>    surgical robotics space: new FDA 510(k) clearances/PMA approvals, CE marks,
>    pivotal/IDE trial readouts, new robotic systems/instruments/digital
>    platforms, company acquisitions and financings, and status changes (e.g.
>    investigational → cleared). Prioritize: general/soft-tissue surgery
>    (multiport and single-port systems), urologic & gynecologic surgery,
>    cardiothoracic & structural heart robotics, neurosurgery & spine robotics,
>    orthopedic/joint robotics, endoscopic/endoluminal/vascular access
>    (bronchoscopy, PCI), and head & neck (ENT) robotics. Use reputable sources:
>    company newsrooms/investor relations, FDA databases, ClinicalTrials.gov,
>    peer-reviewed journals, and trade press (e.g. The Robot Report, MassDevice,
>    MedTech Dive, Urology Times, General Surgery News, Journal of Robotic
>    Surgery).
> 4. Add or update entities as `curation.status: draft` with `curation.lastUpdated`
>    set to today and at least one credible `sources` URL each. Create referenced
>    companies/application areas before the entities that point to them. Reuse
>    existing `category`/`subtype` vocabulary and id prefixes.
> 5. Set/refresh the `pulse` field (0–10) to reflect *current* news attention:
>    score new entities, and re-score existing ones up or down as the cycle moves
>    (a quiet topic should drift down). `pulse` is the one field you may change on a
>    `curated` entity without flipping it to draft — it is a presentation signal,
>    not a clinical claim. Keep scores relative across the whole dataset.
> 6. Add `links` (`{label, url}`) where you can VERIFY a specific URL: for
>    platforms, the product page on the maker's site (else a journal/trade-press/
>    clinical source); for trials, a non-ClinicalTrials.gov outcome summary
>    (primary paper, trade-press write-up, society presentation). Never invent a
>    URL — the panel already shows a PubMed search fallback, so omitting `links`
>    is fine. Ensure companies have a `website`.
> 7. Add `timeline` for new platforms and trials when you can verify the date. For
>    platforms, use the earliest FDA 510(k) clearance (most common pathway — don't
>    default to `fda-approval` unless PMA/De Novo is specifically verified) or CE
>    mark for the specific product/platform; if that is not verifiable, use a
>    credible US/EU general availability announcement and document the assumption
>    in `timeline.notes`. For trials, use the study start date, preferably from
>    ClinicalTrials.gov. Do not add `timeline` to companies, and do not guess
>    dates.
> 8. Do NOT modify the other facts of existing `curated` entities. If something
>    curated looks outdated, instead add a `curation.notes` flag on it describing
>    the suggested change for human review.
> 9. Run `npm run build:data` and fix every error until it passes.
> 10. Output a concise summary: each id you added/changed, what it is, the source,
>    and anything the human curator should double-check (especially regulatory
>    status and NCT ids).
>
> Accuracy over completeness — when uncertain, omit optional fields (especially
> `nctId` and `links`) rather than guessing.
