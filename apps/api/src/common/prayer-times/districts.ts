// Module: Bangladesh 64 Districts Coordinates & IFB Offset Directory
// Purpose: Provide authoritative geographic coordinates and Islamic Foundation Bangladesh
//          minute-offset mappings for all 64 administrative districts.
// Source: Open Admin Data / BBS GeoCodes & Islamic Foundation Bangladesh (IFB)

export interface DistrictInfo {
  id?: string;
  name: string;
  nameBn: string;
  division: string;
  aliases?: string[];
  coordinates: {
    latitude: number;
    longitude: number;
  };
  /**
   * Official Islamic Foundation Bangladesh (IFB) prayer time minute offset relative to Dhaka.
   * Negative values: East of Dhaka (times are earlier).
   * Positive values: West of Dhaka (times are later).
   */
  ifbOffsetMinutes: number;
}

export const BANGLADESH_DISTRICTS: Record<string, DistrictInfo> = {
  // Dhaka Division (13)
  dhaka: {
    id: "BD3026",
    name: "Dhaka",
    nameBn: "ঢাকা",
    division: "Dhaka",
    coordinates: { latitude: 23.8103, longitude: 90.4125 },
    ifbOffsetMinutes: 0,
  },
  gazipur: {
    id: "BD3033",
    name: "Gazipur",
    nameBn: "গাজীপুর",
    division: "Dhaka",
    coordinates: { latitude: 24.0023, longitude: 90.4264 },
    ifbOffsetMinutes: 0,
  },
  narayanganj: {
    id: "BD3067",
    name: "Narayanganj",
    nameBn: "নারায়ণগঞ্জ",
    division: "Dhaka",
    coordinates: { latitude: 23.6238, longitude: 90.5 },
    ifbOffsetMinutes: -1,
  },
  narsingdi: {
    id: "BD3068",
    name: "Narsingdi",
    nameBn: "নরসিংদী",
    division: "Dhaka",
    coordinates: { latitude: 23.9193, longitude: 90.7176 },
    ifbOffsetMinutes: -2,
  },
  tangail: {
    id: "BD3093",
    name: "Tangail",
    nameBn: "টাঙ্গাইল",
    division: "Dhaka",
    coordinates: { latitude: 24.2513, longitude: 89.9167 },
    ifbOffsetMinutes: 3,
  },
  kishoreganj: {
    id: "BD3048",
    name: "Kishoreganj",
    nameBn: "কিশোরগঞ্জ",
    division: "Dhaka",
    coordinates: { latitude: 24.4449, longitude: 90.7766 },
    ifbOffsetMinutes: -2,
  },
  manikganj: {
    id: "BD3056",
    name: "Manikganj",
    nameBn: "মানিকগঞ্জ",
    division: "Dhaka",
    coordinates: { latitude: 23.8617, longitude: 90.0003 },
    ifbOffsetMinutes: 2,
  },
  munshiganj: {
    id: "BD3059",
    name: "Munshiganj",
    nameBn: "মুন্সীগঞ্জ",
    division: "Dhaka",
    coordinates: { latitude: 23.5422, longitude: 90.5305 },
    ifbOffsetMinutes: -1,
  },
  faridpur: {
    id: "BD3029",
    name: "Faridpur",
    nameBn: "ফরিদপুর",
    division: "Dhaka",
    coordinates: { latitude: 23.6071, longitude: 89.8429 },
    ifbOffsetMinutes: 3,
  },
  gopalganj: {
    id: "BD3035",
    name: "Gopalganj",
    nameBn: "গোপালগঞ্জ",
    division: "Dhaka",
    coordinates: { latitude: 23.0051, longitude: 89.8266 },
    ifbOffsetMinutes: 3,
  },
  madaripur: {
    id: "BD3054",
    name: "Madaripur",
    nameBn: "মাদারীপুর",
    division: "Dhaka",
    coordinates: { latitude: 23.1641, longitude: 90.1897 },
    ifbOffsetMinutes: 1,
  },
  rajbari: {
    id: "BD3082",
    name: "Rajbari",
    nameBn: "রাজবাড়ী",
    division: "Dhaka",
    coordinates: { latitude: 23.7574, longitude: 89.6445 },
    ifbOffsetMinutes: 4,
  },
  shariatpur: {
    id: "BD3086",
    name: "Shariatpur",
    nameBn: "শরীয়তপুর",
    division: "Dhaka",
    coordinates: { latitude: 23.2423, longitude: 90.354 },
    ifbOffsetMinutes: 1,
  },

  // Chittagong / Chattogram Division (11)
  chittagong: {
    id: "BD2015",
    aliases: ["chattogram"],
    name: "Chittagong",
    nameBn: "চট্টগ্রাম",
    division: "Chittagong",
    coordinates: { latitude: 22.3569, longitude: 91.7832 },
    ifbOffsetMinutes: -5,
  },
  coxsbazar: {
    id: "BD2022",
    aliases: ["cox's bazar", "coxs bazar"],
    name: "Cox's Bazar",
    nameBn: "কক্সবাজার",
    division: "Chittagong",
    coordinates: { latitude: 21.4272, longitude: 92.0058 },
    ifbOffsetMinutes: -6,
  },
  comilla: {
    id: "BD2019",
    aliases: ["cumilla"],
    name: "Comilla",
    nameBn: "কুমিল্লা",
    division: "Chittagong",
    coordinates: { latitude: 23.4607, longitude: 91.1809 },
    ifbOffsetMinutes: -4,
  },
  brahmanbaria: {
    id: "BD2012",
    name: "Brahmanbaria",
    nameBn: "ব্রাহ্মণবাড়িয়া",
    division: "Chittagong",
    coordinates: { latitude: 23.9571, longitude: 91.1119 },
    ifbOffsetMinutes: -3,
  },
  chandpur: {
    id: "BD2013",
    name: "Chandpur",
    nameBn: "চাঁদপুর",
    division: "Chittagong",
    coordinates: { latitude: 23.2333, longitude: 90.6667 },
    ifbOffsetMinutes: -1,
  },
  noakhali: {
    id: "BD2075",
    name: "Noakhali",
    nameBn: "নোয়াখালী",
    division: "Chittagong",
    coordinates: { latitude: 22.8696, longitude: 91.0998 },
    ifbOffsetMinutes: -3,
  },
  feni: {
    id: "BD2030",
    name: "Feni",
    nameBn: "ফেনী",
    division: "Chittagong",
    coordinates: { latitude: 23.0186, longitude: 91.3966 },
    ifbOffsetMinutes: -4,
  },
  lakshmipur: {
    id: "BD2051",
    name: "Lakshmipur",
    nameBn: "লক্ষ্মীপুর",
    division: "Chittagong",
    coordinates: { latitude: 22.9425, longitude: 90.8412 },
    ifbOffsetMinutes: -2,
  },
  rangamati: {
    id: "BD2084",
    name: "Rangamati",
    nameBn: "রাঙ্গামাটি",
    division: "Chittagong",
    coordinates: { latitude: 22.6533, longitude: 92.1753 },
    ifbOffsetMinutes: -7,
  },
  khagrachhari: {
    id: "BD2046",
    name: "Khagrachhari",
    nameBn: "খাগড়াছড়ি",
    division: "Chittagong",
    coordinates: { latitude: 23.1193, longitude: 91.9847 },
    ifbOffsetMinutes: -6,
  },
  bandarban: {
    id: "BD2003",
    name: "Bandarban",
    nameBn: "বান্দরবান",
    division: "Chittagong",
    coordinates: { latitude: 22.1953, longitude: 92.2184 },
    ifbOffsetMinutes: -7,
  },

  // Rajshahi Division (8)
  rajshahi: {
    id: "BD5081",
    name: "Rajshahi",
    nameBn: "রাজশাহী",
    division: "Rajshahi",
    coordinates: { latitude: 24.3636, longitude: 88.6241 },
    ifbOffsetMinutes: 7,
  },
  bogra: {
    id: "BD5010",
    aliases: ["bogura"],
    name: "Bogra",
    nameBn: "বগুড়া",
    division: "Rajshahi",
    coordinates: { latitude: 24.8465, longitude: 89.3777 },
    ifbOffsetMinutes: 4,
  },
  pabna: {
    id: "BD5076",
    name: "Pabna",
    nameBn: "পাবনা",
    division: "Rajshahi",
    coordinates: { latitude: 24.0064, longitude: 89.2372 },
    ifbOffsetMinutes: 5,
  },
  sirajganj: {
    id: "BD5088",
    name: "Sirajganj",
    nameBn: "সিরাজগঞ্জ",
    division: "Rajshahi",
    coordinates: { latitude: 24.4534, longitude: 89.7008 },
    ifbOffsetMinutes: 3,
  },
  naogaon: {
    id: "BD5064",
    name: "Naogaon",
    nameBn: "নওগাঁ",
    division: "Rajshahi",
    coordinates: { latitude: 24.7936, longitude: 88.9318 },
    ifbOffsetMinutes: 7,
  },
  natore: {
    id: "BD5069",
    name: "Natore",
    nameBn: "নাটোর",
    division: "Rajshahi",
    coordinates: { latitude: 24.4206, longitude: 88.9324 },
    ifbOffsetMinutes: 6,
  },
  joypurhat: {
    id: "BD5038",
    name: "Joypurhat",
    nameBn: "জয়পুরহাট",
    division: "Rajshahi",
    coordinates: { latitude: 25.1015, longitude: 89.0277 },
    ifbOffsetMinutes: 6,
  },
  chapainawabganj: {
    id: "BD5070",
    aliases: ["chapainababganj", "nawabganj", "chapai nawabganj"],
    name: "Chapai Nawabganj",
    nameBn: "চাঁপাইনবাবগঞ্জ",
    division: "Rajshahi",
    coordinates: { latitude: 24.5965, longitude: 88.2775 },
    ifbOffsetMinutes: 8,
  },

  // Khulna Division (10)
  khulna: {
    id: "BD4047",
    name: "Khulna",
    nameBn: "খুলনা",
    division: "Khulna",
    coordinates: { latitude: 22.8456, longitude: 89.5403 },
    ifbOffsetMinutes: 4,
  },
  bagerhat: {
    id: "BD4001",
    name: "Bagerhat",
    nameBn: "বাগেরহাট",
    division: "Khulna",
    coordinates: { latitude: 22.6516, longitude: 89.7859 },
    ifbOffsetMinutes: 3,
  },
  satkhira: {
    id: "BD4087",
    name: "Satkhira",
    nameBn: "সাতক্ষীরা",
    division: "Khulna",
    coordinates: { latitude: 22.7185, longitude: 89.0705 },
    ifbOffsetMinutes: 6,
  },
  jessore: {
    id: "BD4041",
    aliases: ["jashore"],
    name: "Jessore",
    nameBn: "যশোর",
    division: "Khulna",
    coordinates: { latitude: 23.1664, longitude: 89.2081 },
    ifbOffsetMinutes: 5,
  },
  kushtia: {
    id: "BD4050",
    name: "Kushtia",
    nameBn: "কুষ্টিয়া",
    division: "Khulna",
    coordinates: { latitude: 23.9013, longitude: 89.1205 },
    ifbOffsetMinutes: 5,
  },
  jhenaidah: {
    id: "BD4044",
    name: "Jhenaidah",
    nameBn: "ঝিনাইদহ",
    division: "Khulna",
    coordinates: { latitude: 23.545, longitude: 89.1726 },
    ifbOffsetMinutes: 5,
  },
  chuadanga: {
    id: "BD4018",
    name: "Chuadanga",
    nameBn: "চুয়াডাঙ্গা",
    division: "Khulna",
    coordinates: { latitude: 23.6402, longitude: 88.8418 },
    ifbOffsetMinutes: 6,
  },
  meherpur: {
    id: "BD4057",
    name: "Meherpur",
    nameBn: "মেহেরপুর",
    division: "Khulna",
    coordinates: { latitude: 23.7622, longitude: 88.6318 },
    ifbOffsetMinutes: 7,
  },
  magura: {
    id: "BD4055",
    name: "Magura",
    nameBn: "মাগুরা",
    division: "Khulna",
    coordinates: { latitude: 23.4873, longitude: 89.4199 },
    ifbOffsetMinutes: 4,
  },
  narail: {
    id: "BD4065",
    name: "Narail",
    nameBn: "নড়াইল",
    division: "Khulna",
    coordinates: { latitude: 23.1725, longitude: 89.5127 },
    ifbOffsetMinutes: 4,
  },

  // Barisal / Barishal Division (6)
  barisal: {
    id: "BD1006",
    aliases: ["barishal"],
    name: "Barisal",
    nameBn: "বরিশাল",
    division: "Barisal",
    coordinates: { latitude: 22.701, longitude: 90.3535 },
    ifbOffsetMinutes: 1,
  },
  patuakhali: {
    id: "BD1078",
    name: "Patuakhali",
    nameBn: "পটুয়াখালী",
    division: "Barisal",
    coordinates: { latitude: 22.3596, longitude: 90.3299 },
    ifbOffsetMinutes: 1,
  },
  bhola: {
    id: "BD1009",
    name: "Bhola",
    nameBn: "ভোলা",
    division: "Barisal",
    coordinates: { latitude: 22.6859, longitude: 90.6481 },
    ifbOffsetMinutes: -1,
  },
  pirojpur: {
    id: "BD1079",
    name: "Pirojpur",
    nameBn: "পিরোজপুর",
    division: "Barisal",
    coordinates: { latitude: 22.5841, longitude: 89.972 },
    ifbOffsetMinutes: 2,
  },
  barguna: {
    id: "BD1004",
    name: "Barguna",
    nameBn: "বরগুনা",
    division: "Barisal",
    coordinates: { latitude: 22.0953, longitude: 90.1121 },
    ifbOffsetMinutes: 2,
  },
  jhalokati: {
    id: "BD1042",
    name: "Jhalokati",
    nameBn: "ঝালকাঠি",
    division: "Barisal",
    coordinates: { latitude: 22.6406, longitude: 90.1987 },
    ifbOffsetMinutes: 1,
  },

  // Sylhet Division (4)
  sylhet: {
    id: "BD6091",
    name: "Sylhet",
    nameBn: "সিলেট",
    division: "Sylhet",
    coordinates: { latitude: 24.8949, longitude: 91.8687 },
    ifbOffsetMinutes: -6,
  },
  moulvibazar: {
    id: "BD6058",
    aliases: ["maulvibazar", "moulvi bazar"],
    name: "Moulvibazar",
    nameBn: "মৌলভীবাজার",
    division: "Sylhet",
    coordinates: { latitude: 24.4829, longitude: 91.7774 },
    ifbOffsetMinutes: -5,
  },
  habiganj: {
    id: "BD6036",
    name: "Habiganj",
    nameBn: "হবিগঞ্জ",
    division: "Sylhet",
    coordinates: { latitude: 24.3749, longitude: 91.4155 },
    ifbOffsetMinutes: -4,
  },
  sunamganj: {
    id: "BD6090",
    name: "Sunamganj",
    nameBn: "সুনামগঞ্জ",
    division: "Sylhet",
    coordinates: { latitude: 25.0658, longitude: 91.395 },
    ifbOffsetMinutes: -5,
  },

  // Rangpur Division (8)
  rangpur: {
    id: "BD5585",
    name: "Rangpur",
    nameBn: "রংপুর",
    division: "Rangpur",
    coordinates: { latitude: 25.7439, longitude: 89.2752 },
    ifbOffsetMinutes: 3,
  },
  dinajpur: {
    id: "BD5527",
    name: "Dinajpur",
    nameBn: "দিনাজপুর",
    division: "Rangpur",
    coordinates: { latitude: 25.6217, longitude: 88.6355 },
    ifbOffsetMinutes: 7,
  },
  gaibandha: {
    id: "BD5532",
    name: "Gaibandha",
    nameBn: "গাইবান্ধা",
    division: "Rangpur",
    coordinates: { latitude: 25.3288, longitude: 89.5408 },
    ifbOffsetMinutes: 2,
  },
  kurigram: {
    id: "BD5549",
    name: "Kurigram",
    nameBn: "কুড়িগ্রাম",
    division: "Rangpur",
    coordinates: { latitude: 25.8054, longitude: 89.6362 },
    ifbOffsetMinutes: 2,
  },
  lalmonirhat: {
    id: "BD5552",
    name: "Lalmonirhat",
    nameBn: "লালমনিরহাট",
    division: "Rangpur",
    coordinates: { latitude: 25.9923, longitude: 89.2847 },
    ifbOffsetMinutes: 3,
  },
  nilphamari: {
    id: "BD5573",
    name: "Nilphamari",
    nameBn: "নীলফামারী",
    division: "Rangpur",
    coordinates: { latitude: 25.9318, longitude: 88.856 },
    ifbOffsetMinutes: 5,
  },
  panchagarh: {
    id: "BD5577",
    name: "Panchagarh",
    nameBn: "পঞ্চগড়",
    division: "Rangpur",
    coordinates: { latitude: 26.3411, longitude: 88.5542 },
    ifbOffsetMinutes: 8,
  },
  thakurgaon: {
    id: "BD5594",
    name: "Thakurgaon",
    nameBn: "ঠাকুরগাঁও",
    division: "Rangpur",
    coordinates: { latitude: 26.0337, longitude: 88.4617 },
    ifbOffsetMinutes: 8,
  },

  // Mymensingh Division (4)
  mymensingh: {
    id: "BD4561",
    name: "Mymensingh",
    nameBn: "ময়মনসিংহ",
    division: "Mymensingh",
    coordinates: { latitude: 24.7471, longitude: 90.4203 },
    ifbOffsetMinutes: 0,
  },
  jamalpur: {
    id: "BD4539",
    name: "Jamalpur",
    nameBn: "জামালপুর",
    division: "Mymensingh",
    coordinates: { latitude: 24.9375, longitude: 89.9378 },
    ifbOffsetMinutes: 2,
  },
  netrokona: {
    id: "BD4572",
    aliases: ["netrakona"],
    name: "Netrokona",
    nameBn: "নেত্রকোণা",
    division: "Mymensingh",
    coordinates: { latitude: 24.8709, longitude: 90.7279 },
    ifbOffsetMinutes: -2,
  },
  sherpur: {
    id: "BD4589",
    name: "Sherpur",
    nameBn: "শেরপুর",
    division: "Mymensingh",
    coordinates: { latitude: 25.0205, longitude: 90.0153 },
    ifbOffsetMinutes: 2,
  },
};

