# Text legibility repair, 2026-11-26

Local checkout only. Existing uncommitted work retained. No commit or deployment.

## Findings and fixes

1. Home HUD and map: improved. HUD secondary text is darker by day and lighter at night. Profile/ward panels now use solid phase-specific fills, with solid backing for History, Shop and the map instructions. Town heading uses dark day ink. Map badges already used 12px text and opaque fills; retained those. At 320px the ward thumbnail is hidden to leave room for readable copy and the log action.
2. Resident detail: improved. YOUR WARD and NOT YOUR WARD are 12px (previously 8px), using the primary theme ink. Night contrast increased from 2.22:1 to 10.12:1; day is 12.74:1. Status badges keep dark text on pastel fills in both phases. Habit section labels and weekday names are now 12px. Both ward variants fit at 320x640 without inner scrolling.
3. Habits: improved. Section labels now 12px; secondary and checked text use stronger theme colors. Sample log sheet fits at 320x640. Choice/result/undo flows were not exercised in this pass.
4. Shop, inventory and BUX: healthy in sampled states. Shared secondary text improved. History was inspected after correcting a fixture timestamp field; the initial blank History capture was rejected, not treated as product behavior.
5. Settings: improved. Labels are 12px. Selected pastel pronoun chips retain dark text at night. Profile checked at 390x844; Device and Town checked at 320x640, day and night.
6. Onboarding/auth: improved. Labels and step captions are 12px; placeholders use explicit secondary ink. Sign-up profile and habit selection checked at 390x844; sign-in checked at 320x640, day and night. No real accounts created or credentials submitted.
7. Avatar customizer: text improved to 12px, option grid adjusted and existing Character/Outfit tabs activate on taller phones. Small-phone customizer still scrolls (937px content in 640px viewport), with sticky preview. This is an explicit exception to the no-scroll target, not a fully resolved layout. Final 390px customizer check was blocked by a preview resize error: “The desktop did not draw the page at the new size. Show or restore the T3 Code window and try again.” Earlier 390px customizer images are intermediate, not final verification.

## Verification

- `npm run build` passed after final edits: both TypeScript projects and Vite build. Existing large-bundle warning remains.
- 63 explicit palette text/background pairs computed using sRGB relative luminance; all >=4.5:1, minimum 4.78:1. Includes day/night surfaces, selected options, status fills, errors and sunrise/afternoon tokens. Results: `color-pairs.json`.
- Browser DOM sampling found no enabled text under 12px or computed text contrast under 4.5:1 on the sampled surfaces. `browser-checks.json` records the results. Ancestor-background checks do not model canvas pixels or pseudo-element backing, so the explicit palette checks and visual inspection supplement them.
- Home, resident detail, habits, shop, inventory, balance, history, settings profile, sign-up profile and habit setup captured at 390x844 in both phases. Additional 320x640 captures cover home, both ward labels, habits, settings Device/Town and sign-in. These sampled screens have no text overflowing their panels. Offscreen names in the pannable map are expected.
- Before and after screenshots were inspected. CSS-only repair, no API or production data changes. `tests/browser/legibility.html` and `.tsx` are local fixtures with blocked data writes and reproducible day/night states.

## Coverage limits

This is not a full accessibility certification. Disabled text, icon contrast, canvas-rendered heading contrast, screen-reader behavior, keyboard flows, zoom and native-phone rendering are not comprehensively tested. Long names, maximum-length habits, populated/paginated history, every avatar option, sign-up credential/error states, install prompts, waiting room, group creation, weekly reveal/review, and care-choice/undo/result states were not fully exercised. Sunrise/afternoon checked computationally, not visually. The customizer remains scrollable on small phones.

## Final screenshots

- `after-day-home.png`, `after-night-home.png` (390x844)
- `after-day-member.png`, `after-night-member.png` (390x844)
- `after-day-320-your-ward.png`, `after-night-320-your-ward.png`
- `after-day-320-not-your-ward.png`, `after-night-320-not-your-ward.png`
- `after-day-320-customizer.png`, `after-night-320-customizer.png` (scrolling limitation)
- Other individual captures are named by phase and surface in this directory.
