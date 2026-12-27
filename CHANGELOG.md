# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [1.8.0] - 2026-12-27

### Added

- **Curated Slide Theme Presets & Live Settings Preview**:
  - Added 5 curated theme presets (`src/themes/slideThemes.ts`: `minimal-light`, `midnight-slate`, `editorial-warm`, `executive-navy`, `swiss-mono`) plus `custom`, each defining cohesive colors, heading styles (`clean`, `accent-bar`, `underline`), card styles (`soft`, `bordered`, `elevated`), and automatic `.is-dark-slide` luminance contrast.
  - Wired `resolveSlideTheme` across live preview, fullscreen presentation, standalone HTML export, and PowerPoint (`.pptx`) export with full frontmatter override precedence (`frontmatter colors > frontmatter theme > settings theme > settings defaults`).
  - Added swatch-based theme preset cards and a live miniature 16:9 slide preview at the top of **Settings → Presenter**.
- **Presenter Studio Live Preview Redesign (`PresenterPreviewView`)**:
  - Introduced a 3-zone Obsidian-native toolbar with a prominent **Present** primary CTA, unified Share & Export menu (AI blueprint, executive summary, standalone HTML, PowerPoint `.pptx`), and quiet overflow indicator.
  - Added a collapsible **slide filmstrip** displaying slide numbers, type pills (`Cover`, `Sec`, `Quote`), speaker note indicators, and overflow warning dots.
  - Upgraded the **Speaker Script Dock** with drag-to-resize height adjustment, automatic single-line compact collapse on slides without notes, and deck total speaking duration (`Total ~Xm Ys`).
  - Added a polished empty state featuring a Lucide icon, quick authoring hint, and **Browse templates** CTA.
- **Immersive Fullscreen Presentation Upgrades (`PresenterModal`)**:
  - Added an auto-hiding floating toolbar that fades out after 2.2s of inactivity and reappears on pointer movement or focus.
  - Implemented double-buffered `.presenter-slide-layer` crossfade transitions to eliminate flashing during async slide rendering.
  - Added an elapsed **speaker timer** (pause/resume & reset) and **next-slide title preview** inside the speaker notes drawer header.
  - Added a keyboard shortcuts overlay toggled via `?` or the help toolbar button.
- **Visual Overview Grid & Searchable Slide Jumper**:
  - Upgraded `OverviewGridModal` (`G` / `O`) to render scaled miniature 16:9 visual slide previews using `renderSlide` with clean `Component.unload()` teardown.
  - Replaced the numeric `JumpToSlideModal` with a searchable `SuggestModal` filtering by slide number, title, or layout type, showing notes and overflow indicators.
- **Theme & Helper Unit Tests**:
  - Added `tests/themes.test.ts` covering preset validation, dark background luminance detection, theme precedence resolution, and duration/timer formatting (78 unit tests total).

### Changed & Improved

- **Obsidian-Native Design System & UI Consistency**:
  - Refactored `TemplateNavigatorModal`, `TemplatePickerModal`, `OverviewGridModal`, and the live preview studio to use Obsidian CSS variables for full Light and Dark theme compatibility.
  - Replaced inline emojis with Lucide icons across UI modals and standardized UI copy to Sentence case English.
  - Added a live filter input in the **All templates** tab and one-click **Insert** quick-action buttons on template cards.
  - Suppressed overflow warning badges inside fullscreen presentation mode so audiences never see authoring alerts during a talk.

---

## [1.7.0] - 2026-11-15

### Added

- **AI Slide Prompt & Storyboard Blueprint Exporter**:
  - Added `Presenter: Copy AI slide prompt & storyboard blueprint` (`copy-ai-slide-blueprint`) command and a preview toolbar `sparkles` (`✨`) menu button for one-click copying.
  - Generates structured prompts for AI slide tools (Gamma, Claude, Genspark, etc.) with inferred layout blueprints (`inferSlideLayoutBlueprint`), cleaned slide Markdown (`cleanSlideMarkdownForBlueprint`), speaker notes (`cleanSpeakerNotesForBlueprint`), and estimated speaking duration (`estimateScriptMetrics`).
  - Updated `copy-presentation-summary` display name to `Presenter: Copy executive summary for sharing` while preserving its command ID.
