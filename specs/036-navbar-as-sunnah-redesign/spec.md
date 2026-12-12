# Specification: 036 - As-Sunnah Foundation Official Navbar & Font Redesign (Refined)

## 1. Problem Statement & User Request

The user reviewed the As-Sunnah design and requested:

1. **Preserve Design & Typography**: Keep the floating pill container (`#EDEFF2`, `rounded-2xl`, `#DFE3E8` border, soft shadow) and the authentic `Bornomala` font.
2. **Remove Unwanted Elements**:
   - Remove `[ বাং | EN ]` translation toggles.
   - Remove the user/profile avatar icon button.
   - Remove the "দান করুন" button/text.
3. **Restore Original Content & Feature Architecture**:
   - Keep the word **"হোম"** for the first item (`/bn`).
   - Restore previous feature items: **আমাদের সম্পর্কে**, **ইভেন্টসমূহ**, **রিসোর্স ও মিডিয়া**, **যোগাযোগ**.
   - Restore previous dropdown features:
     - আমাদের সম্পর্কে: আস্-সুন্নাহ পরিচিতি, লক্ষ্য ও উদ্দেশ্য, প্রশিক্ষকবৃন্দ
     - ইভেন্টসমূহ: চলমান ও আসন্ন ইভেন্ট, ইভেন্ট ক্যালেন্ডার, ইভেন্ট আর্কাইভ
     - রিসোর্স ও মিডিয়া: নোটিশ বোর্ড, ব্লগ ও নিবন্ধ, ছবি গ্যালারি
   - Restore previous action buttons on the right:
     - **🎓 ট্রেইনি পোর্টাল** (link to `/bn/trainee`)
     - **লগইন** (deep green button `#008E48` linking to `/bn/trainee/login`)
   - Left brand: As-Sunnah vector logo with "আস্-সুন্নাহ ইভেন্ট" / "ফাউন্ডেশন মিলনায়তন ও প্রশিক্ষণ".

## 2. Acceptance Criteria

- [x] AC-1: Floating pill navbar uses `#EDEFF2` background, `rounded-2xl`, subtle border, and `Bornomala` font.
- [x] AC-2: `[ বাং | EN ]` toggle, user profile icon, and "দান করুন" button are removed.
- [x] AC-3: Navigation items display: "হোম", "আমাদের সম্পর্কে", "ইভেন্টসমূহ", "রিসোর্স ও মিডিয়া", "যোগাযোগ" with active green underline indicator and smooth dropdowns.
- [x] AC-4: Right utility buttons are "🎓 ট্রেইনি পোর্টাল" and green "লগইন" button.
- [x] AC-5: Mobile layout and drawer display the clean navigation hierarchy and login action.
- [x] AC-6: All tests pass, 0 typecheck errors, 0 lint errors.
