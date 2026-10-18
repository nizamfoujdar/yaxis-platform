# Design Map

## Spacing Scale
`6 · 8 · 10 · 16 · 24 · 28 · 40 · 64 · 80 · 96 · 128` px
- Type rhythm lives on 6/8/10px (10px is the single most frequent gap: 18x on `/guides`)
- Section breaks jump to 64-96px with nothing in between
- Container padding `80px 24px`; footer offset `margin-top: 96px`
- Method: Tailwind `gap-*` for layout, bottom-margin for type (`h2` 8px, `p` 16px)

## Font Hierarchy
| Role | Size | Weight | Family | Notes |
|---|---|---|---|---|
| Hero (homepage) | 64px | 600 | `-apple-system` | centered, `.hero-ocean` only |
| H1 (inner pages) | 60px | 300 | Fraunces | line-height 1.0, italic emphasis span |
| H2 | 30px | 400 | Fraunces | |
| H3 | 20-24px | 400 | Fraunces | |
| Body | 11px | 400 | Archivo | line-height 1.5 |
| Kicker label | 10-11px | 400 | Archivo | `letter-spacing: 0.35em`, uppercase, terra/gold |

No modular ratio - display (60) to next step (<=30) is a 2-3x cliff, then everything compresses into 15/13/11.

## Color Palette

**Inner pages (site-wide "Heritage Ink & Gold")**

| Role | Hex |
|---|---|
| Background (paper) | `#f5f0e6` |
| Text / dark bands | `#0c1f1a` (green-black, 165 deg hue - not neutral) |
| Editorial accent | `#c9a24b` -> `#e3c477` |
| Active / CTA | `#b3603f` (terra) |
| Contact (one button) | `#25d366` |

**Homepage only ("Ocean Depths", `.hp` scope)**

| Role | Hex |
|---|---|
| Background | `#1a2332` |
| Accent (on navy / on cream) | `#4fb5b5` / `#1e5e5e` |
| Soft accent | `#a8dadc` |

Muted greys are ink at 45-80% alpha (`color-mix`) - never pure grey.

## Image Ratios
- Project card: **2.5:1** (288x115px)
- Hero: no raster image - full-bleed animated SVG skyline
- Listing pages: imagery largely absent; content-first

## Component Tokens
- **Radius**: `0px` (cards, inputs, buttons, images) - `9999px` (chips, tags, carousel arrow) - `28px` (homepage panels/nav only)
- **Border**: `1px solid rgb(12 31 26 / 20%)` - the primary elevation device on inner pages
- **Shadow**: none on inner pages; homepage nav `0 8px 30px -12px rgba(26,35,50,.45)`; homepage panels `0 24px 64px -20px rgba(0,0,0,.55)`
- **Grid**: container `1280px` (`1430px` homepage), padding `80px 24px`; card grids 2-4 columns contextual, gutter `24px` (`/projects`) / `40px` (`/guides`)
- **Motion**: scroll-reveal `opacity + transform`, `0.9s cubic-bezier(0.2,0.7,0.2,1)`; hover `color/bg/border 0.15s`; `prefers-reduced-motion` disables all
- **Focus**: browser default `:focus` - no custom `:focus-visible` ring
- **Repeated units**: kicker -> Fraunces H1 (with italic span) -> dek stack; pill filter row (border -> ink-fill active); flat bordered card; ink ticker + ink footer bookends

---

# Taste DNA

### Elevation by border, not shadow
- **Trigger**: When inner pages needed to group project data, guides, and reviews into scannable units.
- **Decision**: A 1px low-alpha ink border on a flat cream surface - over the drop-shadowed floating card that almost every proptech listing uses.
- **Reason**: A due-diligence tool earns trust by looking like a printed record, not a storefront. Floating cards imply "offer"; flat bordered rows imply "document".
- **Evidence**: `/projects` card is `border: 1px solid --ink/20%`, `box-shadow: none`; one generic shadow instance exists on an entire page; the rounded-and-shadowed card detector returned `[]`; card ratio is a flat 2.5:1 at radius `0px`.

### Letterform carries rank, size stays put
- **Trigger**: When a data-dense buyer's tool needed obvious hierarchy without pushing body copy off the viewport.
- **Decision**: A Fraunces-serif / Archivo-grotesque split with body locked at 11px/400 - over a single-family ramp that scales headings and body together.
- **Reason**: Readers register "this is a heading" from the shape of a serif before they judge its size, so body text can stay small and dense and still feel navigable.
- **Evidence**: Archivo 106 nodes vs Fraunces 8 on `/guides`; H1 is 60px and body is 11px with almost no sizes between; weight is 400 on 76 of 83 text nodes; H1 line-height 1.0 against body 1.5.

### Radius is binary and it means something
- **Trigger**: When chips, tags, buttons, cards, and inputs all needed a corner treatment.
- **Decision**: Exactly two radii - `9999px` or `0px` - over a graduated 4/8/12px soft-radius scale.
- **Reason**: When only pills are round, roundness becomes a dependable signal for "interactive / toggleable", and square edges quietly read as "content".
- **Evidence**: `/projects` radii list is `9999px` x13 and nothing else; cards, inputs, and images all render `0px`; the one `28px` soft radius lives only inside the walled-off `.hp` homepage theme.

### The homepage is a different product on purpose
- **Trigger**: When the marketing homepage and the tool pages had opposing jobs - seduce a stranger vs. inform a buyer.
- **Decision**: A full second theme on the homepage - navy ground, teal accents, system font, `28px` radius, navy-tinted shadows, scoped behind `.hp` - while every inner page rejects all of it (cream, Fraunces, `0px` radius, no shadow).
- **Reason**: Someone deciding whether to trust you needs warmth and depth; someone comparing four projects needs a quiet document. One look forced on both would shortchange whichever page matters more that day.
- **Evidence**: homepage is 51% navy `#1a2332` by area vs 0% navy on inner pages; homepage radius `28px` + shadow `rgba(26,35,50,.45)` vs inner radius `0/9999px` + no shadow; homepage hero H1 in `-apple-system` 64px vs inner H1 in Fraunces 60px; the theme is switched by applying `.hp` to the nav, ticker, and footer wrappers per-route.
