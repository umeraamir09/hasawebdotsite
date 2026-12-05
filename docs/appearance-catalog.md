# Appearance catalog

The approved themes, fonts, decorations and defaults. The source of truth is [`packages/theme/catalog.json`](../packages/theme/catalog.json), exported as `appearanceCatalog` from `@hasaweb/theme`, with exact token values, asset paths, font weight ranges, provenance and SHA-256 digests. Keep IDs stable once drafts use them and retain referenced asset versions. Unknown stored IDs fail publication validation with an owner correction; they never silently become another appearance.

## Template and defaults

| Setting | Value | Stored as |
| --- | --- | --- |
| Template | Portfolio: fixed profile then stacked optional sections | `portfolio-v1` (no draft field) |
| Theme | Leaf | `appearance.themeId = "leaf"` |
| Font | DM Sans | `appearance.fontId = "dm-sans"` |
| Initial mode | System | `appearance.colorMode = "system"` |
| Custom color | None | `appearance.customColor` omitted |
| Visitor light/dark switch | On | `appearance.modeToggle` omitted; `false` turns it off |
| Graph colors from the theme | Off (GitHub green) | `appearance.graphTheme` omitted; `true` turns it on |
| Decoration | None | `profile.decorationId` omitted (there is no `none` ID) |
| Face Reveal | Off | `profile.faceReveal.enabled = false`, no second photo |

Themes and fonts never change layout. There is no appearance step in onboarding.

## Themes

| Name, ID | Light | Dark | Reference |
| --- | --- | --- | --- |
| Leaf, `leaf` | Paper `#f7f8f5`, ink `#20241e`, lime `#bdeb70` | Night `#171c16`, text `#eef3e9`, lime `#bdeb70` | Brand and dark foundations |
| Violet, `violet` | Lilac `#eadcfa`, plum `#7934ad` | Plum `#2d1a3d`, lilac `#d19af4` | Geometric profile example |
| Clay, `clay` | Cream `#fff0d6`, terracotta `#c83b20` | Brown `#34211b`, peach `#ffa56b` | Illustrator profile example |
| Matcha, `matcha` | Milk foam `#f9f9e6`, olive `#6b770e` | Deep tea `#171d10`, matcha `#bdca6a` | Figma `269:4` |
| Strawberry, `strawberry` | Vanilla `#fff5e0`, berry `#b10a09` | Berry `#281315`, blush `#f5b8a6` | Figma `269:223` |
| Coffee, `coffee` | Warm milk `#faf5ea`, espresso `#6d3b17` | Espresso `#1c100b`, crema `#e7b272` | Figma `269:442` |

Each mode defines `page`, `surface`, `raised`, `text`, `muted`, `accent`, `onAccent`, `link`, `control`, `border`, `hover`, `pressed`, `focus` and `error`.

- Text, muted text, links and errors reach 4.5:1 on all three surfaces.
- Accent labels use `onAccent` on normal, hover and pressed fills.
- `control` is for control boundaries (including around primary buttons); `focus` is an offset ring against a surface; `border` is a decorative separator, not a control indicator.
- Never use the bright accent as body text on light surfaces.

Matcha, Strawberry and Coffee copy their semantic values exactly from the Figma variable collections. `packages/theme/src/figma-palettes.json` freezes those values and `catalog.test.ts` fails on drift.

System mode follows the visitor's preference. An explicit visitor choice (stored in localStorage) overrides the owner's initial mode on every page of that portfolio. With `modeToggle: false` the page has `data-mode-toggle="off"`: the button is hidden, the stored choice is ignored and System is unavailable in the Style panel. Turning the switch off while System is selected picks the custom color's own mode, or Light for a preset.

**Graph colors.** The GitHub graph's four filled levels are GitHub green unless `appearance.graphTheme` is `true`. Then the page has `data-graph-theme="on"` and `heatColors` (`packages/theme/src/heat.js`) derives the levels from the mode's `accent` and `raised` tokens: they keep the accent's hue, hold its chroma between 0.1 and 0.18 (a near-gray accent stays gray) and space four OKLCH lightness steps evenly. In light mode level 1 is at most 0.86 and at least 0.12 darker than `raised`, and level 4 reaches 0.44 or lower. In dark mode level 1 is at least 0.4 and 0.12 brighter than `raised`, and level 4 reaches 0.8 or higher. Level 0 stays `raised`. A custom color uses the generated palette's accent. Forced-colors mode paints filled squares `Highlight` either way.

