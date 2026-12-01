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

The app uses the pixel town look. Host Grotesk is the UI face. Geist Mono is the address, status, and key-cap face. Silkscreen is only for short kickers (panel titles, rail labels, section tags) at 12 px or larger. Selection is lime (`#c4f25c`) with ink text (`#151515`). Published portfolios keep their catalog fonts and themes.

The shared controls are in `apps/web/components/workbench`: Button, IconButton, Toggle, Field, Area, Chip, FilterChip, StatusPill, SectionRow, SegmentedControl, Popover and Dialog, plus the icon set. `pixel.css` is the shared layer, loaded by `workbench.css`. The landing page and the setup guide import it and do not keep their own corner polygons. `/catalog/workbench` shows each control in both schemes. Controls show real state and results and carry no helper text the design does not show.

There are no pixel editor-shell frames in Figma. The shell layout still follows `406:1147`. The paint comes from Foundations (`613:6`), the library (`605:104`, section 05 editor), and the landing page (`553:2`).

- **Tokens.** `workbench.css` defines the Workbench collection as `--wb-*` custom properties (`bg/panel` is `--wb-bg-panel`). `pixel.css` defines the Pixel town collection as `--px-*` (`paper-100` is `--px-paper-100`). Both follow the operating system's color scheme, and `data-wb-scheme="light"` or `"dark"` pins one, including on the setup guide. A screen opts in with `class="workbench"`. `figma-tokens.json` records both collections. `workbench.test.ts` checks the CSS against them. Five Workbench values move to reach WCAG 2.2 AA (`text/tertiary` in both schemes, and the light `success/base`, `warning/base` and `danger/base`). Pixel town adds two: `text/tertiary` `#a3a3a0` becomes `#686866` on light paper, and `red` `#d93a3a` becomes `#c03333` in light and `#ff7a6b` in dark. `--wb-line-control` is not in Figma: it is the 3:1 boundary for an off toggle.
- **Corners.** `--px-sm`, `--px-md` and `--px-lg` are the stepped polygons. Small corners are for buttons, pills, chips and toggles. Medium corners are for fields, rows and popovers. Large corners are for cards, dialogs and the canvas frame. `clip-path` removes an outer outline and a border, so focus is a 3 px ink ring inset by 5 px, and states change the fill. Hard ink shadows are `filter: drop-shadow(0 4px 0 var(--px-ink))` on a wrapper around popovers, dialogs and a raised button. A clipped element does not carry `box-shadow`.
- **Fonts.** The unmodified variable TTFs and their SIL OFL notices are in `apps/web/fonts/`, from Google's font repository at a pinned commit. `fonts.json` records each source and SHA-256 digest, and the test checks the bytes. Next.js serves content-hashed copies; there are no third-party font requests.
- **Density.** Rows are at least 40 px tall. Below 1024 px, the small segmented control and the small button are at least 32 px.
- **Contrast and focus.** Text pairs reach 4.5:1 and the focus ring, the issue dot and control boundaries reach 3:1 in both schemes. The test lists each pair.
- **Keyboard.** Toggle, Chip, FilterChip and SectionRow are native buttons. SegmentedControl is a radio group: Tab reaches the selected segment, and arrow keys, Home and End select another. Popover moves focus inside when it opens and closes on Escape (returning focus to its trigger), an outside click or focus leaving it. Dialog is a centered modal above 640 px and a bottom sheet at 640 px and below; it traps Tab, closes on Escape, the close button or the scrim, and returns focus to where it was. `controls.test.tsx` covers this behavior.

The editor shell (top bar, rail, panel, canvas outline, Add section gallery and the mobile dock and sheets) uses these controls and the shared pixel layer. Below 1024 px the editor uses the phone layout, so the 768 px tablet gets the full-width preview and sheets. The Style panel uses Workbench tiles: native radios cover each theme and font tile, and Mode is a SegmentedControl. The Share panel, the Publish popover and the account menu use them too:

