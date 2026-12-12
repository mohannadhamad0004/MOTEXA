export function normalizeWhatsAppNumber(value: string | null | undefined) {
  const number = value?.trim().replace(/[()\s.-]/g, '').replace(/^00/, '+');
  return number && /^\+[1-9]\d{7,14}$/.test(number) ? number.slice(1) : null;
}

export function consentedWhatsAppNumber(phone: string | null, consent: string | null | undefined) {
  const number = normalizeWhatsAppNumber(phone);
  return number && number === consent ? number : null;
}

export function whatsappClickToChat(number: string, message?: string) {
  if (!/^[1-9]\d{7,14}$/.test(number)) throw new TypeError('Invalid WhatsApp number');
  const url = new URL('https://wa.me/' + number);
  if (message) url.searchParams.set('text', message);
  return url.href;
}

export function hasPublicIdentifiers(value: string) {
  const text = value.normalize('NFKC').replace(/[\u200B-\u200F\u202A-\u202E\u2060-\u2069\uFEFF]/g, '')
    .replace(/[٠-٩۰-۹]/g, digit => String(digit.charCodeAt(0) & 15));
  return /@|(?:https?:|www\.|wa\.me\b)|\b[a-z0-9]{8}(?:-[a-z0-9]{4}){3}-[a-z0-9]{12}\b/i.test(text)
    || /\b(?=[a-hj-npr-z0-9]*\d)[a-hj-npr-z0-9]{17}\b/i.test(text)
    || /(?:^|[^\p{L}\p{N}])(?:\d[\s().+–-]*){7,15}(?=$|[^\p{L}\p{N}])/u.test(text)
    || /(?:licen[cs]e\s+plate|registration\s+(?:number|plate)|number\s+plate|plate\s+number|\bVIN|رقم\s+(?:اللوحة|الهيكل))\s*[:#-]?\s*[\p{L}\p{N} -]*\d/iu.test(text);
}

function words(text: string) {
  return text.normalize('NFKC').normalize('NFKD').toLowerCase().replace(/\p{M}+/gu, '')
    .match(/[\p{L}\p{N}]+/gu)?.join(' ') ?? '';
}

export function containsCustomerName(text: string, fullName: string) {
  const name = words(fullName);
  return name.length >= 5 && name.includes(' ') && (' ' + words(text) + ' ').includes(' ' + name + ' ');
}
