import dns from 'node:dns/promises';
import net from 'node:net';

export function isPrivateOrDisallowedIp(ip: string): boolean {
  const normalized = ip.trim().toLowerCase();
  if (!normalized) return true;
  if (normalized.startsWith('::ffff:')) {
    return isPrivateOrDisallowedIp(normalized.slice(7));
  }
  const version = net.isIP(normalized);
  if (version === 4) {
    const parts = normalized.split('.').map(Number);
    if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
      return true;
    }
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT
    if (a === 169 && b === 254) return true; // Link-local / Cloud metadata
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a >= 224) return true; // Multicast / reserved
    return false;
  }
  if (version === 6) {
    if (normalized === '::' || normalized === '::1') return true;
    if (normalized.startsWith('fc') || normalized.startsWith('fd')) return true; // ULA
    if (
      normalized.startsWith('fe8') ||
      normalized.startsWith('fe9') ||
      normalized.startsWith('fea') ||
      normalized.startsWith('feb')
    ) {
      return true; // Link-local
    }
    if (normalized.startsWith('ff')) return true; // Multicast
    return false;
  }
  return true;
}

export async function assertSafePublicHttpsUrl(
  rawUrl: string,
  allowedHostSuffixes?: string[]
): Promise<URL> {
  const trimmed = rawUrl.trim();
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error('رابط API الخارجي غير صالح.');
  }
  if (parsed.protocol !== 'https:' || parsed.username || parsed.password) {
    throw new Error('يجب أن يكون الرابط بصيغة https:// آمنة بدون بيانات دخول مضمنة.');
  }
  const host = parsed.hostname.toLowerCase();
  if (
    !host ||
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    net.isIP(host) !== 0
  ) {
    throw new Error('غير مسموح باستخدام عناوين محلية أو عناوين IP مباشرة.');
  }
  if (
    allowedHostSuffixes &&
    allowedHostSuffixes.length > 0 &&
    !allowedHostSuffixes.some((suffix) => host === suffix.slice(1) || host.endsWith(suffix))
  ) {
    throw new Error('نطاق الخادم غير مسموح به.');
  }
  const resolved = await dns.lookup(host, { all: true });
  if (!resolved || resolved.length === 0) {
    throw new Error('تعذر حل اسم النطاق الخارجي.');
  }
  for (const entry of resolved) {
    if (isPrivateOrDisallowedIp(entry.address)) {
      throw new Error('عنوان الخادم المستهدف يشير إلى شبكة داخلية محظورة.');
    }
  }
  return parsed;
}
