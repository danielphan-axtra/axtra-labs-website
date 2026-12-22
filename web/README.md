# Axtra Labs — Next.js site

`web/` is the source of truth for the deployed site. The HTML files at the repo root are a legacy static snapshot. `web/scripts/migrate-html.py` is disabled so it cannot copy that snapshot, including retired generated case studies, back over `web/content`.

Case studies are hand-written in `web/content/<slug>.html`, registered in `web/lib/pages.ts`, and routed from `web/app/<slug>/page.tsx`.

```bash
# Assets only, when images under /assets change:
rsync -a --delete assets/ web/public/assets/
cp -f assets/css/*.css web/styles/

# Run Next.js
cd web
npm install
npm run build && npm run start
# → http://localhost:3000
```

Shared chrome (header/footer/nav drawer) lives in `components/`. Page bodies are HTML fragments in `content/` rendered via `HtmlPage`. Homepage is React in `app/page.tsx` with styles from `styles/home.css` (synced from `index.html`).

### Performance / SEO
- Effects are code-split (`ClientEffects`; home industries only on `/`).
- Metadata via `lib/seo.ts` (`pageMeta`) + JSON-LD in layout.
- AI-agent index: `/llms.txt`, `/llms-full.txt`, `/sitemap.xml`, `/robots.txt`.

### Site assistant
A sitewide AI assistant answers from published page content. Copy `.env.example` to `.env.local` and set `ANTHROPIC_API_KEY`. Optional: `ANTHROPIC_MODEL` (default `claude-haiku-5-5`). Chat leads are sent as an internal notice to a Google Apps Script web app when `LEAD_WEBHOOK_URL` and `LEAD_WEBHOOK_SECRET` are set. The script emails `contact@axtralabs.com`. The visitor is never emailed. For UI-only local checks, `CHAT_MOCK=1` returns labeled mock answers and `LEAD_MOCK=1` records leads without sending email. Run `npm test` for assistant policy checks.

### Deploy
See [DEPLOY.md](./DEPLOY.md) — Vercel Root Directory must be `web`, with `NEXT_PUBLIC_SITE_URL=https://axtralabs.com`.
