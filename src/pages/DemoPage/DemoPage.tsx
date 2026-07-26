import { Link } from 'react-router-dom'
import { Button } from '../../components/ui/Button/Button'
import './demoPage.css'

export function DemoPage() {
  return (
    <div className="container demo">
      <h1 className="demoTitle">/demo</h1>
      <p className="demoText">
        Это страница-памятка для MVP: быстрые ссылки на основные экраны и подсказки по управлению.
      </p>

      <div className="demoGrid">
        <div className="demoCard">
          <div className="demoCardTitle">Catalog</div>
          <div className="demoCardText">Домашний экран с постерами + быстрые entry points.</div>
          <Button to="/" variant="secondary">
            Open catalog
          </Button>
        </div>

        <div className="demoCard">
          <div className="demoCardTitle">Solo Quick Pick</div>
          <div className="demoCardText">Контекст → 8–12 реакций → shortlist 3–5.</div>
          <Button to="/quick-pick" variant="primary">
            Start Solo
          </Button>
        </div>

        <div className="demoCard">
          <div className="demoCardTitle">2P async</div>
          <div className="demoCardText">Создай ссылку, открой во второй вкладке, соберите общий shortlist.</div>
          <Button to="/quick-pick?mode=group" variant="secondary">
            Pick together
          </Button>
        </div>
      </div>

      <div className="demoHint">
        Keyboard on swipe screen: <span className="kbd">←</span> No · <span className="kbd">→</span>{' '}
        Yes · <span className="kbd">↑</span> Maybe · <span className="kbd">Enter</span> Details
      </div>

      <div className="demoHint">
        Если нужен deep-link для группы — он появится после “Pick together” (будет параметр{' '}
        <code className="demoCode">?session=...</code>).
      </div>

      <div className="demoFoot">
        <Link className="demoLink focus-ring" to="/">
          ← Back
        </Link>
      </div>
    </div>
  )
}

