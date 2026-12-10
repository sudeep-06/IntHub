# IntHub Design Tokens

## Colors (Design System)

| Token Name | Hex | Usage |
|------------|-----|-------|
| `color-canvas` | `#F8FAFC` | Global background canvas |
| `color-card` | `#FFFFFF` | Primary structural cards, modal containers |
| `color-border` | `#E2E8F0` | Container boundaries, divider lines, grid lines |
| `color-primary` | `#FF6B5B` | Primary actions, main CTA buttons, focus states |
| `color-primary-text` | `#0F172A` | Core headings, titles, high-emphasis data |
| `color-secondary-text` | `#475569` | Body copy, meta descriptions, secondary attributes |
| `color-muted-text` | `#94A3B8` | Placeholders, inactive breadcrumbs, edge rules |
| `color-match-bg` | `#E0F2FE` | Background fill for skill match percentage badges |
| `color-match-text` | `#0369A1` | Foreground text for skill match badges |
| `color-verified-bg` | `#DCFCE7` | Background for verified skill tags |
| `color-verified-text` | `#15803D` | Foreground for verified tags and valid checks |
| `color-warning-bg` | `#FEF3C7` | Background for interview timeline indicators |
| `color-warning-text` | `#B45309` | Foreground for interview reminders and alerts |

## Typography

| Token Name | Spec |
|------------|------|
| `font-family` | `Inter`, `-apple-system`, `BlinkMacSystemFont`, `"Segoe UI"`, `Roboto`, `sans-serif` |
| `font-scale` | 1.125 (Major Second typography ramp) |
| `body-font-size` | `10pt` / `12pt` |
| `body-line-height` | 1.25 for data-dense layouts |

## Layout Tokens

| Token Name | Value | Usage |
|------------|-------|-------|
| `radius-sm` | `4px` | Badges, inputs, small overlays |
| `radius-md` | `8px` | Cards, buttons, general containers |
| `radius-lg` | `12px` | Floating overlays, dialogs, modal corners |

| Token Name | Value | Usage |
|------------|-------|-------|
| `shadow-0` | `0 1px 3px rgba(0,0,0,0.05)` | Flat borders, elevation-0 |
| `shadow-1` | `0 1px 2px rgba(0,0,0,0.03)` | Subtle hover |
| `shadow-2` | `0 10px 15px -3px rgba(0,0,0,0.08)` | Elevated, card default |
| `shadow-2-hover` | `0 1px 3px rgba(0,0,0,0.05)` | Hover state |

## Spacing Scale (8pt-based)

| Token | Value | Usage |
|-------|-------|-------|
| `space-1` | `4px` | Tight spacing |
| `space-2` | `8px` | Default component gap |
| `space-3` | `12px` | Section spacing |
| `space-4` | `16px` | Card margin |
| `space-5` | `20px` | Page margin |
| `space-6` | `24px` | Large section gap |
| `space-7` | `32px` | Page padding |

## Component Size Tokens

| Token | Value | Usage |
|-------|-------|-------|
| `button-height` | `40px` | Primary action buttons |
| `input-height` | `40px` | Form inputs |
| `badge-font-size` | `9pt` | Match/score badges |
| `avatar-size` | `24px` | User/company avatars |
| `card-gap` | `16px` | Grid card gap |

## Accessibility Tokens

| Token | Value | Requirement |
|-------|-------|-------------|
| `min-contrast-body` | `4.5:1` | Body text vs canvas |
| `min-contrast-large` | `3:1` | Large UI elements |
| `focus-ring` | `2px solid #FF6B5B` | Keyboard focus state |
