# Young Muslims: design guide

This is the look and behaviour of the Young Muslims app. Use it for the app, and for any small tool or page that must look like part of Young Muslims: an internal dashboard, a sign-up page, a one-off page that an AI assistant makes.

The file stands alone. You do not need the app's code to follow it.

- For work **in this repo**, the component names are in `docs/technical/brand-tokens.md`, and the live components are at `/design` in the app.
- The source of the brand is the Young Muslims brand kit. Where this guide differs from the kit, the section "Decided exceptions" says so.

## The idea in five lines

1. **Calm, flat and square.** Warm paper, dark ink, one blue. No rounded corners, no shadows, no gradients on surfaces.
2. **Rows, not cards.** A list is rows with a thin line between them.
3. **One loud place.** Colour and brand shapes are for the doorway screens (Login, Welcome) and the one large header. Daily screens stay quiet.
4. **A phone first.** At least half of the members use a phone. Design at 390 px wide, then widen.
5. **Plain words.** Short sentences. A button starts with a verb and says what it does.

## Colour

| Name | Hex | Job |
|---|---|---|
| Deep Obsidian | `#171725` | Text. Dark headers. The edge of a field. |
| Warm Snow | `#FCFAF8` | The page background. |
| Royal Blue | `#234080` | The primary action, the current selection, the focus ring. |
| Jade Foliage | `#397451` | Success: "You're in", "Saved", a session that is on now. |
| Muted text | `#63626A` | A detail under a title. |
| Wash | `#F1EFED` | Hover and quiet fills. |
| Line | `#DCDADA` | The thin line between rows. |
| Red | `#B3261E` | A destructive action and an error. Not in the brand kit. |
| Amber | `#7A4F00` | A warning. Not in the brand kit. |

Rules:

- **One job for each colour.** Royal is never decoration. Jade is never a second accent.
- One filled Royal button on a screen. Other actions are outline or text.
- Red is only for a destructive action and an error.
- No pure black and no pure white. No other colours.
- Light theme only. There is no dark mode.
- Text contrast is 4.5 or more. All pairs in the table pass on Snow, and Snow passes on Royal, Jade and Red.

## Type

| Font | Job |
|---|---|
| **Figtree** | All interface text and all screen titles. |
| **Boldonse** | Big numbers, Login, Welcome and a success moment ("YOU'RE IN"). Upper case. Never a normal screen title. |

- Body 16 px, weight 400. Controls and row titles 500 to 600. Titles 700.
- A screen title is about 28 px on a phone and 32 px on desktop, in Figtree bold, in sentence case.
- At most five text sizes on a screen.
- Sentence case for everything. No Title Case. No upper case labels with wide letter spacing.
- Numbers in a table or a count use tabular figures.

Both fonts are free on Google Fonts.

## Shape and space

- **Corners: 0.** All controls, cards, fields, sheets and messages are square.
- **The one round thing** is a member's profile image.
- **No shadows** on surfaces. An overlay sits on a dark scrim (Obsidian at 55%).
- **Lines:** 1 px in the Line colour between rows. A field has a 1.5 px Obsidian edge.
- **Tap size:** a button is 44 px high or more. The main action of a screen is 54 px. A row is 56 px or more. A field is 48 px.
- **Spacing:** steps of 4 px. Page padding is 20 px on a phone and 32 px on desktop. Space between groups is 48 px.
- **Width:** text and forms stop at about 672 px. Do not stretch rows across a wide screen.

## Icons

- One set: **Lucide**, 2 px stroke, square line ends.
- Sizes 16, 20 and 24 px.
- No emoji. No icon inside a tinted circle. No icon above each heading.
- A button that is only an icon has a name for screen readers, and a tooltip on desktop.

## Layout patterns

- **Screen title:** a plain title row. No icon, no subtitle that repeats the title, no dark band.
- **The large dark header** (Obsidian, with the brand shapes) is for Home and a conference schedule only.
- **Lists:** rows with a line between them. A row has a title, one muted detail line, and one thing at the end (an arrow or a status).
- **Cards** only where a card is the real object, such as a person in a grid. A card is a thin line with no shadow.
- **A table** only for data that people sort and compare, and only on desktop. Fixed column widths. A phone gets rows.
- **Phone navigation:** a bottom bar with four icons. The current one has a Royal square. No text under the icons.
- **Desktop navigation:** a light side menu that collapses to icons. Fundraising follows Finance; on a phone, it is a link on the Finance screen.
- **Fundraising campaign display:** the approved full-screen scoreboard uses a neutral navy background, competition-style gold/silver/bronze podiums, progress indicators and live animations. Use Figtree for its interface and Boldonse for the large fundraising figures, as in the member app. It is a standalone document, not a dark mode for member screens.
- **A confirm question** is a box in the centre of the screen, on phone and desktop. One filled button and one outline button.
- **A task on a phone** (a session, a filter) opens in a sheet that rises from the bottom. Its top edge is a soft wave.