- **Live Speaker Script & Context Dock**:
  - Added a collapsible speaker script dock (`.presenter-preview-script-dock`) below the 16:9 stage in the live preview pane to display `> [!note]` speaker notes in real time (zero `!important` CSS).
  - Calculates and displays per-slide character counts, estimated speaking time, and deck total speaking duration in the dock header.
  - Added a preview toolbar toggle button (`file-text` icon with a note-presence indicator dot) with automatic stage scaling recalculation.
- **Smart Auto-Layouts for Standard Markdown**:
  - Renamed `tsutawaruTransforms.ts` to `smartTransforms.ts` and expanded automatic layout inference from standard Markdown without custom directives.
  - Automatically converts 2–4 `### H3` sections or bold-labeled bullet lists into 2–3 column layouts or 2×2 card grids, and infers 6:4 split layouts for standalone image + list and code block + explanation list slides.
  - Added Hero KPI card transformation (`.presenter-cols-hero-kpi`), recommended comparison table column highlighting (`<!-- table: highlight N -->` / `[推奨]`), `Q.` / `A.` aligned cards, and eyebrow badge extraction (`.presenter-card-eyebrow`) from `### 01. ...` / `### STEP 2: ...` headings.

### Changed & Improved

- **PPTX-Quality Design System & Typography**:
  - Introduced Royal Blue (`#2563eb`) + Sunset Orange (`#ea580c`) color tokens, H2 left accent bars, cover/section/quote slide hierarchy, numbered list (`<ol>`) summary cards, and dark slate code blocks synchronized across live preview, standalone HTML export, and PPTX export.
  - Improved slide overflow detection and auto-fit scaling stability (`src/ui/overflow.ts`, `tests/overflow.test.ts`).
- **Storyboard & Information Density UX Reframing**:
  - Reframed the template navigator as the Storyboard & Layout Navigator and overflow inspection as a "1-slide, 1-message" information density check across UI copy, `manifest.json`, `README.md`, `README_ja.md`, and `docs/design/*` while preserving 100% compatibility with existing command IDs and frontmatter.

### Fixed

- **Blockquote Contrast & KPI Markdown Parsing**:
  - Removed `blockquote` automatic `margin-top: auto` spacing and enforced `color: var(--presenter-main-color)` for high-contrast readability.
  - Inserted blank lines around `preprocessKpi` HTML blocks so CommonMark parsers do not swallow following captions.

---

## [1.6.1] - 2026-11-11

### Added

- **Command Palette Slide Template Quick Picker & Direct Insertion Commands**:
  - Added `Presenter: Insert slide template (quick picker)...` fuzzy suggest modal command for fast, keyboard-first search and insertion of slide templates without opening the visual navigator.
  - Registered direct insertion commands in the Obsidian Command Palette for all 13 consulting slide templates (`Presenter: Insert slide template: <Name>`).
  - Enabled direct insertion at cursor position in Markdown notes with support for both full slide insertion (`---` separator) and layout body only.

### Changed & Improved

- **Callout Title and Icon Alignment in Styles & Exports**:
  - Improved alignment and spacing for callout titles, fold icons, and callout icons across presentation views, live preview, and exported documents.
  - Synchronized callout flex layout styles across `styles.css` and `exportStyles.ts` for consistent visual rendering in HTML/PDF standalone exports.

---

## [1.6.0] - 2026-11-01

### Added

