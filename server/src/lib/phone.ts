/**
 * Normalizes phone numbers to compact E.164 format (defaults to +91 for 10-digit Indian numbers).
 */
export function normalizePhone(raw: string, defaultCountryCode = '+91'): string {
  const trimmed = raw.trim();
  const hasPlus = trimmed.startsWith('+');
  const digits = trimmed.replace(/\D/g, '');

  if (!digits) return '';

  if (hasPlus) {
    return `+${digits}`;
  }
  if (digits.length === 10) {
    const cc = defaultCountryCode.replace(/\D/g, '') || '91';
    return `+${cc}${digits}`;
  }
  if (digits.length === 11 && digits.startsWith('0')) {
    const cc = defaultCountryCode.replace(/\D/g, '') || '91';
    return `+${cc}${digits.slice(1)}`;
  }
  if (digits.length >= 11 && digits.length <= 15) {
    return `+${digits}`;
  }
  return `+${digits}`;
}

export function isValidPhone(raw: string): boolean {
  const normalized = normalizePhone(raw);
  return /^\+[1-9]\d{8,14}$/.test(normalized);
}

export function phoneLast4(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  return digits.slice(-4);
}

export function formatPhoneDisplay(phone: string): string {
  const norm = normalizePhone(phone);
  if (norm.startsWith('+91') && norm.length === 13) {
    return `+91 ${norm.slice(3, 8)} ${norm.slice(8)}`;
  }
  return norm;
}

export function digitsOnly(phone: string): string {
  return phone.replace(/\D/g, '');
}
