# Brand tokens

The colours, fonts, icons and components of the app, by their names in the code. The portable guide, with the rules and the reasons, is `DESIGN.md` at the repo root. The source is the Young Muslims brand kit. The values live in `src/app/globals.css` and `tailwind.config.ts`.

Use the Tailwind names in the right column. Never write a hex value or a Tailwind palette colour (`bg-blue-600`) in a component.

## Colours

| Brand colour | Hex | Use | Tailwind |
| --- | --- | --- | --- |
| Deep Obsidian | `#171725` | Text, dark headers, the edge of a field | `text-foreground`, `border-input` |
| Warm Snow | `#FCFAF8` | Page background | `bg-background` |
| Royal Blue | `#234080` | Primary actions, selection, focus ring | `bg-primary`, `text-primary`, `ring-ring` |
| Jade Foliage | `#397451` | Success, "you are in" | `text-success`, `bg-success` |

Derived from the brand colours:

| Token | Use | Tailwind |
| --- | --- | --- |
| Muted text | Details under a title | `text-muted-foreground` |
| Wash | Hover, quiet fills | `bg-muted`, `bg-secondary`, `bg-accent` |
| Line | Thin lines between rows | `border-border` |

### Exceptions to the brand kit

The brand kit says that nobody adds colours to the palette. The app needs two functional colours that the kit does not have:

- Red `#B3261E` (`destructive`): destructive actions and errors.
- Amber `#7A4F00` (`warning`): warnings.

The app uses the General palette, and it shows the Brothers wordmark. The brand kit pairs the Brothers wordmark with the Brothers palette. This is a known difference, to review later.

### Contrast (WCAG ratio, computed)

| Text | Background | Ratio |
| --- | --- | --- |
| Obsidian | Snow | 17.0 |
| Muted text | Snow | 5.8 |
| Muted text | Wash | 5.3 |
| Snow | Royal | 9.6 |
| Snow | Red | 6.3 |
| Snow | Jade | 5.3 |
| Snow | Amber | 6.9 |

Normal text needs 4.5 or more.

## Theme

Light only. The app has no dark mode, so `globals.css` has no `.dark` tokens.

## Shape

`--radius` is 0: controls are square. The one round element is a member's profile image.

## Shared components

See them live at `/design` (signed-in members only). The page shows the real components.

- **Button:** 44px high by default, so it is easy to tap. `lg` is 54px, for the main action of a screen or a sheet. One primary button on a screen.
- **Field, select, text area:** 48px high, a dark 1.5px edge, 16px text. The edge turns Royal on focus and red when `aria-invalid` is true.
- **Disabled:** muted colours, not opacity.
- **Card:** a thin line, no shadow, square corners. Prefer rows with a line between them to a card.
- **Tabs:** text with an underline on the selected tab.
- **Confirm question (`Dialog`):** a box in the centre, on phone and desktop.
- **Sheet:** rises from the bottom on a phone. Its top edge is a soft wave, and each open draws a new curve.
- **Message (`toast`):** dark, with light text. An error is red.
- **No shadows** on surfaces. Overlays use a dark scrim.

## App shell

- **Phone:** a top row with the wordmark and the member's own button, and a bottom bar with the four main sections (`BottomNav`). The bar has icons only, and each link has a name for screen readers. It hides while the member scrolls down or types, and it returns on a scroll up.
- **Desktop:** a side menu that collapses to icons. A Royal square marks the current section, and it slides when the section changes, as in the phone bar.
- **Phone, the member's own button:** it opens the profile. On a phone the profile has a "Manage" group with the member's conferences and the admin links, and an "Account" group with feedback and log out. There is no side menu on a phone.
- The four core sections are one list, `PRIMARY_NAV` in `src/components/layout/nav-items.ts`. `DESKTOP_NAV` inserts Fundraising below Finance; phones reach it from the Finance screen. Keep the phone bar to four.
- **Brand marks:** `YMWordmark` and `YMMark` in `src/components/brand/ym-logo.tsx`. They take the current text colour. Set the height only.

## Page pieces

