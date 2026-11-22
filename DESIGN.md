---
schema: design.md/v1
name: CEDT Local Grader
version: 1.0.0
description: >-
  Offline C++17 Data Structures local judge and grading workbench inspired by
  Nattee's Cafe Grader. Built on a calm, matte dark-mode surface hierarchy,
  zero-pill metadata discipline, tabular monospace verdicts, and three switchable
  palettes (Default Graphite, Catppuccin Mocha, and Rosé Pine).
default_theme: default
themes:
  default:
    label: Default Graphite
    mode: dark
    surfaces:
      deep: "#0f0f10"
      gutter: "#111112"
      base: "#141415"
      surface: "#19191b"
      elevated: "#232325"
      hover: "#2b2b2e"
    text:
      primary: "#ededed"
      strong: "#d4d4d8"
      secondary: "#a1a1a6"
      muted: "#85858b"
      faint: "#76767d"
      subtle: "#5b5b62"
    borders:
      subtle: "rgba(237, 237, 237, 0.06)"
      default: "rgba(237, 237, 237, 0.08)"
      strong: "rgba(237, 237, 237, 0.12)"
    semantic:
      accent_pass: "#4cc38a"
      warning_tle: "#e5a03c"
      danger_wa_ce: "#e5484d"
      danger_soft: "#f3b0b2"
      runtime_error: "#eb6f92"
      memory_limit: "#b794f4"
    cta:
      background: "#ededed"
      hover: "#ffffff"
      foreground: "#0f0f10"
    syntax:
      keyword: "#d8a657"
      type: "#7daea3"
      string: "#a9b665"
      comment: "#76767d"
      preproc: "#c997c6"
      number: "#e78a4e"
      plain: "#e6e6e8"
  catppuccin-mocha:
    label: Catppuccin Mocha
    mode: dark
    surfaces:
      deep: "#11111b"
      gutter: "#141421"
      base: "#181825"
      surface: "#1e1e2e"
      elevated: "#313244"
      hover: "#45475a"
    text:
      primary: "#cdd6f4"
      strong: "#bac2de"
      secondary: "#a6adc8"
      muted: "#9399b2"
      faint: "#7f849c"
      subtle: "#6c7086"
    borders:
      subtle: "rgba(205, 214, 244, 0.06)"
      default: "rgba(205, 214, 244, 0.10)"
      strong: "rgba(205, 214, 244, 0.16)"
    semantic:
      accent_pass: "#a6e3a1"
      warning_tle: "#f9e2af"
      danger_wa_ce: "#f38ba8"
      danger_soft: "#f5c2e7"
      runtime_error: "#fab387"
      memory_limit: "#cba6f7"
    cta:
      background: "#cba6f7"
      hover: "#d8bcfa"
      foreground: "#11111b"
    syntax:
      keyword: "#cba6f7"
      type: "#89b4fa"
      string: "#a6e3a1"
      comment: "#6c7086"
      preproc: "#f5c2e7"
      number: "#fab387"
      plain: "#cdd6f4"
  rose-pine:
    label: Rosé Pine
    mode: dark
    surfaces:
      deep: "#151320"
      gutter: "#171522"
      base: "#191724"
      surface: "#1f1d2e"
      elevated: "#26233a"
      hover: "#312d49"
    text:
      primary: "#e0def4"
      strong: "#d4d1ec"
      secondary: "#908caa"
      muted: "#8b86a6"
      faint: "#7d7896"
      subtle: "#6e6a86"
    borders:
      subtle: "rgba(224, 222, 244, 0.06)"
      default: "rgba(224, 222, 244, 0.10)"
      strong: "rgba(224, 222, 244, 0.16)"
    semantic:
      accent_pass: "#9ccfd8"
      warning_tle: "#f6c177"
      danger_wa_ce: "#eb6f92"
      danger_soft: "#f3a6bc"
      runtime_error: "#ebbcba"
      memory_limit: "#c4a7e7"
    cta:
      background: "#ebbcba"
      hover: "#f2ccc9"
      foreground: "#191724"
    syntax:
      keyword: "#ebbcba"
      type: "#9ccfd8"
      string: "#f6c177"
      comment: "#6e6a86"
      preproc: "#c4a7e7"
      number: "#eb6f92"
      plain: "#e0def4"
