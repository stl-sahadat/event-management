# Design System: Event Management & Follow-up Platform

## Overview
This design system establishes the visual identity for a platform designed for Imams. The design language is professional, respectful, calm, and highly readable.

**Language:** Bangla (Bengali)
**Typography:** Noto Sans Bengali

## 1. Colour Palette
- **Primary:** Calm Green (`#2D5A27`)
- **Secondary (Accent):** Gold (`#D4AF37`)
- **Background:** Off-White (`#F9F7F2`)
- **Text:** Dark Grey (`#333333`)
- **Error/Alert:** Deep Red (`#A52A2A`)
- **High Contrast:** Black (`#000000`) for text/elements as needed.

## 2. Typography
- **Font Family:** 'Noto Sans Bengali', sans-serif
- **Type Scale:**
  - H1: 32px (Bold)
  - H2: 24px (Bold)
  - Body: 16px (Regular)
  - Small: 14px (Regular)

## 3. Spacing & Sizing
- **Base Unit:** 8px (tailwind's `p-2`, `m-2` = 8px)
- **Padding/Margin:** 8px, 16px, 24px, 32px, 48px, 64px

## 4. Components
- **Buttons:**
  - Primary: `bg-primary text-white` (rounded 4px)
  - Secondary: `border border-secondary text-secondary` (transparent)
- **Forms:** `border border-gray-300 rounded p-2`
- **Cards:** `bg-white shadow-md rounded`
- **Tables:** `border border-gray-200 w-full`
- **Badges:**
  - Success: `bg-green-100 text-green-800`
  - Warning: `bg-yellow-100 text-yellow-800`
  - Error: `bg-red-100 text-red-800`
  - **Red Flag:** `bg-error text-white font-bold p-1 rounded`
- **Alerts:** `border-l-4 p-4`
- **Empty/Error States:** Centered illustration placeholder + text

## 5. Responsive Strategy
- **Mobile (360px):** Single-column stack, font size scaled down.
- **Desktop (1024px+):** Multi-column grid, sidebar navigation for admin.
