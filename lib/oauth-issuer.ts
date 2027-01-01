import type { NextRequest } from 'next/server';

let warnedInvalid = false;

export function configuredPublicOrigin(): string | undefined {
  const configured = process.env.KYBASE_PUBLIC_URL?.trim();
  if (!configured) return undefined;
  try {
    const url = new URL(configured);
    if (url.protocol === 'https:' || url.protocol === 'http:') return url.origin;
  } catch {
    // Invalid URLs are handled like unsupported protocols.
  }
  if (!warnedInvalid) {
    warnedInvalid = true;
    console.warn('[config] KYBASE_PUBLIC_URL is not an http(s) URL');
  }
}

// OAuth and share links can fall back to the reverse proxy's headers.
export function publicOrigin(req: NextRequest): string {
  const origin = configuredPublicOrigin();
  if (origin) return origin;
  const host  = req.headers.get('x-forwarded-host') ?? new URL(req.url).host;
  const proto = req.headers.get('x-forwarded-proto')?.split(',')[0] ?? 'https';
  return `${proto}://${host}`;
}

// The issuer this server names in its metadata and returns with every
// authorization code (RFC 9207). Clients compare the two exactly, so every
// place that states it takes it from here.
export function oauthIssuer(req: NextRequest): string {
  return publicOrigin(req);
}
