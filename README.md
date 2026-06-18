# AddDays — Longevity Score

**AddDays** (adddays.com) is a bilingual (TH/EN) web app that estimates how a
person's lifestyle, body metrics, mind and prevention habits affect their
**life expectancy**, returns a **0–100 Longevity Score**, and gives a ranked,
evidence-based plan showing **how many days each behaviour change could add**.

## What it does

1. **3-minute assessment** across 7 sections (basics, movement, nutrition,
   body & vitals, sleep, mind & social, prevention).
2. **Longevity Score (0–100)** built on the AHA *Life's Essential 8* framework
   plus extended longevity domains, shown as a gauge + 6-axis radar.
3. **Estimated lifespan** — a life-table baseline adjusted by each modifiable
   factor (with diminishing-returns compression so stacked effects stay real).
4. **Life-extension plan** — each suboptimal habit gets a `+X days` estimate of
   the potential gained by fully optimising it, ranked by impact.

No sign-up. Everything runs client-side; answers persist in `localStorage`.

## Scientific basis

Effect sizes are informed by published epidemiology — see the in-app
**Method & references** panel and the header comment in
[`assets/js/engine.js`](assets/js/engine.js). Key sources: Life's Essential 8
(Lloyd-Jones 2022), Food4HealthyLife (Fadnes 2022), Moore 2012 (activity),
Jha 2013 (smoking), Prospective Studies Collaboration 2009 (BMI), ERFC
(diabetes), Holt-Lunstad (social), Cappuccio (sleep).

**It is an educational estimate, not a medical diagnosis.**

## Stack

Pure static — vanilla HTML/CSS/JS, zero dependencies, no build step.
Deploys as-is to **Cloudflare Pages** (root = build output).

```
adddays/
├── index.html
├── assets/
│   ├── css/style.css
│   └── js/
│       ├── engine.js   # scoring model (single source of truth: schema + science)
│       ├── app.js      # wizard, charts, results rendering
│       ├── i18n.js     # UI chrome strings (TH/EN)
│       └── icons.js    # line-minimal Lucide-style SVG icons
└── README.md
```

The question schema lives in `engine.js` (`SECTIONS`) and drives **both** the
form and the scoring, so adding a factor is a one-place change.

## Run locally

Any static server, e.g.:

```bash
npx serve .
# or
python -m http.server 8080
```

## Deploy (Cloudflare Pages)

- Framework preset: **None**
- Build command: *(empty)*
- Build output directory: `/`

## Roadmap (v2+)

- Accounts + longitudinal tracking (score over time)
- Connect wearables / lab imports for objective biomarkers
- Age-scaled diet coefficients (full Fadnes age curves)
- Localised life tables per country
