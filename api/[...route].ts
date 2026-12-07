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
  if (req.url && !req.url.startsWith('/api')) {
    req.url = `/api${req.url.startsWith('/') ? '' : '/'}${req.url}`;
  }
  const app = getApp();
  app(req as Parameters<Express>[0], res as Parameters<Express>[1]);
}
