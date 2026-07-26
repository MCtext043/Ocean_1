import type { CatalogTitle } from '../../store/catalog'

export type Audience = 'solo' | 'couple' | 'family'
export type Mood = 'light' | 'tense' | 'inspiring' | 'scary' | 'funny' | 'any'
export type TimePref = 'upTo90' | 'upTo110' | 'any'

export type QpContext = {
  audience: Audience
  mood: Mood
  time: TimePref
  excludeHorror: boolean
  excludeSeries: boolean
  excludeDocs: boolean
}

export type Reaction = 'yes' | 'no' | 'maybe'

export type Weights = {
  genres: Record<string, number>
  tags: Record<string, number>
}

const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n))

function normKey(s: string) {
  return s.trim().toLowerCase()
}

export function initWeights(ctx: QpContext): Weights {
  const w: Weights = { genres: {}, tags: {} }

  const boostGenre = (g: string, v: number) => {
    const k = normKey(g)
    w.genres[k] = (w.genres[k] ?? 0) + v
  }
  const boostTag = (t: string, v: number) => {
    const k = normKey(t)
    w.tags[k] = (w.tags[k] ?? 0) + v
  }

  if (ctx.audience === 'family') {
    boostGenre('family', 2.5)
    boostGenre('animation', 1.5)
    boostGenre('horror', -3)
    boostGenre('thriller', -1.2)
  }

  if (ctx.mood !== 'any') {
    boostTag(ctx.mood, 2.3)
    if (ctx.mood === 'light') {
      boostTag('warm', 1.4)
      boostTag('cozy', 1.2)
      boostTag('funny', 0.8)
    }
    if (ctx.mood === 'tense') {
      boostTag('twisty', 1.2)
      boostTag('gritty', 1.0)
      boostGenre('thriller', 1.3)
      boostGenre('mystery', 0.8)
    }
    if (ctx.mood === 'inspiring') {
      boostTag('uplifting', 1.2)
      boostTag('hopeful', 1.0)
      boostTag('big', 0.8)
    }
    if (ctx.mood === 'scary') {
      boostGenre('horror', 2.2)
      boostTag('dark', 1.0)
    }
    if (ctx.mood === 'funny') {
      boostGenre('comedy', 2.2)
      boostTag('awkward', 0.8)
      boostTag('light', 0.7)
    }
  }

  return w
}

export function applySignal(w: Weights, title: CatalogTitle, reaction: Reaction): Weights {
  const mul = reaction === 'yes' ? 1 : reaction === 'maybe' ? 0.35 : -1
  const next: Weights = {
    genres: { ...w.genres },
    tags: { ...w.tags }
  }

  for (const g of title.genres) {
    const k = normKey(g)
    next.genres[k] = clamp((next.genres[k] ?? 0) + mul * 1.4, -6, 6)
  }
  for (const t of title.moodTags) {
    const k = normKey(t)
    next.tags[k] = clamp((next.tags[k] ?? 0) + mul * 1.0, -6, 6)
  }

  return next
}

export function scoreTitle(title: CatalogTitle, ctx: QpContext, w: Weights): number {
  let score = 0

  // Availability is handled by caller; keep a tiny baseline to stabilize sorts.
  score += 0.1

  // Exclusions
  if (ctx.excludeSeries && title.type === 'series') score -= 100
  if (ctx.excludeDocs && title.type === 'doc') score -= 100
  if (ctx.excludeHorror && title.genres.some((g) => normKey(g).includes('horror'))) score -= 100

  // Time preference
  if (ctx.time === 'upTo90') score += title.runtimeMin <= 90 ? 2.0 : -2.5
  if (ctx.time === 'upTo110') score += title.runtimeMin <= 110 ? 1.7 : -2.0

  // Weight match
  for (const g of title.genres) {
    score += (w.genres[normKey(g)] ?? 0) * 0.8
  }
  for (const t of title.moodTags) {
    score += (w.tags[normKey(t)] ?? 0) * 0.9
  }

  // Keep extremes in check so ranking feels stable.
  return clamp(score, -999, 999)
}

export function whyItFits(title: CatalogTitle, ctx: QpContext, w: Weights) {
  const reasons: string[] = []

  if (ctx.time !== 'any') {
    const limit = ctx.time === 'upTo90' ? 90 : 110
    if (title.runtimeMin <= limit) reasons.push(`fits your time (${title.runtimeMin}m)`)
  }

  if (ctx.mood !== 'any') {
    const hasMood = title.moodTags.map(normKey).includes(ctx.mood)
    if (hasMood) reasons.push(`matches “${ctx.mood}” mood`)
  }

  // "Learned" signal (not ML; just session weighting).
  const topGenre = [...title.genres]
    .map((g) => ({ g, v: w.genres[normKey(g)] ?? 0 }))
    .sort((a, b) => b.v - a.v)[0]
  if (topGenre && topGenre.v >= 2) reasons.push(`leans into ${topGenre.g}`)

  const topTag = [...title.moodTags]
    .map((t) => ({ t, v: w.tags[normKey(t)] ?? 0 }))
    .sort((a, b) => b.v - a.v)[0]
  if (topTag && topTag.v >= 2 && reasons.length < 2) reasons.push(`${topTag.t} vibe`)

  if (reasons.length === 0) {
    reasons.push('works well with your exclusions')
  }

  return reasons.slice(0, 2).join(' · ')
}

