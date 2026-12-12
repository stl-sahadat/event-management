# Header & Footer Components Documentation

## Header Component
- Location: `apps/web/components/Header.tsx`
- Description: Displays the main navigation links for the website.
- Dependencies: `next-intl` for translations.
- Styling: Uses Tailwind CSS for responsive layout.

## Footer Component
- Location: `apps/web/components/Footer.tsx`
- Description: Displays the site copyright and newsletter subscription form.
- Dependencies: `next-intl` for translations.
- Styling: Uses Tailwind CSS for layout, includes a newsletter form that posts to the backend API.
- Important: The newsletter form action uses `NEXT_PUBLIC_API_URL` to communicate with the backend service.

## Contact Form Component
- Location: `apps/web/components/ContactForm.tsx`
- Description: Provides a form for users to contact the team. Includes form validation with `zod`.
- Styling: Uses Tailwind CSS for responsive layout and design system colours.

## Slider Component
- Location: `apps/web/components/Slider.tsx`
- Description: Provides a simple automatic sliding component for the homepage hero section.
- Styling: Uses Tailwind CSS for layout and animations.

## Lightbox Component
- Location: `apps/web/components/Lightbox.tsx`
- Description: Provides a gallery lightbox functionality to view images in full screen.
- Styling: Uses Tailwind CSS for layout and styling, includes overlay effect.