- **Publish** opens a popover under the top bar's button (Figma `414:8373`). A saved revision is read before the popover opens, without pausing edits, so the count and the outline dots are current. Issues are listed by their label, with the section and icon underneath, and each opens its control: content issues the Build editor, address and sharing issues the Share panel, theme and font issues the Style panel. While issues are listed the button turns grey and the top bar's Publish button shows their count. Clicking Publish still checks the draft on the server and lists what blocks it. Before the first Publish the popover holds the address field, and Enter reserves it. The button reads Publish, Publish changes, Publishing (with a progress bar), or Try again, and a finished Publish shows "You're live" with Copy and Open until the popover closes or the draft changes.
- **Share** shows the address card (the field before the first Publish; the host, status, Copy and Open after it), the link preview with Title and Description, the sharing image and Unpublish.
- **The account menu** opens from the avatar with the owner's name and address, the sign-in methods, Sign out and Delete account.

Projects and skills use the shared controls. Each entry is a card with its reorder handle on the card, and a new empty field stays quiet until it is touched or Publish is open. Work experience, text, contact, resume and the sharing image still use the earlier bordered controls until phase 51.3 moves them onto this layer. Phase 51.6 covers that move and the remaining editor behavior.

## Initial setup

See [onboarding.md](onboarding.md) for the guide's behavior and layout. The guide uses the shared pixel layer and the Workbench controls in both schemes. A `data-wb-scheme` pin selects the same colors as the operating system. Host Grotesk sets the step titles the way the landing headings do. Silkscreen is the step kicker. Geist Mono is the address and the key caps. The canvas is white in light mode and night `#0e0e10` in dark. Lime (`#c4f25c`) is selection and the current progress segment. Nothing is outlined: every piece is a filled shape whose corners come from the shared clip-path. Containers (cards, lists, the Review frame) sit on paper `#f4f4f0` (`#17171a` in dark). Popovers sit on a raised fill (`#ffffff`, `#2a2a2f` in dark). Fields, pills and secondary buttons take the deeper fill (`#e9e8e2`, `#232327` in dark). The line on a focused answer field is the 3 px inset ring. The house sprite is the home mark and the cat sits on the address field. Guide-only layout stays in `setup-guide.css`: the 64 px answer field with its pill or key cap, the Setup v2 pills, the surface cards, the Review frame with the landing's browser chrome, and the action row. The Profile card reuses the editor's image slots and crop dialogs (reposition, zoom, Reset, Apply crop, Cancel). Review uses the real shared renderer with the same device and scheme switch as the editor's top bar.

## Figma access

Use the connected Figma MCP to read design context, screenshots and assets. If it is unavailable or cannot open the file, say so and ask the user to connect it. Never claim to have inspected a design you could not open.

**The file is read-only.** Do not create, edit or delete anything in it unless the user asks for that change. If a change seems necessary, explain what and why and ask first. MCP access does not authorize writes.

## Entry page

`apps/web/app/page.tsx` and `landing.css` follow the pixel town landing at 1440 and 390 px. The Figma copy, colors and stepped corners carry over; where a frame would mislead a visitor the page differs: sample portfolios are not links (their addresses do not exist), the share bar copies and opens the real `example.hasaweb.site`, the footer has no legal column (there are no terms or privacy pages yet), the receipt's rows line up, and the hero headline is set at about 100 px, the size the Figma text box shows. The blocks section shows every optional component plus case studies.

A signed-in visitor sees go to editor in the header, the phone menu and the footer. That link opens `/editor`. Sign in and start building stay for a signed-out visitor.

The people and pixel art are samples in `public/landing/town`. Everything that describes the product reads the catalog: the theme cards and style stage use each theme's tokens, the three approved fonts, the custom-color palette generator and the real `PortfolioAvatar` for decorations, so the hero's Maya and the stage's Leo wear the same cat and hands a published portfolio does. A name typed in either address field appears on the tapes, the street sign, the receipt and the postcard as it is typed, and Start building stores it as the setup guide's Address suggestion.

Motion: `LandingMotion` reveals sections as they enter and gives scroll-linked elements a `--p` progress (the browser mockup scrolls Maya's page, the statement fills in word by word, Maya walks the road through the four steps to LIVE). The github block drops into the stack and visitors can then drag blocks, or move a focused block with the arrow keys, to swap them. A cursor tours the style controls until the visitor touches one. Without JavaScript or with reduced motion every section shows in its finished state and the ambient loops stop.

