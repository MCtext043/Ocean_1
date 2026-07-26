import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Button } from '../../components/ui/Button/Button'
import { track } from '../../lib/analytics'
import { getCatalog } from '../../store/catalog'
import type { CatalogTitle } from '../../store/catalog'
import './catalogPage.css'

export function CatalogPage() {
  const [q, setQ] = useState('')
  const nav = useNavigate()
  const all = useMemo(() => getCatalog(), [])
  const [showNudge, setShowNudge] = useState(false)
  const [nudgeTracked, setNudgeTracked] = useState(false)

  useEffect(() => {
    track('qp_entrypoint_shown', { source: 'catalog_top' })
  }, [])

  useEffect(() => {
    const onScroll = () => {
      const should = window.scrollY > 900 && !q.trim()
      setShowNudge(should)
      if (should && !nudgeTracked) {
        setNudgeTracked(true)
        track('qp_entrypoint_shown', { source: 'scroll_nudge' })
      }
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [nudgeTracked, q])

  const filtered = useMemo(() => {
    const query = q.trim().toLowerCase()
    if (!query) return all
    return all.filter((t) => t.title.toLowerCase().includes(query))
  }, [all, q])

  const rows = useMemo(() => {
    const available = all.filter((t) => t.availability)
    const byGenre = (g: string) => available.filter((t) => t.genres.some((x) => x.toLowerCase() === g))
    const trending = [...available].sort((a, b) => b.year - a.year).slice(0, 12)
    return [
      { title: 'Tonight picks', items: trending },
      { title: 'Comedy', items: byGenre('comedy').slice(0, 12) },
      { title: 'Thriller', items: byGenre('thriller').slice(0, 12) },
      { title: 'Family', items: byGenre('family').slice(0, 12) },
      {
        title: 'Adventure & Sci‑Fi',
        items: available
          .filter((t) => t.genres.some((x) => ['adventure', 'sci‑fi', 'sci-fi', 'fantasy'].includes(x.toLowerCase())))
          .slice(0, 12)
      }
    ].filter((r) => r.items.length >= 6)
  }, [all])

  function onQuickPickSolo() {
    track('qp_entrypoint_clicked', { source: 'catalog_top' })
    nav('/quick-pick')
  }

  function onPickTogether() {
    track('qp_entrypoint_clicked', { source: 'catalog_top', mode: 'group' })
    nav('/quick-pick?mode=group')
  }

  function onPlayFromCatalog(t: CatalogTitle) {
    track('qp_play_clicked', { from_qp: false, titleId: t.id })
    nav(`/watch/${encodeURIComponent(t.id)}`)
  }

  return (
    <div className="container">
      <section className="heroRow">
        <div className="heroCopy">
          <div className="heroEyebrow">Tonight</div>
          <h1 className="heroTitle">Quick Pick — 30 секунд до выбора</h1>
          <p className="heroSubtitle">
            Сузим ленту до 3–5 вариантов за один короткий раунд. Никаких “обучений” — только
            решение на сегодня.
          </p>
          <div className="heroActions">
            <Button variant="primary" size="lg" onClick={onQuickPickSolo}>
              Quick Pick
            </Button>
            <Button variant="secondary" size="lg" onClick={onPickTogether}>
              Pick together
            </Button>
          </div>
        </div>

        <div className="heroPoster" aria-hidden="true">
          <div className="heroPosterInner">
            <div className="heroPosterTop" />
            <div className="heroPosterBottom" />
          </div>
        </div>
      </section>

      <section className="searchRow" aria-label="Search">
        <label className="searchLabel" htmlFor="catalogSearch">
          Search
        </label>
        <input
          id="catalogSearch"
          className="searchInput focus-ring"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Type a title…"
        />
      </section>

      <section className="gridSection" aria-label="Catalog">
        {q.trim() ? (
          <>
            <div className="gridHeader">
              <div className="gridTitle">{`Results (${filtered.length})`}</div>
              {filtered.length === 0 ? (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    track('qp_entrypoint_clicked', { source: 'search_empty' })
                    nav('/quick-pick')
                  }}
                >
                  Try Quick Pick
                </Button>
              ) : null}
            </div>

            <div className="posterGrid">
              {filtered.map((t) => (
                <article key={t.id} className="posterCard">
                  <button
                    type="button"
                    className="posterBtn focus-ring"
                    onClick={() => onPlayFromCatalog(t)}
                  >
                    <div className="posterArt" data-seed={t.id}>
                      <div className="posterArtInner">
                        <div className="posterTitle">{t.title}</div>
                        <div className="posterMeta">
                          {t.year} · {t.runtimeMin}m
                        </div>
                      </div>
                    </div>
                    <div className="posterCaption">
                      <div className="posterCaptionTitle">{t.title}</div>
                      <div className="posterCaptionMeta">{t.genres.slice(0, 2).join(' · ')}</div>
                    </div>
                  </button>
                </article>
              ))}
            </div>
          </>
        ) : (
          <div className="rows">
            {rows.map((row) => (
              <section key={row.title} className="row" aria-label={row.title}>
                <div className="rowHeader">
                  <div className="rowTitle">{row.title}</div>
                  <div className="rowHint">Scroll →</div>
                </div>
                <div className="rowRail">
                  {row.items.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      className="railItem focus-ring"
                      onClick={() => onPlayFromCatalog(t)}
                    >
                      <div className="railPoster" data-seed={t.id}>
                        <div className="railPosterInner">
                          <div className="railPosterTitle">{t.title}</div>
                          <div className="railPosterMeta">{t.year}</div>
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              </section>
            ))}
          </div>
        )}
      </section>

      {showNudge ? (
        <div className="nudge" role="region" aria-label="Quick Pick nudge">
          <div className="nudgeInner">
            <div className="nudgeText">Stuck scrolling? Narrow to 5 options.</div>
            <Button
              variant="primary"
              size="md"
              onClick={() => {
                track('qp_entrypoint_clicked', { source: 'scroll_nudge' })
                nav('/quick-pick')
              }}
            >
              Quick Pick
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  )
}