- **Interactive Slide Template Navigator & 13 Consulting Slide Layouts**:
  - Added visual slide template picker modal (`Presenter: Insert slide template...` / `insert-slide-template`) and toolbar button (`Insert slide template...`) in live preview.
  - 13 pre-built consulting layout templates across 4 structured categories:
    - **Basic**: Title / Key Message / Lead Card (`title-lead`), Multi-Column (`columns-3`), Section Divider (`section-divider`), Quote / Big Statement (`quote`).
    - **Business Framework**: 2x2 Matrix (`matrix-2x2`), Pyramid Structure (`pyramid`), Funnel Process (`funnel`), Cycle / Loop (`cycle`).
    - **Comparison & Analysis**: Pros & Cons (`pros-cons`), Feature / Plan Comparison (`comparison-table`), Before / After (`before-after`).
    - **Data & Metrics**: Metric Highlight (`kpi-metrics`), Trend & Chart (`chart-trend`).
  - Interactive modal featuring live SVG wireframe thumbnail previews, category filters, instant keyword search (English & Japanese), keyboard navigation (`Arrow keys`, `Enter`, `Escape`), and insertion mode toggle (Insert full slide with `---` vs. Insert layout body only).
  - Dedicated visual diagram directives and responsive presentation styles (`<!-- columns pyramid -->`, `<!-- columns funnel -->`, `<!-- columns matrix -->`, `<!-- columns cycle -->`, `<!-- chart -->`).
  - Clear fill-in-the-blank placeholders (`【サンプル】`, `〇〇`, `XX%`) and expected content guidance text.
  - Automatic upgrade path transforming legacy 2-column pyramid markdown into visual pyramid cards.
- **Hierarchical Table of Contents (TOC) Sidebar in Handout Mode (Standalone HTML Export)**:
  - Added collapsible, hierarchical TOC sidebar in exported standalone HTML handout reading mode, automatically organizing slides under parent section divider slides.
  - Smooth scrolling navigation to any slide on click.
  - Dynamic scrollspy tracking that highlights the active section/slide during reading.
  - Fully responsive layout that collapses cleanly on smaller screens.
- **Slide Overview Grid Modal in Standalone HTML Export**:
  - Added full-screen thumbnail grid modal in standalone exported HTML presentations.
  - Toggled via toolbar button or keyboard shortcuts (`G` or `O`, close with `Escape`).
  - Supports instant click-to-jump in presentation mode and smooth scrolling in handout mode.
- **Development Workflow Skill & Project Documentation Alignment**:
  - Added `.agents/skills/dev-workflow` skill and checklists for structured development and verification.
  - Synchronized design documentation (`docs/design/architecture.md`, `specification.md`, `ui-ux.md`, `standard-markdown-compatibility.md`), `README.md`, and `README_ja.md`.

---

## [1.5.1] - 2026-10-31

### Fixed

- **Prevent Dynamic Script Element Creation & Legacy Polyfill Injection in PPTX Bundle**:
  - Resolved Obsidian community plugin security guideline violation regarding runtime dynamic script element creation (`createElement('script')` and `new Function()`).
  - Configured custom esbuild resolver and loader plugin (`jszip-browser-clean`) to resolve `jszip` directly to its CommonJS modules (`node_modules/jszip/lib/index.js`) rather than its pre-bundled browser distribution containing legacy IE6–8 polyfills (`lie`, `setimmediate`).
  - Replaced legacy polyfills with browser-native `Promise`, standard `setTimeout`/`clearTimeout`, and an inert stream adapter, completely eliminating runtime `<script>` element insertions and dynamic `Function` constructor evaluations.
  - Added unit test assertions ensuring neither `createElement('script')` nor dynamic `Function` constructors are present in test and production bundles.

---

## [1.5.0] - 2026-10-31

### Added

- **Editable PowerPoint (`.pptx`) Export (`pptxgenjs`)**:
  - Added command `Presenter: Export presentation as powerpoint (.pptx)` (`export-pptx`) and presentation toolbar print menu action (`Export as powerpoint (.pptx)`).
  - Generates native, editable `.pptx` slide decks (`<note-name>-presentation.pptx`) saved to the vault and downloaded via the browser.
  - Preserves 16:9 / 4:3 layouts, custom color themes (`baseColor`, `mainColor`, `accentColor`), headers/footers/logos, cover/section/quote/content slide layouts, multi-column grids (`card` / `plain`), non-uniform ratios (`2:1`, `1:2`, `3:1`, `1:3`), step flow cards (`STEP 01`...), KPI metric cards, callout boxes, tables, code blocks, bracket badges, inline images, rasterized SVG/Mermaid diagrams, and speaker notes.
  - Added comprehensive unit test suite (`tests/pptx.test.ts`).
