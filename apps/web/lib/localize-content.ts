export function formatEventTypeLocalized(
  type?: string,
  locale = "bn",
): string {
  const isEn = locale === "en";
  const isAr = locale === "ar";
  if (!type) return isEn ? "Training" : isAr ? "تدريب" : "প্রশিক্ষণ";

  const enMap: Record<string, string> = {
    Workshop: "Workshop",
    Course: "Course",
    Seminar: "Seminar",
    Conference: "Conference",
    Training: "Training",
    "Special Course": "Special Course",
    IMAM_TRAINING: "Imam Training",
    MADRASA_WORKSHOP: "Madrasa Workshop",
    DAWAH_SEMINAR: "Da'wah Seminar",
    WORKSHOP: "Workshop",
    COURSE: "Course",
    SEMINAR: "Seminar",
    CONFERENCE: "Conference",
    TRAINING: "Training",
    ONLINE: "Online Session",
  };

  const arMap: Record<string, string> = {
    Workshop: "ورشة عمل",
    Course: "دورة تدريبية",
    Seminar: "ندوة",
    Conference: "مؤتمر",
    Training: "تدريب",
    "Special Course": "دورة خاصة",
    IMAM_TRAINING: "تدريب الأئمة",
    MADRASA_WORKSHOP: "ورشة المدارس",
    DAWAH_SEMINAR: "ندوة دعوية",
    WORKSHOP: "ورشة عمل",
    COURSE: "دورة تدريبية",
    SEMINAR: "ندوة",
    CONFERENCE: "مؤتمر",
    TRAINING: "تدريب",
    ONLINE: "جلسة عبر الإنترنت",
  };

  const bnMap: Record<string, string> = {
    Workshop: "কর্মশালা",
    Course: "কোর্স",
    Seminar: "সেমিনার",
    Conference: "সম্মেলন",
    Training: "প্রশিক্ষণ",
    "Special Course": "বিশেষ কোর্স",
    IMAM_TRAINING: "ইমাম প্রশিক্ষণ",
    MADRASA_WORKSHOP: "মাদরাসা কর্মশালা",
    DAWAH_SEMINAR: "দাওয়াহ সেমিনার",
    WORKSHOP: "কর্মশালা",
    COURSE: "কোর্স",
    SEMINAR: "সেমিনার",
    CONFERENCE: "সম্মেলন",
    TRAINING: "প্রশিক্ষণ",
    ONLINE: "অনলাইন সেশন",
  };

  if (isEn) {
    return enMap[type] || localizeText(type, "en");
  }
  if (isAr) {
    return arMap[type] || localizeText(type, "ar");
  }
  return bnMap[type] || type;
}

