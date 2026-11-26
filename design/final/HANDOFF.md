# App icon handoff

Candice picked the Softserve face (the placeholder `appIcon()` from
`design/screens-v11.html`): dark-haired girl with a pastel shine band, dot
eyes, blush and a small pink mouth on warm yellow. Preview and comparison:
`design/app-icon-final.html`.

## What changed from the placeholder

- Redrawn from 18 x 18 cells to **30 x 30** with the same shapes, palette
  and layout. 18 cells cannot reach 60, 192 or 512 px by whole-number
  scaling, and 30 can (with 1 padding cell for 192 and 512).
- Eyes are now 2 x 2 dots and the mouth is 4 cells over 2 (a tiny smile
  curve), so they keep the same visual weight at the finer grid.
- Corner cells are filled. The icon is a full square; iOS and Android round
  the corners themselves. Do not add border-radius or transparency.

## Files

| File | Use |
| --- | --- |
| `app-icon.js` | Source of truth: `APP_ICON_MAP` (30 rows, 1 char = 1 cell), `APP_ICON_PALETTE`, and `appIconGrid(pad)` which validates rows and keys and returns hex cells. |
| `app-icon-180.png` | `apple-touch-icon` (30 cells x 6). |
| `app-icon-192.png` | Manifest icon 192 (32 cells x 6, 1 padding cell). |
| `app-icon-512.png` | Manifest icon 512 (32 cells x 16, 1 padding cell). |
| `export-icon.mjs` | Regenerates the three PNGs: `node design/final/export-icon.mjs`. Nearest-neighbor, opaque RGB, palette colors only. |

Padding adds yellow on the top, left and right, and continues the hair and
face one row at the bottom, so the chin crop stays flush with the edge.

## Suggested adoption

1. Copy the PNGs into `public/` (for example `public/icons/`) and point
   `<link rel="apple-touch-icon">` at the 180 and the web manifest `icons`
   at 192 and 512 (`"purpose": "any"`). If you also want `maskable`, the face
   fits inside the safe circle; only the outer hair edges get trimmed.
2. In the app, replace the placeholder `appIcon()` with
   `appIconGrid(0)` from `app-icon.js` (or a copy of its map and palette)
   and render it through the normal pixel path: 1 cell = 1 canvas pixel,
   whole-number CSS scale, `image-rendering: pixelated`.
3. Keep the icon covered by the existing pixel check (integer scale, alpha
   0 or 255, palette colors only).
