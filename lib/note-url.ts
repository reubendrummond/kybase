import { configuredPublicOrigin } from './oauth-issuer';

export const NOTE_QUERY_PARAM = 'note';

export function noteUrl(id: string): string | undefined {
  const origin = configuredPublicOrigin();
  if (origin) return `${origin}/?${NOTE_QUERY_PARAM}=${encodeURIComponent(id)}`;
}
