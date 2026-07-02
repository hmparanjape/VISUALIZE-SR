/**
 * build-data.ts — compile data/*.yaml into public/graph.json.
 *
 * Pipeline:
 *   1. Parse YAML entity files.
 *   2. Validate every entity against its JSON Schema (schema/*.schema.json).
 *   3. Enforce cross-field + referential integrity (ids unique, refs resolve to
 *      the correct entity type, platform id prefix matches platformType).
 *   4. Derive graph nodes + edges, compute node degree.
 *   5. Write public/graph.json with a meta block (counts, lastUpdated, drafts).
 *
 * Any error fails the build (exit 1) with a clear message, so a scheduled
 * updater (or CI) catches malformed data before it ships.
 */
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import yaml from 'js-yaml'
import Ajv, { type ValidateFunction } from 'ajv'
import addFormats from 'ajv-formats'
import type {
  Entity,
  Platform,
  Trial,
  GraphData,
  GraphEdgeData,
  GraphNodeData,
  NodeGroup,
  PlatformType,
} from '../src/types/entities'

const __dirname = dirname(fileURLToPath(import.meta.url))
const ROOT = resolve(__dirname, '..')
const DATA_DIR = join(ROOT, 'data')
const SCHEMA_DIR = join(ROOT, 'schema')
const OUT_FILE = join(ROOT, 'public', 'graph.json')

const errors: string[] = []
const fail = (msg: string) => errors.push(msg)

// --- ajv setup -------------------------------------------------------------
const ajv = new Ajv({ allErrors: true, allowUnionTypes: true })
addFormats(ajv)

function loadSchema(name: string): ValidateFunction {
  const schema = JSON.parse(readFileSync(join(SCHEMA_DIR, name), 'utf8'))
  return ajv.compile(schema)
}

const validators: Record<string, ValidateFunction> = {
  applicationAreas: loadSchema('applicationArea.schema.json'),
  platforms: loadSchema('platform.schema.json'),
  companies: loadSchema('company.schema.json'),
  trials: loadSchema('trial.schema.json'),
}

// --- load + parse YAML -----------------------------------------------------
function loadEntities(file: string): Entity[] {
  const path = join(DATA_DIR, `${file}.yaml`)
  if (!existsSync(path)) {
    fail(`Missing data file: data/${file}.yaml`)
    return []
  }
  // CORE_SCHEMA (not DEFAULT_SCHEMA) so unquoted ISO dates like 2026-06-22 stay
  // strings instead of being coerced to Date objects by YAML's timestamp type.
  const parsed = yaml.load(readFileSync(path, 'utf8'), { schema: yaml.CORE_SCHEMA })
  if (parsed == null) return []
  if (!Array.isArray(parsed)) {
    fail(`data/${file}.yaml must be a YAML list of entities`)
    return []
  }
  return parsed as Entity[]
}

const files = ['applicationAreas', 'platforms', 'companies', 'trials'] as const
const all: Entity[] = []

for (const file of files) {
  const entities = loadEntities(file)
  const validate = validators[file]
  entities.forEach((entity, i) => {
    if (!validate(entity)) {
      const id = (entity as { id?: string })?.id ?? `index ${i}`
      for (const e of validate.errors ?? []) {
        fail(`data/${file}.yaml [${id}] ${e.instancePath || '/'} ${e.message}`)
      }
    }
    all.push(entity)
  })
}

// --- build id index + uniqueness ------------------------------------------
const byId = new Map<string, Entity>()
for (const entity of all) {
  if (!entity?.id) continue
  if (byId.has(entity.id)) fail(`Duplicate id: ${entity.id}`)
  byId.set(entity.id, entity)
}

// Reference must exist and resolve to the expected entity type.
function checkRef(from: string, ref: string, expected: Entity['type']) {
  const target = byId.get(ref)
  if (!target) {
    fail(`${from} references unknown id "${ref}"`)
  } else if (target.type !== expected) {
    fail(`${from} references "${ref}" which is a ${target.type}, expected ${expected}`)
  }
}

const PREFIX_TO_PLATFORM_TYPE: Record<string, PlatformType> = {
  sys: 'system',
  instr: 'instrument',
  dig: 'digital',
  proc: 'procedure',
}

