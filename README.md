# Badge Press Studio

A single-page tool for making round pin-badge prints. Design badges (place, scale and rotate images over the cut line, fold zone and visible face), then lay out copies on A4 or US Letter and download or print a PDF at true millimetre scale.

**Live:** https://oldstarchy.github.io/badge-press-studio/

- Defaults: 44 mm cut circle, 32 mm visible face, 1.5 mm visible fold. All configurable.
- Everything runs in the browser. Designs are saved in that browser's local storage (IndexedDB); nothing is uploaded.
- **Layers**: each design is a background plus a stack of image and text layers (reorder, hide, delete). Text layers can be a box that auto-sizes the text to fit, or curved text that follows the badge edge.
- **Shapes, opacity and blend modes**: shape layers (whole badge, circle or polygon, optionally filling outside the shape, with a soft edge) for dimming, fading, desaturating or spotlighting the art. Every layer has an opacity and a blend mode (Multiply, Screen, Darken/min, Lighten/max, Saturation, …).
- **Badge data**: a spreadsheet-style grid (paste from Excel/Sheets/CSV, or edit as text) where each row becomes one badge. Text layers pull values with `{Column}`; `~` is a non-breaking space and `|` a line break. Rows starting with `@` change style for the rows below (`@font`, `@weight`, `@italic`, `@color`, `@copies`, `@reset`, or `@Layer.font …` for one layer). Rows whose text is too small, overflows, or spills past the face are flagged.
- **Save project** writes every design (images embedded), print quantities and badge/sheet settings to a `.json` file; **Open project…** loads one back, replacing the current project or adding its designs. Use this to back up work or move it between browsers.
- Print the PDF at 100% / Actual size, not "Fit to page". Check the 50 mm scale bar.

## Code layout

Plain HTML, CSS and JavaScript with no build step. The scripts are classic `<script>` files that share one global scope and load in this order (see the bottom of `index.html`):

| File | What it does |
| --- | --- |
| `js/core.js` | helpers, saved settings, IndexedDB storage, undo/redo |
| `js/model.js` | designs and layers (image/text/shape), colour key, background fills |
| `js/render.js` | drawing a badge: background, then each layer with its opacity and blend mode |
| `js/editor.js` | the editor canvas: drag, zoom, rotate, anchor and snapping, touch modes |
| `js/controls.js` | the image, colour and background panels |
| `js/images.js` | adding images (file, drop, paste) and the design list |
| `js/sheet.js` | badge size, sheet packing, print preview and PDF export |
| `js/preview3d.js` | the 3D preview (three.js, loaded on first use) |
| `js/text.js` | text layers, auto-fit and curved text, badge data grid, directives, warnings, fonts |
| `js/shapes.js` | opacity/blend controls and shape layers |
| `js/project.js` | saving and opening project files |
| `js/app.js` | tabs, first-run examples, start-up |

Formatting is Prettier (`.prettierrc.json`). Pushing to `main` deploys the site to GitHub Pages via `.github/workflows/pages.yml`.
