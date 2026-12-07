import type { IncomingMessage, ServerResponse } from 'http';
import type { Express } from 'express';
import { createExpressApiApp } from '../serverApp.ts';

let cachedApp: Express | null = null;

function getApp(): Express {
  if (!cachedApp) {
    cachedApp = createExpressApiApp();
  }
  return cachedApp;
}

export default function handler(
  req: IncomingMessage,
  res: ServerResponse
): void {
  const rawUrl = req.url || '/api';

  // Handle Vercel rewrite `/api/(.*) -> /api/index?__api_path=$1`
  try {
    const parsed = new URL(rawUrl, 'https://rafiqi-six.vercel.app');
    if (parsed.pathname === '/api/index' || parsed.pathname === '/api/index/') {
      const apiPath = parsed.searchParams.get('__api_path') || '';
      parsed.searchParams.delete('__api_path');
      const remainingQs = parsed.searchParams.toString();
      const cleanPath = apiPath.replace(/^\/+/, '');
      req.url = `/api${cleanPath ? `/${cleanPath}` : ''}${remainingQs ? `?${remainingQs}` : ''}`;
    } else if (!parsed.pathname.startsWith('/api')) {
      req.url = `/api${parsed.pathname.startsWith('/') ? '' : '/'}${parsed.pathname}${parsed.search}`;
    }
  } catch {
    if (!rawUrl.startsWith('/api')) {
      req.url = `/api${rawUrl.startsWith('/') ? '' : '/'}${rawUrl}`;
    }
  }

  const app = getApp();
  app(req as Parameters<Express>[0], res as Parameters<Express>[1]);
}
