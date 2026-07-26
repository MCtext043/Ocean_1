import type { CatalogTitle } from '../../store/catalog'
import { initWeights, scoreTitle, type QpContext, type Reaction } from '../quickPick/scoring'

export type Participant = {
  id: string
  joinedAt: number
  completedAt?: number
  reactions: Record<string, Reaction>
  seen: string[]
}

export type GroupSession = {
  id: string
  createdAt: number
  context: QpContext
  maxSignals: number
  deck: string[]
  participants: Record<string, Participant>
}

const KEY_PREFIX = 'qp_group_session_v1:'

function key(sessionId: string) {
  return `${KEY_PREFIX}${sessionId}`
}

function now() {
  return Date.now()
}

function rid(len = 10) {
  const a = new Uint8Array(len)
  crypto.getRandomValues(a)
  return [...a].map((b) => b.toString(16).padStart(2, '0')).join('')
}

export function loadSession(sessionId: string): GroupSession | null {
  try {
    const raw = localStorage.getItem(key(sessionId))
    if (!raw) return null
    return JSON.parse(raw) as GroupSession
  } catch {
    return null
  }
}

export function saveSession(s: GroupSession) {
  localStorage.setItem(key(s.id), JSON.stringify(s))
}

export function createSession(context: QpContext, deck: string[], maxSignals = 8): GroupSession {
  const id = rid(8)
  const s: GroupSession = {
    id,
    createdAt: now(),
    context,
    maxSignals,
    deck,
    participants: {}
  }
  saveSession(s)
  return s
}

export function ensureParticipant(sessionId: string): { session: GroupSession; participant: Participant } | null {
  const s = loadSession(sessionId)
  if (!s) return null

  // sessionStorage is per-tab, enabling 2P demo in two tabs.
  const pKey = `qp_group_participant_v1:${sessionId}`
  let pid = sessionStorage.getItem(pKey)
  if (!pid) {
    pid = rid(6)
    sessionStorage.setItem(pKey, pid)
  }

  const existing = s.participants[pid]
  const p: Participant =
    existing ??
    ({
      id: pid,
      joinedAt: now(),
      reactions: {},
      seen: []
    } satisfies Participant)

  const next: GroupSession = existing ? s : { ...s, participants: { ...s.participants, [pid]: p } }
  if (!existing) saveSession(next)

  return { session: next, participant: p }
}

export function updateParticipant(
  sessionId: string,
  participantId: string,
  updater: (p: Participant) => Participant
): GroupSession | null {
  const s = loadSession(sessionId)
  if (!s) return null
  const p = s.participants[participantId]
  if (!p) return null
  const nextP = updater(p)
  const next: GroupSession = { ...s, participants: { ...s.participants, [participantId]: nextP } }
  saveSession(next)
  return next
}

export function markComplete(sessionId: string, participantId: string) {
  return updateParticipant(sessionId, participantId, (p) => ({ ...p, completedAt: now() }))
}

export function participantCount(s: GroupSession) {
  return Object.keys(s.participants).length
}

export function completedCount(s: GroupSession) {
  return Object.values(s.participants).filter((p) => Boolean(p.completedAt)).length
}

export function isReadyForResults(s: GroupSession) {
  return participantCount(s) >= 2 && completedCount(s) >= 2
}

function reactionScore(r: Reaction | undefined) {
  if (r === 'yes') return 2
  if (r === 'maybe') return 1
  if (r === 'no') return -2
  return 0
}

export function computeGroupShortlist(s: GroupSession, catalog: CatalogTitle[]) {
  const participants = Object.values(s.participants).slice(0, 2)
  const [p1, p2] = participants
  if (!p1 || !p2) return { shared: [] as CatalogTitle[], compromise: [] as CatalogTitle[] }

  const w = initWeights(s.context)

  const eligible = catalog
    .filter((t) => t.availability)
    .filter((t) => {
      if (s.context.excludeSeries && t.type === 'series') return false
      if (s.context.excludeDocs && t.type === 'doc') return false
      if (s.context.excludeHorror && t.genres.some((g) => g.toLowerCase().includes('horror'))) return false
      if (s.context.time === 'upTo90' && t.runtimeMin > 90) return false
      if (s.context.time === 'upTo110' && t.runtimeMin > 110) return false
      return true
    })

  const byId = new Map(eligible.map((t) => [t.id, t]))
  const allIds = new Set<string>(eligible.map((t) => t.id))

  const sharedYesIds: string[] = []
  const scored: Array<{ id: string; min: number; sum: number; anyNo: boolean; base: number }> = []

  for (const id of allIds) {
    const r1 = p1.reactions[id]
    const r2 = p2.reactions[id]
    const s1 = reactionScore(r1)
    const s2 = reactionScore(r2)
    const min = Math.min(s1, s2)
    const sum = s1 + s2
    const anyNo = s1 < 0 || s2 < 0
    if (s1 === 2 && s2 === 2) sharedYesIds.push(id)
    const t = byId.get(id)
    const base = t ? scoreTitle(t, s.context, w) : 0
    scored.push({ id, min, sum, anyNo, base })
  }

  const shared = sharedYesIds.map((id) => byId.get(id)).filter(Boolean) as CatalogTitle[]

  const compromiseSorted = scored
    .filter((x) => !sharedYesIds.includes(x.id))
    .sort((a, b) => {
      // least-misery: prioritize higher minimum score first, then total.
      if (b.min !== a.min) return b.min - a.min
      if (b.sum !== a.sum) return b.sum - a.sum
      // avoid showing hard "no" when possible
      if (a.anyNo !== b.anyNo) return a.anyNo ? 1 : -1
      if (b.base !== a.base) return b.base - a.base
      return 0
    })

  const compromise = compromiseSorted
    .filter((x) => x.min >= 0) // no strong dislikes
    .slice(0, Math.max(0, 5 - shared.length))
    .map((x) => byId.get(x.id))
    .filter(Boolean) as CatalogTitle[]

  // If too few, allow "soft conflict" (one maybe vs no) but still avoid hard "no".
  const need = Math.max(0, 5 - shared.length - compromise.length)
  if (need > 0) {
    const more = compromiseSorted
      .filter((x) => x.min > -2) // avoid any hard no
      .slice(0, need)
      .map((x) => byId.get(x.id))
      .filter(Boolean) as CatalogTitle[]
    for (const t of more) {
      if (!shared.find((s0) => s0.id === t.id) && !compromise.find((c0) => c0.id === t.id)) {
        compromise.push(t)
      }
    }
  }

  return { shared, compromise }
}