// --- cross-field + referential integrity ----------------------------------
for (const entity of all) {
  if (entity.type === 'platform') {
    const p = entity as Platform
    const prefix = p.id.split('-')[0]
    const expectedType = PREFIX_TO_PLATFORM_TYPE[prefix]
    if (expectedType && expectedType !== p.platformType) {
      fail(`platform "${p.id}" has prefix "${prefix}-" but platformType "${p.platformType}" (expected ${expectedType})`)
    }
    if (p.company) checkRef(`platform "${p.id}".company`, p.company, 'company')
    for (const a of p.usedIn ?? []) checkRef(`platform "${p.id}".usedIn`, a, 'applicationArea')
  }
  if (entity.type === 'trial') {
    const tr = entity as Trial
    for (const a of tr.applicationAreas ?? []) checkRef(`trial "${tr.id}".applicationAreas`, a, 'applicationArea')
    for (const p of tr.platforms ?? []) checkRef(`trial "${tr.id}".platforms`, p, 'platform')
  }
}

// --- derive nodes + edges --------------------------------------------------
function groupOf(entity: Entity): NodeGroup {
  if (entity.type === 'platform') return (entity as Platform).platformType
  return entity.type
}

const edges: GraphEdgeData[] = []
const seenEdge = new Set<string>()
function addEdge(source: string, target: string, relationship: GraphEdgeData['relationship']) {
  const id = `${source}__${relationship}__${target}`
  if (seenEdge.has(id)) return
  seenEdge.add(id)
  edges.push({ id, source, target, relationship })
}

for (const entity of all) {
  if (entity.type === 'platform') {
    const p = entity as Platform
    if (p.company && byId.has(p.company)) addEdge(p.id, p.company, 'made_by')
    for (const a of p.usedIn ?? []) if (byId.has(a)) addEdge(p.id, a, 'used_in')
  }
  if (entity.type === 'trial') {
    const tr = entity as Trial
    for (const p of tr.platforms ?? []) if (byId.has(p)) addEdge(tr.id, p, 'evaluates')
    for (const a of tr.applicationAreas ?? []) if (byId.has(a)) addEdge(tr.id, a, 'studies')
  }
}

// degree = number of incident edges
const degree = new Map<string, number>()
for (const e of edges) {
  degree.set(e.source, (degree.get(e.source) ?? 0) + 1)
  degree.set(e.target, (degree.get(e.target) ?? 0) + 1)
}

const nodes: { data: GraphNodeData }[] = all
  .filter((e) => e?.id)
  .map((entity) => {
    const group = groupOf(entity)
    const category =
      entity.type === 'applicationArea'
        ? entity.category
        : entity.type === 'platform'
          ? (entity as Platform).subtype
          : undefined
    // pulse: clamp to 0-10; default 0 (unscored) when absent.
    const rawPulse = (entity as { pulse?: number }).pulse
    const pulse =
      typeof rawPulse === 'number' ? Math.max(0, Math.min(10, rawPulse)) : 0
    return {
      data: {
        id: entity.id,
        label: entity.name,
        group,
        category,
        isDraft: entity.curation?.status === 'draft',
        degree: degree.get(entity.id) ?? 0,
        pulse,
        timelineDate:
          entity.type === 'platform' || entity.type === 'trial'
            ? entity.timeline?.date
            : undefined,
        entity,
      },
    }
  })

// --- bail out on any error -------------------------------------------------
if (errors.length > 0) {
  console.error(`\n✗ build-data failed with ${errors.length} error(s):\n`)
  for (const e of errors) console.error(`  • ${e}`)
  console.error('')
  process.exit(1)
}

// --- meta + write ----------------------------------------------------------
const counts = nodes.reduce(
  (acc, n) => {
    acc[n.data.group] = (acc[n.data.group] ?? 0) + 1
    return acc
  },
  {} as Record<NodeGroup, number>,
)

const lastUpdated = all.reduce(
  (max, e) => (e.curation?.lastUpdated > max ? e.curation.lastUpdated : max),
  '0000-00-00',
)

const draftCount = nodes.filter((n) => n.data.isDraft).length
const scoredCount = nodes.filter((n) => n.data.pulse > 0).length

const graph: GraphData = {
  meta: {
    generatedAt: new Date().toISOString(),
    lastUpdated,
    counts,
    draftCount,
    total: nodes.length,
  },
  elements: { nodes, edges: edges.map((data) => ({ data })) },
}

mkdirSync(dirname(OUT_FILE), { recursive: true })
writeFileSync(OUT_FILE, JSON.stringify(graph, null, 2) + '\n', 'utf8')

console.log('✓ build-data: wrote public/graph.json')
console.log(
  `  nodes: ${nodes.length}  edges: ${edges.length}  drafts: ${draftCount}  pulse-scored: ${scoredCount}`,
)
console.log(
  `  by group: ${Object.entries(counts)
    .map(([g, c]) => `${g}=${c}`)
    .join('  ')}`,
)
console.log(`  lastUpdated: ${lastUpdated}`)