**Custom colors.** The [OKLCH generator](../packages/theme/README.md#custom-palette-contract) treats the seed as a page background and builds both modes to WCAG 2.2 AA; without a seed the resolver returns the exact preset. The Style panel's Custom tile starts from the selected preset's accent. Choosing a color also selects its own mode, so the preview shows it as the page. The panel shows the color as a swatch and hex code. Clicking it opens a popover with a saturation and brightness area, a hue strip, a hex field, the browser's screen color picker where it exists, and Reset. The area and hue strip are keyboard sliders: arrows step 1% or 1 degree, Shift+arrows 10. A drag shows the color in the swatch and hex field as it moves and saves it once on release; arrow keys save after a 400 ms pause or when the popover closes. Under the swatch the panel offers up to four colors from each of the banner and avatar. It shows the generated light and dark pair and marks the one visitors see first. Choosing a preset, or Reset, removes the seed. The [architecture](architecture.md#7-components-rendering-and-appearance) describes how the generated palette reaches the preview and published pages.

## Fonts

| Name, ID | Variable weights | Fallbacks |
| --- | --- | --- |
| DM Sans, `dm-sans` | 100–1000 | Arial, sans-serif |
| Manrope, `manrope` | 200–800 | Arial, sans-serif |
| Lora, `lora` | 400–700 | Georgia, Times New Roman, serif |

Fonts apply to the whole portfolio, case studies and resume page, independent of theme. Unmodified variable TTFs and their SIL OFL notices are in `packages/theme/assets/fonts/` (from Google's official font repository), frozen by digest. Published pages load content-hashed copies from the platform asset host and each publication retains only its saved font. No third-party font requests. Any later subsetting must record new digests and keep the licenses.

## Decorations

| Name, ID | Implementation |
| --- | --- |
| Ginger cat, `cat` | Cleaned animated WebP (212 × 220, 32 frames, 3,920 ms loop) and a still |
| Hands, `hands` | Inline SVG and CSS: curled, palm and nails poses, hearts and sparkles over six seconds |
| Blue roses, `blue-roses` | A still WebP frame of roses on a thorny vine (528 × 528, 1.4 times the portrait) with an inline SVG butterfly and sparkles in CSS over five seconds |
| Ghost, `ghost` | A still WebP ghost (528 × 528, 1.4 times the portrait) drawn twice: the tail stays put and the head sinks down the portrait's left side and rises over 5.44 seconds, with an inline SVG mouth |
| Strawberry bunny, `strawberry-bunny` | One WebP (528 × 1584) holding three 1.4-times-the-portrait squares: the strawberry frame and two poses of a bunny. Over 3.25 seconds the bunny nibbles seven times, rises and takes a big bite |
| Straw hat, `straw-hat` | One WebP (528 × 1056) holding a straw hat and a navy rain hat, each a 1.4-times art box, with an inline SVG chin strap, rain and drips. Over 3.84 seconds rain starts, the straw hat pitches forward and swells into the navy hat, its shadow darkens the photo, the rain stops and the navy hat flattens back into the straw hat |

The editor chooses a decoration from a gallery that reads this list: "None" first, then each entry in catalog order, every tile showing the owner's banner and avatar wearing that decoration as a still (`PortfolioAvatar` with `still`). An entry may name a `category`. Once the catalog has more than eight entries the gallery adds a search field and one filter chip per category.

All six sit above the portrait and ignore pointer events. Portraits are 124 px on desktop and 104 px at widths up to 760 px. Decorative art is hidden from assistive technology.

**Motion policy.** The selected decoration autoplays, independent of Face Reveal. Portfolio animations have no pause or play control. Reduced motion shows the cat still, stationary hands, the butterfly resting on the roses, the risen ghost, the nibbling bunny or the dry straw hat without switching the portrait, stops shimmer and skips the reveal wipe, and preference changes apply immediately.

### Source reference component

The cat and hands are a faithful port from the owner's earlier portfolio, kept as a reference in `apps/web/components/` (`profile-avatar.tsx`, its CSS module and image loader, plus `profile-avatar-slot.tsx`). `apps/web/lib/avatar-import.test.ts` checks every imported file against its recorded digest, so do not edit them; only the asset-map import in `profile-avatar.tsx` differs from the source. Their fixed portraits and `Show photo of Umer Aamir` label are review fixtures, never owner defaults. Owner sites use the separate owner-data markup in `packages/components`, generated by `scripts/generate-renderer-avatar.mjs`.

Preview the reference with `pnpm dev:web --port 3000` at `/catalog/avatar-decorations`.

**Regenerating the cat.** `pnpm --filter @hasaweb/web generate:avatar` runs the unchanged source generator (`apps/web/scripts/generate-avatar-decoration.mjs`) through a wrapper that restores the reviewed files on failure. With Node 22.22.1, sharp 0.35.5, libvips 8.18.7 and libwebp 1.6.0, the generator's exact-byte guard fails on RGB changes under fully transparent pixels (zero visible or alpha differences). The checked-in clean assets are the accepted originals. Fixing the guard is a separate tooling change; do not redraw or simplify the art to work around it.

### Blue roses

Blue roses is platform art, not part of the imported reference. The markup is `packages/components/src/blue-roses.tsx` and the styles `blue-roses.css` beside it; `scripts/generate-renderer-avatar.mjs` adds both to the generated `avatar.tsx` and `avatar.css`. Every animation starts on the resting pose (butterfly on the upper right), so the gallery still, reduced motion and the sharing card all show it there. The frame image was generated on a green screen, keyed and graded toward periwinkle; replacing it means updating its digest in the catalog and rerunning `pnpm generate:renderer-assets` and `pnpm generate:sharing-card-art`. A publication retains the frame only when blue roses is its saved decoration.

### Ghost

The ghost is platform art built the same way: `packages/components/src/ghost.tsx` and `ghost.css`, added to the generated files by `scripts/generate-renderer-avatar.mjs`. The frame image is vector art rendered to WebP. Its rows 235 to 295 (of 528) are one repeated row of the body. The component draws the image twice: a copy clipped below row 236 is the tail and stays put, and a copy clipped above it is the head, which moves down 11% of the art box and turns 4 degrees. Because the rows it slides over are identical, the join doesn't show. A replacement frame needs the same straight stretch at the same rows, or the cut and travel in `ghost.css` must change with it. Every animation starts on the risen pose with the wailing mouth, which the gallery still, reduced motion and the sharing card show. Replacing the frame means updating its digest in the catalog and rerunning `pnpm generate:renderer-assets` and `pnpm generate:sharing-card-art`. A publication retains the frame only when the ghost is its saved decoration.

### Strawberry bunny

The strawberry bunny is platform art: `packages/components/src/strawberry-bunny.tsx` and `strawberry-bunny.css`, added to the generated files by `scripts/generate-renderer-avatar.mjs`. Its WebP is three art-box squares stacked top to bottom: the strawberries, the bunny nibbling, and the same bunny biting with its eyes shut and ears folded back. The component draws the image three times with `object-fit: cover` and picks a square with `object-position`, so no copy reaches outside the art box. Both bunny copies share a parent that squashes and stretches from the bunny's feet, and the biting pose replaces the nibbling one for the last third of a second. Every animation starts on the nibbling pose, which the gallery still, reduced motion and the sharing card show. The art was generated on a green screen and keyed; the two poses come from one generated image and are aligned on their feet. Replacing it means keeping the three squares in that order, updating the digest in the catalog and rerunning `pnpm generate:renderer-assets` and `pnpm generate:sharing-card-art`. A publication retains the image only when the strawberry bunny is its saved decoration.

### Straw hat

The straw hat is platform art in `packages/components/src/straw-hat.tsx` and `straw-hat.css`, added to the generated files by `scripts/generate-renderer-avatar.mjs`. Its image stacks two full art-box squares: the straw hat on top and the navy rain hat below, each drawn in place and generated together on a green screen, then keyed. The component draws the image once per pose with `object-position`. `scale(1.141, 1.4527)` about 50% 11.2% of the art box maps the straw hat's outline onto the navy hat's. During a change both images take the same tilt and scale, with the navy scale divided by that mapping, so they share one outline. Each pose is clipped to its side of one vertical edge that sweeps across the hat while it changes shape. If either hat is redrawn, the mapping in `straw-hat.css` must be measured again. The two chin straps share one SVG layer and cross-fade. The rain and drips are inline SVG too. The hat's shadow is a translucent layer over the photo inside the portrait's 6 px border, sized from `--profile-avatar-radius`. Every animation starts on the dry straw hat with no rain or shadow, which the gallery still, reduced motion and the sharing card show. Replacing the image means updating its digest in the catalog and rerunning `pnpm generate:renderer-assets` and `pnpm generate:sharing-card-art`. A publication retains the image only when the straw hat is its saved decoration.
