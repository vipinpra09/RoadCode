# RoadCode visual system audit & unification report

Reference: the approved landing page at `roadcode.xyz` (`main` at `2c152ef`). Light mode uses warm ivory (`#fbf9f2`), paper cards (`#fffdf8`), muted sage borders (`#d5dbcf`), forest accents (`#205a41` / `#164532`), `Inter` body text, `Plus Jakarta Sans` display headings, `JetBrains Mono` technical labels, and restrained transitions. Dark mode uses near-black green (`#101613`), deep forest surfaces (`#171f1a`), muted green borders (`#344339`), mint accents (`#a5d9b0` / `#bdeec6`), and `#13291f` ink on mint buttons. The landing page itself (`LandingPage.tsx`, `LearningNavbar.tsx`, `HeroSection.tsx`, `FeaturedRoadmaps.tsx`, `FaqSection.tsx`, `LearningShowcase.tsx`, `LearningClosing.tsx`, `landing.css`, `roadcode-logo.svg`) was left visually unchanged.

## Centralized design tokens (`client/src/index.css`)

- Core surfaces: `--rc-bg`, `--rc-bg-secondary`, `--rc-surface`, `--rc-surface-elevated`, `--rc-wash`, `--rc-overlay`
- Typography & borders: `--rc-text`, `--rc-text-secondary` / `--rc-text-muted`, `--rc-placeholder`, `--rc-border`
- Brand & action accents: `--rc-primary`, `--rc-primary-hover`, `--rc-button`, `--rc-button-hover`, `--rc-button-text`
- Forest dark panels: `--rc-forest`, `--rc-forest-deep`, `--rc-forest-line`, `--rc-forest-muted`, `--rc-mint`
- Semantic status: `--rc-success-*`, `--rc-warning-*`, `--rc-danger-*`, `--rc-error`, `--rc-info`
- Shadows & chrome: `--rc-shadow`, `--rc-shadow-soft`, `--rc-shadow-elevated`, harmonized `soft`/`elevated` shadows in `client/tailwind.config.ts`, `<meta name="theme-color">` in `client/index.html`, harmonized `.roadcode-dot-canvas`, `.roadcode-studio-grid`, `.mlh-navy-panel`, `.roadcode-gradient-bg`/`.roadcode-gradient-text`, scrollbars, and legacy dark-mode fallback overrides in `client/src/index.css`.

### Contrast measurements (WCAG 2.2 AA/AAA)

| Pair | Light | Dark |
| --- | --- | --- |
| Primary text on `--rc-bg` | 15.40:1 | 16.36:1 |
| Primary text on `--rc-surface` | 15.96:1 | 15.03:1 |
| Secondary/muted text on `--rc-bg` | 7.39:1 | 10.22:1 |
| Secondary/muted text on `--rc-surface` | 7.66:1 | 9.39:1 |
| Secondary/muted text on `--rc-wash` | 6.45:1 | 6.54:1 |
| `--rc-primary` on `--rc-surface` | 7.94:1 | 10.54:1 |
| `--rc-button-text` on `--rc-button` | 10.70:1 | 11.88:1 |
| `--rc-placeholder` on `--rc-surface` | 5.33:1 | 6.29:1 |
| `--rc-error` / `--rc-danger-text` on danger surface | 6.00:1 | 9.09:1 |
| `--rc-warning-text` on warning surface | 6.31:1 | 10.26:1 |

## Route & component coverage

