---
name: "NGO Workspace"
description: "Minimal, spreadsheet-inspired operational design system for an NGO consultancy task management platform, featuring clean white and neutral grey surfaces, crisp hairline borders, Inter typography, and an indigo primary accent."
---

## Overview

NGO Workspace is a modern, minimal, and operational task management system built for NGO consultancies where administrators coordinate client deliverables and consultants pick up, execute, and hand over tasks seamlessly. Inspired by Linear, Asana, and Airtable, the interface prioritizes scannability, dense yet breathable tabular data, and zero visual clutter.

- **Brand Personality:** Reliable, structured, transparent, and calm under deadline pressure.
- **Target Audience:** NGO consultancy administrators managing client portfolios and consultants executing field, grant, and compliance deliverables.
- **Design Style:** Minimalist Corporate / Modern SaaS — clean white and neutral grey surfaces, crisp 1px hairline borders, restrained indigo accents, and purposeful status indicators without gradients or decorative cards.

### Do's and Don'ts
- **Do** use crisp 1px borders (`outline-variant`) and subtle neutral grey tonal shifts (`surface-container-low`) to separate regions.
- **Do** keep task tables compact with uniform row heights, `tabular-nums` alignment for dates and IDs, and three-dot action menus for row-level actions.
- **Do** pair every status color with a clear text label and indicator dot or icon so color is never the sole signal.
- **Don't** use gradients, glassmorphism (`backdrop-blur`), heavy drop shadows, or decorative accent stripes on cards.
- **Don't** wrap every metric or list item in nested bordered cards; use whitespace and hairline dividers instead.

## Colors

The palette pairs clean white (`#FFFFFF`) and neutral cool-grey surfaces (`#F9FAFB`, `#F3F4F6`) with a high-contrast Indigo primary (`#4F46E5` / `#3525CD`) for primary actions, active navigation, and focus rings. Semantic status colors are reserved strictly for task workflow states, priority indicators, and alerts.

- **Primary:** Deep Indigo (`#4F46E5` in light mode, `#C3C0FF` in dark mode) for primary buttons, active tabs, and selection indicators.
- **Surfaces:** Pure white (`#FFFFFF`) for primary workspace and table canvases, paired with neutral grey (`#F9FAFB` and `#F3F4F6`) for sidebars, table headers, and subtle hover states.
- **Semantic Status:** Forest green (`success`) for completed/on-track states, amber (`warning`) for pending handover/due-soon states, blue (`info`) for in-progress/available states, and crimson (`error`) for urgent/overdue states.

```yaml
colors:
  success: "#15803D"
  on-success: "#FFFFFF"
  success-container: "#DCFCE7"
  on-success-container: "#14532D"
  warning: "#B45309"
  on-warning: "#FFFFFF"
  warning-container: "#FEF3C7"
  on-warning-container: "#78350F"
  info: "#1D4ED8"
  on-info: "#FFFFFF"
  info-container: "#DBEAFE"
  on-info-container: "#1E3A8A"
  light:
    primary: "#4338CA"
    on-primary: "#FFFFFF"
    primary-container: "#E0E7FF"
    on-primary-container: "#312E81"
    secondary: "#4B5563"
    on-secondary: "#FFFFFF"
    secondary-container: "#F3F4F6"
    on-secondary-container: "#1F2937"
    tertiary: "#0F766E"
    on-tertiary: "#FFFFFF"
    tertiary-container: "#CCFBF1"
    on-tertiary-container: "#134E4A"
    error: "#B91C1C"
    on-error: "#FFFFFF"
    error-container: "#FEE2E2"
    on-error-container: "#7F1D1D"
    background: "#F9FAFB"
    on-background: "#111827"
    surface: "#FFFFFF"
    surface-dim: "#E5E7EB"
    surface-bright: "#FFFFFF"
    surface-container-lowest: "#FFFFFF"
    surface-container-low: "#F9FAFB"
    surface-container: "#F3F4F6"
    surface-container-high: "#E5E7EB"
    surface-container-highest: "#D1D5DB"
    on-surface: "#111827"
    surface-variant: "#F3F4F6"
    on-surface-variant: "#4B5563"
    outline: "#6B7280"
    outline-variant: "#E5E7EB"
    inverse-surface: "#1F2937"
    inverse-on-surface: "#F9FAFB"
    inverse-primary: "#A5B4FC"
    shadow: "#000000"
    scrim: "#000000"
  dark:
    primary: "#A5B4FC"
    on-primary: "#1E1B4B"
    primary-container: "#3730A3"
    on-primary-container: "#E0E7FF"
    secondary: "#9CA3AF"
    on-secondary: "#111827"
    secondary-container: "#374151"
    on-secondary-container: "#F3F4F6"
    tertiary: "#5EEAD4"
    on-tertiary: "#042F2E"
    tertiary-container: "#115E59"
    on-tertiary-container: "#CCFBF1"
    error: "#FCA5A5"
    on-error: "#450A0A"
    error-container: "#7F1D1D"
    on-error-container: "#FEE2E2"
    background: "#0F1117"
    on-background: "#F3F4F6"
    surface: "#161922"
    surface-dim: "#0F1117"
    surface-bright: "#262B38"
    surface-container-lowest: "#0B0D13"
    surface-container-low: "#161922"
    surface-container: "#1E222D"
    surface-container-high: "#272C3A"
    surface-container-highest: "#323848"
    on-surface: "#F3F4F6"
    surface-variant: "#1E222D"
    on-surface-variant: "#9CA3AF"
    outline: "#6B7280"
    outline-variant: "#2E3444"
    inverse-surface: "#F3F4F6"
    inverse-on-surface: "#111827"
    inverse-primary: "#4338CA"
    shadow: "#000000"
    scrim: "#000000"
```

