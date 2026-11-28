# «Русская весна Донбасса» — цифровой архив «20:14» / «20:22»

Сайт выставочного проекта и CMS. Одно приложение на Payload CMS 3 + Next.js 16:
лендинги, админка (`/admin`), REST/GraphQL API (`/api`).

## Лендинги

| Версия | Что это | Код |
|---|---|---|
| 3D-лендинг (главная, `/`) | Тёмная «премиальная» версия: three.js-сцена, параллакс, частицы «20:14» | `cms/src/frontend/render.ts`, `cms/src/frontend/data.ts`, `cms/public/js/scene.js`, `cms/public/js/app.js`, `cms/public/css/style.css` |
| Классический лендинг (`/classic`) | Светлая «бумажная» версия: хронология, медиатека, первоисточники, карта | `cms/src/classic/render.ts`, `cms/public/classic/classic.css`, `cms/public/classic/design.css`, `cms/public/classic/classic.js`, `cms/public/classic/design.js` |
| Статический прототип | Первый вариант дизайна, без CMS | `prototype/` (`index.html`, `css/`, `js/`, `assets/`) |

Маршруты сайта отдаёт `cms/src/app/(frontend)/[[...path]]/route.ts`, приём заявок —
`cms/src/app/(frontend)/form/submit/route.ts`, карта — `cms/src/app/(frontend)/rv-tiles`.

## Как запустить

```bash
cd cms
npm ci
cp .env.example .env        # заполнить PAYLOAD_SECRET, DATABASE_URI
npm run seed                # тестовые материалы и учётки (см. .env)
npm run dev                 # http://localhost:3000 — 3D, /classic — бумажная версия
```

База: SQLite (`DATABASE_URI=file:./rv.db`) для локальной работы или Postgres для боевого
сервера. Подробности — `cms/README.md` и `cms/docs/`.

## Что не попадает в репозиторий

`node_modules`, `.next`, `uploads/` (медиатека, около 224 МБ), `.env`, `rv.db`, логи.
Медиатеку и базу разворачивают из CMS (`npm run seed`) или переносят отдельно.

## Деплой

`render.yaml` — Render: web-сервис `rusvesna-donbass-demo` + Postgres `rusvesna-donbass-db`.
