---
name: Emma (hiemma.online)
description: Marketing home for Emma, the AI phone secretary for small service businesses in Portugal.
colors:
  pine: "#173d32"
  pine-deep: "#12322a"
  pine-night: "#0e2821"
  sage: "#b4c7b5"
  sage-mist: "#d7e3d8"
  ivory: "#f5f2ea"
  linen: "#f7f6f1"
  white: "#ffffff"
  graphite: "#202522"
  moss-grey: "#5a645d"
  hairline: "#dfe0d6"
  on-pine: "#f5f2ea"
  on-pine-soft: "#b7c6ba"
  on-pine-faint: "#b0c3b4"
  amber-ink: "#8a4b12"
  amber-wash: "#f6e6cf"
typography:
  display:
    fontFamily: "Schibsted Grotesk, system-ui, sans-serif"
    fontSize: "clamp(2.6rem, 1rem + 5.4vw, 5.25rem)"
    fontWeight: 600
    lineHeight: 1
    letterSpacing: "-0.04em"
  headline:
    fontFamily: "Schibsted Grotesk, system-ui, sans-serif"
    fontSize: "clamp(2rem, 1.3rem + 2.4vw, 3rem)"
    fontWeight: 600
    lineHeight: 1.08
    letterSpacing: "-0.025em"
  statement:
    fontFamily: "Schibsted Grotesk, system-ui, sans-serif"
    fontSize: "clamp(1.75rem, 1rem + 2.6vw, 3rem)"
    fontWeight: 600
    lineHeight: 1.16
    letterSpacing: "-0.03em"
  title:
    fontFamily: "Schibsted Grotesk, system-ui, sans-serif"
    fontSize: "1.125rem"
    fontWeight: 600
    lineHeight: 1.3
    letterSpacing: "-0.01em"
  body:
    fontFamily: "Schibsted Grotesk, system-ui, sans-serif"
    fontSize: "16px"
    fontWeight: 400
    lineHeight: 1.55
  body-small:
    fontFamily: "Schibsted Grotesk, system-ui, sans-serif"
    fontSize: "14px"
    fontWeight: 400
    lineHeight: 1.55
  label:
    fontFamily: "Schibsted Grotesk, system-ui, sans-serif"
    fontSize: "12px"
    fontWeight: 500
    lineHeight: 1.3
    fontFeature: "\"tnum\" 1"
rounded:
  sm: "8px"
  button: "10px"
  md: "16px"
  panel: "20px"
  tile: "22px"
  lg: "28px"
  pill: "99px"
spacing:
  xs: "8px"
  sm: "12px"
  md: "16px"
  lg: "24px"
  xl: "48px"
  section: "112px"
components:
  button-dark:
    backgroundColor: "{colors.pine}"
    textColor: "{colors.on-pine}"
    rounded: "{rounded.button}"
    padding: "0 20px"
    height: "44px"
  button-dark-hover:
    backgroundColor: "{colors.pine-night}"
  button-light:
    backgroundColor: "{colors.white}"
    textColor: "{colors.pine}"
    rounded: "{rounded.button}"
    padding: "0 20px"
    height: "44px"
  button-light-hover:
    backgroundColor: "{colors.ivory}"
  button-ghost:
    textColor: "{colors.on-pine}"
    rounded: "{rounded.button}"
    padding: "0 20px"
    height: "44px"
  kicker:
    backgroundColor: "{colors.white}"
    textColor: "{colors.moss-grey}"
    typography: "{typography.label}"
    rounded: "{rounded.pill}"
    padding: "3px 12px 3px 3px"
  kicker-number:
    backgroundColor: "{colors.sage-mist}"
    textColor: "{colors.pine}"
    rounded: "{rounded.pill}"
    padding: "1px 8px"
  card:
    backgroundColor: "{colors.white}"
    textColor: "{colors.graphite}"
    rounded: "{rounded.md}"
    padding: "12px"
  card-inset:
    backgroundColor: "{colors.linen}"
    rounded: "12px"
    padding: "18px"
  card-pine:
    backgroundColor: "{colors.pine}"
    textColor: "{colors.on-pine}"
    rounded: "{rounded.md}"
    padding: "28px"
  nav:
    backgroundColor: "{colors.white}"
    rounded: "14px"
    padding: "8px 8px 8px 20px"
  tag:
    backgroundColor: "{colors.sage-mist}"
    textColor: "{colors.pine}"
    rounded: "5px"
    padding: "2px 7px"
  tag-warn:
    backgroundColor: "{colors.amber-wash}"
    textColor: "{colors.amber-ink}"