- **Automatic Section Heading Inheritance & Numbering on Split Slides**:
  - Automatically repeats and numbers the parent `## H2` heading across multi-page sections split by `---` as `Title 1-1, Title 1-2, ... Title 1-N` while keeping single-page sections unnumbered.
  - Excludes cover slides, standalone quote slides, and section divider slides from automatic heading inheritance.
  - Configurable vault-wide via **Settings → Layout & grid → Inherit section headings on split slides** (`inheritSlideHeadings`, default `true`) and per-note via frontmatter (`inheritHeadings: true | false`).
- **AI Slide Authoring Skill Documentation & Release Workflow Skill**:
  - Added documentation and links to the official `create-presentation` Agent Skill repository (`xhisashix/obsidian-presenter-skill`) in `README.md` and `README_ja.md`.
  - Added `.agents/skills/release-workflow` skill and release templates for standardized release preparation and tagging.

### Changed & Improved

- **CSS Specificity Refactoring (Zero `!important`)**:
  - Removed all `!important` declarations across `styles.css` and `src/export/exportStyles.ts` by increasing selector specificity, complying strictly with Obsidian community plugin styling guidelines.

### Fixed

- **Standalone HTML Export Layout & Style Parity**:
  - Added missing CSS rules in `src/export/exportStyles.ts` for step flow process badges (`STEP 01`...), non-uniform column ratios (`2:1`, `1:2`, `3:1`, `1:3`), plain column styles, KPI metric cards, key takeaway callouts, section dividers, and quote slide layouts.

---

## [1.4.0] - 2026-10-25

### Added

- **Smart Slide Layouts & Auto-Inference**:
  - Automatically infers header-only slides as centered **Section Divider** (`section`) cards and blockquote slides as prominent **Quote / Big Statement** (`quote`) cards.
  - Three-tier hierarchy: Explicit HTML comment directives (`<!-- slide: section -->`, `<!-- slide: quote -->`, `<!-- slide: content -->`) take precedence over automatic inference.
  - Vault-wide toggle in **Settings → Layout & grid → Enable smart slide layouts** (default `true`) and per-note override via frontmatter `smartLayouts`.
- **Non-Uniform Column Ratios & Step Flow Process**:
  - Golden ratio columns via `<!-- columns 2:1 -->` and `<!-- columns 1:2 -->` (and 3:1 / 1:3), compatible with both `card` and `plain` styles.
  - Step-by-step process flow layout via `<!-- columns 3 step -->` and `<!-- columns 4 step -->` with styled `STEP 01`, `STEP 02`... badges.
  - Direct insertion commands and new presets in `Presenter: Insert column layout...` picker.
- **KPI Metrics & Styled Key Takeaway Callouts**:
  - Standalone bold metrics (e.g. `**+140%**`, `**3.5x**`) or `<!-- kpi -->` are automatically styled as high-impact KPI metric cards.
  - Callouts like `> [!important]`, `> [!tip]`, and `> [!warning]` in slide body are formatted as styled key takeaway conclusion boxes.
- **Slide Overview Grid (Slide Sorter)**:
  - Toggle a bird's-eye thumbnail grid in presentation mode via `G` or `O` keys (or toolbar button) for instant navigation during Q&A.
- **Image & Diagram Lightbox Zoom**:
  - Click any image or Mermaid diagram in presentation view or exported standalone HTML to zoom in full-screen (`Escape` to close).
- **One-Click Summary Copy for Sharing**:
  - Command `Presenter: Copy summary for sharing` extracts the presentation outline, section structure, and key takeaway callouts to the clipboard for instant sharing in Slack, Teams, or email.
- **Mermaid Diagram Native Rendering Support**:
  - Native asynchronous Mermaid diagram rendering (`renderMermaidSlides`) and dedicated presentation styles for diagrams.
- **Standalone HTML Export Enhancements & Modular Architecture**:
  - Added slide overview grid button and `G` key toggle.
  - Deep-link `#slide-N` URL hash synchronization for pinpoint sharing and browser history navigation.
  - Asynchronous Mermaid SVG rendering wait before serialization.
  - Modularized `htmlExporter.ts` into `exportScript.ts`, `exportStyles.ts`, and `imageInliner.ts` with comprehensive unit tests (`tests/export.test.ts`).
