# maxguerois.com — Claude Instructions

## Project
Personal hub for Max Guerois. Astro SSG, deployed on Vercel.

## Knowledge bridge
Source-of-truth for biomarker numbers, Lucis legal/copy rules, and voice profile lives in `~/claude_code/max-ai/wiki/`. Before editing copy that references health data, Lucis, or anything tonal, load:
- `wiki/health/biometrics/*` and `wiki/health/profile.md` — current biomarker values (VO2Max, RHR, weight, body fat, FEV1, bio age, pace of aging)
- `wiki/ventures/lucis/legal.md` — confidentiality clause: **never publish exact Lucis ARR or operational volume figures**
- `wiki/ventures/lucis/_index.md` — Lucis positioning principles (when these conflict with `legal.md`, **legal wins**)
- `~/claude_code/mstack/max-voice/references/voice-profile.md` — voice ground truth; run `/voice-review` on non-trivial copy
See `~/claude_code/max-ai/wiki/ventures/projects/personal-website.md` for the full edit workflow and rolling shipped log.

## Voice & Content Pillars
**This is the most important section. Every piece of content must follow these rules.**

1. **No jargon. Ever.** Longevity and health science is full of technical terms (DunedinPACE, PhenoAge, VO₂Max, HRV, etc.). On this site, we translate everything into plain language that anyone can understand. "Aging 26% slower than average" not "DunedinPACE 0.74". Technical terms can appear in data tables and biomarker pages as labels, but never in headlines, intros, or descriptions without a plain-language explanation next to them.
2. **Accessible to everyone.** A 16-year-old with no science background should be able to read any page and understand it. If a sentence requires domain knowledge to parse, rewrite it.
3. **Actionable.** Every experiment and protocol should give the reader something they can do today. Not theory — practice. "I reduced caffeine to 1 cup" not "caffeine modulation impacts adenosine receptor sensitivity".
4. **Honest over impressive.** Show real numbers, real timelines, real failures. Don't cherry-pick results or overstate effects. If something didn't work, say so.
5. **Warm, not clinical.** The tone is a friend explaining what they learned — not a doctor prescribing. First person, conversational, human.

## Design System
**Always read DESIGN.md before making any visual or UI decisions.**
All font choices, colors, spacing, and aesthetic direction are defined there.
Do not deviate without explicit user approval.

Key tokens:
- Accent color: `#c4934a` (amber) — used for numbers, hover arrows, CTAs
- Fonts: Cormorant Garamond (display) + DM Sans (body)
- Max width: 620px single column
- Dark mode bg: `#0f0e0c` (warm, not cold)

## Stack
- Framework: Astro (static output)
- Content: `.astro` pages for complex HTML, `.mdx` for future markdown experiments
- Styles: **`public/styles/`** — `global.css`, `article.css`, `nav.css`. Ce sont les
  fichiers SERVIS, référencés en `<link href="/styles/...">` par `Layout.astro` et
  `ArticleLayout.astro`. Les copies sous `src/styles/` ne sont plus chargées par aucune
  page : une règle écrite là-bas ne s'applique nulle part (vérifié le 27/09, `.footer-mail`
  rendue en bleu de navigateur tant qu'elle vivait dans `src/`).
- Deploy: Vercel, `astro build`, output → `dist/`

## File Structure
```
src/
  components/Navbar.astro
  layouts/Layout.astro          ← base layout (head, GA4, navbar, fonts)
  layouts/ArticleLayout.astro   ← article pages (extends Layout)
  pages/
    index.astro
    newsletter.astro              ← newsletter hub / archive (/newsletter)
    newsletter/                   ← individual articles (/newsletter/<slug>)
      sleep.astro
      testosterone.astro
      supplements.astro
      max-biomarkers.astro
      health-os.astro
      my-genome.astro
      lucis-chapter.astro
    fr/                           ← French mirror (/fr/newsletter/<slug>)
  styles/
    global.css
    article.css
    nav.css
public/                         ← static assets (images, favicons)
  .well-known/security.txt      ← security contact (RFC 9116)
```

## Analytics
GA4 ID: `G-DR1W1B2VV5` — defined once in Layout.astro

## Newsletter
Own stack since 2026-08-26. beehiiv is gone: no embed, no iframe, no beehiiv host in the CSP.

