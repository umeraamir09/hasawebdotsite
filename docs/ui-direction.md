# UI direction

The visual reference is the [hasaweb.site Direction A Figma file](https://www.figma.com/design/rjvDSCHPajF3Lpe8qNxX5U/hasaweb.site---Direction-A---SIDE-B?node-id=392-2). Use it for layout, typography, color, spacing and component appearance. [product.md](product.md) controls scope and [acceptance-criteria.md](acceptance-criteria.md) controls behavior.

## Useful nodes

File key `rjvDSCHPajF3Lpe8qNxX5U`. The editor and the setup guide follow page "Editor / Workbench" (`392:2`) and the "Setup v2" sections of page "Onboarding / A little space to begin" (`325:2`). The entry page is page "Marketing / Pixel town landing" (`553:2`), built with the pieces on "UI library / Pixel town" (`605:104`) and the tokens on "Foundations / Pixel town" (`613:6`). The setup guide wears the same look. The hidden older frames on `325:2` are not the target. Do not use page "Editor / Made for your work" (`192:694`) or the older `A /` and `Hero /` styles.

| Node | What |
| --- | --- |
| `392:2` | Editor / Workbench page: the Workbench variables (Light and Dark), Geist text styles and every editor frame |
| `393:2` | Icon set |
| `394:2` | Components board: Button, IconButton, Toggle, Field, Area, SectionRow, RailItem, StatusPill, Chip |
| `406:1147` | Editor shell: top bar, rail, panel and canvas |
| `404:226` | Portfolio kit used inside editor previews |
| `325:2` | Onboarding page; the setup guide is its Setup v2 sections |
| `553:2` | Pixel town landing: Host Grotesk, ink outlines with stepped corners, lime selection and pixel sprites. The entry page is built from its desktop (`555:2`), phone (`573:2`) and open-menu (`579:2`) frames; the pixel art is frame `559:2`. The setup guide takes its look from here |
| `605:104`, `613:6` | Pixel town UI library and foundations: pixel buttons, tags, address field, FAQ item, step card, panels, browser window; colors, type, stepped corners, hard shadows |
| `471:11455` | Setup v2 kit |
| `471:11501`, `477:13531` | Setup v2 desktop frames, light and dark |
| `476:12712`, `477:14158` | Setup v2 phone frames, light and dark |
| `460:10192` | Hidden earlier states the guide follows where Setup v2 has no frame: taken address, provider suggestions, cropping, public email, private GitHub authorization and save states |
| `330:252`, `330:271`, `330:533` | Avatar, banner and mobile crop dialogs |
| `330:371` | Public email confirmation |

Portfolio previews and published pages follow the owner's design on page "Portfolio / Source" (`494:30086`): homepage frames for desktop, tablet and phone in both schemes, plus the header, profile card, section, case study, resume and unavailable page frames. The design's tokens map onto the catalog theme variables, its Space Grotesk and DM Sans text uses the owner's catalog font (headings bold), and its IBM Plex Mono labels use the system monospace stack. Portfolio themes and their Figma boards are listed in [appearance-catalog.md](appearance-catalog.md).

## Workbench foundations

The editor wears the pixel town look: Host Grotesk, Geist Mono for addresses and counts, ink and lime, stepped corners and hard ink shadows (see [Pixel town foundations](#pixel-town-foundations)). The setup guide uses the same controls. Published portfolios keep their catalog fonts and themes, and the preview, the Add section thumbnails and the decoration tiles render catalog themes, so they never read the editor tokens.

The shared controls are in `apps/web/components/workbench`: Button, IconButton, Toggle, Field, Area, Chip, FilterChip, StatusPill, SectionRow, SegmentedControl, Popover, Menu, MenuItem, Progress, Toast and Dialog, plus the icon set. They follow Figma `607:117` (actions), `609:314` (inputs), `611:404` (feedback) and `611:468` (editor). `/catalog/workbench` shows each control in both schemes. Controls show real state and results and carry no helper text the design does not show.

- **Tokens.** `workbench.css` defines the Workbench collection (Figma page `392:2`) as `--wb-*` custom properties (`bg/panel` is `--wb-bg-panel`). They follow the operating system's color scheme, and `data-wb-scheme="light"` or `"dark"` pins one. A screen opts in with `class="workbench"`. `figma-tokens.json` records the Figma values; `workbench.test.ts` checks the CSS against them and lists the five values changed to reach WCAG 2.2 AA (`text/tertiary` in both schemes, and the light `success/base`, `warning/base` and `danger/base`).
- **Editor remap.** `.workbench.owner-editor`, a dialog layer and any screen with `data-wb-look="pixel"` point each `--wb-*` name at a `--pt-*` token. `figma-tokens.json` records the mapping and the test checks it. Six color values are raw because the pixel value fails AA: light `text/secondary` and `text/tertiary` (the pixel grays are 4.1:1 on the field fill and 2.5:1 on white), light `success/base`, `warning/base` and `danger/base`, and dark `text/tertiary`. The two lime washes, the scrim and the two inverse washes are raw because no pixel token has the role. `--wb-bg-row` (a section row at rest) and `--wb-line-control` (a 3:1 control edge) are app-only. The setup guide keeps the unmapped Workbench values and sets its own fonts and canvas.
- **Shapes.** Controls are clipped to the stepped corners and carry no border. A clip-path also cuts off an outline and a box-shadow, so an outlined shape (outline buttons, a focused field, the selected row, popovers, menus and dialogs) is an ink layer under a smaller fill layer on a host with no clip, and its hard shadow is `filter: drop-shadow()` on that host. Dialog scrolls its body, not the dialog, so the layers stay put.
- **States.** Primary is ink and turns lime on hover; accent is lime; secondary is fill; outline is ink-edged on Ink 3; ghost has no fill; danger is a soft red that turns solid on hover. Pressed drops the control 2 px. A field is a fill that gains an ink edge and Ink 3 while focused, or a red edge on error, and its caret is violet. Lime does not reach 3:1 on white, so every selected or on state also carries ink: a selected segment is ink, a selected FilterChip shows a check, a selected SectionRow has an ink edge, the Toggle knob is ink on lime, and the current Progress segment has an ink edge.
- **Status.** StatusPill is an ink toast with a pixel dot: green for `live`, yellow for `pending`, red for `issue` and gray for `draft`. Its label states the status in words.
- **Contrast and focus.** Text pairs reach 4.5:1 and control boundaries, state indicators and the focus ring reach 3:1 in both schemes; the test lists each pair. The focus ring is 2 px, ink in light and paper in dark, drawn inside a clipped control (4 px in for the 6 px corners, 6 px for rows) and outside an unclipped one (Toggle, the chip's remove button). It flips to the inverse color on an ink control and to ink on lime. Menu items show the ring on top of the lime hover. The test checks that no clipped rule sets an outline or a box-shadow.
- **Fonts.** The unmodified variable TTFs and their SIL OFL notices are in `apps/web/fonts/`, from Google's font repository at a pinned commit. `fonts.json` records each source and SHA-256 digest, and the test checks the bytes. Next.js serves content-hashed copies; there are no third-party font requests.
- **Keyboard.** Toggle, Chip, FilterChip and SectionRow are native buttons. SegmentedControl is a radio group: Tab reaches the selected segment, and arrow keys, Home and End select another. Popover moves focus inside when it opens and closes on Escape (returning focus to its trigger), an outside click or focus leaving it. Menu is `role="menu"` with `role="menuitem"` buttons: it opens on click or ArrowDown, focus starts on the first item, arrow keys, Home and End move with wrapping, Escape and Tab close it, and choosing an item closes it and returns focus to the trigger before the item acts. An item's text is its accessible name. Dialog is a centered modal above 640 px and a bottom sheet at 640 px and below; it traps Tab, closes on Escape, the close button or the scrim, and returns focus to where it was. `controls.test.tsx` covers this behavior.
- **Row and progress.** SectionRow takes a `sprite` (a section sprite in place of the icon), `dragging` (raised on Ink 4) and `trail` (a chevron, or a decorative eye or crossed eye). Progress is a `role="progressbar"` with one segment per step: done is ink, the current one lime inside an ink edge, the rest fill.

The editor shell (top bar, rail, panel, canvas outline, Add section gallery and the mobile dock and sheets) uses these controls in the pixel town look. Below 1024 px the editor uses the phone layout, so the 768 px tablet gets the full-width preview and sheets. The Style panel uses Workbench tiles: native radios cover each theme and font tile, and Mode is a SegmentedControl. The Share panel, the Publish popover and the account menu use them too:

- **Publish** opens a popover under the top bar's button (Figma `414:8373`). Opening it, or a new saved revision while it is open, reads the saved draft's issues without pausing edits. Issues are listed by their label, with the section and icon underneath, and each opens its control: content issues the Build editor, address and sharing issues the Share panel, theme and font issues the Style panel. While issues are listed the button turns grey and the top bar's Publish button shows their count. Clicking Publish still checks the draft on the server and lists what blocks it. Before the first Publish the popover holds the address field, and Enter reserves it. The button reads Publish, Publish changes, Publishing (with stepped Progress), or Try again, and a finished Publish shows "You're live" with Copy and Open until the popover closes or the draft changes.
- **Share** shows the address card (the field before the first Publish; the host, status, Copy and Open after it), the link preview with Title and Description, the sharing image and Unpublish.
- **The account menu** opens from the avatar with the owner's name and address, the sign-in methods, Sign out and Delete account. Sign out and Delete account are Menu items.

The shell's own parts:

- **Top bar.** The home mark is the house sprite. The address is in Geist Mono after a pixel dot for the publication status; the status word is for assistive technology only. The save state is a StatusPill: green when saved, yellow while saving or loading, red when a save failed or input is unsaved. Publish is ink, and lime with ink text while the saved draft differs from the live site or nothing is live yet.
- **Rail.** Build, Style and Share have pixel icons and Silkscreen labels. The open panel is lime inside an ink edge.
- **Panel.** Each view has one title, in a solid header that stays at the top while the panel scrolls. Section editors do not repeat it. Group kickers such as "Sections 4" are Silkscreen.
- **Page outline.** Sections are SectionRows with their sprite and item count. Hovering or focusing a row swaps its chevron for a remove button, which touch screens always show. The profile card has pixel corners and no border.
- **Add section.** Each tile has the section's sprite and name under its preview. A section that is already on the page shows the added state from Figma `5:321`: a faded preview and an ink check.
- **Canvas outline.** The selection is an ink outline with a lime tag inside its top edge, so the tag never covers the portfolio header. The outline clears while Style or Share is open and comes back with Build.
- **"You're live"** (Figma `612:662`) is an ink sign with a lime light and the host, the title, and Copy and Open.
- **Phone.** The dock and sheets have pixel corners and a hard ink shadow, and the canvas keeps room at the bottom so the dock never covers the end of the preview.

- **Toasts.** `ToastProvider` wraps the editor and `useToast()` (in `components/workbench`) shows a toast; outside the provider, as in the setup guide, it does nothing. A toast is the Figma `612:768` bar: an ink fill with stepped corners, a square status mark and a Geist Mono message. The mark is lime for a result (`live`), white for `info` and red for `error`. The region is a polite `aria-live` status area named "Notifications" that stays mounted, fixed above the bottom edge (above the dock on a phone). Three toasts show at most, and a toast with the same message and tone as one on screen replaces it. A toast lasts 4 seconds, an error 7 and one with an action button 8, and the timer waits while the pointer or focus is inside the region. The optional action (`{ label, run }`, such as Undo) is a lime underlined button that runs and closes the toast. Toasts report: section added or removed, item removed (project, skill, category, role, case study, link), link copied, image uploaded or failed, published ("you're live at the host") and a failed save. Nothing else toasts, and no toast repeats text already beside the control.
- **Motion.** Motion is CSS only and runs in four to six steps to match the pixel look. Each animation sits inside `prefers-reduced-motion: no-preference`, so reduced motion shows the final state at once, and none has a pause control.
  - The page outline slides in from the left and a section editor from the right.
  - Reordered rows, in the outline and in item lists, slide from their old place to the new one. A drag that placed the row by hand does not replay it.
  - The canvas selection outline and its tag slide to a newly selected section. Scrolling and resizing move it without delay.
  - The save dot pops when a save finishes.
  - While Publish runs, the Progress segments fill one stage at a time and the current segment blinks.
  - "You're live" pops the sparkles, house and star sprites in.
- **Section editors.** List items (projects, roles, skills, categories) are collapsible rows: grip, sprite or logo, title, chevron and a row menu with Move up, Move down and Remove. A list of up to three rows starts open and a longer one starts closed; a new row and the row a publish issue points at open. Rich text has one toolbar row: a block-type menu (Paragraph, Heading 2 to 4), bullet and numbered lists, a link popover, Undo and Redo.
- **Uploads.** The upload tile is the drop zone and the upload button: clicking it picks a file, dropping a file on it uploads, and a filled tile shows a pencil badge and replaces the image. It shows empty, drag over, uploading (segmented progress), filled and error states (Figma `611:606`). Face Reveal and the other section image slots use the same empty tile. The crop and removal dialogs are pixel Dialogs; removal uses a danger button beside a secondary Cancel.
- **Account deletion.** Delete account opens a pixel Dialog that lists what goes, with a secondary Keep my account (focused) beside a danger Delete permanently.

## Pixel town foundations

The entry page, sign-in and the setup guide share one token file, `apps/web/components/pixel/pixel.css`, built from "Foundations / Pixel town" (`613:6`). A screen imports it and reads these `--pt-*` custom properties; no other stylesheet declares one.

- **Colors.** The primitives (`ink`, `lime/500`, `night/900` and the rest) and the light board are on `:root`, named after Figma (`bg/surface` is `--pt-bg-surface`, `gray/600` is `--pt-gray-600`). The dark board applies inside `class="workbench"`, following the operating system's scheme unless `data-wb-scheme` pins one, so the entry page and sign-in stay light.
- **Corners.** `--pt-corner-sm`, `-md`, `-lg` and `-xl` are clip-path polygons stepped on a 2 px grid: a 4 px corner in two steps for buttons, pills and chips, 6 px for fields, rows and popovers, 8 px for cards, panels and frames, 16 px for hero blocks. A clip-path also cuts off outlines and box-shadows, so draw a hard shadow with `filter: drop-shadow()` on an unclipped wrapper and a focus ring inside the clip.
- **Shadows.** `--pt-hard-ink-3`, `-4`, `-5` and `-12` are the Figma hard shadows: ink, no blur, offset down by 3, 4 or 5 px, or by 12 px down and right.
- **Fonts.** `--pt-font-sans` (Host Grotesk), `--pt-font-mono` (Geist Mono) and `--pt-font-pixel` (Silkscreen), with their `@font-face` rules.
- **Check.** `pixel-tokens.json` records the Figma values and `pixel.test.ts` checks the CSS against them, including the 2 px grid and that nothing else declares a `--pt-*` property. The shipped corners are larger than the ones the foundations board draws (a 2 px notch, a 3 px notch and an 8 px corner in 4 px stairs). The file records both, and the entry page and the guide keep the shipped shapes.

The entry page keeps four values the foundations do not have: its tertiary text (`#8a8a86`), a second violet (`#8753f0`), lavender (`#f1eaff`) and its layout and easing variables.

## Initial setup

See [onboarding.md](onboarding.md) for the guide's behavior and layout. The guide uses the Workbench controls and text colors with the shared pixel town tokens in both schemes, restyled after the pixel town landing (`553:2`): Host Grotesk instead of Geist (step titles are set like the landing's headings), the Silkscreen pixel font for the step kicker above each title, Geist Mono for the address and key caps, a white canvas in light mode, and lime (`#c4f25c`) for selection and the current progress segment. Nothing is outlined: every piece is a filled shape whose pixel-circle corners come from its clip-path, stepped on a 2 px grid in three sizes (small for buttons, pills and chips; medium for fields, lists and the avatar photo; large for cards, the Review frame and the avatar ring). Containers (cards, lists, the Review frame) sit on a warm surface (`#f4f4f0`, `#17171a` in dark) and popovers on a raised one (`#ffffff`, `#2a2a2f` in dark); fields, pills and secondary buttons take a deeper fill (`#e9e8e2`, `#232327` in dark). The only line is the 3 px focus ring on a focused answer field. The house sprite is the home mark and the cat sits on the address field. Its own pieces are in `setup-guide.css`: the 64 px answer field with its pill or key cap, the Setup v2 pills (selected ones turn lime), the surface cards, the Review frame with the landing's browser chrome, and the action row. The Profile card reuses the editor's image slots and crop dialogs (reposition, zoom, Reset, Apply crop, Cancel). Review uses the real shared renderer with the same device and scheme switch as the editor's top bar.

## Figma access

Use the connected Figma MCP to read design context, screenshots and assets. If it is unavailable or cannot open the file, say so and ask the user to connect it. Never claim to have inspected a design you could not open.

**The file is read-only.** Do not create, edit or delete anything in it unless the user asks for that change. If a change seems necessary, explain what and why and ask first. MCP access does not authorize writes.

## Entry page

`apps/web/app/page.tsx` and `landing.css` follow the pixel town landing at 1440 and 390 px, with colors, corners and fonts from the shared tokens in `pixel.css`. The Figma copy, colors and stepped corners carry over; where a frame would mislead a visitor the page differs: sample portfolios are not links (their addresses do not exist), the share bar copies and opens the real `example.hasaweb.site`, the footer has no legal column (there are no terms or privacy pages yet), the receipt's rows line up, and the hero headline is set at about 100 px, the size the Figma text box shows. The blocks section shows every optional component plus case studies.

A signed-in visitor sees go to editor in the header, the phone menu and the footer. That link opens `/editor`. Sign in and start building stay for a signed-out visitor.

The people and pixel art are samples in `public/landing/town`. Everything that describes the product reads the catalog: the theme cards and style stage use each theme's tokens, the three approved fonts, the custom-color palette generator and the real `PortfolioAvatar` for decorations, so the hero's Maya and the stage's Leo wear the same cat and hands a published portfolio does. A name typed in either address field appears on the tapes, the street sign, the receipt and the postcard as it is typed, and Start building stores it as the setup guide's Address suggestion.

Motion: `LandingMotion` reveals sections as they enter and gives scroll-linked elements a `--p` progress (the browser mockup scrolls Maya's page, the statement fills in word by word, Maya walks the road through the four steps to LIVE). The github block drops into the stack and visitors can then drag blocks, or move a focused block with the arrow keys, to swap them. A cursor tours the style controls until the visitor touches one. Without JavaScript or with reduced motion every section shows in its finished state and the ambient loops stop.

