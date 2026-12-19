export async function sha256Hex(value: string): Promise<string> {
  const data = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function generateRandomApiKey(
  environment: 'sandbox' | 'live',
  keyType: 'public' | 'secret'
): { rawKey: string; prefix: string; maskedValue: string } {
  const envPart = environment === 'live' ? 'live' : 'test';
  const typePart = keyType === 'secret' ? 'sk' : 'pk';
  const prefix = `vsp_${envPart}_${typePart}_`;
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  const alphabet = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  const randomPart = Array.from(bytes, (b) => alphabet[b % alphabet.length]).join('');
  const rawKey = `${prefix}${randomPart}`;
  const maskedValue = `${prefix}${randomPart.slice(0, 4)}••••••••${randomPart.slice(-4)}`;
  return { rawKey, prefix, maskedValue };
}

export function generateWebhookSecret(): { rawSecret: string; hint: string } {
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  const rawSecret = `whsec_${hex}`;
  const hint = `whsec_••••${hex.slice(-6)}`;
  return { rawSecret, hint };
}