## Typography

All interface copy uses **Inter** for its crisp geometric clarity at small table sizes (12px–14px) and clean hierarchy at page-header scales. **JetBrains Mono** is used for task IDs (`TSK-104`), timestamps, and tabular codes. Every numeric figure, date, and count uses `tabular-nums`.

```yaml
typography:
  headline-lg:
    fontFamily: "Inter"
    fontSize: 24px
    fontWeight: 600
    lineHeight: 32px
    letterSpacing: -0.4px
  headline-md:
    fontFamily: "Inter"
    fontSize: 18px
    fontWeight: 600
    lineHeight: 24px
    letterSpacing: -0.2px
  headline-sm:
    fontFamily: "Inter"
    fontSize: 15px
    fontWeight: 600
    lineHeight: 20px
    letterSpacing: -0.1px
  title-md:
    fontFamily: "Inter"
    fontSize: 14px
    fontWeight: 600
    lineHeight: 20px
    letterSpacing: 0px
  body-lg:
    fontFamily: "Inter"
    fontSize: 14px
    fontWeight: 400
    lineHeight: 20px
    letterSpacing: 0px
  body-md:
    fontFamily: "Inter"
    fontSize: 13px
    fontWeight: 400
    lineHeight: 18px
    letterSpacing: 0px
  body-sm:
    fontFamily: "Inter"
    fontSize: 12px
    fontWeight: 400
    lineHeight: 16px
    letterSpacing: 0px
  label-lg:
    fontFamily: "Inter"
    fontSize: 13px
    fontWeight: 500
    lineHeight: 18px
    letterSpacing: 0px
  label-md:
    fontFamily: "Inter"
    fontSize: 12px
    fontWeight: 500
    lineHeight: 16px
    letterSpacing: 0.1px
  label-sm:
    fontFamily: "Inter"
    fontSize: 11px
    fontWeight: 500
    lineHeight: 14px
    letterSpacing: 0.2px
  mono-sm:
    fontFamily: "JetBrains Mono"
    fontSize: 12px
    fontWeight: 500
    lineHeight: 16px
    letterSpacing: 0px
```

## Layout & Spacing

The application uses a **Fluid App Shell** on desktop: a fixed-width 240px left navigation sidebar (`surface-container-low`) paired with a fluid main workspace (`surface`) and an optional 420px–480px right-side task detail drawer that overlays or docks cleanly beside the spreadsheet table.