export const DISTRICT_KEY_ALIASES: Record<string, string> = {
  chattogram: "chittagong",
  barishal: "barisal",
  cumilla: "comilla",
  jashore: "jessore",
  bogura: "bogra",
  netrakona: "netrokona",
  chapainababganj: "chapainawabganj",
  nawabganj: "chapainawabganj",
  coxsbazar: "coxsbazar",
  coxbazar: "coxsbazar",
  maulvibazar: "moulvibazar",
  bbaria: "brahmanbaria",
  brahmanbaria: "brahmanbaria",
};

export function normalizeDistrictKey(district: string): string {
  if (!district || typeof district !== "string") return "";
  let clean = district
    .toLowerCase()
    .replace(/[\u200B-\u200D\uFEFF]/g, "") // Strip zero-width spaces/joiners
    .replace(/\b(district|zilla|zila)\b/g, "")
    .replace(/[^a-z0-9]/g, "");
  return DISTRICT_KEY_ALIASES[clean] || clean;
}

export function normalizeBengaliText(text: string): string {
  if (!text || typeof text !== "string") return "";
  return text
    .normalize("NFC")
    .replace(/[\u200B-\u200D\uFEFF]/g, "") // Strip zero-width joiners (ZWJ/ZWNJ)
    .replace(/জেলা|জিলা/g, "") // Strip district suffix in Bengali
    .replace(/\u09C0/g, "\u09BF") // normalize ী to ি
    .replace(/\u09A3/g, "\u09A8") // normalize ণ to ন
    .replace(/ওয়/g, "ব")
    .replace(/য়া/g, "য়া")
    .replace(/[\s\-_]/g, "");
}

export function findDistrict(query: string): DistrictInfo | undefined {
  if (!query || typeof query !== "string") return undefined;
  const trimmed = query.trim();
  if (!trimmed) return undefined;

  const upperQuery = trimmed.toUpperCase();
  if (/^BD\d{4}$/.test(upperQuery)) {
    for (const info of Object.values(BANGLADESH_DISTRICTS)) {
      if (info.id === upperQuery) return info;
    }
  }

  const normalized = normalizeDistrictKey(trimmed);
  if (normalized && BANGLADESH_DISTRICTS[normalized]) {
    return BANGLADESH_DISTRICTS[normalized];
  }

  const normBn = normalizeBengaliText(trimmed);

  for (const info of Object.values(BANGLADESH_DISTRICTS)) {
    if (
      (info.id && info.id.toLowerCase() === normalized) ||
      normalizeDistrictKey(info.name) === normalized ||
      info.aliases?.some((a) => normalizeDistrictKey(a) === normalized) ||
      normalizeBengaliText(info.nameBn) === normBn ||
      normalizeDistrictKey(info.division) === normalized
    ) {
      return info;
    }
  }
  return undefined;
}