## States

Each screen that shows data has all of these. Draw them before you call a screen done.

| State | How it looks |
|---|---|
| Loading | Grey shapes in the layout of the real content. No spinner alone on a page. |
| Empty | Left aligned text: what will show here, and one action to add the first thing. No picture. |
| Error | Left aligned text with a red line, the reason, and "Try again". It must not look like the empty state. |
| Offline | One line at the top. The page stays. |
| Success | A short message at the bottom. Jade only for a real result. |

Each control has hover, focus (a 2 px Royal ring), pressed and disabled. Disabled uses muted colours, not opacity.

## Words

- A button: verb first, and the object. "Save role", "Sign me up", "Remove the project". Never "OK", "Submit" or "Yes".
- An error: what happened and what to do. "This code is not correct. Ask the session host."
- A destructive question names the thing: "Remove this role?" with "Remove the role" and "Keep the role".
- No greeting. No exclamation marks. No em dashes. No "Oops".
- Real content only. No invented names, numbers or reviews.
- Undo only where the action can be reversed with certainty.

## Motion

Motion answers one question: did my press register, what changed, where did this go. If it answers none, leave it out.

- Press: a button goes to 97% size.
- A change of state slides or fades in 150 to 250 ms. A sheet takes about 300 ms.
- Curve: `cubic-bezier(0.22, 1, 0.36, 1)`.
- A tooltip waits 0.6 seconds. Desktop only.
- On a new screen the title shows at once, and the rows rise 6 px.
- One rare moment may be larger: the check mark that draws itself on "You're in".
- All motion stops with the system setting "Reduce motion".
- **Never:** numbers that count up, a fade on scroll, a bounce on a menu, motion on rows or keyboard actions, anything that loops with no cause.

## Decided exceptions to the brand kit

- Screen titles use Figtree, not Boldonse. Boldonse is too loud for a screen that people use each day.
- Red and Amber exist as functional colours.
- The app uses the General palette with the Brothers wordmark. The kit pairs that wordmark with the Brothers palette. To review later.
- Inside the large dark header only, the shapes use Sky `#4A90D9`, a deep navy `#0F1C3D` and a light Jade `#5FAE84`.

## What makes a page look machine-made (do not do these)

- Rounded cards with soft shadows, three in a row.
- A gradient, a glow, or glass blur.
- Small upper case labels above headings.
- An icon in a coloured circle next to each item.
- Everything centred.
- A hero number with a count-up.
- Filler copy that fits any product.
- An emoji as an icon.
- A purple or indigo accent, or a cream page with a serif headline.

## Starter tokens (for a page outside this repo)

```css
@import url("https://fonts.googleapis.com/css2?family=Boldonse&family=Figtree:wght@400;500;600;700&display=swap");

:root {
  --obsidian: #171725;
  --snow: #FCFAF8;
  --royal: #234080;
  --jade: #397451;
  --muted: #63626A;
  --wash: #F1EFED;
  --line: #DCDADA;
  --red: #B3261E;
  --amber: #7A4F00;
  --ease: cubic-bezier(0.22, 1, 0.36, 1);
}
* { box-sizing: border-box; border-radius: 0; }
body { margin: 0; background: var(--snow); color: var(--obsidian); font: 400 16px/1.5 Figtree, system-ui, sans-serif; }
h1 { font-size: 28px; font-weight: 700; letter-spacing: -0.02em; line-height: 1.15; }
.display { font-family: Boldonse, Figtree, sans-serif; text-transform: uppercase; }
.button { height: 44px; padding: 0 20px; border: 0; background: var(--royal); color: var(--snow); font: 600 16px Figtree, sans-serif; transition: transform 150ms var(--ease); }
.button:active { transform: scale(0.97); }
.button.outline { background: none; color: var(--obsidian); border: 1.5px solid var(--obsidian); }
.field { height: 48px; padding: 0 12px; border: 1.5px solid var(--obsidian); background: var(--snow); font: inherit; }
.field:focus-visible, .button:focus-visible { outline: 2px solid var(--royal); outline-offset: 2px; }
.rows > * { min-height: 56px; padding: 12px 4px; border-top: 1px solid var(--line); }
.rows > *:last-child { border-bottom: 1px solid var(--line); }
.muted { color: var(--muted); }
@media (prefers-reduced-motion: reduce) { * { animation: none !important; transition: none !important; } }
```

## A check before you ship

1. Is one thing on the screen the main action, and is it the only filled button?
2. Does it work at 390 px wide with no sideways scroll?
3. Are loading, empty and error drawn, and do empty and error look different?
4. Is each corner square, and is there no shadow?
5. Does each button start with a verb?
6. Can you reach each control with the keyboard, and see the focus ring?
7. Take one thing away. If nothing breaks, leave it out.