typography:
  sans: '"IBM Plex Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif'
  mono: '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace'
  scale:
    micro: { size: "10.5px", line_height: "14px", weight: 400 }
    caption: { size: "11px", line_height: "16px", weight: 400 }
    meta: { size: "12px", line_height: "16px", weight: 400 }
    body: { size: "13px", line_height: "20px", weight: 400 }
    brand: { size: "15px", line_height: "20px", weight: 600, letter_spacing: "-0.01em" }
    page_title: { size: "20px", line_height: "26px", weight: 500, letter_spacing: "-0.015em" }
    score_figure: { size: "24px", line_height: "24px", weight: 500, variant: "tabular-nums" }
spacing:
  unit: "4px"
  scale: [4, 8, 12, 16, 20, 24, 28, 32]
  layout:
    desktop_baseline: "1440px"
    sidebar_expanded: "280px"
    sidebar_collapsed: "52px"
    workspace_padding_desktop: "28px"
    workspace_padding_mobile: "20px"
radii:
  bar: "1px"
  keycap: "4px"
  segmented_item: "6px"
  control: "8px"
  card: "12px"
  modal: "16px"
motion:
  easing: "cubic-bezier(0.22, 1, 0.36, 1)"
  verdict_pop_ms: 160
  score_tween_ms: 260
  perfect_ac_sweep_ms: 900
  respects_reduced_motion: true
---

# DESIGN.md — CEDT Local Grader

## 1. Visual Theme & Atmosphere

CEDT Local Grader is an offline C++17 Data Structures grading workbench modeled after Nattee's **Cafe Grader** for Chulalongkorn University CEDT exam preparation.

- **Aesthetic Posture**: Calm, technical, matte dark-mode precision. The UI stays out of the student's way so C++ code, `[ P P P P - P T P ]` verdicts, timing bars, and side-by-side diffs hold immediate visual priority.
- **Tactile Restraint**: Depth comes from deliberate 5-step tonal elevation (`deep -> base -> surface -> elevated -> hover`) paired with 1px translucent hairlines—never heavy drop shadows, neon glows, or decorative gradients.
- **Anti-Slop Constitution**: Informed by `ui-ux-pro-max` and `unslop` standards. No static pill badges, no nested cards-within-cards, no fake telemetry counters, and no decorative header chrome. Every rendered control performs a real workflow action.

---

## 2. Brand Identity & Iconography

### Cafe Cup Mark (`BrandLogo` & `/favicon.svg`)
- **Motif**: A crisp, flat-geometric **espresso cafe cup** on a saucer inside a matte rounded tile (`rx="7.5"` on a `32×32` grid), honoring Cafe Grader's heritage.
- **Code Signature**: Two rising steam curls and an embedded `>_` terminal prompt inside the cup face render in the active theme's primary accent (`#4cc38a` Emerald in Default Graphite, `#a6e3a1` Green in Catppuccin Mocha, `#9ccfd8` Foam in Rosé Pine).
- **Placement**: Rendered at `28×28` next to the `CEDT Local Grader` wordmark in the expanded sidebar, anchored at the top of the `52px` collapsed desktop rail, and served directly as `/favicon.svg` (`image/svg+xml`) for sharp vector tab icons at every DPI.

### Interface Icons
- **Library**: `lucide-react` exclusively.
- **Sizing & Stroke**: `14px–16px` (`h-3.5 w-3.5` / `h-4 w-4`) at `strokeWidth={1.5}` (up to `1.75–2` for tiny semantic checkmarks and play icons).
- **Color**: Inherit `tx-muted` or `tx-secondary` by default; elevate to `tx-primary` on hover and `accent` / `danger` / `warning` only for semantic status.

---

## 3. Color Palette & Semantic Roles

All colors are bound to CSS custom properties in `src/index.css` (`:root` + `[data-theme="..."]`) and mapped to Tailwind v4 `@theme inline` tokens. Components must **never** hardcode raw hex values outside theme definitions.

### Surface & Text Ladder (Across All 3 Themes)

