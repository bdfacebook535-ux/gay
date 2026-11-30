import type http from 'node:http';
import { WebSocketServer, WebSocket } from 'ws';
import { db } from './db.ts';

export type DbChangeAction = 'create' | 'update' | 'delete';
export type DbChangeScope = 'public' | 'admin' | 'user';

export interface DbChangeEvent {
  entity:
    | 'products'
    | 'categories'
    | 'brands'
    | 'inventory'
    | 'orders'
    | 'payments'
    | 'customers'
    | 'coupons'
    | 'content'
    | 'shipping'
    | 'reviews'
    | 'settings'
    | 'roles'
    | 'cart'
    | 'wishlist'
    | 'account';
  action: DbChangeAction;
  id?: string | number;
  scope: DbChangeScope;
  userId?: number | null;
  orderNumber?: string | null;
}

interface ClientMeta {
  ws: WebSocket;
  isAlive: boolean;
  userId: number | null;
  isAdmin: boolean;
  trackedOrder: string | null;
}

const clients = new Set<ClientMeta>();

function resolveSessionAuth(token: string): { userId: number; isAdmin: boolean } | null {
  if (!token || typeof token !== 'string') return null;
  const session = db
    .prepare("SELECT user_id FROM sessions WHERE token = ? AND datetime(expires_at) > datetime('now')")
    .get(token.trim()) as { user_id: number } | undefined;
  if (!session) return null;

  const userRow = db
    .prepare(`
      SELECT u.id, u.is_active, u.role_id, r.slug as role_slug
      FROM users u
      JOIN roles r ON u.role_id = r.id
      WHERE u.id = ?
    `)
    .get(session.user_id) as { id: number; is_active: number; role_id: number; role_slug: string } | undefined;

  if (!userRow || !userRow.is_active) return null;

  if (userRow.role_slug === 'super_admin') {
    return { userId: userRow.id, isAdmin: true };
  }

  const hasAdminPerm = db
    .prepare(`
      SELECT 1 FROM permissions p
      JOIN role_permissions rp ON rp.permission_id = p.id
      WHERE rp.role_id = ? AND p.code = 'admin.access'
      LIMIT 1
    `)
    .get(userRow.role_id);

  return { userId: userRow.id, isAdmin: Boolean(hasAdminPerm) };
}

function extractCookieToken(cookieHeader: string | undefined): string | null {
  if (!cookieHeader) return null;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    if (key === 'shokh_sid') {
      try {
        return decodeURIComponent(part.slice(idx + 1).trim());
      } catch {
        return part.slice(idx + 1).trim();
      }
    }
  }
  return null;
}

export function initRealtimeServer(server: http.Server) {
  const wss = new WebSocketServer({ server, path: '/ws' });

  wss.on('connection', (ws, req) => {
    const cookieToken = extractCookieToken(req.headers.cookie);
    const initialAuth = cookieToken ? resolveSessionAuth(cookieToken) : null;
    const meta: ClientMeta = {
      ws,
      isAlive: true,
      userId: initialAuth?.userId ?? null,
      isAdmin: initialAuth?.isAdmin ?? false,
      trackedOrder: null,
    };
    clients.add(meta);

    ws.send(JSON.stringify({ type: 'connected', ts: Date.now() }));
    if (initialAuth) {
      ws.send(JSON.stringify({ type: 'auth:ack', authenticated: true, isAdmin: meta.isAdmin }));
    }

    ws.on('pong', () => {
      meta.isAlive = true;
    });

    ws.on('message', (raw) => {
      try {
        const msg = JSON.parse(String(raw)) as { type?: string; token?: string | null; orderNumber?: string | null };
        if (msg.type === 'auth') {
          if (!msg.token) {
            const cookieAuth = extractCookieToken(req.headers.cookie);
            const resolved = cookieAuth ? resolveSessionAuth(cookieAuth) : null;
            meta.userId = resolved?.userId ?? null;
            meta.isAdmin = resolved?.isAdmin ?? false;
            ws.send(JSON.stringify({ type: 'auth:ack', authenticated: Boolean(resolved), isAdmin: meta.isAdmin }));
          } else {
            const auth = resolveSessionAuth(msg.token);
            meta.userId = auth?.userId ?? null;
            meta.isAdmin = auth?.isAdmin ?? false;
            ws.send(
              JSON.stringify({
                type: 'auth:ack',
                authenticated: Boolean(auth),
                isAdmin: meta.isAdmin,
              })
            );
          }
        } else if (msg.type === 'subscribe_order') {
          meta.trackedOrder = msg.orderNumber ? String(msg.orderNumber).trim().toUpperCase() : null;
        }
      } catch {
        // Ignore malformed messages
      }
    });

    ws.on('close', () => {
      clients.delete(meta);
    });

    ws.on('error', () => {
      clients.delete(meta);
    });
  });

  const heartbeat = setInterval(() => {
    for (const meta of clients) {
      if (!meta.isAlive) {
        clients.delete(meta);
        meta.ws.terminate();
        continue;
      }
      meta.isAlive = false;
      meta.ws.ping();
    }
  }, 30_000);

  wss.on('close', () => {
    clearInterval(heartbeat);
  });

  return wss;
}

export function emitDbChange(event: DbChangeEvent) {
  const ts = Date.now();
  const payload = JSON.stringify({
    type: 'db:change',
    entity: event.entity,
    action: event.action,
    id: event.id ?? null,
    scope: event.scope,
    ts,
  });

  const orderNumUpper = event.orderNumber ? event.orderNumber.trim().toUpperCase() : null;

  for (const meta of clients) {
    if (meta.ws.readyState !== WebSocket.OPEN) continue;

    if (event.scope === 'public') {
      meta.ws.send(payload);
      continue;
    }

    if (event.scope === 'admin') {
      if (meta.isAdmin) {
        meta.ws.send(payload);
      } else if (event.userId && meta.userId === event.userId) {
        meta.ws.send(
          JSON.stringify({
            type: 'user:change',
            entity: event.entity,
            action: event.action,
            ts,
          })
        );
      }
      if (orderNumUpper && meta.trackedOrder === orderNumUpper) {
        meta.ws.send(
          JSON.stringify({
            type: 'order:update',
            orderNumber: orderNumUpper,
            ts,
          })
        );
      }
      continue;
    }

    if (event.scope === 'user' && event.userId && meta.userId === event.userId) {
      meta.ws.send(
        JSON.stringify({
          type: 'user:change',
          entity: event.entity,
          action: event.action,
          ts,
        })
      );
    }
  }
}