const BENGALI_TO_ENGLISH_MAP: Record<string, string> = {
  // Venues
  "আস-সুন্নাহ অডিটোরিয়াম, সাতারকুল, বাড্ডা, ঢাকা":
    "As-Sunnah Auditorium, Satarkul, Badda, Dhaka",
  "আস-সুন্নাহ অডিটোরিয়াম, সাতারকুল, বাড্ডা, ঢাকা":
    "As-Sunnah Auditorium, Satarkul, Badda, Dhaka",
  "আস-সুন্নাহ অডিটোরিয়াম, ঢাকা": "As-Sunnah Auditorium, Dhaka",
  "আস-সুন্নাহ অডিটোরিয়াম, ঢাকা": "As-Sunnah Auditorium, Dhaka",
  "আস-সুন্নাহ কমপ্লেক্স মিলনায়তন, ঢাকা":
    "As-Sunnah Complex Auditorium, Dhaka",
  "আস-সুন্নাহ ফাউন্ডেশন কমপ্লেক্স": "As-Sunnah Foundation Complex",
  "ঢাকা": "Dhaka",

  // Durations
  "১ দিন": "1 Day",
  "২ দিন": "2 Days",
  "৩ দিন": "3 Days",
  "৩ দিন (আবাসিক)": "3 Days (Residential)",
  "৫ দিন (আবাসিক)": "5 Days (Residential)",
  "৭ দিন": "7 Days",
  "২ ঘণ্টা": "2 Hours",

  // Event Category / Type labels (bidirectional BN <-> EN)
  "দাওয়াহ সেমিনার": "Da'wah Seminar",
  "দাওয়াহ সেমিনার": "Da'wah Seminar",
  "মাদরাসা কর্মশালা": "Madrasa Workshop",
  "কর্মশালা": "Workshop",
  "কোর্স": "Course",
  "সেমিনার": "Seminar",
  "সম্মেলন": "Conference",
  "প্রশিক্ষণ": "Training",
  "বিশেষ কোর্স": "Special Course",
  "অনলাইন সেশন": "Online Session",

  // Event titles
  "জাতীয় ইমাম ও খতীব প্রশিক্ষণ কর্মশালা (ব্যাচ-৪৫)":
    "National Imam & Khatib Training Workshop (Batch 45)",
  "মাদরাসা পরিচালনা ও আধুনিক শিক্ষা ব্যবস্থাপনা কর্মশালা":
    "Madrasa Governance & Modern Education Management Workshop",
  "জাতীয় দাওয়াহ ও সমাজকল্যাণ সেমিনার ২০২৬":
    "National Da'wah & Social Welfare Seminar 2026",
  "ইমাম ও খতীব রিফ্রেসার্স ও নেতৃত্ব উন্নয়ন কর্মশালা":
    "Imam & Khatib Refresher and Leadership Development Workshop",
  "ইসলামিক অর্থনীতি ও যাকাত ব্যবস্থাপনা সেমিনার":
    "Islamic Economics & Zakat Management Seminar",

  // Event objectives
  "সমকালীন দাওয়াহ, খুতবা প্রস্তুতি, সমাজসেবা ও মসজিদভিত্তিক নেতৃত্ব উন্নয়নে ৩ দিনব্যাপী আবাসিক প্রশিক্ষণ।":
    "3-day residential training on contemporary Da'wah, Khutbah preparation, social service, and mosque-based leadership development.",
  "কওমি ও আলিয়া মাদরাসার মুহতামিম ও শিক্ষকদের জন্য প্রাতিষ্ঠানিক শৃঙ্খলা ও আধুনিক শিক্ষা পদ্ধতি বিষয়ক কর্মশালা।":
    "Specialized workshop for Qawmi and Alia Madrasa principals and senior teachers on institutional discipline and modern pedagogy.",
  "দেশব্যাপী ইমাম ও স্বেচ্ছাসেবকদের সমন্বয়ে সামাজিক সংস্কার ও দুর্যোগ মোকাবেলায় করণীয় নির্ধারণ।":
    "Strategic coordination with nationwide Imams and volunteers on social reform initiatives and disaster response readiness.",
  "খুতবা উপস্থাপনা, পারিবারিক কাউন্সেলিং এবং মসজিদভিত্তিক সমাজকল্যাণ কার্যক্রম জোরদারকরণ।":
    "Strengthening Khutbah delivery, family counseling, and community welfare services anchored at local mosques.",
  "মসজিদ ও মাদরাসা পর্যায়ে স্বচ্ছ যাকাত ও সাদাকাহ ব্যবস্থাপনা বিষয়ে বিশেষ কর্মশালা।":
    "Focused seminar on transparent Zakat and Sadaqah management at mosque and madrasa levels.",

  // Event eligibility
  "সক্রিয় ইমাম বা খতীব, ন্যূনতম ফাযিল/দাওরায়ে হাদীস এবং বয়স ২৫-৫০ বছর।":
    "Active Imam or Khatib, minimum Fazil / Dawrah-e-Hadith qualification, aged 25–50 years.",
  "মাদরাসার মুহতামিম, নাযেমে তালিমাত বা সিনিয়র শিক্ষক।":
    "Madrasa Muhtamim (Principal), Academic Director, or Senior Teacher.",
  "প্রশিক্ষণপ্রাপ্ত ইমাম ও স্বেচ্ছাসেবকগণ।":
    "Certified trainee Imams and registered volunteers.",
  "প্রশিক্ষণপ্রাপ্ত ইমাম ও খতীবগণ।": "Trained Imams and Khatibs.",
  "মাদরাসা শিক্ষক ও ইমামগণ।": "Madrasa educators and Imams.",

  // Event content & instructions
  "দাওয়াহ কৌশল, খুতবা প্রণয়ন, পারিবারিক ও সামাজিক কাউন্সেলিং এবং দুর্যোগ ব্যবস্থাপনা।":
    "Da'wah methodology, Khutbah preparation, family and social counseling, and disaster management.",
  "আধুনিক সিলেবাস সমন্বয়, শিক্ষক প্রশিক্ষণ ও প্রাতিষ্ঠানিক হিসাব ব্যবস্থাপনা।":
    "Modern curriculum alignment, faculty training, and institutional accounting practices.",
  "সামাজিক সংস্কার, বৃক্ষরোপণ ও স্থানীয় ত্রাণ টিম সমন্বয়।":
    "Community reform, tree plantation drives, and local relief team coordination.",
  "খুতবা ও সমাজসেবা কর্মশালা।": "Khutbah preparation & community welfare workshop.",
  "যাকাত, ওয়াকফ ও ইসলামী অর্থনীতি।": "Zakat, Waqf, and Islamic economics.",
  "নির্বাচিত প্রশিক্ষণার্থীদের ডিজিটাল QR পাসসহ নির্ধারিত সময়ে উপস্থিত থাকতে হবে।":
    "Selected participants must arrive on time carrying their digital QR pass.",
  "অনলাইন আবেদন যাচাই শেষে এসএমএসের মাধ্যমে চূড়ান্ত নিশ্চিতকরণ পাঠানো হবে।":
    "Following online verification, final confirmation will be sent via SMS.",
  "সম্পন্ন ইভেন্ট — ফটো অ্যালবাম ও প্রতিবেদন সংরক্ষিত।":
    "Completed event — photo album and post-event report archived.",
  "সম্পন্ন ইভেন্ট — প্রতিবেদন ও ছবি সংরক্ষিত।":
    "Completed event — report and photos archived.",
  "সম্পন্ন ইভেন্ট — সনদ বিতরণ সম্পন্ন।":
    "Completed event — certificates issued.",

  // Past Event Reports & Recording Notes
  "আস-সুন্নাহ অডিটোরিয়ামে দেশের বিভিন্ন জেলা থেকে আগত ৪২০ জন দাঈ ও খতীবের অংশগ্রহণে জাতীয় দাওয়াহ ও সমাজকল্যাণ সেমিনার সফলভাবে সম্পন্ন হয়েছে। সেমিনারে সমসাময়িক দাওয়াতি চ্যালেঞ্জ, সামাজিক সম্প্রীতি ও সুন্নাহভিত্তিক সমাজ গঠন নিয়ে প্রবন্ধ উপস্থাপন ও উন্মুক্ত প্রশ্নোত্তর পর্ব অনুষ্ঠিত হয়।":
    "The National Da'wah & Social Welfare Seminar concluded successfully at As-Sunnah Auditorium with 420 Da'is and Khatibs from across Bangladesh, featuring keynote papers and open Q&A on contemporary outreach and Sunnah-guided community building.",
  "সেমিনারের মূল অধিবেশন ও প্রশ্নোত্তর পর্বের পূর্ণাঙ্গ রেকর্ডিং আস-সুন্নাহ ফাউন্ডেশনের অফিসিয়াল চ্যানেলে সংরক্ষিত রয়েছে।":
    "Full recordings of the main sessions and Q&A segments are archived on As-Sunnah Foundation's official channel.",
  "২৩৫ জন অভিজ্ঞ ইমাম ও খতীবের অংশগ্রহণে ৩ দিনব্যাপী রিফ্রেসার্স ও নেতৃত্ব উন্নয়ন কর্মশালা সম্পন্ন হয়েছে। কর্মশালায় জুমার খুতবা প্রস্তুতি, কমিউনিটি কাউন্সেলিং, মসজিদভিত্তিক জনকল্যাণ কার্যক্রম ও ডিজিটাল দাওয়াহ বিষয়ে ব্যবহারিক সেশন পরিচালনা করা হয়।":
    "The 3-day Refresher and Leadership Workshop concluded with 235 senior Imams and Khatibs covering Friday Khutbah preparation, community counseling, mosque-based social welfare, and practical digital Da'wah.",
  "প্রশিক্ষণ সেশনের সারসংক্ষেপ ও খুতবা গাইডলাইন অংশগ্রহণকারীদের মধ্যে বিতরণ করা হয়েছে।":
    "Session summaries and Khutbah preparation guidelines have been distributed to all participants.",
  "৩০৫ জন আলেম, ইমাম ও অর্থনীতি গবেষকের উপস্থিতিতে ইসলামিক অর্থনীতি ও প্রাতিষ্ঠানিক যাকাত ব্যবস্থাপনা সেমিনার অনুষ্ঠিত হয়। আধুনিক ব্যবসা, যাকাতের ফিকহ ও স্বচ্ছ দারিদ্র্য বিমোচন মডেল নিয়ে বিশেষজ্ঞ উলামায়ে কেরাম দিকনির্দেশনা প্রদান করেন।":
    "The Islamic Economics & Institutional Zakat Management Seminar hosted 305 scholars, Imams, and researchers with expert guidance on modern commerce, Zakat jurisprudence, and transparent poverty alleviation.",
  "যাকাত হিসাবায়ন ওয়ার্কশপ ও প্যানেল আলোচনার ভিডিও আর্কাইভ যুক্ত রয়েছে।":
    "Video archives of the Zakat calculation workshop and panel discussions are attached.",

  // Trainers
  "শায়খ আহমাদুল্লাহ": "Shaykh Ahmadullah",
  "ড. আবু বকর মুহাম্মদ যাকারিয়া": "Dr. Abu Bakr Muhammad Zakaria",
  "মুফতি আব্দুল্লাহ আল-মামুন": "Mufti Abdullah Al-Mamun",
  "চেয়ারম্যান, আস-সুন্নাহ ফাউন্ডেশন — দাওয়াহ, সমাজকল্যাণ ও সমকালীন ইসলামী চিন্তাবিদ।":
    "Chairman, As-Sunnah Foundation — Da'wah, Social Welfare & Contemporary Islamic Thinker.",
  "আকীদাহ ও তাফসীর বিশেষজ্ঞ — বিশুদ্ধ আকীদাহ ও কুরআন-সুন্নাহ ভিত্তিক খুতবা প্রণয়ন প্রশিক্ষক।":
    "Aqidah & Tafsir Specialist — Trainer in authentic creed and Qur'an-Sunnah Khutbah preparation.",
  "সিনিয়র ফিকহ গবেষক — ইসলামী অর্থনীতি ও সমকালীন মাসআলা বিষয়ক প্রশিক্ষক।":
    "Senior Fiqh Researcher — Instructor on Islamic Economics and contemporary jurisprudential rulings.",

  // Notices
  "৪৫তম জাতীয় ইমাম ও খতীব প্রশিক্ষণ কর্মশালার আবেদন শুরু":
    "Applications Open for 45th National Imam & Khatib Training Workshop",
  "আস-সুন্নাহ অডিটোরিয়ামে ৩ দিনব্যাপী আবাসিক ইমাম প্রশিক্ষণের অনলাইন আবেদন গ্রহণ চলছে।":
    "Online applications are now open for the 3-day residential Imam training at As-Sunnah Auditorium.",
  "জুমার বিষয়ভিত্তিক খুতবা প্রতি মঙ্গলবার পোর্টালে প্রকাশিত হয়":
    "Thematic Friday Khutbah guides are published every Tuesday in the portal",
  "সকল প্রশিক্ষণপ্রাপ্ত ইমাম সাহেব স্মার্ট ম্যাজিক লিংক অথবা মোবাইল ওটিপি দিয়ে খুতবা সংগ্রহ করতে পারবেন।":
    "All trained Imams can download weekly Khutbah resources via Magic Link or mobile OTP.",

  // Articles & Categories
  "প্রশিক্ষণার্থীদের অনুভূতি ও মসজিদভিত্তিক সমাজসেবার অভিজ্ঞতা":
    "Reflections from Trainees & Mosque-Based Social Welfare Impact",
  "আস-সুন্নাহ ফাউন্ডেশনের ইমাম ও খতীব প্রশিক্ষণ কর্মশালায় অংশগ্রহণ করে দেশের বিভিন্ন জেলার ইমামগণ স্থানীয় পর্যায়ে পরিচ্ছন্নতা অভিযান, বৃক্ষরোপণ, যুবকদের মাদকবিরোধী সচেতনতা এবং দরিদ্র পরিবার সহায়তা কার্যক্রমে সক্রিয় নেতৃত্ব দিচ্ছেন। অংশগ্রহণকারী ইমামদের মতে, ডিজিটাল ফলো-আপ পোর্টাল এবং প্রতি মঙ্গলবারের বিষয়ভিত্তিক খুতবা সহায়িকা মসজিদভিত্তিক দাওয়াহ ও সমাজকল্যাণমূলক কাজকে বহুগুণ সুসংগঠিত করেছে।":
    "Following the Imam & Khatib Training at As-Sunnah Foundation, Imams across districts are leading community cleanliness campaigns, tree plantations, youth anti-drug awareness, and family aid. Trainees report that the digital follow-up portal and weekly Tuesday Khutbah guides have significantly structured their mosque-based outreach.",
  "সমাজ সংস্কারে মসজিদ ও ইমামদের ভূমিকা":
    "The Role of Mosques & Imams in Community Reform",
  "মসজিদ মুসলিম সমাজের প্রাণকেন্দ্র। ইমামগণ সমাজের সবচেয়ে বিশ্বস্ত ও প্রভাবশালী নেতৃত্ব। সমাজকল্যাণ, শিক্ষা ও নৈতিক জাগরণে মসজিদের ভূমিকা অপরিসীম।":
    "The mosque is the heart of the Muslim community, and Imams serve as trusted moral leaders driving education, welfare, and ethical renewal.",
  "প্রশিক্ষণ-পরবর্তী মাঠপর্যায়ের কার্যক্রমের প্রভাব":
    "Impact of Post-Training Community Field Programs",
  "আস-সুন্নাহ ফাউন্ডেশনের প্রশিক্ষণপ্রাপ্ত ইমামগণ দেশব্যাপী বৃক্ষরোপণ, পরিচ্ছন্নতা অভিযান ও দুর্যোগকালীন ত্রাণ কার্যক্রমে অগ্রণী ভূমিকা রাখছেন।":
    "Graduates of As-Sunnah Foundation training programs are taking lead roles in nationwide tree plantation, civic cleanliness, and disaster relief operations.",
  "অভিমত": "Reflection",
  "দাওয়াহ": "Da'wah",
  "প্রতিবেদন": "Report",
  "ইমাম প্রশিক্ষণ": "Imam Training",
  "সমাজসেবা": "Social Service",
  "ইমাম": "Imam",
  "সমাজসংস্কার": "Community Reform",
  "ফলো-আপ": "Follow-Up",

  // Gallery Albums & Photos
  "ইমাম ও খতীব রিফ্রেসার্স কর্মশালা অ্যালবাম":
    "Imam & Khatib Refresher Workshop Album",
  "উদ্বোধনী অধিবেশনে শায়খ আহমাদুল্লাহর দিকনির্দেশনা":
    "Keynote Guidance by Shaykh Ahmadullah at Opening Session",
  "কর্মশালা সমাপনী ও সনদপত্র বিতরণ":
    "Workshop Closing & Certificate Distribution Ceremony",
  "ইসলামিক অর্থনীতি ও যাকাত সেমিনার অ্যালবাম":
    "Islamic Economics & Zakat Seminar Album",
  "অংশগ্রহণকারীদের দলগত কেস স্টাডি সেশন":
    "Participant Group Case Study Session",
  "যাকাত ব্যবস্থাপনা ও ইসলামিক অর্থনীতি প্রেজেন্টেশন":
    "Zakat Management & Islamic Finance Presentation",
  "মাদরাসা পরিচালনা ও মাল্টিমিডিয়া কর্মশালা":
    "Madrasa Governance & Multimedia Workshop",
  "প্রশিক্ষণার্থীদের অংশগ্রহণমূলক কর্মশালা":
    "Interactive Workshop Session with Trainees",
  "ইসলামিক অর্থনীতি ও মাল্টিমিডিয়া সেশন":
    "Islamic Economics & Multimedia Session",
  "ইমাম প্রশিক্ষণ সমাপনী ও সনদ বিতরণ":
    "Imam Training Closing & Certification",
  "প্রশিক্ষণ মিলনায়তন দৃশ্য": "Training Auditorium Session View",
  "সমাপনী অনুষ্ঠান ও সনদ বিতরণ": "Closing Ceremony & Certificate Handover",
  "ইমাম প্রশিক্ষণ ও দাওয়াহ কর্মশালা গ্যালারি":
    "Imam Training & Da'wah Workshop Gallery",
  "ইমাম প্রশিক্ষণ সমাপনী ও সনদ প্রদান":
    "Imam Training Graduation & Certification",
  "শায়খ আহমাদুল্লাহর দাওয়াহ প্রশিক্ষণ সেশন":
    "Shaykh Ahmadullah's Da'wah Training Session",
  "ইসলামিক অর্থনীতি ও মাল্টিমিডিয়া ক্লাস":
    "Islamic Economics & Multimedia Lecture",
};

