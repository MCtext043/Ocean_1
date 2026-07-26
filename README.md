# Ocean — Web MVP “Quick Pick”

Рабочий локальный Web MVP для онлайн-кинотеатра: “Quick Pick” уменьшает decision paralysis и сокращает time-to-play **без изменения ML/рекомендательных алгоритмов**.

## Запуск

```bash
npm install
npm run dev
```

Открой в браузере адрес из консоли (обычно `http://localhost:5173`).

## Что внутри (MVP)

### 1) Catalog (домашний экран)
- 3–5 рядов постеров (горизонтальные rail’ы)
- Поиск по названию
- Честные entry points:
  - верхний CTA “Quick Pick”
  - подсказка “Try Quick Pick” при пустом поиске
  - подсказка снизу после долгого скролла (“Stuck scrolling?”)

### 2) Solo Quick Pick (обязательный флоу)
1) Контекст (1 шаг, ≤10 сек): audience / mood / time / exclusions  
2) Swipe / keyboard: **10** карточек максимум (👍 / 👎 / 🤔), прогресс (3/10 и т.п.)  
3) Итог: shortlist **3–5**, выделенный #1 и большая кнопка **Play**
4) Действия: “Replace one option”, “Save shortlist”, “Back to catalog”

Keyboard на swipe-экране:
- `←` = No
- `→` = Yes
- `↑` = Maybe
- `Enter` = Details

### 3) Group (облегченный, 2P async по ссылке)
- Нажми “Pick together” → создай invite-link (локально) → открой ссылку во **второй вкладке**
- Второй участник делает **8** реакций
- Итог: общий shortlist
  - сначала “оба 👍”
  - затем “компромисс” (least-misery)
- Приватность: не показываем, кто как голосовал по конкретным тайтлам — только общий результат

Важно: это демо **без бэкенда**, поэтому group-сессии живут в `localStorage` на этом устройстве.

## Где менять каталог

Каталог лежит в `src/data/catalog.json`.

Формат тайтла:
- `id`, `title`, `year`, `runtimeMin`
- `genres[]`, `maturity`, `moodTags[]`
- `posterUrl` (в MVP используются локальные плейсхолдеры)
- `synopsis`
- `availability`

## Инструментация (обязательная)

События пишутся в:
- `console.log` (префикс `[track]`)
- `localStorage` буфер `qp_events_v1` (последние ~500 событий)

Ключевые события:
- `qp_entrypoint_shown`, `qp_entrypoint_clicked`
- `qp_context_set`
- `qp_swipe_yes/no/maybe`
- `qp_complete` (time_ms, swipes_count)
- `qp_play_clicked` (from_qp)
- `qp_exit_without_play`
- `qp_group_invite_created`, `qp_group_joined`, `qp_group_complete`

## Архитектура (коротко)

- Роутинг: `src/App.tsx`
- Catalog UI: `src/pages/CatalogPage/*`
- Quick Pick: `src/pages/QuickPickPage/*`
  - solo: `SoloQuickPick.tsx`
  - group: `GroupQuickPick.tsx`
- Скоуринг (сессионное “сужение” без ML): `src/lib/quickPick/scoring.ts`
- 2P async сессии: `src/lib/group/groupSession.ts`
- Трекинг: `src/lib/analytics.ts`
