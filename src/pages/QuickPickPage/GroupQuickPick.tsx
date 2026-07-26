import { useEffect, useMemo, useRef, useState } from 'react'
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { Button } from '../../components/ui/Button/Button'
import { clearResumeCandidate, setResumeCandidate, track } from '../../lib/analytics'
import {
  computeGroupShortlist,
  completedCount,
  createSession,
  ensureParticipant,
  isReadyForResults,
  loadSession,
  markComplete,
  participantCount,
  updateParticipant,
  type GroupSession,
  type Participant
} from '../../lib/group/groupSession'
import { initWeights, scoreTitle, whyItFits, type QpContext, type Reaction } from '../../lib/quickPick/scoring'
import { getCatalog } from '../../store/catalog'
import type { CatalogTitle } from '../../store/catalog'

const DEFAULT_CONTEXT: QpContext = {
  audience: 'couple',
  mood: 'any',
  time: 'any',
  excludeHorror: false,
  excludeSeries: true,
  excludeDocs: true
}

function buildDeck(catalog: CatalogTitle[], ctx: QpContext, count: number) {
  const w = initWeights(ctx)
  const filtered = catalog
    .filter((t) => t.availability)
    .filter((t) => {
      if (ctx.excludeSeries && t.type === 'series') return false
      if (ctx.excludeDocs && t.type === 'doc') return false
      if (ctx.excludeHorror && t.genres.some((g) => g.toLowerCase().includes('horror'))) return false
      if (ctx.time === 'upTo90' && t.runtimeMin > 90) return false
      if (ctx.time === 'upTo110' && t.runtimeMin > 110) return false
      return true
    })
    .sort((a, b) => scoreTitle(b, ctx, w) - scoreTitle(a, ctx, w))
  return filtered.slice(0, count).map((t) => t.id)
}