- **Shared primitives & shells**: `App.tsx` error boundary, `AppShell.tsx`, `AdminLayout.tsx`, `AdminConfirmDialog.tsx`, `AdminStatCard.tsx`, `RoadcodeLogo.tsx` (wordmark aligned; `roadcode-logo.svg` kept intact to preserve landing page), `badge.tsx`, `button.tsx`, `card.tsx`, `dialog.tsx`, `empty-state.tsx`, `input.tsx`, `markdown-renderer.tsx`, `progress.tsx`, `skeleton.tsx`, `useToast.tsx`, `ConsentBanner.tsx`.
- **Auth, overlays, privacy, docs, plans & Zuno UI**: `AuthLayout.tsx`, `PasswordInput.tsx`, `auth/PandaMascot.tsx` (UI chrome only; SVG panda preserved), `LoginPage.tsx`, `RegisterPage.tsx`, `DocsPage.tsx`, `PrivacyPolicyPage.tsx`, `NotFoundPage.tsx`, `OnboardingGuideModal.tsx`, `DpdpRightsCenter.tsx`, `UpcomingPlansSection.tsx`, `PandaConversationPanel.tsx`, `PandaMessageBubble.tsx`, `PandaSettings.tsx`, `PandaMascot.tsx`, `empty-state/PandaMessage.tsx`.
- **Public discovery, study, jobs, share & DSA visualizer**: `ExploreRoadmapsPage.tsx` (including rapid-typing search regression fix + test), `DiscoveryRoadmapCard.tsx`, `DiscoveryRoadmapPreview.tsx`, `NotesPage.tsx`, `CompanyPacksPage.tsx`, `JobsPage.tsx`, `ShareProgressCardPage.tsx`, `PublicRoadmapChartPage.tsx`, `DsaVisualizerPage.tsx`, `features/dsa-visualizer/components/*` (studio chrome & forest pseudocode panel aligned; algorithm step state hues preserved).
- **Authenticated workspace pages**: `DashboardPage.tsx`, `AnalyticsPage.tsx`, `ExternalActivityTracker.tsx` (Recharts & forest-green heatmaps aligned), `AiWorkspacePage.tsx`, `LeaderboardPage.tsx` (medals preserved), `ResourcesPage.tsx`, `SettingsPage.tsx`.
- **Roadmap management, visualizer & YouTube learning**: `RoadmapsPage.tsx`, `RoadmapDetailPage.tsx`, `RoadmapEditorPage.tsx`, `ImportRoadmapPage.tsx`, `VisualRoadmapBuilderPage.tsx`, `RoadmapCard.tsx`, `CreateRoadmapDialog.tsx`, `RoadmapMiniDiagram.tsx`, `RoadmapPreviewEditor.tsx`, `RoadmapSubjectIllustration.tsx`, `RoadmapFeedbackModal.tsx`, `ShareProgressModal.tsx` (including PNG canvas export), `VisualGraphBuilder.tsx`, `RoadmapWorkspace.tsx`, `RoadmapAttachmentsModal.tsx`, `RoadmapAttachmentViewerPanel.tsx`, `RoadmapVisualizer.tsx`, `visualizer/*`, `YouTubeLearningSection.tsx`, `YouTubeZunoChatPanel.tsx`.
- **Admin console (12 pages + shell)**: `AdminLayout.tsx`, `AdminOverviewPage.tsx`, `AdminUsersPage.tsx`, `AdminRoadmapsPage.tsx`, `AdminNotesPage.tsx`, `AdminCompanyPacksPage.tsx`, `AdminResourcesPage.tsx`, `AdminAIMonitorPage.tsx`, `AdminAnalyticsPage.tsx`, `AdminSecurityPage.tsx`, `AdminPrivacyPage.tsx`, `AdminSettingsPage.tsx`, `UnauthorizedPage.tsx`.
- **Game UI wrappers & overlays (3D rendering/physics/controls untouched)**: `BambooRunPage.tsx`, `BambooRunGame.tsx`, `GardenPage.tsx`, `GardenHUD.tsx`, `GardenMenus.tsx`, `GardenExpansionPanels.tsx`, `MobileControls.tsx`, `WebGLFallback.tsx`, `ZunoPreviewCanvas.tsx` (container chrome only; Three.js light hex values preserved).
- **Unused legacy landing components harmonized**: `LandingNavbar.tsx`, `LandingFooter.tsx`, `ProductShowcaseSection.tsx`. (The other unused legacy files `CoreFeaturesSection.tsx`, `FinalCtaSection.tsx`, `HowItWorksSection.tsx`, `WhatsNewSection.tsx`, `WhyRoadcodeSection.tsx`, and `ZunoAiSection.tsx` are not imported anywhere and were left untouched.)

## Intentional color exceptions

- Algorithm step states in the DSA visualizer (`Active`, `Window / Frontier`, `Found / Locked`, `Discarded`), `IN_PROGRESS` node indicators in `RoadmapMiniDiagram.tsx` / `graphNodePrimitives.tsx`, and multi-phase Roadcode Flow / Mind Map category hues retain distinct colors for meaning.
- Dual-series Recharts bars (`#c27803` secondary series alongside `--rc-primary`), LeetCode amber heatmap, Leaderboard gold/silver/bronze medals, YouTube brand-red affordances, Resource `ARTICLE`/`COURSE` accents, third-party company logo white backdrops, and Garden collectible/power-up hues are preserved intentionally.
- Literal hex colors (`#112c23`, `#10251e`, `#bdeec6`, `#13291f`, `#edf4ec`, `#fffdf8`, `#c4d5ca`, etc.) are used inside always-dark forest panels, 2D canvas exports, translucent Tailwind v3 overlays, and `SettingsPage` Day/Night preview swatches.

## Bugs caught & fixed during verification

1. **Explore rapid-typing search loss**: Fixed and covered by `client/src/pages/ExploreRoadmapsPage.test.tsx`.
2. **Invalid Tailwind v3 CSS-variable opacity modifiers**: Fixed 30 `[var(--rc-*)]/<alpha>` classes across 10 files (plus invalid `/88`/`/92` opacity steps and Tailwind v4 `shadow-2xs`/`backdrop-blur-xs` classes) that silently compiled to nothing in Tailwind v3.4.17.
3. **Dark-mode contrast on `--rc-button`**: Updated `roadcode-gradient-bg` / AI icon / Play / Send / active tab buttons from `text-white` to `text-[var(--rc-button-text)]` (`#13291f` on `#bdeec6`).
4. **Mobile horizontal overflow (`390 × 844`)**: Fixed header/card overflows in `NotesPage.tsx`, `CompanyPacksPage.tsx`, `JobsPage.tsx`, and `PublicRoadmapChartPage.tsx`; all 11 tested public routes now have `overflowX: false`.

## Remaining verification limits

- Authenticated dashboards, roadmap selection/progress mutations, Zuno AI chat, analytics, resources, settings, and admin console pages were reviewed in code, lint, type-check, unit tests, and production build, but **not verified end-to-end in a live browser** because no non-production environment or disposable test account was available (left outstanding as requested).
- Automated screenshots cover public routes in light/dark themes and `390 × 844` mobile views as listed in [design-review/README.md](design-review/README.md); full gameplay runs in Bamboo Run / Garden were not scripted.
- Full screen-reader (AT) testing and 200% zoom testing remain manual.
- `roadcode-logo.svg` retains its original gradient because the landing page itself renders it as the approved reference.
