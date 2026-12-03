# Wall sign placement, option 6

**Findings**

- No remaining P0/P1/P2 placement or interaction issues.
- The plaque now sits directly below the roof on the first occupied house's front wall. The freestanding billboard and its supporting bushes are removed. Residents, road, fountain, and park remain visible.
- Intentional native-art constraint: a house front is 20 art cells wide. The town plaque uses a miniature texture sampled from the current message, rather than expanding across the house. It is not readable at this scale. Tapping it opens the complete message in the existing large pixel font, including all 60 permitted characters. This constraint was reviewed with the parent agent before implementation.

**Visual evidence**

- Selected source: `/Users/candiceye/.codex/generated_images/01a2339c-8154-7353-a82e-52293a2251b4/exec-f673b2ad-9788-404c-9967-55848c2769f9.png` (1159 × 1357).
- Browser implementation: `screenshots/wall-sign-5-afternoon.png` (390 × 844 pixels, 390 × 844 CSS viewport, density 1).
- Full-view and focused-region comparison: `screenshots/wall-sign-comparison.png`. Viewed together in one comparison image. The source is a cropped town mockup; the implementation is an actual full app screen. The comparison crops out app controls and scales the source to the same town width. The focused comparison enlarges the implementation by an integer factor of 3 to compare the plaque and name label.
- Additional states: `screenshots/wall-sign-5-day.png`, `screenshots/wall-sign-5-night.png`, `screenshots/wall-sign-12-day.png`, `screenshots/wall-sign-12-night.png`, `screenshots/wall-sign-full-message.png`.
- Fixture residents, health, car animation frame and clothing differ from the mockup. These are existing game state, not design changes.

**Required fidelity surfaces**

- Typography: unchanged native pixel font for the readable close-up and resident names. Town-scale miniature text intentionally follows the fixed house resolution noted above. No added text over the art.
- Spacing/layout: plaque stays within the upper front wall. No freestanding sign remains in the gap between houses. Resident positions stay fixed. Host name alone moves down three art cells for separation.
- Colors/tokens: existing cream, muted teal frame and purple ink; existing time-of-day tinting remains. Night plaque uses the existing gently lit character palette.
- Image quality: existing native solid-cell renderer reused. No fractional art positioning, smoothing, CSS transforms, or new raster scene. The generated visual is a placement reference, not a replacement for interactive native game art.
- Copy/content: the current editable message and 60-character limit remain unchanged. The full message appears in the sign close-up; markers and existing editing flow remain available.

**Comparison history**

1. Initial native plaque: a one-cell overlap was detected between a Candice-length label and the plaque. This was a P2 readability issue.
2. Fixed only the hosting house's name label offset by three art cells. Captured `wall-sign-5-afternoon.png` again and produced the full/focused comparison. Exact plaque-cell versus label-rectangle checks pass. No overlap remains.

**Verification**

- 44 relevant billboard and town/car rendering tests passed. Original small blocks have no sign or hit area. Expanded towns retain the rest of the scene, including character pixels.
- Browser checks passed for 5 and 12 residents, day and night: direct plaque taps open Town sign; taps below the plaque still open that resident's building. No console errors.
- 60-character close-up displays the complete accessible message and fits the mobile panel width.
- Frontend TypeScript passed.
- Local mock data only, no live mutations and no deployment by this agent.

**Implementation checklist**

- [x] Upper-wall plaque replaces freestanding billboard.
- [x] Resident labels and character art remain clear.
- [x] Distinct sign and house click targets.
- [x] Small block exclusion and night rendering preserved.
- [x] Full editable message preserved in close-up.

**Follow-up polish**

- None required for placement. A future higher-resolution town renderer could allow readable lettering directly on a house-width plaque.

final result: passed
