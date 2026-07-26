import { Link, useLocation, useParams } from 'react-router-dom'
import { Button } from '../../components/ui/Button/Button'
import { getTitleById } from '../../store/catalog'
import './watchPage.css'

export function WatchPage() {
  const { id } = useParams()
  const location = useLocation()
  const title = id ? getTitleById(id) : undefined
  const from = (location.state as { from?: string } | null)?.from

  if (!title) {
    return (
      <div className="container watch">
        <h1 className="watchTitle">Not found</h1>
        <Button to="/" variant="secondary">
          Back to catalog
        </Button>
      </div>
    )
  }

  return (
    <div className="container watch">
      <div className="watchGrid">
        <div className="watchPoster" data-seed={title.id}>
          <div className="watchPosterInner">
            <div className="watchPosterTitle">{title.title}</div>
            <div className="watchPosterMeta">
              {title.year} · {title.runtimeMin}m
            </div>
          </div>
        </div>

        <div className="watchBody">
          <div className="watchEyebrow">{from === 'qp' ? 'From Quick Pick' : 'Now playing'}</div>
          <h1 className="watchTitle">{title.title}</h1>
          <div className="watchMeta">
            {title.year} · {title.runtimeMin} min · {title.maturity} · {title.genres.join(' · ')}
          </div>
          <p className="watchSynopsis">{title.synopsis}</p>

          <div className="watchActions">
            <Button to="/" variant="secondary" size="lg">
              Back to catalog
            </Button>
            <Link className="watchLink focus-ring" to="/quick-pick">
              Quick Pick again →
            </Link>
          </div>
        </div>
      </div>
    </div>
  )
}