| Token (`@theme`) | CSS Variable | Role | Default Graphite | Catppuccin Mocha | Rosé Pine |
| --- | --- | --- | --- | --- | --- |
| `bg-bg-deep` | `--bg-deep` | Sidebar rail & PDF backdrop | `#0f0f10` | `#11111b` (Crust) | `#151320` |
| `bg-bg-gutter` | `--bg-gutter` | Editor line gutter & diff column bar | `#111112` | `#141421` | `#171522` |
| `bg-bg-base` | `--bg-base` | Page canvas, code wells, sub-bars | `#141415` | `#181825` (Mantle) | `#191724` (Base) |
| `bg-bg-surface` | `--bg-surface` | Verdict card, editor card, modals | `#19191b` | `#1e1e2e` (Base) | `#1f1d2e` (Surface) |
| `bg-bg-elevated` | `--bg-elevated` | Active rows, inputs, secondary buttons | `#232325` | `#313244` (Surface0) | `#26233a` (Overlay) |
| `bg-bg-hover` | `--bg-hover` | Hovered raised controls | `#2b2b2e` | `#45475a` (Surface1) | `#312d49` |
| `text-tx-primary` | `--text-primary` | Titles, active labels, key figures | `#ededed` | `#cdd6f4` (Text) | `#e0def4` (Text) |
| `text-tx-strong` | `--text-strong` | High-contrast secondary buttons/code | `#d4d4d8` | `#bac2de` (Subtext1) | `#d4d1ec` |
| `text-tx-secondary` | `--text-secondary` | Problem codes, active captions | `#a1a1a6` | `#a6adc8` (Subtext0) | `#908caa` (Subtle) |
| `text-tx-muted` | `--text-muted` | Metadata, helper copy, inactive icons | `#85858b` | `#9399b2` (Overlay2) | `#8b86a6` |
| `text-tx-subtle` | `--text-subtle` | Line numbers, separators, dashes | `#5b5b62` | `#6c7086` (Overlay0) | `#6e6a86` (Muted) |

### Cafe Grader Semantic Verdict Tokens

| Verdict | Code | Token | Default Graphite | Catppuccin Mocha | Rosé Pine |
| --- | --- | --- | --- | --- | --- |
| Accepted | `P` | `accent` | `#4cc38a` | `#a6e3a1` (Green) | `#9ccfd8` (Foam) |
| Wrong Answer / Compile Error | `-` / `C` | `danger` | `#e5484d` | `#f38ba8` (Red) | `#eb6f92` (Love) |
| Time Limit Exceeded | `T` | `warning` | `#e5a03c` | `#f9e2af` (Yellow) | `#f6c177` (Gold) |
| Runtime Error | `x` | `verdict-re` | `#eb6f92` | `#fab387` (Peach) | `#ebbcba` (Rose) |
| Memory Limit Exceeded | `M` | `verdict-mle` | `#b794f4` | `#cba6f7` (Mauve) | `#c4a7e7` (Iris) |

### Primary Action (CTA) Token
Each viewport has **one** primary action (`Grade local solution` / `Submit from browser`) using `bg-cta-bg` + `text-cta-text` (always achieving $\ge 8:1$ WCAG AAA contrast):
- **Default Graphite**: `#ededed` fill with `#0f0f10` text.
- **Catppuccin Mocha**: `#cba6f7` (Mauve) fill with `#11111b` (Crust) text.
- **Rosé Pine**: `#ebbcba` (Rose) fill with `#191724` (Base) text.

### Difficulty Meter Ramp (1–5)
- **1/5 (Warmup) & 2/5 (Easy)**: `accent`
- **3/5 (Medium)**: `warning`
- **4/5 (Hard) & 5/5 (Boss)**: `danger`
- Unfilled segments: `bg-tx-primary/[0.12]`

---

## 4. Typography & Tabular Discipline

Strict **1 UI Sans + 1 Monospace** pairing (zero decorative serifs, zero generic Inter/Roboto defaults):

