import express from 'express';
import type { Request, Response } from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocket, WebSocketServer } from 'ws';
import {
  createExpressApiApp,
  registerChallengeBroadcaster,
} from './serverApp.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;

async function startServer(): Promise<void> {
  const app = createExpressApiApp();
  const server = http.createServer(app);

  // Real-time WebSocket server for Friends Challenge rooms on port 3000
  const wss = new WebSocketServer({ server, path: '/ws/challenges' });
  const roomSockets = new Map<string, Set<WebSocket>>();

  wss.on('connection', (ws, req) => {
    let subscribedCode = '';
    try {
      const url = new URL(req.url || '/ws/challenges', 'http://localhost:3000');
      subscribedCode = (url.searchParams.get('code') || '').trim().toUpperCase();
    } catch {
      subscribedCode = '';
    }

    const addToRoom = (code: string) => {
      if (!code) return;
      subscribedCode = code;
      if (!roomSockets.has(code)) {
        roomSockets.set(code, new Set());
      }
      roomSockets.get(code)!.add(ws);
    };

    if (subscribedCode) {
      addToRoom(subscribedCode);
    }

    ws.on('message', (raw) => {
      try {
        const msg = JSON.parse(String(raw)) as { type?: string; code?: string };
        if (msg.type === 'subscribe' && msg.code) {
          addToRoom(msg.code.trim().toUpperCase());
        }
      } catch {
        // Ignore malformed messages
      }
    });

    ws.on('close', () => {
      if (subscribedCode && roomSockets.has(subscribedCode)) {
        roomSockets.get(subscribedCode)!.delete(ws);
        if (roomSockets.get(subscribedCode)!.size === 0) {
          roomSockets.delete(subscribedCode);
        }
      }
    });
  });

  registerChallengeBroadcaster((code, payload) => {
    const clients = roomSockets.get(code.toUpperCase());
    if (!clients) return;
    const message = JSON.stringify({ type: 'room:update', room: payload });
    for (const client of clients) {
      if (client.readyState === WebSocket.OPEN) {
        client.send(message);
      }
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Rafiqi server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
