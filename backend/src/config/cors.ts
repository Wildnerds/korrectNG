const DEFAULT_ALLOWED_ORIGINS = [
  'https://korrectng.ng',
  'https://www.korrectng.ng',
  'exp://localhost:8081',
];

function normalizeConfiguredOrigin(value: string): string {
  let url: URL;
  try {
    url = new URL(value.trim());
  } catch {
    throw new Error(`Invalid CLIENT_URL origin: ${value}`);
  }

  if (!['http:', 'https:', 'exp:'].includes(url.protocol) || url.username || url.password) {
    throw new Error(`Invalid CLIENT_URL origin: ${value}`);
  }

  return `${url.protocol}//${url.host}`;
}

export function getAllowedOrigins(clientUrl?: string): Set<string> {
  const configuredOrigins = clientUrl
    ? clientUrl.split(',').filter((origin) => origin.trim())
    : ['http://localhost:3000'];

  return new Set(
    [...DEFAULT_ALLOWED_ORIGINS, ...configuredOrigins].map(normalizeConfiguredOrigin)
  );
}

export function isAllowedOrigin(origin: string | undefined, allowedOrigins: ReadonlySet<string>): boolean {
  return !origin || allowedOrigins.has(origin);
}