const ENGLISH_TO_BENGALI_MAP: Record<string, string> = {};
for (const [bn, en] of Object.entries(BENGALI_TO_ENGLISH_MAP)) {
  if (!ENGLISH_TO_BENGALI_MAP[en]) {
    ENGLISH_TO_BENGALI_MAP[en] = bn;
  }
}

const ENGLISH_TO_ARABIC_MAP: Record<string, string> = {
  "As-Sunnah Auditorium, Satarkul, Badda, Dhaka": "قاعة السنة، ساتاركول، بادا، دكا",
  "As-Sunnah Auditorium, Dhaka": "قاعة السنة، دكا",
  "As-Sunnah Complex Auditorium, Dhaka": "قاعة مجمع السنة، دكا",
  "As-Sunnah Foundation Complex": "مجمع مؤسسة السنة",
  Dhaka: "دكا",
  "1 Day": "يوم واحد",
  "2 Days": "يومان",
  "3 Days": "٣ أيام",
  "3 Days (Residential)": "٣ أيام (داخلي)",
  "5 Days (Residential)": "٥ أيام (داخلي)",
  "7 Days": "٧ أيام",
  "2 Hours": "ساعتان",
  "Da'wah Seminar": "ندوة دعوية",
  "Madrasa Workshop": "ورشة المدارس",
  Workshop: "ورشة عمل",
  Course: "دورة تدريبية",
  Seminar: "ندوة",
  Conference: "مؤتمر",
  Training: "تدريب",
  "Special Course": "دورة خاصة",
  "Online Session": "جلسة عبر الإنترنت",
  "National Imam & Khatib Training Workshop (Batch 45)": "الورشة الوطنية لتدريب الأئمة والخطباء (الدفعة ٤٥)",
  "Madrasa Governance & Modern Education Management Workshop": "ورشة إدارة المدارس وأساليب التعليم الحديثة",
  "National Da'wah & Social Welfare Seminar 2026": "الندوة الوطنية للدعوة والرعاية الاجتماعية ٢٠٢٦",
  "Imam & Khatib Refresher and Leadership Development Workshop": "ورشة تنشيط وتطوير القيادة للأئمة والخطباء",
  "Islamic Economics & Zakat Management Seminar": "ندوة الاقتصاد الإسلامي وإدارة الزكاة",
  "3-day residential training on contemporary Da'wah, Khutbah preparation, social service, and mosque-based leadership development.": "تدريب داخلي لمدة ٣ أيام حول الدعوة المعاصرة وإعداد الخطبة وخدمة المجتمع والقيادة المسجدية.",
  "Specialized workshop for Qawmi and Alia Madrasa principals and senior teachers on institutional discipline and modern pedagogy.": "ورشة متخصصة لمديري المدارس القومية والعالية وكبار المعلمين حول الانضباط المؤسسي وأساليب التدريس الحديثة.",
  "Strategic coordination with nationwide Imams and volunteers on social reform initiatives and disaster response readiness.": "تنسيق استراتيجي مع الأئمة والمتطوعين في أنحاء البلاد حول الإصلاح الاجتماعي والاستجابة للكوارث.",
  "Strengthening Khutbah delivery, family counseling, and community welfare services anchored at local mosques.": "تعزيز إلقاء الخطبة والإرشاد الأسري وخدمات الرعاية الاجتماعية انطلاقاً من المساجد.",
  "Focused seminar on transparent Zakat and Sadaqah management at mosque and madrasa levels.": "ندوة متخصصة حول الإدارة الشفافة للزكاة والصدقات على مستوى المساجد والمدارس.",
  "Active Imam or Khatib, minimum Fazil / Dawrah-e-Hadith qualification, aged 25–50 years.": "إمام أو خطيب ممارس، مؤهل فاضل أو دورة حديث كحد أدنى، العمر ٢٥–٥٠ سنة.",
  "Madrasa Muhtamim (Principal), Academic Director, or Senior Teacher.": "مدير مدرسة أو ناظر تعليمات أو معلم أول.",
  "Certified trainee Imams and registered volunteers.": "الأئمة المتدربون المعتمدون والمتطوعون المسجلون.",
  "Trained Imams and Khatibs.": "الأئمة والخطباء المتدربون.",
  "Madrasa educators and Imams.": "معلمو المدارس والأئمة.",
  "Da'wah methodology, Khutbah preparation, family and social counseling, and disaster management.": "منهجية الدعوة، إعداد الخطبة، الإرشاد الأسري والاجتماعي، وإدارة الكوارث.",
  "Modern curriculum alignment, faculty training, and institutional accounting practices.": "تطوير المناهج الحديثة، تدريب المعلمين، والمحاسبة المؤسسية.",
  "Community reform, tree plantation drives, and local relief team coordination.": "الإصلاح المجتمعي، حملات التشجير، وتنسيق فرق الإغاثة المحلية.",
  "Khutbah preparation & community welfare workshop.": "ورشة إعداد الخطبة وخدمة المجتمع.",
  "Zakat, Waqf, and Islamic economics.": "الزكاة والوقف والاقتصاد الإسلامي.",
  "Selected participants must arrive on time carrying their digital QR pass.": "يجب على المشاركين المختارين الحضور في الموعد المحدد مع بطاقة QR الرقمية.",
  "Following online verification, final confirmation will be sent via SMS.": "بعد التحقق الإلكتروني، سيتم إرسال التأكيد النهائي عبر رسالة نصية.",
  "Completed event — photo album and post-event report archived.": "فعالية مكتملة — تم أرشفة ألبوم الصور والتقرير.",
  "Completed event — report and photos archived.": "فعالية مكتملة — تم أرشفة التقرير والصور.",
  "Completed event — certificates issued.": "فعالية مكتملة — تم توزيع الشهادات.",
  "The National Da'wah & Social Welfare Seminar concluded successfully at As-Sunnah Auditorium with 420 Da'is and Khatibs from across Bangladesh, featuring keynote papers and open Q&A on contemporary outreach and Sunnah-guided community building.": "اختتمت الندوة الوطنية للدعوة والرعاية الاجتماعية بنجاح في قاعة السنة بمشاركة ٤٢٠ داعية وخطيباً من مختلف المناطق.",
  "Full recordings of the main sessions and Q&A segments are archived on As-Sunnah Foundation's official channel.": "التسجيلات الكاملة للجلسات الرئيسية وأسئلة الحضور محفوظة على القناة الرسمية لمؤسسة السنة.",
  "The 3-day Refresher and Leadership Workshop concluded with 235 senior Imams and Khatibs covering Friday Khutbah preparation, community counseling, mosque-based social welfare, and practical digital Da'wah.": "اختتمت ورشة التنشيط والقيادة لمدة ٣ أيام بمشاركة ٢٣٥ إماماً وخطيباً حول إعداد خطبة الجمعة والإرشاد المجتمعي.",
  "Session summaries and Khutbah preparation guidelines have been distributed to all participants.": "تم توزيع ملخصات الجلسات وإرشادات إعداد الخطبة على جميع المشاركين.",
  "The Islamic Economics & Institutional Zakat Management Seminar hosted 305 scholars, Imams, and researchers with expert guidance on modern commerce, Zakat jurisprudence, and transparent poverty alleviation.": "استضافت ندوة الاقتصاد الإسلامي وإدارة الزكاة المؤسسية ٣٠٥ من العلماء والأئمة والباحثين.",
  "Video archives of the Zakat calculation workshop and panel discussions are attached.": "أرشيف الفيديو لورشة حساب الزكاة وحلقات النقاش مرفق.",
  "Shaykh Ahmadullah": "الشيخ أحمد الله",
  "Dr. Abu Bakr Muhammad Zakaria": "د. أبو بكر محمد زكريا",
  "Mufti Abdullah Al-Mamun": "المفتي عبد الله المأمون",
  "Chairman, As-Sunnah Foundation — Da'wah, Social Welfare & Contemporary Islamic Thinker.": "رئيس مجلس إدارة مؤسسة السنة — الدعوة والعمل الاجتماعي والفكر الإسلامي المعاصر.",
  "Aqidah & Tafsir Specialist — Trainer in authentic creed and Qur'an-Sunnah Khutbah preparation.": "متخصص في العقيدة والتفسير — مدرب العقيدة الصحيحة وإعداد الخطبة على ضوء الكتاب والسنة.",
  "Senior Fiqh Researcher — Instructor on Islamic Economics and contemporary jurisprudential rulings.": "باحث فقهي أول — مدرب الاقتصاد الإسلامي والنوازل الفقهية المعاصرة.",
  "Applications Open for 45th National Imam & Khatib Training Workshop": "فتح باب التقديم للورشة الوطنية الـ٤٥ لتدريب الأئمة والخطباء",
  "Online applications are now open for the 3-day residential Imam training at As-Sunnah Auditorium.": "التسجيل الإلكتروني متاح الآن للتدريب الداخلي للأئمة لمدة ٣ أيام في قاعة السنة.",
  "Thematic Friday Khutbah guides are published every Tuesday in the portal": "تُنشر إرشادات خطبة الجمعة الموضوعية كل ثلاثاء على البوابة",
  "All trained Imams can download weekly Khutbah resources via Magic Link or mobile OTP.": "يمكن لجميع الأئمة المتدربين تحميل مصادر الخطبة الأسبوعية عبر الرابط الذكي أو رمز OTP.",
  "Reflections from Trainees & Mosque-Based Social Welfare Impact": "انطباعات المتدربين وأثر العمل الاجتماعي انطلاقاً من المسجد",
  "Following the Imam & Khatib Training at As-Sunnah Foundation, Imams across districts are leading community cleanliness campaigns, tree plantations, youth anti-drug awareness, and family aid. Trainees report that the digital follow-up portal and weekly Tuesday Khutbah guides have significantly structured their mosque-based outreach.": "بعد التدريب في مؤسسة السنة، يقود الأئمة في مختلف المناطق حملات النظافة والتشجير والتوعية ومساعدة الأسر المحتاجة.",
  "The Role of Mosques & Imams in Community Reform": "دور المساجد والأئمة في إصلاح المجتمع",
  "The mosque is the heart of the Muslim community, and Imams serve as trusted moral leaders driving education, welfare, and ethical renewal.": "المسجد قلب المجتمع المسلم، والأئمة هم القادة الموثوقون الذين يقودون التعليم والعمل الخيري والإصلاح الأخلاقي.",
  "Impact of Post-Training Community Field Programs": "أثر البرامج الميدانية بعد التدريب",
  "Graduates of As-Sunnah Foundation training programs are taking lead roles in nationwide tree plantation, civic cleanliness, and disaster relief operations.": "يقوم خريجو برامج التدريب بمؤسسة السنة بأدوار ريادية في التشجير والنظافة وإغاثة المنكوبين.",
  Reflection: "تأملات",
  "Da'wah": "دعوة",
  Report: "تقرير",
  "Imam Training": "تدريب الأئمة",
  "Social Service": "خدمة اجتماعية",
  Imam: "إمام",
  "Community Reform": "إصلاح المجتمع",
  "Follow-Up": "متابعة",
  "Imam & Khatib Refresher Workshop Album": "ألبوم ورشة تنشيط الأئمة والخطباء",
  "Keynote Guidance by Shaykh Ahmadullah at Opening Session": "كلمة توجيهية للشيخ أحمد الله في الجلسة الافتتاحية",
  "Workshop Closing & Certificate Distribution Ceremony": "حفل اختتام الورشة وتوزيع الشهادات",
  "Islamic Economics & Zakat Seminar Album": "ألبوم ندوة الاقتصاد الإسلامي والزكاة",
  "Participant Group Case Study Session": "جلسة دراسة الحالة الجماعية للمشاركين",
  "Zakat Management & Islamic Finance Presentation": "عرض إدارة الزكاة والتمويل الإسلامي",
  "Madrasa Governance & Multimedia Workshop": "ورشة إدارة المدارس والوسائط المتعددة",
  "Interactive Workshop Session with Trainees": "جلسة ورشة تفاعلية مع المتدربين",
  "Islamic Economics & Multimedia Session": "جلسة الاقتصاد الإسلامي والوسائط المتعددة",
  "Imam Training Closing & Certification": "اختتام تدريب الأئمة وتسليم الشهادات",
  "Training Auditorium Session View": "مشهد من جلسة قاعة التدريب",
  "Closing Ceremony & Certificate Handover": "الحفل الختامي وتسليم الشهادات",
  "Imam Training & Da'wah Workshop Gallery": "معرض تدريب الأئمة وورش الدعوة",
  "Imam Training Graduation & Certification": "تخرج تدريب الأئمة والشهادات",
  "Shaykh Ahmadullah's Da'wah Training Session": "جلسة التدريب الدعوي للشيخ أحمد الله",
  "Islamic Economics & Multimedia Lecture": "محاضرة الاقتصاد الإسلامي والوسائط",
};