- **Agent Skill `create-pr-body`**:
  - Added automated pull request drafting skill with workflow definition, templates, and examples.

### Changed & Improved

- **Slide Overflow Measurement Caching (`SlideOverflowCache`)**:
  - Added content and configuration hash-based caching to prevent redundant DOM reflows during live editing and slide preview.
- **Lazy PDF Print Slide Rendering**:
  - PDF print slide DOM is now generated on-demand only when the user triggers print, dramatically reducing initial presentation load overhead.
- **Theme-Coordinated Table & Slide Typography Refinements**:
  - Improved presentation table styles with theme color coordination and zebra striping.
  - Optimized list spacing, paragraph margins, and stage dimension calculations.
- **Shared Stage UI Helpers**:
  - Consolidated scaling math, toolbar controls, and modal actions into `stageHelpers.ts`.

---

## [1.3.0] - 2026-10-18

### Added

- **Declarative Settings Search API (`getSettingDefinitions`)**:
  - Implemented `getSettingDefinitions()` in `PresenterSettingTab` following the Obsidian declarative settings API.
  - Enables full searchability of all plugin configuration options (Theme, Layout, Badges, Slide Preview, Notes, Standalone HTML Export) within Obsidian's global settings search bar (Obsidian 1.13.0+).
- **English Documentation & Dedicated Japanese Guide**:
  - `README.md` is now fully provided in English, aligning with Obsidian Community Plugin submission standards.
  - Complete Japanese documentation moved to `README_ja.md` with cross-references for Japanese-speaking users.

---

## [1.2.1] - 2026-10-15

### Changed

- Adopted the standard MIT License.
- Updated author metadata (`xhisashix`) in `manifest.json` and `package.json`.

---

## [1.2.0] - 2026-10-15

### Added

- **Slide Overflow Detection and Auto-fit**:
  - Real-time slide body overflow measurement (`scrollHeight > clientHeight + 4px`) across the slide deck.
  - Dynamic visual downscaling via `--presenter-body-scale` CSS variable, clamped with a strict 70% lower bound (`MIN_BODY_SCALE = 0.70`) to maintain readability.
  - Frontmatter `fit` property (`fit: auto` / `fit: none` / `fit: true` / `fit: false`) and vault-wide toggle in **Settings → Layout & grid → Auto-fit overflowing slides**.
  - Interactive "Slide overflow inspection" modal (`OverflowReportModal`) displaying overflow percentage, auto-fit scale badges, jump navigation, and one-click slide split.
  - Candidate split heading detection (`findSplitHeadingInSlide`) identifying the second H3 heading (`###`) to cleanly split overloaded slides into 2 with standard `---`, fully undoable in the active editor.
  - Warning button indicator (`⚠ N`) in both Preview Pane and fullscreen Presentation mode toolbars.
  - Warning badges (`⚠`) on overflowing slides in Jump-to-Slide modal (`JumpToSlideModal`).
  - Command palette command: `Presenter: Check slide overflow` (`check-overflow`).
- **Standard Markdown Compatibility**:
  - Multi-column layouts using standard-compliant HTML comment directives (`<!-- columns 2 -->`, `<!-- columns 2 plain -->`, `<!-- column -->`, `<!-- /columns -->`), leaving raw markdown completely clean and natural in GitHub, VS Code, and Obsidian default reader.
  - Heading-based automatic column partitioning: sibling headings within a `<!-- columns -->` region automatically format into columns without needing explicit column breaks.
  - CommonMark-compliant Setext headings (`===` for cover slide, `---` after paragraph for slide boundary + title).
  - Flexible thematic breaks (`---`, `***`, `___`) for explicit slide boundaries.
  - Strict CommonMark fence tracking to eliminate unintended slide splits inside code blocks.
  - Configurable toggle for `[label]` badge styling (`Enable label badges`), with link definition (`[label]: url`) collision protection.
- **Column Layout Quick Insertion & Hotkey Commands**:
  - Quick picker command (`Presenter: Insert column layout...`) to choose and insert any multi-column layout or column break from a single hotkey.
  - Direct insertion commands for 2/3/4 columns, `card`/`plain` variants, and `<!-- column -->` breaks—each bindable in **Settings → Hotkeys**, supporting both empty-line cursor placement and selection wrapping.
