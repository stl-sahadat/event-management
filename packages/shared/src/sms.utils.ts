// Module: SMS Utilities
// Purpose: Accurate GSM-7 vs Unicode (Bangla) detection, segment calculation, and campaign cost estimation
// Key Features: Standard 160/153 GSM-7 and 70/67 Unicode (UCS-2) multi-part segmentation by UTF-16 code units

/**
 * GSM 03.38 Basic Character Set (128 characters / 7-bit septets)
 */
const GSM_7_BASIC = new Set<string>([
  "@",
  "£",
  "$",
  "¥",
  "è",
  "é",
  "ù",
  "ì",
  "ò",
  "Ç",
  "\n",
  "Ø",
  "ø",
  "\r",
  "Å",
  "å",
  "Δ",
  "_",
  "Φ",
  "Γ",
  "Λ",
  "Ω",
  "Π",
  "Ψ",
  "Σ",
  "Θ",
  "Ξ",
  "\x1b",
  "Æ",
  "æ",
  "ß",
  "É",
  " ",
  "!",
  '"',
  "#",
  "¤",
  "%",
  "&",
  "'",
  "(",
  ")",
  "*",
  "+",
  ",",
  "-",
  ".",
  "/",
  "0",
  "1",
  "2",
  "3",
  "4",
  "5",
  "6",
  "7",
  "8",
  "9",
  ":",
  ";",
  "<",
  "=",
  ">",
  "?",
  "¡",
  "A",
  "B",
  "C",
  "D",
  "E",
  "F",
  "G",
  "H",
  "I",
  "J",
  "K",
  "L",
  "M",
  "N",
  "O",
  "P",
  "Q",
  "R",
  "S",
  "T",
  "U",
  "V",
  "W",
  "X",
  "Y",
  "Z",
  "Ä",
  "Ö",
  "Ñ",
  "Ü",
  "§",
  "¿",
  "a",
  "b",
  "c",
  "d",
  "e",
  "f",
  "g",
  "h",
  "i",
  "j",
  "k",
  "l",
  "m",
  "n",
  "o",
  "p",
  "q",
  "r",
  "s",
  "t",
  "u",
  "v",
  "w",
  "x",
  "y",
  "z",
  "ä",
  "ö",
  "ñ",
  "ü",
  "à",
]);

/**
 * GSM 03.38 Extended Character Set (requires 2 septets / code points due to 0x1B escape prefix)
 */
const GSM_7_EXTENDED = new Set<string>([
  "\f",
  "^",
  "{",
  "}",
  "\\",
  "[",
  "~",
  "]",
  "|",
  "€",
]);

/**
 * Default cost per SMS segment in BDT for Bangladesh gateways (e.g. SSL Wireless)
 */
export const DEFAULT_SMS_COST_PER_SEGMENT_BDT = 0.35;

/**
 * Detects if a text contains any characters outside the standard GSM-7 basic and extended sets.
 * If true, the message must be encoded and billed as Unicode (UCS-2).
 */
export function isUnicodeText(text: string): boolean {
  for (const char of text) {
    if (!GSM_7_BASIC.has(char) && !GSM_7_EXTENDED.has(char)) {
      return true;
    }
  }
  return false;
}

/**
 * Counts the number of UTF-16 code units in a string.
 * This matches how SMS gateways (UCS-2 / UTF-16-BE) count characters.
 */
export function countUtf16CodeUnits(text: string): number {
  return text ? text.length : 0;
}

export interface SmsSegmentDetails {
  /** Total number of billable SMS segments */
  segments: number;
  /** Character / code unit count */
  characterCount: number;
  /** Whether the message requires Unicode (UCS-2) encoding */
  isUnicode: boolean;
  /** SMS character encoding used */
  encoding: "GSM-7" | "UCS-2";
  /** Max characters allowed per segment (single or multi-part) */
  maxCharsPerSegment: number;
  /** Remaining characters in the current segment */
  charsRemainingInSegment: number;
}

/**
 * Calculates the number of billable SMS segments for a given text.
 * - For Unicode (Bangla / UCS-2):
 *   Single SMS holds up to 70 UTF-16 code units.
 *   Multi-part messages hold 67 UTF-16 code units per segment (due to 6-byte UDH).
 * - For GSM-7:
 *   Single SMS holds up to 160 characters.
 *   Multi-part messages hold 153 characters per segment.
 *   Extension characters (^, {, }, \, [, ~, ], |, €, \f) count as 2 units each.
 */
export function calculateSegments(text: string): number {
  if (!text || text.length === 0) {
    return 0;
  }

  const isUnicode = isUnicodeText(text);

  if (isUnicode) {
    const codeUnits = text.length;
    if (codeUnits <= 70) {
      return 1;
    }
    return Math.ceil(codeUnits / 67);
  }

  // GSM-7 calculation with extension character weighting
  let gsmUnits = 0;
  for (const char of text) {
    if (GSM_7_EXTENDED.has(char)) {
      gsmUnits += 2;
    } else {
      gsmUnits += 1;
    }
  }

  if (gsmUnits <= 160) {
    return 1;
  }
  return Math.ceil(gsmUnits / 153);
}