const EN_TO_AR_MONTHS: Array<[RegExp, string]> = [
  [/\bJanuary\b/g, "يناير"],
  [/\bFebruary\b/g, "فبراير"],
  [/\bMarch\b/g, "مارس"],
  [/\bApril\b/g, "أبريل"],
  [/\bMay\b/g, "مايو"],
  [/\bJune\b/g, "يونيو"],
  [/\bJuly\b/g, "يوليو"],
  [/\bAugust\b/g, "أغسطس"],
  [/\bSeptember\b/g, "سبتمبر"],
  [/\bOctober\b/g, "أكتوبر"],
  [/\bNovember\b/g, "نوفمبر"],
  [/\bDecember\b/g, "ديسمبر"],
];

const BN_DIGIT_CHARS = "০১২৩৪৫৬৭৮৯";

const EN_TO_BN_MONTHS: Array<[RegExp, string]> = [
  [/\bJanuary\b/g, "জানুয়ারি"],
  [/\bFebruary\b/g, "ফেব্রুয়ারি"],
  [/\bMarch\b/g, "মার্চ"],
  [/\bApril\b/g, "এপ্রিল"],
  [/\bMay\b/g, "মে"],
  [/\bJune\b/g, "জুন"],
  [/\bJuly\b/g, "জুলাই"],
  [/\bAugust\b/g, "আগস্ট"],
  [/\bSeptember\b/g, "সেপ্টেম্বর"],
  [/\bOctober\b/g, "অক্টোবর"],
  [/\bNovember\b/g, "নভেম্বর"],
  [/\bDecember\b/g, "ডিসেম্বর"],
];