- **UI Interface**: `IBM Plex Sans` (`400`, `500`, `600`) with OpenType stylistic alternates (`cv02`, `cv03`, `cv04`, `cv11`).
- **Code, Verdicts & Metrics**: `JetBrains Mono` (`400`, `500`, `600`).
- **Tabular Figures**: Every score (`100/100`), runtime (`0.22s`, `14 ms`), memory readout (`12.6 MB`), testcase counter (`2/10`), line number, and difficulty ratio (`5/5`) MUST apply `tabular-nums` to prevent horizontal jitter during live streaming.
- **Editor Precision**: `CppCodeEditor` disables font ligatures (`[font-variant-ligatures:none]`) on both the syntax highlight layer and the transparent `<textarea>` so caret alignment stays pixel-identical across every character.

---

## 5. Layout, Spacing & Elevation

- **Viewport Architecture**: Full-viewport application shell (`h-screen w-screen overflow-hidden`) designed for a `1440×900` desktop baseline with a responsive slide-over drawer below `lg` (`1024px`).
- **Collapsible Sidebar**:
  - Expanded: `280px` fixed width (`bg-bg-deep`), containing Brand header, Exam Readiness bar, Search (`⌘K`), `All / Unsolved` tabs, `All / 1–5` difficulty filter track, and collapsible topic groups.
  - Collapsed (`⌘B`): `52px` slim icon rail with Cafe Cup logo, Expand toggle, Quick Jump (`⌘K`), Prev/Next problem arrows, and a vertical readiness gauge.
- **Spatial Rhythm**: `4px` base unit. Workspace cards use `16px–20px` padding, `16px` vertical gap between Verdict Bar and Solution Workspace, and hairline `1px` dividers (`border-tx-primary/[0.08]` or `[0.06]`) to separate sub-bars without nesting bordered boxes.
- **Nested Radius Math**: `r_inner = max(4px, r_outer - padding)`.
  - Modals: `rounded-2xl` (`16px`)
  - Primary workspace cards: `rounded-xl` (`12px`)
  - Inputs, buttons, active rows: `rounded-lg` (`8px`)
  - Segmented tab items & verdict cells: `rounded-md` (`6px`)
  - Keycaps (`⌘K`, `⌘↵`): `rounded` (`4px`)

---

## 6. Component Specifications

### Problem Sidebar & Difficulty Filter
- Metadata rows render problem code (`12px` mono), title (`12px` sans), inline 5-bar `DifficultyMeter`, and unboxed solve status (`✓ 100`, `◌ <best>`, or `—`).
- Static metadata is never wrapped in pills. Interactive filters (`All / Unsolved` and `All / 1–5`) use calm segmented button tracks on `bg-bg-surface` with `bg-bg-elevated` active selection and a subtle `inset 0 1px 0 rgba(255,255,255,0.08)` top highlight.

### Cafe Grader Verdict Bar
- Renders live SSE results inside literal monospace brackets `[ P P - T ... ]` where each testcase cell is a `32×32` interactive button opening the side-by-side diff modal.
- Below the cells, proportional runtime micro-bars visualize execution time against `timeLimitSec` (`1.0s cap`).
- Right-aligned score (`24px` mono) animates smoothly over `260ms`; hitting `100/100` triggers a single-pass subtle accent shimmer across the card.

### Dual-Mode Solution Workspace
- **Local Sync**: Polls `solutions/<id>/` every `2.5s` when the tab is visible and displays a syntax-highlighted read-only preview (`CppCodePreview`).
- **Web Editor**: Layered syntax-highlighted editor (`CppCodeEditor`) supporting `Tab` (2-space indent), `⌘S` save, `⌘↵` submit, file upload, and confirmed reset-to-starter.

### Modals (`CommandPalette`, `TestcaseDiffModal`, `StatementModal`, `SettingsModal`)
- Backdrop: `bg-black/65` (or `/70` for full-height PDF/Diff viewers); `Escape` always closes.
- **Settings Modal (`⌘,`)**: Intentionally minimal (`max-w-[400px]`), restricted strictly to **Grading sounds** (accessible switch + `Test` audio button) and **Theme** (`role="radiogroup"` with 4-swatch previews for Default Graphite, Catppuccin Mocha, and Rosé Pine). All preferences persist in `localStorage`, with an inline `<head>` bootstrap script preventing theme flash on reload.

