---
name: "Swasthik Care"
description: "Warm, calm, and high-clarity patient healthcare design system built for multilingual and low-connectivity environments."
---

## Overview

Swasthik Care is a calm, human-centered healthcare design system built for patients sharing their medical history in their own words. It pairs crisp **Porcelain Mint** (`#F8FAF9`) and pure white surfaces with a luminous **Seafoam Mint** (`#5AD2A2`) primary paired with deep forest ink (`#002115`), and an unexpected **Electric Cobalt-Iris** (`#372ABF`) accent for links, icons, and premium highlights. Generous breathing room, clear typographic hierarchy, and low-data, icon-minimal layouts ensure fast loading and effortless readability across both desktop and mobile viewports.

## Colors

The palette uses a bright **Seafoam Mint** primary (`#5AD2A2`) with high-contrast forest ink (`#002115`) for primary buttons, paired with an out-of-the-box **Electric Cobalt-Iris** (`#372ABF`, soft lavender tint `#F2EFFF`) for interactive text, icons, and doctor-portal accents on **Porcelain Mint** (`#F8FAF9`) and white surfaces.

```yaml
colors:
  primary: "#5AD2A2"
  on-primary: "#002115"
  primary-container: "#82F9C6"
  on-primary-container: "#003826"
  secondary: "#372ABF"
  on-secondary: "#FFFFFF"
  secondary-container: "#F2EFFF"
  on-secondary-container: "#1F00A4"
  tertiary: "#8F4C2B"
  on-tertiary: "#FFFFFF"
  error: "#BA1A1A"
  on-error: "#FFFFFF"
  error-container: "#FFDAD6"
  on-error-container: "#93000A"
  background: "#F8FAF9"
  on-background: "#171D1A"
  surface: "#F8FAF9"
  surface-dim: "#DEE4DE"
  surface-bright: "#FFFFFF"
  surface-container-lowest: "#FFFFFF"
  surface-container-low: "#F1F5F3"
  surface-container: "#E8EFEA"
  surface-container-high: "#DEE4DE"
  surface-container-highest: "#D5DDD7"
  on-surface: "#171D1A"
  surface-variant: "#E6F4EA"
  on-surface-variant: "#3D4A43"
  outline: "#6D7A72"
  outline-variant: "#BCCAC1"
  inverse-surface: "#2C322E"
  inverse-on-surface: "#ECF2EC"
  inverse-primary: "#006C4C"
```

## Typography

**Plus Jakarta Sans** brings geometric warmth and approachable clarity to headlines and titles, paired with **Instrument Sans** for crisp, legible form labels, body copy, and helper text. **Source Code Pro** is reserved for tabular OTP digits, phone numbers, and Patient IDs so every character is unmistakable.

```yaml
typography:
  display-lg:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 40px
    fontWeight: 700
    lineHeight: 48px
    letterSpacing: -0.5px
  display-lg-mobile:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 28px
    fontWeight: 700
    lineHeight: 34px
    letterSpacing: -0.25px
  headline-lg:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 28px
    fontWeight: 700
    lineHeight: 36px
    letterSpacing: -0.25px
  headline-md:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 22px
    fontWeight: 600
    lineHeight: 28px
    letterSpacing: -0.15px
  title-lg:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 18px
    fontWeight: 600
    lineHeight: 24px
    letterSpacing: 0px
  title-md:
    fontFamily: "Instrument Sans"
    fontSize: 16px
    fontWeight: 600
    lineHeight: 22px
    letterSpacing: 0px
  body-lg:
    fontFamily: "Instrument Sans"
    fontSize: 16px
    fontWeight: 400
    lineHeight: 24px
    letterSpacing: 0px
  body-md:
    fontFamily: "Instrument Sans"
    fontSize: 14px
    fontWeight: 400
    lineHeight: 20px
    letterSpacing: 0px
  label-lg:
    fontFamily: "Instrument Sans"
    fontSize: 14px
    fontWeight: 600
    lineHeight: 20px
    letterSpacing: 0.1px
  label-md:
    fontFamily: "Instrument Sans"
    fontSize: 12px
    fontWeight: 500
    lineHeight: 16px
    letterSpacing: 0.2px
  label-sm:
    fontFamily: "Instrument Sans"
    fontSize: 11px
    fontWeight: 500
    lineHeight: 14px
    letterSpacing: 0.2px
  mono-md:
    fontFamily: "Source Code Pro"
    fontSize: 15px
    fontWeight: 500
    lineHeight: 20px
    letterSpacing: 0.5px
```

