# Visual review captures

Before captures are from the live public site (`roadcode.xyz`) at the start of the redesign pass. After captures are from the local production build (`client/dist`) using a strict read-only `GET`-only proxy to public catalog endpoints (no mutations, no cookies, no auth writes). Desktop: `1280 × 800`; mobile: `390 × 844`.

## Landing page reference (untouched)

- Light desktop: [landing-light-desktop.png](landing-light-desktop.png)
- Dark desktop: [landing-dark-desktop.png](landing-dark-desktop.png)

## Before vs. After (public views)

| View | Before desktop | After desktop | Before mobile | After mobile |
| --- | --- | --- | --- | --- |
| Explore · light | [before desktop](explore-before-desktop.png) | [after desktop](explore-after-desktop.png) | [before mobile](explore-before-mobile.png) | [after mobile](explore-after-mobile.png) |
| Explore · dark | [before desktop](explore-dark-before-desktop.png) | [after desktop](explore-dark-after-desktop.png) | [before mobile](explore-dark-before-mobile.png) | — |
| Study material · light | [before desktop](study-before-desktop.png) | [after desktop](study-after-desktop.png) | [before mobile](study-before-mobile.png) | [after mobile](study-after-mobile.png) |
| Jobs · light | [before desktop](jobs-before-desktop.png) | [after desktop](jobs-after-desktop.png) | [before mobile](jobs-before-mobile.png) | [after mobile](jobs-after-mobile.png) |
| DSA visualizer · light | [before desktop](dsa-before-desktop.png) | [after desktop](dsa-after-desktop.png) | [before mobile](dsa-before-mobile.png) | [after mobile](dsa-after-mobile.png) |
| Bamboo Run · light | [before desktop](bamboo-before-desktop.png) | [after desktop](bamboo-after-desktop.png) | [before mobile](bamboo-before-mobile.png) | [after mobile](bamboo-after-mobile.png) |
| Garden | [before desktop](garden-before-desktop.png) | [after desktop](garden-after-desktop.png) | [before mobile](garden-before-mobile.png) | [after mobile](garden-after-mobile.png) |

## Additional unified after captures

| View | Capture |
| --- | --- |
| Explore · dark error state | [explore-dark-error-desktop.png](explore-dark-error-desktop.png) |
| Study material · dark desktop | [study-dark-after-desktop.png](study-dark-after-desktop.png) |
| Company packs · light desktop | [company-packs-after-desktop.png](company-packs-after-desktop.png) |
| Company packs · dark desktop | [company-packs-dark-after-desktop.png](company-packs-dark-after-desktop.png) |
| Jobs · dark desktop | [jobs-dark-after-desktop.png](jobs-dark-after-desktop.png) |
| DSA visualizer · dark desktop | [dsa-dark-after-desktop.png](dsa-dark-after-desktop.png) |
| Public roadmap visualizer · light desktop | [public-roadmap-after-desktop.png](public-roadmap-after-desktop.png) |
| Sign in · light desktop | [login-after-desktop.png](login-after-desktop.png) |
| Sign in · dark desktop | [login-dark-after-desktop.png](login-dark-after-desktop.png) |
| Register · dark desktop (captured mid-fade) | [register-dark-after-desktop.png](register-dark-after-desktop.png) |
| Docs · dark desktop | [docs-dark-after-desktop.png](docs-dark-after-desktop.png) |
| Privacy notice · dark desktop | [privacy-dark-after-desktop.png](privacy-dark-after-desktop.png) |
| 404 not found · dark desktop | [notfound-dark-after-desktop.png](notfound-dark-after-desktop.png) |
| Bamboo Run · dark desktop | [bamboo-dark-after-desktop.png](bamboo-dark-after-desktop.png) |
| Garden settings overlay · mobile | [garden-settings-mobile.png](garden-settings-mobile.png) |

## Mobile responsive overflow verification (`390 × 844`)

All 11 tested public routes report `scrollWidth <= innerWidth` (`overflowX: false`) after fixing four standalone header/card overflows in `NotesPage.tsx`, `CompanyPacksPage.tsx`, `JobsPage.tsx`, and `PublicRoadmapChartPage.tsx`: `/`, `/explore`, `/study-material`, `/company-packs`, `/jobs`, `/dsa-visualizer`, `/docs`, `/privacy`, `/login`, `/register`, and `/roadmaps/public/9eea97c2-049b-46b0-a8a5-08f3b4427fc6`.

## Remaining verification limits

Authenticated dashboard, My Roadmaps, roadmap editor/builder, Zuno AI, analytics, leaderboard, resources, settings, and admin console captures were not taken because no non-production environment or disposable test account was available (left outstanding as requested). Full end-to-end game run loops (beyond title screen and Garden Settings overlay) were also not exercised in this headless review.
