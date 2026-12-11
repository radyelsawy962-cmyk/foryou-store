import serverless from 'serverless-http';
import { app } from '../../src/serverApp.ts';

const baseHandler = serverless(app, {
  binary: ['audio/*', 'image/*', 'video/*', 'application/octet-stream'],
});

function normalizeApiPath(rawPath: string | undefined): string {
  const path = rawPath || '/api/health';
  if (path.startsWith('/.netlify/functions/api')) {
    const stripped = path.slice('/.netlify/functions/api'.length);
    if (!stripped || stripped === '/') return '/api';
    return stripped.startsWith('/api/') || stripped === '/api'
      ? stripped
      : `/api${stripped.startsWith('/') ? '' : '/'}${stripped}`;
  }
  if (path === '/api' || path.startsWith('/api/')) {
    return path;
  }
  return `/api${path.startsWith('/') ? '' : '/'}${path}`;
}

export const handler = async (
  event: { path?: string; rawUrl?: string; [key: string]: unknown },
  context: Parameters<typeof baseHandler>[1]
) => {
  const normalizedPath = normalizeApiPath(event?.path);
  let normalizedRawUrl = event?.rawUrl;
  if (typeof normalizedRawUrl === 'string' && normalizedRawUrl.length > 0) {
    try {
      const parsed = new URL(normalizedRawUrl);
      parsed.pathname = normalizeApiPath(parsed.pathname);
      normalizedRawUrl = parsed.toString();
    } catch {
      // Keep original rawUrl if unparseable
    }
  }

  return baseHandler(
    {
      ...event,
      path: normalizedPath,
      ...(normalizedRawUrl ? { rawUrl: normalizedRawUrl } : {}),
    },
    context
  );
};