const BN_TO_EN_MONTHS: Array<[RegExp, string]> = [
  [/জানুয়ারি|জানুয়ারি/g, "January"],
  [/ফেব্রুয়ারি|ফেব্রুয়ারি/g, "February"],
  [/মার্চ/g, "March"],
  [/এপ্রিল/g, "April"],
  [/মে/g, "May"],
  [/জুন/g, "June"],
  [/জুলাই/g, "July"],
  [/আগস্ট/g, "August"],
  [/সেপ্টেম্বর/g, "September"],
  [/অক্টোবর/g, "October"],
  [/নভেম্বর/g, "November"],
  [/ডিসেম্বর/g, "December"],
];

export function toEnglishDigits(input: string | number): string {
  return String(input).replace(/[০-৯]/g, (ch) => {
    const idx = BN_DIGIT_CHARS.indexOf(ch);
    return idx >= 0 ? String(idx) : ch;
  });
}

function toBengaliDigitsLocal(input: string | number): string {
  return String(input).replace(/[0-9]/g, (d) => BN_DIGIT_CHARS[parseInt(d, 10)] || d);
}

export function localizeText(
  text: string | undefined | null,
  locale: string,
): string {
  if (!text) return "";
  const trimmed = text.trim();

  if (locale === "ar") {
    const enCandidate = BENGALI_TO_ENGLISH_MAP[trimmed] || trimmed;
    if (ENGLISH_TO_ARABIC_MAP[enCandidate]) {
      return ENGLISH_TO_ARABIC_MAP[enCandidate];
    }
    let outAr = toEnglishDigits(trimmed);
    for (const [rx, enMonth] of BN_TO_EN_MONTHS) {
      outAr = outAr.replace(rx, enMonth);
    }
    for (const [rx, arMonth] of EN_TO_AR_MONTHS) {
      outAr = outAr.replace(rx, arMonth);
    }
    outAr = outAr.replace(/(\d+)\s*(?:জন অংশগ্রহণকারী|Participants?)/gi, "$1 مشارك");
    outAr = outAr.replace(/(\d+)\s*(?:জন|Trainees?)/gi, "$1 متدرب");
    outAr = outAr.replace(/(\d+)\s*(?:টি ইভেন্ট|Events?)/gi, "$1 فعالية");
    outAr = outAr.replace(/(\d+)\s*(?:দিন \(আবাসিক\)|Days?\s*\(Residential\))/gi, "$1 أيام (داخلي)");
    outAr = outAr.replace(/(\d+)\s*(?:দিন|Days?)/gi, "$1 أيام");
    outAr = outAr.replace(/(\d+)\s*(?:মিনিট পঠন|min read)/gi, "$1 دقيقة قراءة");
    return outAr;
  }

  if (locale !== "en") {
    if (ENGLISH_TO_BENGALI_MAP[trimmed]) {
      return ENGLISH_TO_BENGALI_MAP[trimmed];
    }
    let outBn = trimmed;
    for (const [rx, bnMonth] of EN_TO_BN_MONTHS) {
      outBn = outBn.replace(rx, bnMonth);
    }
    if (
      /^(?:[0-9]+\s*(?:min read|Participants?|Trainees?|Events?|Days?\s*\(Residential\)|Days?)|(?:January|February|March|April|May|June|July|August|September|October|November|December|জানুয়ারি|ফেব্রুয়ারি|মার্চ|এপ্রিল|মে|জুন|জুলাই|আগস্ট|সেপ্টেম্বর|অক্টোবর|নভেম্বর|ডিসেম্বর).*)$/i.test(
        trimmed,
      )
    ) {
      outBn = outBn.replace(/(\d+)\s*Participants?/gi, "$1 জন অংশগ্রহণকারী");
      outBn = outBn.replace(/(\d+)\s*Trainees?/gi, "$1 জন");
      outBn = outBn.replace(/(\d+)\s*Events?/gi, "$1 টি ইভেন্ট");
      outBn = outBn.replace(/(\d+)\s*Days?\s*\(Residential\)/gi, "$1 দিন (আবাসিক)");
      outBn = outBn.replace(/(\d+)\s*Days?/gi, "$1 দিন");
      outBn = outBn.replace(/(\d+)\s*min read/gi, "$1 মিনিট পঠন");
      outBn = toBengaliDigitsLocal(outBn);
    }
    return outBn;
  }

  if (BENGALI_TO_ENGLISH_MAP[trimmed]) {
    return BENGALI_TO_ENGLISH_MAP[trimmed];
  }

  let out = trimmed;
  for (const [rx, enMonth] of BN_TO_EN_MONTHS) {
    out = out.replace(rx, enMonth);
  }
  out = out.replace(/মিনিট পঠন/g, "min read");
  out = out.replace(/জন অংশগ্রহণকারী/g, "Participants");
  out = out.replace(/জন/g, "Trainees");
  out = out.replace(/টি ইভেন্ট/g, "Events");
  out = out.replace(/দিন \(আবাসিক\)/g, "Days (Residential)");
  out = out.replace(/দিন/g, "Days");
  out = toEnglishDigits(out);

  return out;
}