## Layout & Spacing

Swasthik uses a centered, focused single-column layout for authentication flows on a fluid responsive grid (`max-w-md` to `max-w-lg` for auth cards) with a strict `4px` / `8px` spacing scale. Card padding stays airy (`32px` on desktop, `24px` on mobile) with `20px`–`24px` vertical rhythm between form groups so touch targets remain comfortable on mobile and uncrowded on desktop.

```yaml
spacing:
  xs: 4px
  sm: 8px
  md: 12px
  lg: 16px
  xl: 24px
  2xl: 32px
  3xl: 48px
```

## Elevation & Depth

Hierarchy is established primarily through **tonal surface layering** (`surface` `#FBF9F6` backdrop beneath `surface-container-lowest` `#FFFFFF` cards and `surface-container-low` `#F5F3F0` segmented wells) paired with **hairline low-contrast outlines** (`outline-variant` `#BFC9C1` at 1px). Shadows are kept ultra-soft and ambient (`0 8px 30px -12px rgba(27, 28, 26, 0.08)`), never heavy or dramatic.

## Shapes

The system uses **Soft Pill & Rounded Card** geometry: `16px` (`lg`) corners for primary auth cards, `10px` (`md`) for form inputs and segmented tab pills, and `9999px` (`full`) for primary action buttons and language selector pills. Nested elements step down their corner radius proportionally.

```yaml
rounded:
  sm: 6px
  DEFAULT: 10px
  md: 10px
  lg: 16px
  xl: 24px
  full: 9999px
```

## Motion & Micro-interaction

Motion is calm, immediate, and low-bandwidth friendly. Button presses, tab switches, and focus rings respond within `120ms` using `ease-out`, while view transitions (such as switching between Log In and Sign Up or revealing the OTP step) use a gentle `200ms` decelerating curve. Nothing loops or animates purely for decoration.

```yaml
motion:
  state-change:
    duration: 120ms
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

- **Tone of voice:** Warm, reassuring, and plain-spoken. Avoid medical jargon or technical buzzwords. Example: *"Enter your mobile number to get a 6-digit code"* rather than *"Authenticate via SMS OTP"*.
- **Capitalisation:** Sentence case for headings, labels, and helper text; concise title/action case for primary buttons (*"Send verification code"*, *"Create patient account"*).
- **Terminology:** Use **Patient ID** (never "MRN" or "UHID"), **Mobile number**, and **One-time code (OTP)**.
- **Button and action labels:** Action-oriented verb phrases naming the next step (*"Send OTP"*, *"Verify & sign in"*, *"Create account"*).
- **Do's and Don'ts:** Do keep the auth card focused on one step at a time. Do not use decorative gradients, glassmorphism blurs, or dense marketing feature lists on the login/sign-up screen.

## Components

Component implementations live as individual HTML sticker sheet files in
`components/`. Each file contains the canonical, styled HTML components with
`<!-- COMPONENT: name -->` comment markers. Read each file before use.

- **Button** → `@components/button.html` — `button-primary`, `button-icon`, `button-with-icon`
- **Card** → `@components/card.html` — `card-elevated`, `card-action`, `card-interactive`, `card-interactive-2`
- **Input Field** → `@components/input-field.html` — `input-field-text`, `input-field-icon`
- **Tabs** → `@components/tabs.html` — `tabs-horizontal`, `tabs-with-icon`
- **Typography** → `@components/typography.html` — `typography-display`, `typography-body`, `typography-label`