- **Desktop (>= 1024px):** Persistent left sidebar (240px), compact top toolbar (52px), fluid spreadsheet table, and right-side task detail drawer.
- **Tablet (768px–1023px):** Collapsible sidebar drawer triggered from the top bar; task detail drawer slides over the table from the right.
- **Mobile (< 768px):** Top header with menu toggle, single-column stacked task rows or horizontally scrollable compact table, and full-width bottom/side detail sheet.
- **Spacing Scale:** Built on a strict 4px base step (`4px`, `8px`, `12px`, `16px`, `24px`, `32px`) to support compact table cell padding (`8px 12px`) alongside clean 24px page margins.

```yaml
spacing:
  gutter-xs: 4px
  gutter-sm: 8px
  gutter-md: 12px
  gutter-lg: 16px
  gutter-xl: 24px
  section: 32px
  page-margin: 24px
```

## Elevation & Depth

ImpactOps uses **Low-Contrast Outlines & Tonal Layers** rather than heavy drop shadows. Primary containers sit on `surface` (`#FFFFFF`) separated from `surface-container-low` (`#F9FAFB`) by 1px `outline-variant` (`#E5E7EB`) borders. Only floating overlays—such as the right-side task detail drawer, dropdown action menus, and modals—use a crisp 1px border combined with a subtle ambient shadow (`0 8px 24px -4px rgba(17, 24, 39, 0.08)`).

## Shapes

Corner radii are restrained and utilitarian, reinforcing the spreadsheet-inspired precision of the workspace. Interactive controls, inputs, and status badges use `6px` (`DEFAULT`), while containers and drawers use `8px` (`md`) or `0px` for full-height docked panels.

```yaml
rounded:
  sm: 4px
  DEFAULT: 6px
  md: 8px
  lg: 12px
  full: 9999px
```

## Motion & Micro-interaction

Motion is crisp and immediate, matching Linear-style keyboard-and-table responsiveness. Hover states and menu opens land in 100ms, while the right-side task detail drawer slides in smoothly over 200ms with a decelerating curve. Nothing loops or animates decoratively.

```yaml
motion:
  state-change:
    duration: 100ms
    delay: 0ms
    timingFunction: ease-out
  surface-enter:
    duration: 200ms
    delay: 0ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
  surface-exit:
    duration: 150ms
    delay: 0ms
    timingFunction: cubic-bezier(0.3, 0, 1, 1)
```

## Voice & Content Strategy

- **Tone of Voice:** Direct, operational, and neutral. Copy describes exact actions and states without filler (e.g., `"Release Task with Handover"` instead of `"Let go of this task"`).
- **Capitalisation:** Sentence case for table cells, activity timeline entries, and helper text; Title Case for navigation items, button labels, and column headers.
- **Terminology:** Use `"Task"`, `"Client"`, `"Service Type"`, `"Owner"`, `"Status"`, `"Handover Note"`, and `"Activity Timeline"` consistently across Admin and Employee views. Avoid synonyms like `"Ticket"`, `"Assignee"`, or `"Project"` for tasks.
- **Button & Action Labels:** Verb-first phrases (`"Create Task"`, `"Pick Up Task"`, `"Release Task"`, `"Reassign Owner"`, `"Save Remark"`).
- **Empty & Error States:** State what is empty and provide the immediate next action (e.g., `"No tasks match these filters. Clear filters to view all active deliverables."`).
- **Numbers & Dates:** Use `MMM D, YYYY` for due dates (`Dec 12, 2026`), relative timestamps for recent activity (`2h ago`, `Yesterday at 4:15 PM`), and `tabular-nums` on all counts and IDs.

## Components

Component implementations live as individual HTML sticker sheet files in
`components/`. Each file contains the canonical, styled HTML components with
`<!-- COMPONENT: name -->` comment markers. Read each file before use.

- **Badge** → `@components/badge.html` — `badge-numeric`, `badge-dot`
- **Button** → `@components/button.html` — `button-primary`, `button-icon`, `button-with-icon`
- **Drawer** → `@components/drawer.html` — `drawer-left`
- **Dropdown Menu** → `@components/dropdown-menu.html` — `dropdown-menu-standard`, `dropdown-menu-with-icon`, `dropdown-menu-with-submenu`
- **Table** → `@components/table.html` — `table-standard`, `table-interactive`, `table-selectable`