---

# Design System: Emma (hiemma.online)

## Overview

**Creative North Star: "The Switchboard in the Pines"**

A calm, precise marketing world built on one deep pine green and a lot of white air. Loose calls come in, tidy requests go out: the page shows that mechanism rather than describing it. Full-bleed pine fields (hero, start band, closing box) bracket white and ivory reading sections, and the green is quiet enough that the product mock-ups, transcripts and photographs carry the story. A misty pine-forest photograph sits under a dark pine wash in the two late green sections, so the brand colour reads as a place, not a flat fill.

The structure is a close reproduction of a reference template the user pinned (a Metrivo Framer site), adapted to Emma's own content and palette. That pinned structure includes things this system would otherwise not invent: numbered pill labels above section headings, a continuous text-on-curves hero animation, a two-row opposite-direction tile marquee, a scroll-lit statement paragraph, and a sticky three-step walkthrough. They are recorded here as the user's decisions, not as defaults to extend to other surfaces without that same mandate.

Density is moderate and editorial: one idea per section, centred or split headings, 112px of vertical air between sections, white cards with hairline borders on ivory or white grounds. Every illustration of the product is labelled as an example; nothing claims usage numbers, prices or customers.

**Key Characteristics:**
- One brand green (pine) used as whole fields, never as a decorative accent sprinkled on white.
- Sage as the only accent: the hub, the highlighted plan, the caller's speech bubble, active toggles, kicker numbers.
- Schibsted Grotesk everywhere, semibold headings with tight negative tracking, regular body.
- White cards, 16px corners, 1px hairline borders, soft long shadows only on floating elements.
- Motion is mechanism: text that travels along dotted curves into the Emma symbol, tiles that slide, words that light as you read, steps that follow the scroll. All of it is optional; content stands without it.

## Colors

A restrained forest palette: one deep green, one pale sage accent, warm off-whites, and a near-black graphite for text.

