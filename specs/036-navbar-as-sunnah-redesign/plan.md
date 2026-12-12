# Technical Plan: 036 - As-Sunnah Foundation Official Navbar & Font Redesign (Refined)

## 1. Architecture & Component Updates

### 1.1 Brand & Left Column

- SVG AsSunnahLogo (`viewBox="0 0 114.03 72.58"`) paired with brand typography:
  - Title: "আস্-সুন্নাহ ইভেন্ট" (font-sans font-bold text-lg text-[#008E48])
  - Subtitle: "ফাউন্ডেশন মিলনায়তন ও প্রশিক্ষণ" (text-xs text-[#4B5563])

### 1.2 Center Navigation Links & Dropdowns

- Font: `Bornomala` font-semibold text-[15px] xl:text-[16px]
- Active indicator: Green underline `after:content-[''] after:absolute after:left-0 after:bottom-0 after:w-full after:h-[2.5px] after:bg-[#008E48] after:rounded-full`
- Items:
  1. **হোম** (`/bn`)
  2. **আমাদের সম্পর্কে** (`/bn/about`) + Dropdown
     - আস্-সুন্নাহ পরিচিতি (`/bn/about`)
     - লক্ষ্য ও উদ্দেশ্য (`/bn/about#aims`)
     - প্রশিক্ষকবৃন্দ (`/bn/about#trainers`)
  3. **ইভেন্টসমূহ** (`/bn/events`) + Dropdown
     - চলমান ও আসন্ন ইভেন্ট (`/bn/events`)
     - ইভেন্ট ক্যালেন্ডার (`/bn#calendar`)
     - ইভেন্ট আর্কাইভ (`/bn/events/archive`)
  4. **রিসোর্স ও মিডিয়া** (`/bn/notice`, `/bn/blog`, `/bn/gallery`) + Dropdown
     - নোটিশ বোর্ড (`/bn/notice`)
     - ব্লগ ও নিবন্ধ (`/bn/blog`)
     - ছবি গ্যালারি (`/bn/gallery`)
  5. **যোগাযোগ** (`/bn/contact`)

### 1.3 Right Action Controls

- Removed:
  - `[ বাং | EN ]` language switcher
  - Person avatar icon button
  - "দান করুন" text
- Restored:
  - **🎓 ট্রেইনি পোর্টাল** (`/bn/trainee` link with hover effect)
  - **লগইন** button (`bg-[#008E48] hover:bg-[#006648] text-white font-bold text-sm px-5 py-2.5 rounded-lg shadow-sm`) linking to `/bn/trainee/login`

### 1.4 Mobile Layout & Drawer

- Mobile floating pill retains Logo, "লগইন" button, and hamburger toggle.
- Drawer includes all 5 primary sections with sub-links and Trainee Portal CTA.
