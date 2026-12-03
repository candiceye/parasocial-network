# Parasocial Network: agent rules

Personal, invite-only PWA owned by Candice. Friends look after each other's
pixel characters by doing daily habits. Read `SPEC.md` before changing behavior.

## Hard rules

1. **True per-pixel art.** Every sprite, scene, icon and pixel heading is an
   explicit grid of square cells. Each cell is exactly one solid palette color
   or empty.
   - Author art as character maps + palettes (or cell grids built in code).
     Validate row lengths and palette keys; throw on mismatch.
   - Compose scenes in grid space (stamp into one grid). Never position
     separate pixel pieces with CSS offsets or transforms.
   - Render 1 cell = 1 canvas pixel, upscale with `image-rendering: pixelated`
     by whole numbers only. Pan cameras in whole-cell steps.
   - No anti-aliasing, partial alpha, gradients, shadows, opacity, blur,
     transforms or border-radius on pixel art. Round corners by leaving
     corner cells empty. Polygons are rasterized by testing each cell center.
   - Exception requested by Candice: bottom inventory items use subtle soft CSS
     drop shadows for separation from the town. Keep the sprites themselves crisp.
   - Time-of-day tinting recolors whole cells; never blend inside a cell.
   - Keep an automated check (dev-only overlay or test) that every canvas has
     integer scale, alpha 0 or 255 only, and only palette colors.
2. **Art style is "Softserve"** (style 4 in `design/art-styles.html`):
   no outlines, shapes separated by color only, soft pastel palette, tiny dot
   face, pastel shine band on hair. Candice rejected dark outlines and 2x3 eyes
   with white highlight dots.
3. **UI type is the pixel font ("PN Pixel", built from the town-name glyphs by
   `scripts/build-pixel-font.py` into `src/assets/pn-pixel.woff`). Map name and status tags also use PN Pixel. No serif fonts anywhere.** Use font sizes that are
   multiples of 4px (8, 12, 16, 24, 32). Headings may be pixel text drawn on the art grid. UI is game-y: hard 3px borders, hard offset shadows
   (no blur), saturated but calm colors. Not "warm paper".
   - Use `src/ui/CloseButton.tsx` for dismiss controls everywhere, including
     onboarding, sheets, mini dialogs, and notices. It matches the compact
     character-card X. The closet uses a pixel Back arrow in the same frame instead
     of an X. Keep Back navigation and confirmation actions distinct.
   - Use `useModalStack` for every modal, including portal dialogs. Each stacked
     modal extends 4px beyond each side of the dialog below, within screen edges.
4. **Copy:** casual and direct. No em dashes or en dashes in UI text.
   Notifications are plain statements, not in a character's voice.
   Use the person's pronouns when set, otherwise their name. Never guess.
5. **Privacy:** current town members can see each other’s active habit names and daily counts.
   No WindBorne/work data. Personal accounts only.
6. **Secrets** live in Vercel/Supabase env settings or local `.env.local`
   (gitignored). Never commit, print or paste keys.
7. Original art and music only. Do not recreate characters, music or assets
   from existing games.
8. Do not commit or push unless Candice asks.

## Design references

`design/` holds the approved mockups: `mockup-v9.html` (iso town,
customizer, time of day), `screens-v10.html` (sign-up habits, bus stop,
Monday reveal, log today, Sunday review, notification), `art-styles.html`
(pick style 4). `engine-v9.js` / `chars-v9.js` contain a working pixel engine
(grid, stamp, fillPoly, iso projection, tinting, pixel font, check) to port.
