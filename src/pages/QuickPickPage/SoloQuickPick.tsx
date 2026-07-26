import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Button } from '../../components/ui/Button/Button'
import { clearResumeCandidate, setResumeCandidate, track } from '../../lib/analytics'
import {
  applySignal,
  initWeights,
  scoreTitle,
  whyItFits,
  type QpContext,
  type Reaction
} from '../../lib/quickPick/scoring'
import { getCatalog } from '../../store/catalog'
import type { CatalogTitle } from '../../store/catalog'

const DEFAULT_CONTEXT: QpContext = {
  audience: 'solo',
  mood: 'any',
  time: 'any',
  excludeHorror: false,
  excludeSeries: true,
  excludeDocs: true
}

export function SoloQuickPick() {
  const nav = useNavigate()

  const catalog = useMemo(() => getCatalog().filter((t) => t.availability), [])
  const [step, setStep] = useState<'context' | 'swipe' | 'result'>('context')
  const [context, setContext] = useState<QpContext>(DEFAULT_CONTEXT)
  const [seen, setSeen] = useState<string[]>([])
  const [reactions, setReactions] = useState<Record<string, Reaction>>({})
  const [weights, setWeights] = useState(() => initWeights(DEFAULT_CONTEXT))
  const [shortlistIds, setShortlistIds] = useState<string[] | null>(null)
  const [detailsOpen, setDetailsOpen] = useState(false)
  const startedAtRef = useRef<number | null>(null)
  const playedRef = useRef(false)
  const lastTitleRef = useRef<CatalogTitle | null>(null)

  const maxSignals = 10

  const candidates = useMemo(() => {
    return catalog.filter((t) => {
      if (context.excludeSeries && t.type === 'series') return false
      if (context.excludeDocs && t.type === 'doc') return false
      if (context.excludeHorror && t.genres.some((g) => g.toLowerCase().includes('horror'))) return false
      if (context.time === 'upTo90' && t.runtimeMin > 90) return false
      if (context.time === 'upTo110' && t.runtimeMin > 110) return false
      return true
    })
  }, [catalog, context])

  const current: CatalogTitle | undefined = useMemo(() => {
    const remaining = candidates.filter((t) => !seen.includes(t.id))
    const ranked = [...remaining].sort(
      (a, b) => scoreTitle(b, context, weights) - scoreTitle(a, context, weights)
    )
    return ranked[0]
  }, [candidates, context, seen, weights])

  function start() {
    track('qp_context_set', { ...context, mode: 'solo' })
    setResumeCandidate('/quick-pick', `solo · ${maxSignals} signals`)
    startedAtRef.current = Date.now()
    setWeights(initWeights(context))
    setStep('swipe')
  }

  function swipe(r: Reaction) {
    if (!current) return
    setReactions((prev) => ({ ...prev, [current.id]: r }))
    setSeen((prev) => [...prev, current.id])
    setWeights((w) => applySignal(w, current, r))
    track(r === 'yes' ? 'qp_swipe_yes' : r === 'no' ? 'qp_swipe_no' : 'qp_swipe_maybe', {
      titleId: current.id,
      mode: 'solo'
    })

    const nextCount = seen.length + 1
    if (nextCount >= maxSignals) {
      const timeMs = startedAtRef.current ? Date.now() - startedAtRef.current : 0
      track('qp_complete', { time_ms: timeMs, swipes_count: nextCount, mode: 'solo' })
      clearResumeCandidate()
      setStep('result')
    }
  }

  const computedShortlist = useMemo(() => {
    const ranked = [...candidates]
      .filter((t) => reactions[t.id] !== 'no')
      .sort((a, b) => scoreTitle(b, context, weights) - scoreTitle(a, context, weights))
    const liked = ranked.filter((t) => reactions[t.id] === 'yes')
    const maybe = ranked.filter((t) => reactions[t.id] === 'maybe')
    const rest = ranked.filter((t) => !reactions[t.id])
    return [...liked, ...maybe, ...rest].slice(0, 5)
  }, [candidates, context, reactions, weights])

  const shortlist: CatalogTitle[] = useMemo(() => {
    if (!shortlistIds) return computedShortlist
    const byId = new Map(candidates.map((t) => [t.id, t]))
    return shortlistIds.map((id) => byId.get(id)).filter(Boolean) as CatalogTitle[]
  }, [candidates, computedShortlist, shortlistIds])

  function play(t: CatalogTitle) {
    track('qp_play_clicked', { from_qp: true, titleId: t.id, mode: 'solo' })
    clearResumeCandidate()
    playedRef.current = true
    nav(`/watch/${encodeURIComponent(t.id)}`, { state: { from: 'qp' } })
  }

  useEffect(() => {
    if (current) lastTitleRef.current = current
  }, [current])

  useEffect(() => {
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
  }, [current, detailsOpen, step, seen.length])

  useEffect(() => {
    return () => {
      if (playedRef.current) return
      if (startedAtRef.current !== null) track('qp_exit_without_play', { mode: 'solo' })
    }
  }, [])

  useEffect(() => {
    if (step === 'result') setShortlistIds(computedShortlist.map((t) => t.id))
  }, [computedShortlist, step])

  return (
    <div className="container qp">
      <div className="qpTop">
        <div>
          <div className="qpEyebrow">Solo Quick Pick</div>
          <h1 className="qpTitle">Quick Pick</h1>
        </div>
        <Button to="/" variant="ghost">
          Back
        </Button>
      </div>

      {step === 'context' ? (
        <section className="qpCard" aria-label="Context">
          <div className="qpCardTitle">Just enough context (≤10s)</div>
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
            <Button variant="primary" size="lg" onClick={start} disabled={candidates.length === 0}>
              Start · {maxSignals} signals
            </Button>
          </div>
        </section>
      ) : null}

      {step === 'swipe' ? (
        <section className="qpSwipe" aria-label="Swipe">
          <div className="qpProgress">
            <div className="qpProgressText">
              {Math.min(seen.length + 1, maxSignals)}/{maxSignals}
            </div>
            <div className="qpProgressBar" role="progressbar" aria-valuenow={seen.length} aria-valuemin={0} aria-valuemax={maxSignals}>
              <div
                className="qpProgressBarFill"
                style={{ width: `${Math.round((seen.length / maxSignals) * 100)}%` }}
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
              <div className="qpWhy">Fits tonight because: {whyItFits(current, context, weights)}</div>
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
              <div className="qpEmptyTitle">Nothing left.</div>
              <Button variant="secondary" to="/">
                Back to catalog
              </Button>
            </div>
          )}
        </section>
      ) : null}

      {step === 'result' ? (
        <section className="qpResult" aria-label="Shortlist">
          <div className="qpResultHeader">
            <div>
              <div className="qpCardTitle">Shortlist</div>
              <div className="qpResultSub">3–5 options you can play now.</div>
            </div>
            <div className="qpResultButtons">
              <Button
                variant="ghost"
                onClick={() => {
                  setReactions({})
                  setSeen([])
                  setShortlistIds(null)
                  setStep('context')
                }}
              >
                Restart
              </Button>
              <Button variant="secondary" to="/">
                Back to catalog
              </Button>
            </div>
          </div>

          <div className="qpShortlist">
            {(shortlist.length ? shortlist : candidates.slice(0, 3)).map((t, idx) => (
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

          <div className="qpResultFooter">
            <Button
              variant="ghost"
              onClick={() => {
                const base = shortlistIds ?? computedShortlist.map((t) => t.id)
                const used = new Set(base)
                const next = [...candidates]
                  .filter((c) => !used.has(c.id) && reactions[c.id] !== 'no')
                  .sort((a, b) => scoreTitle(b, context, weights) - scoreTitle(a, context, weights))[0]
                if (!next) return
                const replaced = [...base]
                replaced[replaced.length - 1] = next.id
                setShortlistIds(replaced)
              }}
            >
              Replace one option
            </Button>
            <Button
              variant="ghost"
              onClick={() => {
                try {
                  const key = 'qp_saved_shortlists_v1'
                  const raw = localStorage.getItem(key)
                  const arr = raw ? (JSON.parse(raw) as unknown[]) : []
                  const ids = (shortlistIds ?? computedShortlist.map((t) => t.id)).slice(0, 5)
                  arr.unshift({ ts: Date.now(), ids, mode: 'solo' })
                  localStorage.setItem(key, JSON.stringify(arr.slice(0, 50)))
                  track('qp_shortlist_saved', { mode: 'solo', count: ids.length })
                } catch {
                  // ignore
                }
              }}
            >
              Save shortlist
            </Button>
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
            <div className="qpModalWhy">
              Fits tonight because: {whyItFits(lastTitleRef.current, context, weights)}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  )
}

