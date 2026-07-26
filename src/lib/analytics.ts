type TrackPayload = Record<string, unknown>

export type TrackedEvent =
  | 'qp_entrypoint_shown'
  | 'qp_entrypoint_clicked'
  | 'qp_context_set'
  | 'qp_swipe_yes'
  | 'qp_swipe_no'
  | 'qp_swipe_maybe'
  | 'qp_complete'
  | 'qp_play_clicked'
  | 'qp_exit_without_play'
  | 'qp_group_invite_created'
  | 'qp_group_joined'
  | 'qp_group_complete'
  | 'app_page_view'

type EventRecord = {
  name: TrackedEvent | (string & {})
  ts: number
  payload?: TrackPayload
}

const EVENTS_KEY = 'qp_events_v1'
const RESUME_KEY = 'qp_resume_v1'

export function track(name: EventRecord['name'], payload?: TrackPayload) {
  const ev: EventRecord = { name, ts: Date.now(), payload }
  // eslint-disable-next-line no-console
  console.log(`[track] ${name}`, payload ?? {})

  try {
    const raw = localStorage.getItem(EVENTS_KEY)
    const arr = raw ? (JSON.parse(raw) as EventRecord[]) : []
    arr.push(ev)
    const sliced = arr.slice(Math.max(0, arr.length - 500))
    localStorage.setItem(EVENTS_KEY, JSON.stringify(sliced))
  } catch {
    // ignore
  }
}

export function setResumeCandidate(href: string, meta: string) {
  try {
    localStorage.setItem(RESUME_KEY, JSON.stringify({ href, meta, ts: Date.now() }))
  } catch {
    // ignore
  }
}

export function clearResumeCandidate() {
  try {
    localStorage.removeItem(RESUME_KEY)
  } catch {
    // ignore
  }
}

export function getResumeCandidate(): null | { href: string; meta: string; ts: number } {
  try {
    const raw = localStorage.getItem(RESUME_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as { href?: string; meta?: string; ts?: number }
    if (!parsed.href || !parsed.meta) return null
    return { href: parsed.href, meta: parsed.meta, ts: parsed.ts ?? 0 }
  } catch {
    return null
  }
}