/**
 * Returns detailed segmentation metadata for preview and billing.
 */
export function getSmsSegmentDetails(text: string): SmsSegmentDetails {
  if (!text || text.length === 0) {
    return {
      segments: 0,
      characterCount: 0,
      isUnicode: false,
      encoding: "GSM-7",
      maxCharsPerSegment: 160,
      charsRemainingInSegment: 160,
    };
  }

  const isUnicode = isUnicodeText(text);
  const segments = calculateSegments(text);

  if (isUnicode) {
    const codeUnits = text.length;
    const maxCharsPerSegment = segments <= 1 ? 70 : 67;
    const totalCapacity = segments <= 1 ? 70 : segments * 67;
    const charsRemainingInSegment = Math.max(0, totalCapacity - codeUnits);

    return {
      segments,
      characterCount: codeUnits,
      isUnicode: true,
      encoding: "UCS-2",
      maxCharsPerSegment,
      charsRemainingInSegment,
    };
  }

  let gsmUnits = 0;
  for (const char of text) {
    if (GSM_7_EXTENDED.has(char)) {
      gsmUnits += 2;
    } else {
      gsmUnits += 1;
    }
  }

  const maxCharsPerSegment = segments <= 1 ? 160 : 153;
  const totalCapacity = segments <= 1 ? 160 : segments * 153;
  const charsRemainingInSegment = Math.max(0, totalCapacity - gsmUnits);

  return {
    segments,
    characterCount: gsmUnits,
    isUnicode: false,
    encoding: "GSM-7",
    maxCharsPerSegment,
    charsRemainingInSegment,
  };
}

export interface CampaignCostEstimate {
  /** Total number of recipients targeted */
  recipientCount: number;
  /** Segments per message */
  segmentsPerMessage: number;
  /** Total segments across all recipients */
  totalSegments: number;
  /** Whether the message requires Unicode */
  isUnicode: boolean;
  /** Encoding name */
  encoding: "GSM-7" | "UCS-2";
  /** Character / code unit count */
  characterCount: number;
  /** Rate per segment in BDT */
  costPerSegment: number;
  /** Total estimated cost in BDT */
  totalEstimatedCost: number;
  /** Billing currency */
  currency: "BDT";
}

/**
 * Calculates the estimated cost for an SMS campaign with a uniform message.
 */
export function estimateCampaignCost(
  text: string,
  recipientCount: number,
  costPerSegment: number = DEFAULT_SMS_COST_PER_SEGMENT_BDT,
): CampaignCostEstimate {
  const safeCost =
    typeof costPerSegment === "number" &&
    !isNaN(costPerSegment) &&
    costPerSegment >= 0
      ? costPerSegment
      : DEFAULT_SMS_COST_PER_SEGMENT_BDT;
  const details = getSmsSegmentDetails(text);
  const segmentsPerMessage = details.segments;
  const totalSegments = Math.max(0, recipientCount) * segmentsPerMessage;
  const totalEstimatedCost = Math.round(totalSegments * safeCost * 100) / 100;

  return {
    recipientCount: Math.max(0, recipientCount),
    segmentsPerMessage,
    totalSegments,
    isUnicode: details.isUnicode,
    encoding: details.encoding,
    characterCount: details.characterCount,
    costPerSegment: safeCost,
    totalEstimatedCost,
    currency: "BDT",
  };
}

/**
 * Calculates the estimated cost for a campaign with personalized / variable messages.
 */
export function estimateCampaignCostForMessages(
  messages: Array<{ text: string; to?: string }>,
  costPerSegment: number = DEFAULT_SMS_COST_PER_SEGMENT_BDT,
): CampaignCostEstimate & {
  messageBreakdown: Array<{
    to?: string;
    segments: number;
    characterCount: number;
    isUnicode: boolean;
    cost: number;
  }>;
} {
  const safeCost =
    typeof costPerSegment === "number" &&
    !isNaN(costPerSegment) &&
    costPerSegment >= 0
      ? costPerSegment
      : DEFAULT_SMS_COST_PER_SEGMENT_BDT;
  let totalSegments = 0;
  let hasUnicode = false;
  let totalChars = 0;

  const messageBreakdown = messages.map((m) => {
    const details = getSmsSegmentDetails(m.text);
    totalSegments += details.segments;
    totalChars += details.characterCount;
    if (details.isUnicode) {
      hasUnicode = true;
    }
    const cost = Math.round(details.segments * safeCost * 100) / 100;
    return {
      to: m.to,
      segments: details.segments,
      characterCount: details.characterCount,
      isUnicode: details.isUnicode,
      cost,
    };
  });

  const totalEstimatedCost = Math.round(totalSegments * safeCost * 100) / 100;
  const avgSegmentsPerMessage =
    messages.length > 0
      ? Math.round((totalSegments / messages.length) * 100) / 100
      : 0;

  return {
    recipientCount: messages.length,
    segmentsPerMessage: avgSegmentsPerMessage,
    totalSegments,
    isUnicode: hasUnicode,
    encoding: hasUnicode ? "UCS-2" : "GSM-7",
    characterCount: totalChars,
    costPerSegment,
    totalEstimatedCost,
    currency: "BDT",
    messageBreakdown,
  };
}