- **Capture:** `NewsletterEmbed.astro`, a native same-origin `<form>` posting to
  `/api/subscribe` (the site's only non-prerendered route). Placed at the bottom of both
  homepages, both newsletter indexes, every article footer, and inside `SubscribeModal`.
- **Source of truth:** Supabase `mg_subscribers`. A signup is never lost to a send failure;
  the route records `sync_error` and still answers 200.
- **Sending:** Resend. The welcome email's HTML is authored in `src/lib/welcome-email.ts`,
  then published to Resend template `e9a1310c` — the route sends by template ID, so editing
  the file alone changes nothing until the template is republished. The SUBJECT, by contrast,
  lives in the code and does need a deploy.
- **Sender:** `hi@maxguerois.com`. Not `bonjour@`, which is not routed by Cloudflare Email
  Routing (a probe to it bounced on 2026-08-27) while the mail invites people to reply.
- **Unsubscribe:** `/api/unsubscribe`, HMAC-signed links, plus the `List-Unsubscribe` pair
  Gmail and Yahoo require of bulk senders.
- **Telegram:** every signup posts one line to the admin chat, from `src/lib/telegram.ts`.
  Both credentials also live in max-ai's creds file on the VPS, and that duplication is
  how the production token silently drifted to an invalid value on 2026-08-29, dropping
  every notification AND every send-failure alert for hours. `/api/health` now reports
  whether the channel actually works, and the VPS health check reads it every 3 hours
  with its OWN Telegram credentials. Never move that watcher into this repo: its value
  is that it does not share the failure.
- **Anti-bot:** Cloudflare Turnstile, in front of the route, since November 2026.
  Three layers now, in this order: honeypot, 5-per-hour rate limit per IP hash, then
  the token. Server half in `src/lib/turnstile.ts`, client half in
  `TurnstileGate.astro` (rendered once from Layout, used by BOTH NewsletterEmbed and
  PeptidesLanding — /ig/quijesuis posts to the same route and would break if it were
  left out). Needs `PUBLIC_TURNSTILE_SITE_KEY` **and** `TURNSTILE_SECRET_KEY`: one
  without the other is a 'partial' state that does NOT enforce, logs loudly, and is
  reported by `/api/health`. The site key is read at BUILD time, so changing it needs
  a deploy. Verification FAILS CLOSED, unlike the rate limiter next door: a Cloudflare
  outage stops signups until it ends, or until both variables are removed.
- **Tests:** `test/api/`, `test/components/`, `npm test`.

## Adding a new article
1. Create `src/content/experiments/new-slug.json` with schema fields (title, tagline, category, date, slug, ogImage). `slug` is the bare name (e.g. `sleep`), no folder prefix.
2. Create `src/pages/newsletter/new-slug.astro` using `ArticleLayout` (and `src/pages/fr/newsletter/new-slug.astro` for the FR mirror)
3. It appears automatically on the homepage + /newsletter via `getCollection()`, linked as `/newsletter/<slug>`
4. If the article previously lived at an old URL, add a 301 in `vercel.json` `redirects` and a `<url>` entry in `public/sitemap.xml`

## Citations
- Every factual health, science, legal, statistical, or regulatory claim in an article needs an inline numeric citation, for example `[1]`, immediately after the claim.
- The endmatter must use a matching numbered `Sources` list. Never leave sources as an unnumbered list or as a source dump disconnected from the copy.
- Keep the French and English mirrors on the same source numbering. Do not infer a legal claim: link the primary official source.

## Newsletter broadcast (Resend) — format maison

Le broadcast reprend l'article, il ne le résume pas autrement. Mêmes sections, même ordre,
même longueur. Ce qui suit est obligatoire, à appliquer sans qu'on ait à le redemander.

- **Citations numérotées, comme sur le site.** Chaque affirmation factuelle porte un appel
  `[1]` en exposant, lié directement à l'URL de la source (il n'y a pas d'ancre interne dans
  un email). La liste `Sources` en pied reprend la même numérotation, préfixée `[1]`, `[2]`.
  La numérotation est identique à celle de l'article.
- **Gras sémantique.** Les chiffres, les noms d'essais, les molécules et la phrase-clé de
  chaque section passent en `<strong>`. Un email se lit en diagonale ; le gras est le seul
  repère de lecture.
- **Nommer la molécule et le dosage.** Quand on cite un essai clinique, préciser entre
  parenthèses la molécule et la dose, et le nom commercial correspondant. Exemple :
  « sémaglutide 2,4 mg par semaine, le dosage de Wegovy ».
- **Listes à puces en tableau, jamais en `<ul>`.** Une ligne par puce, `<td width="18">` pour
  le bullet en `#c4934a`, `<td>` pour le texte. Les `<ul>` ne se rendent pas pareil d'un
  client à l'autre.
- **Signature en deux lignes**, toujours la même :
  « En attendant la prochaine découverte, portez-vous bien. » puis « Max Guerois ».
- **P.S. Instagram** juste après la signature, dans un encart `#faf8f4` :
  « Au fait, je me lance sur Instagram. Vous pouvez me suivre ici : @maxguerois »,
  lié à https://www.instagram.com/maxguerois/
- **Ordre du pied de page**, non négociable : signature, P.S., filet noir, lien vers
  l'article, sources numérotées, puis le disclaimer dans son propre bloc gris.
- **Expéditeur** `Max Guerois <hi@maxguerois.com>`, segment « maxguerois.com — L'actu peptides ».
- Un broadcast programmé n'est plus éditable dans Resend. Tout relire avant de programmer.

## Security
- HTTP headers: `vercel.json` sets CSP, X-Frame-Options, X-Content-Type-Options, Referrer-Policy, Permissions-Policy
- CSP `img-src` includes `https://*.gstatic.com` for Google favicon redirects used by the homepage “Ask AI” icons.
- **External images:** `npm run build` runs `scripts/check-csp-img-src.mjs`, which fails if any `<img src="https://...">` in `src/**/*.astro` uses a host not listed in `img-src`. Prefer assets under `public/` to avoid widening CSP. GitHub Actions runs the same `npm run build` on PRs and `main`.
- Third-party frames: `frame-src` allows `https://challenges.cloudflare.com` and
  NOTHING ELSE. It was `'none'` until Turnstile arrived (see Newsletter below), and
  Cloudflare requires both that and `script-src` for the widget — without `frame-src`
  only the INTERACTIVE challenge breaks, which is invisible until someone cannot
  subscribe. `npm run build` fails if either is missing. Do not widen it further, and
  do not touch `form-action 'self'`: the newsletter form is same-origin and no embed
  comes back.
- Security contact: `public/.well-known/security.txt`

## Prompt/LLM changes
No LLM integration in this project.
