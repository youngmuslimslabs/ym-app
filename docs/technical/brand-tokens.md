# Brand tokens

The colours, fonts and icon style of the app. The source is the Young Muslims brand kit. The values live in `src/app/globals.css` and `tailwind.config.ts`.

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