- **Theme-Coordinated Table Design**:
  - Styled table headers with translucent accent color background and prominent accent bottom border.
  - Coordinated alternating zebra striping, cell borders, and typography using subtle main color opacity.
  - Rounded table corners and refined soft drop-shadow for a clean card-like feel.
  - Fully synchronized styling across presentation view and standalone HTML exports.

### Changed

- Updated plugin ID and package identifier to `markdown-presenter`.

### Removed

- **Legacy Non-Standard Column Syntax**:
  - Removed proprietary `::: cols-N`, `::: columns`, and `+++` syntax in favor of universal standard-compatible HTML comments.

---

## [1.1.0] - 2026-10-11

### Added

- **Live Slide Preview Pane**:
  - Real-time slide preview pane that syncs with the active editor cursor.
  - Pin toggle to pause/resume cursor sync.
  - Quick launch button to start full-screen presentation directly from the currently previewed slide.
  - Editor tab action, ribbon icon, and command palette integration (`Presenter: Open slide preview`, `Presenter: Toggle slide preview`).
- **Speaker Notes**:
  - Automatically parses Obsidian Callout blocks (`> [!note]`) as speaker notes and hides them from main presentation slides.
  - Toggle notes overlay in presentation view via `N` key or toolbar button.
- **Standalone HTML Export**:
  - Export presentations as self-contained, single-file HTML documents (`Presenter: Export presentation as standalone HTML`).
  - No external server or Obsidian runtime required; works completely offline.
  - Dual viewing modes in exported HTML: interactive full-screen slide deck and scrollable handout document.
- **Handout Print & PDF Mode**:
  - High-quality printable layout pairing each slide with its speaker notes in a 1-page report / SlideDoc format.
- **Configurable Multi-Column Styles (`card` vs `plain`)**:
  - Support for borderless, transparent multi-column layouts via `::: cols-2 plain` and `::: cols-3 plain`.
  - Configurable per-note via frontmatter `columnStyle: plain` or vault-wide via plugin settings.
- **Settings & Documentation**:
  - Reorganized settings tab UI for improved usability.
  - Updated design documentation (`docs/design/architecture.md`, `specification.md`, `ui-ux.md`) and user guide (`README.md`).

---

## [1.0.1] - 2026-09-27

### Added

- **`[xxx]` Label & Badge auto-styling**: Automatically transforms bracketed labels like `[重要]`, `[STEP 1]`, and `[TASK]` into styled pill badges linked with `--presenter-accent-color`.
- **Design Documentation (`docs/design/`)**:
  - `docs/design/architecture.md`: System architecture, component relationships, data flow, and lifecycle management.
  - `docs/design/specification.md`: Functional specifications covering H1/H2 slide parsing, frontmatter schema, multi-column syntax, badge rules, keyboard navigation, and print/PDF output.
  - `docs/design/ui-ux.md`: UI/UX design document detailing dynamic CSS custom properties, color mapping, 16:9/4:3 responsive scaling calculations, and typography hierarchy.
- **Sample Presentation**: Added label & badge examples to `examples/sample-presentation.md`.
- **README Updates**: Added Labels & Badges section and quick reference.

### Fixed

- **Markdown syntax collision protection**: Strict exclusion rules in `preprocessBadges` ensuring standard links (`[text](url)`), Obsidian wikilinks (`[[note]]`), task checkboxes (`- [ ]`, `- [x]`), footnote references (`[^1]`), and code blocks are completely untouched and preserved.

---

## [1.0.0] - 2026-09-27

### Added

- Initial release of Obsidian Presenter plugin.
- Natural markdown-based slide presentation using `# H1` as cover slide and `## H2` as slide delimiters.
- Frontmatter styling support: `baseColor`, `mainColor`, `accentColor`, `header`, `footer`, `logo`, and `aspectRatio`.
- Multi-column grid layouts via `::: cols-2` and `::: cols-3` syntax.
- Fullscreen presentation modal with keyboard navigation, progress bar, and floating toolbar.
- High-quality print and PDF export support with `@media print` automatic page breaks.
