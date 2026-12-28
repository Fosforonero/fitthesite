# FitMesh UI, Funnel & Copy Anti-AI-Slop Rules

> Practical rules distilled from `pbakaus/impeccable`, `Leonxlnx/taste-skill`,
> `Nutlope/hallmark`, and `emilkowalski/skills`, adapted to FitMesh's design
> system and governance. Complements `docs/blog-style-guide.md` and
> `.fitmesh/governance/standards/` (which always take precedence if stricter).

## 1. Visual & Layout Craft (`impeccable`, `hallmark`)

- **No generic template hero aesthetic:** avoid purple/indigo-to-blue gradients, vague glowing orbs without meaning, or identical rounded-icon 3-column filler grids. Stick to FitMesh tokens (`brand-aqua`, `brand-green`, `bg-card`, `text-primary`, `text-secondary`, `divider`).
- **No nested card-in-card clutter:** one surface elevation per logical group. Separate internal sub-blocks with whitespace, hairlines, or subtle pills rather than boxes inside boxes inside boxes.
- **Real proof over stock clichés:** prefer verified app screenshots, clear comparison tables, official documentation links, and concrete limits over abstract adjectives or generic stock mockups.
- **Typographic hierarchy & breathing room:** one clear H1 per page, crisp display headings, short readable paragraphs (2 to 4 lines), generous spacing between sections.

## 2. Landing & Funnel Discipline (`taste-skill`)

- **Answer immediately above the fold:** the top viewport must state (a) what FitMesh does on Android and iPhone, (b) who it is for, and (c) what happens after clicking the button.
- **One primary action group per viewport:** avoid button soup. Pair the store buttons with at most 1 to 2 quiet secondary text links (e.g. `/pricing`, `/integrations`).
- **Real friction reducers only:** state the real terms clearly (14-day free trial, no charge during the trial, store-managed pricing, zero ads, honest platform limits). Never use fake countdowns, invented social proof, or aggressive popups.
- **Time-sensitive commercial notices must self-expire:** wrap pre-change pricing notices in `PriceChangeNotice` / `PriceChangeGate` so they vanish automatically at the exact cutoff timestamp. Never hardcode `€` amounts on surfaces where store-localized pricing applies.

## 3. Motion & Interaction Polish (`emilkowalski/skills`)

- **Restrained transitions only:** stick to `150ms–250ms ease-out` for color, border, opacity, and subtle hover shifts.
- **Respect reduced motion:** add `motion-reduce:transition-none` on interactive transitions when customizing motion.
- **Zero decorative distraction:** no gratuitous bounce, infinite pulse on static CTAs, parallax scroll hijacking, or auto-playing animations.

## 4. Copy & SEO / GEO / AEO / JSON-LD Anti-Slop

- **Answer in sentence 1:** never open with *"In questo articolo vedremo..."* or generic fluff.
- **Zero em dashes (`—`):** use commas, colons, parentheses, or shorter sentences.
- **Ban filler phrases:** cut *"nel mondo di oggi"*, *"in conclusione"*, *"esperienza più fluida"*, *"senza soluzione di continuità"*, *"è importante notare che"*, and empty triads of adjectives.
- **Sources & limits inline:** link verified official docs right next to the claim they support, and state limits in the same section.
- **JSON-LD mirrors visible HTML:** `BlogPosting`, `BreadcrumbList`, and `FAQPage` must reflect real headings, dates, authors, images, and visible Q&A only. Never add hidden FAQs solely for markup.
- **Title length discipline:** keep `<title>` at or under 60 characters (`seoTitle` at or under 48 characters when appending ` · FitMesh`).

## 5. Pre-PR Self-Review Checklist

- [ ] No generic template look, nested box soup, or decorative filler grid?
- [ ] First screen states value, platform scope (Android vs iPhone), and next step?
- [ ] Real friction reducers only, zero fake urgency or hardcoded prices where forbidden?
- [ ] Subtle transitions (`150–250ms`) honoring `prefers-reduced-motion`?
- [ ] Zero em dashes (`—`), answer in sentence 1, official links verified live?
- [ ] Titles `<= 60c` and JSON-LD strictly derived from visible content?