### Primary
- **Pine** (#173d32): the brand field. Hero background (as a radial gradient from a lighter pine top-centre into pine-deep), the start band and closing box under the forest photograph, the dark feature card, dark buttons, the active progress bar, focus rings on light grounds.
- **Pine Deep** (#12322a) and **Pine Night** (#0e2821): the shadow side of pine. Pine-deep ends the hero gradient and fills the hero's icon chips; pine-night is the hover for dark buttons, the core node of the connections map, and the 72-90% wash laid over the forest photograph.

### Secondary
- **Sage** (#b4c7b5): the single accent. The Emma hub disc, outgoing-flow icon chips, the "with Emma" dot, the caller bubble, the highlighted plan card, active switches on pine, kicker numbers on pine, text selection.
- **Sage Mist** (#d7e3d8): sage diluted for light grounds. Kicker number pills, tags, active sidebar item, triage field chips.

### Tertiary
- **Amber Ink** (#8a4b12) on **Amber Wash** (#f6e6cf): the only warm signal, reserved for urgency ("Urgente" tag). Never decorative.

### Neutral
- **Graphite** (#202522): all body and heading text on light grounds.
- **Moss Grey** (#5a645d): secondary text, kicker labels, captions, nav links at rest.
- **Hairline** (#dfe0d6): every 1px border and divider (cards, stats rules, FAQ rows, split-head rule).
- **White** (#ffffff): the page ground and every card.
- **Ivory** (#f5f2ea): the alternate section ground ("Como funciona", "Para quem") and the light-button hover. Also the text colour on pine (`on-pine`).
- **Linen** (#f7f6f1): inset wells inside cards (mock panels, app sidebar, kanban columns, FAQ side card, next-step box).
- **On-pine soft / faint** (#b7c6ba / #b0c3b4): secondary and tertiary text on pine fields.

### Named Rules
**The Field Not Fleck Rule.** Pine appears as whole surfaces (a section, a card, a button), never as thin decorative strokes or tinted text on white. On white, green speaks only through buttons, marks, the progress bar and icon strokes.

**The One Accent Rule.** Sage is the only accent. A second accent hue is not added; amber exists solely to mean "urgent".

**The Forest Wash Rule.** A photograph under a pine section always sits beneath a pine-night wash between 70% and 90% opacity, with pine as the fallback colour, so ivory text holds contrast regardless of the image.

## Typography

**Display Font:** Schibsted Grotesk (self-hosted variable, 200-800, with system-ui fallback)
**Body Font:** Schibsted Grotesk
**Label Font:** Schibsted Grotesk with tabular numerals

**Character:** a single geometric-humanist sans doing all the work. Headings are semibold (600) with tight negative tracking that grows tighter as size grows; body stays regular and roomy. The voice is calm and direct, never shouty: no uppercase headings, no display weights above 700.

### Hierarchy
- **Display** (600, clamp(2.6rem → 5.25rem), line-height 1, -0.04em): the hero headline only, one line ("Chamadas, atendidas.").
- **Closing headline** (600, clamp(2.2rem → 3.75rem), -0.035em): the final call-to-action box only.
- **Headline** (600, clamp(2rem → 3rem), 1.08, -0.025em): every section h2, balanced wrapping.
- **Statement** (600, clamp(1.75rem → 3rem), 1.16, -0.03em, max 22em): the scroll-lit "Porquê" paragraph, with inline outlined icon squares sized in em.
- **Stat figure** (600, 44px, -0.03em, tabular): the four facts row; unit text beside it at 18px moss grey.
- **Title** (600, 1.125rem, 1.3, -0.01em): card and step headings. Larger titles on pine feature card (1.6rem) and plan cards (1.4rem).
- **Body** (400, 16px, 1.55): paragraphs; lead paragraph 17px/1.5 at max 26rem; section intros max 30rem.
- **Body small** (400, 14px): card descriptions, side notes, FAQ card, footer.
- **Label** (500, 12-13px, tabular numerals): kickers, step numbers, captions, "Exemplo ilustrativo", node labels.

### Named Rules
**The Tight-at-Size Rule.** Letter-spacing scales with size: -0.01em at titles, -0.025em at section heads, -0.03/-0.035em at statement and closing, -0.04em at display. Body text is never tracked.

**The Tabular Numbers Rule.** Every number that counts or labels (kicker numbers, step numbers, KPIs, stats, forwarding codes) uses tabular numerals.

## Layout

A centred column of `min(1240px, 100% - 48px)` (becoming `100% - 32px` below 640px). Mock-ups and plan grids narrow to 1000-1100px. Sections stack vertically with 112px top padding (96-120px bottom), and a 48px gap from heading block to content. Two heading patterns alternate: **centred** (kicker, h2, intro stacked with 16px gaps) and **split** (kicker + h2 on the left, a short note on the right separated by a 1px hairline rule, aligned to the baseline). Grids are simple: 1.7fr/1fr feature top row, three equal cards below, four equal stats with hairline column rules, 300px steps beside a fluid stage.

Rhythm: 8 / 12 / 16 / 24 / 48 / 112. Cards gap 16px; inner padding 12px (feature cards), 18-28px (insets, pine card, receipt).

The hero is a pine field with rounded bottom corners (28px) and 164px top padding to clear the floating nav. The start band is inset 12px from each viewport edge with 28px corners; the closing box sits inside the content column with the same corners.

Responsive: at 1000px the nav links hide, split heads stack, grids collapse to one column, the sticky walkthrough unpins and shows all three steps and the transcript statically. At 640px the hero flow drops to two strands and larger text, the connections map hides its inner ring of nodes, and the start band goes full width.

## Elevation & Depth

Mostly flat with tonal layering: white cards on ivory or white grounds, linen wells inside white cards, hairline borders doing the separating. Shadows exist only on things that float above the page (the nav, the app mock, the transcript card, the receipt, toasts, the hub) and they are long, soft, pine-tinted and pulled upward with negative spread, never hard or offset.

### Shadow Vocabulary
- **Nav float** (`box-shadow: 0 1px 2px rgb(14 40 33 / .06), 0 8px 24px -12px rgb(14 40 33 / .25)`): the fixed white navigation bar.
- **Mock lift** (`box-shadow: 0 30px 60px -40px rgb(14 40 33 / .45)`): large product mock-ups (app panel, receipt at .5).
- **Card on photo** (`box-shadow: 0 2px 4px rgb(14 40 33 / .08), 0 24px 48px -24px rgb(14 40 33 / .55)`): the white transcript card over the walkthrough photos.
- **Active step** (`box-shadow: 0 1px 2px rgb(14 40 33 / .05), 0 14px 30px -22px rgb(14 40 33 / .4)`): the current step card in "Como funciona".
- **Hub halo** (`box-shadow: 0 0 0 10px rgb(180 199 181 / .12), 0 12px 30px -8px rgb(0 0 0 / .45)`): the sage Emma disc in the hero; the connections core uses the same 10px sage ring at .25.
- **Embossed tile** (`box-shadow: inset 0 1px 0 rgb(255 255 255 / .18), 0 12px 24px -14px rgb(23 61 50 / .7)`): pine gradient tiles in the marquee and pine nodes on the connections map.

### Named Rules
**The Float-Only Rule.** A shadow means the element floats above the page (fixed, overlapping a photo, or a showcased mock). Cards that sit in a grid get a hairline border, not a shadow.

## Shapes

Soft, friendly geometry. The base card corner is 16px; nested insets step down (12px wells, 8-10px chips and inner rows, 5px tags) so radii stay concentric. Showcase containers go larger (20px app mock and receipt, 22px walkthrough stage and marquee tiles, 28px pine fields). Pills (99px) carry kickers, the hero label, the hero action chip and switches. Circles are reserved for the Emma hub, flow icon chips, status dots and the rotated dashed "Exemplo" stamp. Borders are always 1px hairline; dotted lines (1.5px dots, 5px gaps, round caps) are the connecting motif in the hero and closing flows, dashed animated lines on the connections map.

## Components

### Buttons
Compact, confident, never loud.
- **Shape:** gently rounded (10px), 44px minimum height, 0 20px padding, Schibsted Grotesk 600 15px.
- **Dark:** pine fill, ivory text; hover deepens to pine-night. Used on light grounds (nav, FAQ card).
- **Light:** white fill, pine text; hover to ivory. The primary action on pine fields ("Entrar").
- **Ghost:** transparent with a 28% ivory border on pine; hover raises the border to 60% and adds a 6% ivory wash. Secondary action on pine ("Ver como funciona").
- **Press:** all buttons scale to .97 on active. Transitions 200ms on the system ease.
- **Arrow link:** text link with a 28px pine square holding a white arrow that nudges 3px right on hover.

### Kicker (numbered section label)
A user decision carried from the pinned reference: every section heading is preceded by a small pill holding a two-digit number and a section name ("00 O seu painel" through "10 Quando quiser").
- **Style:** 1px hairline border, white fill (transparent on ivory sections), moss-grey 12px/500 label; the number in a sage-mist pill with pine text, tabular numerals.
- **On pine:** 20% ivory border, 5% ivory wash, on-pine-soft text, number in solid sage with pine-night text.
- **Motion:** on first view the label decodes from random 0/1 characters into its text over ~14 frames.
- Scope: this pattern belongs to this page's pinned structure. It is not a default for new surfaces unless the user asks for it there too.

### Cards / Containers
- **Feature card:** white, 1px hairline, 16px corners, 12px padding, holding a linen inset mock (12px corners) above a title and a 14px moss-grey description.
- **Pine card:** solid pine, 28px padding, larger title (1.6rem), list rows on a 7% ivory wash with switches.
- **Plan / step card (start band):** white on the forest-washed pine, 18px corners, 24px padding; the middle step in sage. Checklist items use a drawn pine check (border-left/bottom rotated -45deg), not a glyph.
- **Who row:** white, hairline, 16px corners, three columns (photo 220px, body, before/after side panel with struck-through "before").
- **Receipt:** white, hairline, 20px corners, 28px padding, mock lift shadow; highlights use pine semibold text (no background marker).

### Chips and Tags
- **Tag:** sage-mist fill, pine 11px/600 text, 5px corners. **Warn tag:** amber wash with amber ink.
- **Hero pill:** pill border at 16% ivory on pine, a solid sage tag at its start ("Telefone"), trailing arrow icon.
- **Switch:** 30×18 pill, sage when on (pine when on light), white thumb that slides 12px.

### Navigation
A floating white bar fixed 16px from the top, content-column wide, 14px corners, nav-float shadow. Logo left (104px), four moss-grey 15px links centred that darken to graphite on hover, dark "Entrar" button right. Below 1000px the links hide and the bar keeps logo and button.

### Hero flow (signature)
Four dotted curves (Telemóvel, Fixo, Fora de horas, Recado) sweep from the left edge into a 76px sage disc holding the Emma symbol at centre; one dotted curve leaves it rising to the right. Short call fragments travel continuously along the incoming curves as SVG text in 46% ivory, fading out as they approach the hub, interleaved with 18px pine-deep icon chips; handled requests travel out at 88% ivory with sage chips. A sage pill above the hub cycles through what Emma just did every 2.6s. Left/right edge masks fade the strands. Text advances by whole repeat widths so the loop never jumps. Labelled "Exemplo ilustrativo". The closing box repeats a single outgoing curve.

### Forwarding-code marquee (signature)
Two rows of 96px tiles (22px corners) sliding in opposite directions over 60s, the second row offset 64px; pauses on hover. Tiles alternate between hairline tiles filled with a 12px dot grid and pine-gradient code tiles (embossed) carrying the code in 24px/700 white and its meaning in 12px. Edges masked to transparent.

### Scroll-lit statement (signature)
The "Porquê" paragraph splits into words that start at a pale grey (#b9c0ba) and turn graphite in reading order as the paragraph crosses the viewport; inline 1.05em outlined icon squares sit in the line. Without script or with reduced motion the whole paragraph is graphite.

### Sticky walkthrough (signature)
A 200vh stage pins a 300px column of three step cards beside a 22px-cornered photo stage. The active step lifts to white with the active-step shadow, reveals its description and a 3px pine progress bar that fills with scroll. Three photographs crossfade (800ms opacity, 1.6s settle from 1.04 scale) under a white transcript card anchored bottom-left: a six-bar pine wave, Emma bubbles in warm off-white with a squared bottom-left corner, caller bubbles in sage with a squared bottom-right corner. Toasts ("Pedido registado", "Reunião marcada") rise in at the top-right on steps two and three.

### FAQ
Hairline rows with 14px corners, 600 summaries, a drawn plus that rotates to a minus on open. A sticky side column holds the heading and a linen "Já tem conta?" card.

## Do's and Don'ts

### Do:
- **Do** put brand green down as whole fields (hero, start band, closing box, the dark feature card) and keep reading sections white or ivory.
- **Do** use sage as the only accent, and amber only for urgency.
- **Do** lay pine-night at 70-90% over any photograph that carries text, with pine as the fallback colour.
- **Do** separate grid cards with 1px hairline borders and reserve shadows for floating elements, using the long soft pine-tinted values above.
- **Do** keep corners concentric: 16px cards, 12px wells, 8-10px rows and buttons, 5px tags, 28px fields.
- **Do** set every counted or labelling number in tabular numerals.
- **Do** label every product illustration, mock-up and transcript as an example ("Dados de exemplo", "Exemplo ilustrativo", the dashed stamp).
- **Do** draw icons as inline 1.6-1.8px round-cap strokes in currentColor.
- **Do** make every motion optional: content must read fully with scripts off or prefers-reduced-motion, which stops all animation and transition.

### Don't:
- **Don't** introduce a second accent hue or a second typeface.
- **Don't** use hard offset shadows, or put shadows on cards that sit in a grid.
- **Don't** set headings in uppercase or track body text.
- **Don't** show invented customers, testimonials, prices or usage metrics; the stats row states product facts only.
- **Don't** carry the numbered kicker pills or the reference template's section choreography to other surfaces by default; they are this page's pinned structure, chosen by the user.