---

## 7. Motion & Audio Feedback

- **Motion**:
  - `verdict-pop`: `160ms cubic-bezier(0.22, 1, 0.36, 1)` scale-in (`0.88 -> 1`) as each testcase finishes.
  - **100/100 Full-Score Choreography**: single-pass `ac-sweep` shimmer (`900ms`), `1px` top accent hairline trace (`ac-top-trace`), staggered `34ms` `[ P ]` cell micro-lift ripple (`ac-cell-wave`), score lock pulse (`ac-score-lock`), and the **Terminal Stamp** (`TerminalPassStamp`) which scrambles through 4 hex/ASCII glyphs before locking left-to-right into `✓ N/N passed`.
  - Global `@media (prefers-reduced-motion: reduce)` collapses all animations and transitions to `0.01ms` and immediately locks the Terminal Stamp and score count-up.
- **Audio (`src/utils/sound.ts`)**:
  - 100% procedural Web Audio API synthesis (zero audio file downloads) routed through a `DynamicsCompressorNode` soft limiter so overlapping ticks and clicks never clip.
  - **Tactile UI cues**: single consistent rotary-encoder detent click (`bandpass` filtered impulse, `2150–2450 Hz`, `Q = 1.7`) on problem switches; matching softer micro-switch clicks on tab, sidebar, theme, copy, and save interactions; tactile key-press + subtle rising cue when starting a grade run.
  - **Grading & verdict cues**: per-testcase pass (`740 Hz` + harmonic) and non-pass (`255 Hz` thud) ticks, followed (after a `110ms` breathing offset) by distinct minimal completion cues for **100/100 AC** (`C5 -> E5 -> G5 -> C6` arpeggio), **Partial (1–99/100)** (`D5 -> B4` cadence), **Fail (0/100)** (`C4 -> Ab3` cadence), and **Compile Error** (muted double-knock).
  - Toggleable from both Settings (`⌘,`) and the Verdict Bar speaker icon; persisted via `cedt_sound_enabled`.

---

## 8. Do's and Don'ts

### Do
- **Use semantic tokens exclusively** (`bg-bg-surface`, `text-tx-primary`, `text-accent`, `border-tx-primary/[0.08]`) so every component works identically in Default Graphite, Catppuccin Mocha, and Rosé Pine.
- **Separate static metadata with typographic dots (`·`)** rather than boxes or chips.
- **Preserve single primary CTA hierarchy** — keep `Grade local solution` / `Submit from browser` as the sole high-contrast filled button in the workspace.
- **Provide keyboard parity** for core actions (`⌘K` jump, `⌘B` sidebar, `⌘,` settings, `⌘↵` grade, `Alt+[` / `Alt+]` prev/next problem, `Escape` close modals).
- **Use native accessible elements** (`<button>`, `role="switch"`, `role="radiogroup"`, `role="tablist"`, `aria-label`, `focus-visible` rings).

### Don't
- **Never wrap tags, counts, dates, or statuses in pill capsules** (`rounded-full bg-... px-2`).
- **Never nest bordered cards inside bordered cards** — use hairline dividers and surface steps instead.
- **Never add thick left accent borders** (`border-l-4`) on callouts or error banners.
- **Never introduce unrequested AI chrome, sparkle icons, fake latency/system tickers, or purple-to-blue glow gradients.**
- **Never hardcode `#141415`, `#ededed`, or `#4cc38a` directly in JSX** when a semantic token exists.

---

## 9. Agent Prompt Guide

When AI coding or design agents modify or extend this application:
1. Read the YAML front matter above as the canonical token source of truth.
2. Style all new React/Tailwind components using the `@theme inline` semantic tokens defined in `src/index.css` (`bg-bg-*`, `text-tx-*`, `text-accent`, `text-warning`, `text-danger`, `bg-cta-bg`, `text-syn-*`).
3. Verify any new view across all three themes (`default`, `catppuccin-mocha`, `rose-pine`) at `1440×900` and confirm `>= 4.5:1` text contrast and zero console errors.
4. Keep the interface calm and minimal: every control added must serve a concrete exam-prep or grading action.