export function GroupQuickPick() {
  const [params] = useSearchParams()
  const nav = useNavigate()
  const location = useLocation()

  const sessionId = params.get('session') ?? undefined
  const catalog = useMemo(() => getCatalog(), [])

  const [context, setContext] = useState<QpContext>(DEFAULT_CONTEXT)
  const [step, setStep] = useState<'context' | 'invite' | 'swipe' | 'waiting' | 'result' | 'missing'>(
    sessionId ? 'invite' : 'context'
  )

  const [session, setSession] = useState<GroupSession | null>(() => (sessionId ? loadSession(sessionId) : null))
  const [participant, setParticipant] = useState<Participant | null>(null)
  const [detailsOpen, setDetailsOpen] = useState(false)
  const playedRef = useRef(false)
  const startedAtRef = useRef<number | null>(null)
  const lastTitleRef = useRef<CatalogTitle | null>(null)

  const maxSignals = 8

  // Join existing session (if any).
  useEffect(() => {
    if (!sessionId) return
    const loaded = loadSession(sessionId)
    if (!loaded) {
      setStep('missing')
      setSession(null)
      return
    }
    setSession(loaded)
    setContext(loaded.context)

    const joined = ensureParticipant(sessionId)
    if (!joined) {
      setStep('missing')
      return
    }
    setSession(joined.session)
    setParticipant(joined.participant)
    track('qp_group_joined', { sessionId })
    setResumeCandidate(`/quick-pick?mode=group&session=${encodeURIComponent(sessionId)}`, `group · ${maxSignals} signals`)
  }, [sessionId])

  // Keep session updated across tabs.
  useEffect(() => {
    if (!sessionId) return
    const onStorage = (e: StorageEvent) => {
      if (e.key !== `qp_group_session_v1:${sessionId}`) return
      const next = loadSession(sessionId)
      if (next) setSession(next)
    }
    window.addEventListener('storage', onStorage)
    const bc = new BroadcastChannel(`qp_group_${sessionId}`)
    bc.onmessage = () => {
      const next = loadSession(sessionId)
      if (next) setSession(next)
    }
    return () => {
      window.removeEventListener('storage', onStorage)
      bc.close()
    }
  }, [sessionId])

  const deckTitles: CatalogTitle[] = useMemo(() => {
    if (!session) return []
    const byId = new Map(catalog.map((t) => [t.id, t]))
    return session.deck.map((id) => byId.get(id)).filter(Boolean) as CatalogTitle[]
  }, [catalog, session])

  const mySeen = participant?.seen ?? []
  const current = step === 'swipe' ? deckTitles[mySeen.length] : undefined

  useEffect(() => {
    if (current) lastTitleRef.current = current
  }, [current])

  const shareHref = useMemo(() => {
    if (!session) return ''
    const base = `${location.pathname}?mode=group&session=${encodeURIComponent(session.id)}`
    return base
  }, [location.pathname, session])

  function copyLink() {
    if (!session) return
    const url = `${window.location.origin}${shareHref}`
    void (async () => {
      try {
        await navigator.clipboard.writeText(url)
      } catch {
        // ignore; user can copy from input
      }
    })()
  }

  function startInviteFlow() {
    // Create session and navigate to deep link.
    const deck = buildDeck(catalog, context, maxSignals)
    const s = createSession(context, deck, maxSignals)
    track('qp_group_invite_created', { sessionId: s.id })
    nav(`/quick-pick?mode=group&session=${encodeURIComponent(s.id)}`, { replace: true })
  }

  function beginSwipe() {
    if (!sessionId) return
    startedAtRef.current = Date.now()
    setStep('swipe')
  }

  function swipe(r: Reaction) {
    if (!sessionId || !participant || !current) return

    const nextSeen = [...(participant.seen ?? []), current.id]
    const nextReactions = { ...(participant.reactions ?? {}), [current.id]: r }

    const next = updateParticipant(sessionId, participant.id, (p) => ({
      ...p,
      seen: nextSeen,
      reactions: nextReactions
    }))

    // local state update
    setParticipant((p) => (p ? { ...p, seen: nextSeen, reactions: nextReactions } : p))
    if (next) setSession(next)

    const bc = new BroadcastChannel(`qp_group_${sessionId}`)
    bc.postMessage({ type: 'updated' })
    bc.close()

    track(r === 'yes' ? 'qp_swipe_yes' : r === 'no' ? 'qp_swipe_no' : 'qp_swipe_maybe', {
      titleId: current.id,
      mode: 'group',
      sessionId
    })

    if (nextSeen.length >= maxSignals) {
      markComplete(sessionId, participant.id)
      const timeMs = startedAtRef.current ? Date.now() - startedAtRef.current : 0
      track('qp_complete', { time_ms: timeMs, swipes_count: nextSeen.length, mode: 'group', sessionId })
      const after = loadSession(sessionId)
      if (after) setSession(after)
      clearResumeCandidate()
      setStep('waiting')
    }
  }

  const groupResults = useMemo(() => {
    if (!session) return null
    if (!isReadyForResults(session)) return null
    return computeGroupShortlist(session, catalog)
  }, [catalog, session])

  useEffect(() => {
    if (!session) return
    if (step === 'waiting' && isReadyForResults(session)) {
      track('qp_group_complete', { sessionId: session.id })
      setStep('result')
    }
  }, [session, step])

  useEffect(() => {
    // keyboard-first swipe
    if (step !== 'swipe') return
    const onKeyDown = (e: KeyboardEvent) => {
      if (detailsOpen) {
        if (e.key === 'Escape' || e.key === 'Enter') {
          e.preventDefault()
          setDetailsOpen(false)
        }
        return
      }
      if (e.key === 'ArrowLeft') {
        e.preventDefault()
        swipe('no')
      } else if (e.key === 'ArrowRight') {
        e.preventDefault()
        swipe('yes')
      } else if (e.key === 'ArrowUp') {
        e.preventDefault()
        swipe('maybe')
      } else if (e.key === 'Enter') {
        e.preventDefault()
        setDetailsOpen(true)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [current, detailsOpen, step, participant?.seen.length])

  useEffect(() => {
    return () => {
      if (playedRef.current) return
      if (startedAtRef.current !== null) track('qp_exit_without_play', { mode: 'group', sessionId })
    }
  }, [sessionId])

  function play(t: CatalogTitle) {
    track('qp_play_clicked', { from_qp: true, titleId: t.id, mode: 'group', sessionId })
    clearResumeCandidate()
    playedRef.current = true
    nav(`/watch/${encodeURIComponent(t.id)}`, { state: { from: 'qp' } })
  }

  if (step === 'missing') {
    return (
      <div className="container qp">
        <div className="qpTop">
          <div>
            <div className="qpEyebrow">Pick together (2P async)</div>
            <h1 className="qpTitle">Session not found</h1>
          </div>
          <Button to="/" variant="ghost">
            Back
          </Button>
        </div>
        <section className="qpCard">
          <div className="qpCardTitle">This link doesn’t exist on this device.</div>
          <div className="qpResultSub">
            Group sessions are stored locally (no backend). Create a new invite from the catalog.
          </div>
          <div className="qpActions">
            <Button variant="primary" size="lg" to="/">
              Go to catalog
            </Button>
          </div>
        </section>
      </div>
    )
  }

  return (
    <div className="container qp">
      <div className="qpTop">
        <div>
          <div className="qpEyebrow">Pick together (2P async)</div>
          <h1 className="qpTitle">Quick Pick</h1>
        </div>
        <Button to="/" variant="ghost">
          Back
        </Button>
      </div>

      {step === 'context' ? (
        <section className="qpCard" aria-label="Context">
          <div className="qpCardTitle">Set context (once) and share</div>
          <div className="qpRow">
            <div className="qpLabel">Watching</div>
            <div className="qpChips">
              {(['solo', 'couple', 'family'] as const).map((a) => (
                <button
                  key={a}
                  type="button"
                  className={['chip', context.audience === a ? 'chipOn' : ''].join(' ')}
                  onClick={() => setContext((c) => ({ ...c, audience: a }))}
                >
                  {a === 'solo' ? 'one' : a === 'couple' ? 'two' : 'family'}
                </button>
              ))}
            </div>
          </div>

          <div className="qpRow">
            <div className="qpLabel">Mood</div>
            <div className="qpChips">
              {(['light', 'tense', 'inspiring', 'scary', 'funny', 'any'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  className={['chip', context.mood === m ? 'chipOn' : ''].join(' ')}
                  onClick={() => setContext((c) => ({ ...c, mood: m }))}
                >
                  {m}
                </button>
              ))}
            </div>
          </div>

          <div className="qpRow">
            <div className="qpLabel">Time</div>
            <div className="qpChips">
              {(['upTo90', 'upTo110', 'any'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  className={['chip', context.time === t ? 'chipOn' : ''].join(' ')}
                  onClick={() => setContext((c) => ({ ...c, time: t }))}
                >
                  {t === 'upTo90' ? '≤ 90' : t === 'upTo110' ? '≤ 110' : 'any'}
                </button>
              ))}
            </div>
          </div>

          <div className="qpToggles">
            <label className="toggle">
              <input
                type="checkbox"
                checked={context.excludeHorror}
                onChange={(e) => setContext((c) => ({ ...c, excludeHorror: e.target.checked }))}
              />
              <span>without horror</span>
            </label>
            <label className="toggle">
              <input
                type="checkbox"
                checked={context.excludeSeries}
                onChange={(e) => setContext((c) => ({ ...c, excludeSeries: e.target.checked }))}
              />
              <span>without series</span>
            </label>
            <label className="toggle">
              <input
                type="checkbox"
                checked={context.excludeDocs}
                onChange={(e) => setContext((c) => ({ ...c, excludeDocs: e.target.checked }))}
              />
              <span>without documentaries</span>
            </label>
          </div>

          <div className="qpActions">
            <Button variant="primary" size="lg" onClick={startInviteFlow}>
              Create invite link
            </Button>
          </div>
        </section>
      ) : null}

      {step === 'invite' && session ? (
        <section className="qpCard" aria-label="Invite">
          <div className="qpCardTitle">Share link (private by default)</div>
          <div className="qpResultSub">
            Second person can react later. You won’t see each other’s individual votes — only the combined result.
          </div>

          <div className="qpRow">
            <div className="qpLabel">Link</div>
            <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
              <input
                className="searchInput focus-ring"
                readOnly
                value={`${window.location.origin}${shareHref}`}
                aria-label="Share link"
              />
              <Button variant="secondary" onClick={copyLink}>
                Copy link
              </Button>
            </div>
          </div>

          <div className="qpActions">
            <Button variant="primary" size="lg" onClick={beginSwipe}>
              Start my {maxSignals} reactions
            </Button>
          </div>
        </section>
      ) : null}

      {step === 'swipe' && session && participant ? (
        <section className="qpSwipe" aria-label="Swipe">
          <div className="qpProgress">
            <div className="qpProgressText">
              {Math.min(participant.seen.length + 1, maxSignals)}/{maxSignals}
            </div>
            <div className="qpProgressBar" role="progressbar" aria-valuenow={participant.seen.length} aria-valuemin={0} aria-valuemax={maxSignals}>
              <div
                className="qpProgressBarFill"
                style={{ width: `${Math.round((participant.seen.length / maxSignals) * 100)}%` }}
              />
            </div>
          </div>

          {current ? (
            <div className="qpSwipeCard">
              <div className="qpSwipePoster" data-seed={current.id}>
                <div className="qpSwipePosterInner">
                  <div className="qpSwipeTitle">{current.title}</div>
                  <div className="qpSwipeMeta">
                    {current.year} · {current.runtimeMin}m · {current.genres.slice(0, 3).join(' · ')}
                  </div>
                </div>
              </div>
              <div className="qpWhy">
                Fits tonight because: {whyItFits(current, session.context, initWeights(session.context))}
              </div>
              <div className="qpSwipeActions" aria-label="Actions">
                <Button variant="ghost" size="lg" onClick={() => swipe('no')}>
                  No <span className="kbd">←</span>
                </Button>
                <Button variant="secondary" size="lg" onClick={() => swipe('maybe')}>
                  Maybe <span className="kbd">↑</span>
                </Button>
                <Button variant="primary" size="lg" onClick={() => swipe('yes')}>
                  Yes <span className="kbd">→</span>
                </Button>
                <Button variant="ghost" size="lg" onClick={() => setDetailsOpen(true)}>
                  Details <span className="kbd">Enter</span>
                </Button>
              </div>
            </div>
          ) : (
            <div className="qpEmpty">
              <div className="qpEmptyTitle">Done.</div>
            </div>
          )}
        </section>
      ) : null}

      {step === 'waiting' && session ? (
        <section className="qpResult" aria-label="Waiting">
          <div className="qpResultHeader">
            <div>
              <div className="qpCardTitle">Waiting for the other person</div>
              <div className="qpResultSub">
                Participants: {completedCount(session)}/{Math.max(2, participantCount(session))} completed
              </div>
            </div>
            <div className="qpResultButtons">
              <Button variant="ghost" onClick={copyLink}>
                Copy link
              </Button>
              <Button variant="secondary" to="/">
                Back to catalog
              </Button>
            </div>
          </div>
          <div className="qpWhy">
            As soon as both finish, you’ll see a combined shortlist (shared 👍 first, then compromise picks).
          </div>
        </section>
      ) : null}

      {step === 'result' && session && groupResults ? (
        <section className="qpResult" aria-label="Group shortlist">
          <div className="qpResultHeader">
            <div>
              <div className="qpCardTitle">Shortlist (together)</div>
              <div className="qpResultSub">Shared favorites first, then least-misery compromise.</div>
            </div>
            <div className="qpResultButtons">
              <Button variant="secondary" to="/">
                Back to catalog
              </Button>
            </div>
          </div>

          <div className="qpShortlist">
            {[...groupResults.shared, ...groupResults.compromise].slice(0, 5).map((t, idx) => (
              <div key={t.id} className={['qpPick', idx === 0 ? 'qpPickTop' : ''].join(' ')}>
                <div className="qpPickPoster" data-seed={t.id}>
                  <div className="qpPickPosterInner">
                    <div className="qpPickTitle">
                      {idx === 0 ? '#1 ' : ''}
                      {t.title}
                    </div>
                    <div className="qpPickMeta">
                      {t.year} · {t.runtimeMin}m · {t.genres.slice(0, 2).join(' · ')}
                    </div>
                  </div>
                </div>
                <div className="qpPickActions">
                  <Button variant={idx === 0 ? 'primary' : 'secondary'} size="lg" onClick={() => play(t)}>
                    Play
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </section>
      ) : null}

      {step === 'swipe' && detailsOpen && lastTitleRef.current ? (
        <div className="qpModal" role="dialog" aria-modal="true" aria-label="Title details">
          <div className="qpModalBackdrop" onClick={() => setDetailsOpen(false)} />
          <div className="qpModalCard">
            <div className="qpModalTop">
              <div>
                <div className="qpModalTitle">{lastTitleRef.current.title}</div>
                <div className="qpModalMeta">
                  {lastTitleRef.current.year} · {lastTitleRef.current.runtimeMin}m ·{' '}
                  {lastTitleRef.current.maturity}
                </div>
              </div>
              <Button variant="ghost" onClick={() => setDetailsOpen(false)}>
                Close <span className="kbd">Esc</span>
              </Button>
            </div>
            <p className="qpModalSynopsis">{lastTitleRef.current.synopsis}</p>
          </div>
        </div>
      ) : null}
    </div>
  )
}

