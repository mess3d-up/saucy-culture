import type { HomeContent, StoreSettings } from '../types/store.js';

export class StoreInputError extends Error {}
function requireValue(condition: unknown, message: string): asserts condition {
  if (!condition) throw new StoreInputError(message);
}
function field(value: unknown, limit: number, label: string): string {
  requireValue(typeof value === 'string' && value.trim().length > 0 && value.trim().length <= limit && !/[\x00-\x1f]/.test(value),
    label + ' must have 1–' + limit + ' characters.');
  return value.trim();
}
export function photoPath(input: unknown): string {
  const value = field(input, 2000, 'Photo');
  requireValue(!/[\\\s<>"']/.test(value), 'Choose a valid image path.');
  if (/^\/(?:src\/assets\/images|assets|media)\/[a-zA-Z0-9_./-]+\.(?:jpe?g|png|webp|avif)$/i.test(value) && !value.includes('..')) return value;
  const url = URL.canParse(value) ? new URL(value) : null;
  requireValue(url && url.protocol === 'https:' && !url.username && !url.password && !url.port && !/\.svgz?$/i.test(url.pathname),
    'Use a store image or a secure HTTPS photo URL.');
  return value;
}
export function homeContent(data: HomeContent): HomeContent {
  requireValue(data && Array.isArray(data.banners) && data.banners.length === 3 && Array.isArray(data.looks) && data.looks.length === 8,
    'Review the three campaigns and eight looks.');
  const banners = data.banners.map((b,i) => ({
    photo: photoPath(b?.photo), title: field(b?.title, 60, 'Headline'), caption: field(b?.caption, 100, 'Subtitle'),
    alt: field(b?.alt, 160, 'Photo description'), enabled: i === 0 || b?.enabled === true,
  }));
  const looks = data.looks.map(l => {
    requireValue(l && typeof l.id === 'string' && /^[a-z0-9-]{1,70}$/.test(l.id) && Array.isArray(l.slugs) && l.slugs.length <= 4 &&
      l.slugs.every((s: unknown) => typeof s === 'string' && /^[a-z0-9-]{1,96}$/.test(s)), 'Select up to four styles per look.');
    return { id: l.id, src: photoPath(l.src), caption: field(l.caption, 150, 'Look caption'),
      location: field(l.location, 60, 'Location'), slugs: [...new Set(l.slugs)] };
  });
  requireValue(new Set(looks.map(l => l.id)).size === looks.length, 'Every look must be unique.');
  return { banners, looks };
}
export function validateSettings(s: StoreSettings) {
  requireValue(s && [s.shippingFeeINR, s.freeShippingThresholdINR, s.vipDiscountPercent].every(n => Number.isSafeInteger(n) && n >= 0 && n <= 500000)
    && s.vipDiscountPercent <= 50 && typeof s.maintenanceMode === 'boolean', 'Check shipping, discount and maintenance settings.');
  requireValue(typeof s.supportEmail === 'string' && /^[^\s@?&#]+@[^\s@?&#]+\.[^\s@?&#]+$/.test(s.supportEmail.trim()) && s.supportEmail.length <= 254,
    'Enter a valid support email.');
  requireValue(typeof s.supportWhatsapp === 'string' && /^\+?[\d ()-]{8,25}$/.test(s.supportWhatsapp.trim()) && /^[0-9]{8,15}$/.test(s.supportWhatsapp.replace(/\D/g,'')), 'Check the WhatsApp number and country code.');
  requireValue(typeof s.vipPromoCode === 'string' && /^[A-Za-z0-9_-]{0,40}$/.test(s.vipPromoCode.trim()), 'Check the promotion code.');
  field(s.heroTitle, 60, 'Headline'); field(s.heroSubtitle, 100, 'Subtitle');
  requireValue(typeof s.announcementText === 'string' && s.announcementText.length <= 180, 'Use a shorter announcement.');
}

// The editor renders photos to a single baseline JPEG, stripping source-file metadata.
// Only accept a bounded, single-frame JPEG with a scan and no trailing payload.
export function decodeStorePhoto(value: unknown): Buffer {
  const error = 'Use a smaller JPEG, PNG or WebP photo.';
  requireValue(typeof value === 'string' && value.length <= 1398104 && /^[A-Za-z0-9+/]+={0,2}$/.test(value), error);
  const bytes = Buffer.from(value, 'base64');
  requireValue(bytes.length >= 128 && bytes.length <= 1048576 && bytes.toString('base64') === value && bytes.readUInt16BE(0) === 0xffd8, error);
  let frame = false, quant = false, huffman = false;
  let offset = 2;
  while (offset + 4 <= bytes.length && bytes[offset] === 255) {
    const marker = bytes[offset + 1];
    const length = bytes.readUInt16BE(offset + 2);
    const end = offset + 2 + length;
    requireValue(length >= 2 && end < bytes.length && [0xe0,0xdb,0xc0,0xc4,0xdd,0xda].includes(marker), error);
    if (marker === 0xdb) quant = true;
    if (marker === 0xc4) huffman = true;
    if (marker === 0xc0) {
      requireValue(!frame && length >= 11 && bytes[offset + 4] === 8, error);
      const height = bytes.readUInt16BE(offset + 5), width = bytes.readUInt16BE(offset + 7);
      requireValue(height > 0 && width > 0 && height <= 2048 && width <= 2048, error);
      frame = true;
    }
    if (marker === 0xda) {
      requireValue(frame && quant && huffman && end < bytes.length - 2, error);
      for (let i = end; i < bytes.length - 1; i++) {
        if (bytes[i] !== 255) continue;
        const next = bytes[++i];
        if (next === 0xd9 && i === bytes.length - 1) return bytes;
        requireValue(next === 0 || (next >= 0xd0 && next <= 0xd7), error);
      }
    }
    offset = end;
  }
  throw new StoreInputError(error);
}