- **`PageHeader`:** the compact title row of a screen. Plain text, no icon, no dark band. The large dark header is for Home and the conference schedule only.
- **`PageSection`:** a titled group inside a screen.
- **`RowList` and `ListRow`:** rows with a line between them, at least 56px high. A row is a link (`href`), a button (`onClick`) or plain text. An outside address opens in a new tab, and the row says so to screen readers. Use `documentNavigation` for a same-site standalone HTML document.
- **`StateMessage`:** the message in place of content. `kind="empty"` when there is nothing to show. `kind="error"` when something failed: it has a red line, it is announced, and it should have a "Try again" action.

## Whole-screen states

`src/components/layout/screen-states.tsx`. Left aligned text and one action.

- **`OfflineState`:** the device has no connection. The route error screen shows it when the browser is offline. While a page is open, the app shell shows one line at the top, and the page stays.
- **`SessionEndedDialog`:** the session expired or was revoked, and the browser could not renew it. It is a question over the page, so unsaved text stays. "Sign in again" returns the member to the same page after Login. A log out in a different tab is not detected, because log out runs on the server.
- **`NoAccessState`:** the member is signed in, but the screen is not for them. It is the `/no-access` page. Admin routes send a member who is not an admin there.

## Fonts

| Font | Use | Tailwind |
| --- | --- | --- |
| Figtree | All interface text, and screen titles | `font-sans` (default) |
| Boldonse | Big numbers, Login, Welcome, success moments | `font-display` |

The brand kit gives headlines to Boldonse. In the app, screen titles use Figtree bold, because Boldonse is too loud on a screen that people use each day. This is a decided exception.

`next/font` downloads both fonts at build time and serves them from the app. The browser makes no request to Google.

## Icons

Lucide only. Show an icon with the shared component:

```tsx
import { Search } from 'lucide-react'
import { Icon } from '@/components/ui/icon'

<Icon icon={Search} />                 // decorative
<Icon icon={Search} size="lg" label="Search" />  // has a name for screen readers
```

- Sizes: `sm` 16, `md` 20 (default), `lg` 24.
- Stroke: 2px, square line ends. The square ends come from the `.lucide` rule in `globals.css`.
- Alert: `SquareAlert` from `@/components/ui/square-alert`. Lucide has no alert in a square, so the app has its own, made with Lucide's builder.
- Done: a plain `Check`. Back: `ChevronLeft`. Filter: `SlidersHorizontal`. No icon inside a tinted circle.

## The large dark header

`DarkHeader` (`src/components/layout/dark-header.tsx`) is for Home and the conference schedule only. It has three brand shapes with soft light inside (`HeaderShapes`).

- The light uses Royal, Jade, and three colours from the Brothers palette of the brand kit that are not tokens: Sky `#4A90D9`, a deep navy `#0F1C3D` and a light Jade `#5FAE84`. Use them only inside these shapes.
- The motion is the motion of the Young Muslims website: an entrance from 92%, a float of 8px, and a move toward the cursor of up to 14px times the depth of the shape, over 700ms with `cubic-bezier(0.22, 1, 0.36, 1)`.
- This is the one place in the app with an entrance and with motion that no action starts. "Reduce motion" turns it off. A phone has the float only.

## Motion

Each motion answers one question for the member. All of it stops with "Reduce motion". The classes are in `globals.css` under "Motion pass".

| Where | Purpose | What | Time |
|---|---|---|---|
| Button press | Feedback | 97% size while pressed | 150 ms |
| Tabs | State | One line slides to the current tab, with a small overshoot. The content fades in. | 380 ms, 200 ms |
| Tooltip (`Tip`) | Origin | For a control that is an icon with no text. Waits 600 ms, the next one shows at once. Not on touch. | 125 ms in, 90 ms out |
| Copy (`SwapIcon`) | Feedback | The icon turns into a check | 350 ms |
| Button label (`ChangingLabel`) | Feedback | The new label rises into place | 150 ms |
| New screen | Continuity | The title shows at once. Rows in a `data-rise` list rise 6 px, one after the other. Only between the main sections, not on the first screen, and not for a search or a filter. | 220 ms |
| Loading to content (`content-in`) | Continuity | The content fades in where the loading shapes were | 200 ms |
| Removed row | Origin | The row fades with a small move, then the gap closes | 150 ms, 250 ms |
| Wrong check-in code | Feedback | One short shake | 360 ms |

Do not add: numbers that count up, a fade on scroll, or motion on rows and keyboard actions.
