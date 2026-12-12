// Module: Mobile Utility
// Purpose: Standardized Bangladeshi and international mobile number normalization
// Key Features: Strips non-digits, normalizes to E.164 +8801XXXXXXXXX, validation

export function normalizeMobile(mobile: string): string {
  if (!mobile || typeof mobile !== 'string') {
    throw new Error('Mobile number is required');
  }
  let digits = mobile.replace(/\D/g, '');
  if (digits.startsWith('00')) {
    digits = digits.substring(2);
  }
  if (digits.startsWith('8801') && digits.length === 13) {
    return `+${digits}`;
  }
  if (digits.startsWith('01') && digits.length === 11) {
    return `+88${digits}`;
  }
  if (digits.startsWith('1') && digits.length === 10) {
    return `+880${digits}`;
  }
  if (digits.startsWith('88001') && digits.length === 14) {
    return `+8801${digits.substring(5)}`;
  }
  if (digits.length >= 10 && digits.length <= 15) {
    return `+${digits}`;
  }
  throw new Error(`Invalid mobile number format: ${mobile}`);
}