export function localizeEvent<T extends Record<string, unknown>>(
  event: T,
  locale: string,
): T {
  if (!event) return event;
  const copy: Record<string, unknown> = { ...event };
  for (const key of [
    "title",
    "objective",
    "venue",
    "duration",
    "eligibility",
    "content",
    "instructions",
    "reportText",
  ]) {
    if (typeof copy[key] === "string") {
      copy[key] = localizeText(copy[key] as string, locale);
    }
  }
  if (Array.isArray(copy.albums)) {
    copy.albums = (copy.albums as Record<string, unknown>[]).map((al) =>
      localizeAlbum(al, locale),
    );
  }
  return copy as T;
}

export function localizeTrainer<T extends Record<string, unknown>>(
  trainer: T,
  locale: string,
): T {
  if (!trainer) return trainer;
  const copy: Record<string, unknown> = { ...trainer };
  for (const key of ["name", "bio", "role", "specialization"]) {
    if (typeof copy[key] === "string") {
      copy[key] = localizeText(copy[key] as string, locale);
    }
  }
  if (Array.isArray(copy.events)) {
    copy.events = (copy.events as Record<string, unknown>[]).map((ev) =>
      localizeEvent(ev, locale),
    );
  }
  return copy as T;
}

export function localizeNotice<T extends Record<string, unknown>>(
  notice: T,
  locale: string,
): T {
  if (!notice) return notice;
  const copy: Record<string, unknown> = { ...notice };
  if (typeof copy.title === "string") {
    copy.title = localizeText(copy.title, locale);
  }
  if (typeof copy.content === "string") {
    copy.content = localizeText(copy.content, locale);
  }
  return copy as T;
}

export function localizeArticle<T extends Record<string, unknown>>(
  article: T,
  locale: string,
): T {
  if (!article) return article;
  const copy: Record<string, unknown> = { ...article };
  for (const key of ["title", "summary", "content", "category", "readTime"]) {
    if (typeof copy[key] === "string") {
      copy[key] = localizeText(copy[key] as string, locale);
    }
  }
  if (Array.isArray(copy.tags)) {
    copy.tags = (copy.tags as string[]).map((tg) => localizeText(tg, locale));
  }
  return copy as T;
}

export function localizeAlbum<T extends Record<string, unknown>>(
  album: T,
  locale: string,
): T {
  if (!album) return album;
  const copy: Record<string, unknown> = { ...album };
  if (typeof copy.title === "string") {
    copy.title = localizeText(copy.title, locale);
  }
  if (copy.event && typeof copy.event === "object") {
    copy.event = localizeEvent(copy.event as Record<string, unknown>, locale);
  }
  if (Array.isArray(copy.photos)) {
    copy.photos = (copy.photos as Record<string, unknown>[]).map((ph) => ({
      ...ph,
      title:
        typeof ph.title === "string"
          ? localizeText(ph.title, locale)
          : ph.title,
    }));
  }
  return copy as T;
}
