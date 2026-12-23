import { Request, Response, NextFunction } from 'express';
import crypto from 'crypto';
import { ENV } from '../config/env.js';
import { pool } from '../db/db.js';

export interface TelegramUserData {
  id: bigint;
  first_name: string;
  last_name?: string;
  username?: string;
  language_code?: string;
  is_premium?: boolean;
  photo_url?: string;
}

declare global {
  namespace Express {
    interface Request {
      telegramUser?: TelegramUserData;
    }
  }
}

let presenceColumnsReady = false;
const lastPresenceTouchMap = new Map<string, number>();
const PRESENCE_THROTTLE_MS = 25_000;
const INIT_DATA_MAX_AGE_SECONDS = 86_400; // 24 hours

async function ensurePresenceColumns(): Promise<void> {
  if (presenceColumnsReady) return;
  try {
    await pool.query(`
      ALTER TABLE users ADD COLUMN IF NOT EXISTS total_online_seconds BIGINT DEFAULT 0;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS is_payout_frozen BOOLEAN DEFAULT FALSE; ALTER TABLE users ADD COLUMN IF NOT EXISTS is_all_free BOOLEAN DEFAULT FALSE;
    `);
    presenceColumnsReady = true;
  } catch (err) {
    console.warn('ensurePresenceColumns warning:', err);
  }
}

export function touchUserPresence(userId: bigint): void {
  const key = userId.toString();
  const now = Date.now();
  const lastTouch = lastPresenceTouchMap.get(key) || 0;
  if (now - lastTouch < PRESENCE_THROTTLE_MS) {
    return;
  }
  lastPresenceTouchMap.set(key, now);

  void (async () => {
    try {
      await ensurePresenceColumns();
      await pool.query(
        `UPDATE users
         SET
           total_online_seconds = COALESCE(total_online_seconds, 0) + CASE
             WHEN last_seen_at IS NULL THEN 1
             ELSE LEAST(180, GREATEST(1, FLOOR(EXTRACT(EPOCH FROM (NOW() - last_seen_at)))::BIGINT))
           END,
           last_seen_at = NOW()
         WHERE id = $1`,
        [userId]
      );
    } catch (err) {
      // Non-blocking presence tracking
    }
  })();
}

/**
 * Validates Telegram WebApp initData string using HMAC-SHA256
 */
export function verifyTelegramInitData(initData: string, botToken: string): TelegramUserData | null {
  try {
    const urlParams = new URLSearchParams(initData);
    const hash = urlParams.get('hash');
    if (!hash) return null;

    // Reject replayed initData older than 24 hours (86400 seconds)
    const authDateStr = urlParams.get('auth_date');
    if (authDateStr) {
      const authDate = Number(authDateStr);
      const nowSec = Math.floor(Date.now() / 1000);
      if (!Number.isFinite(authDate) || nowSec - authDate > INIT_DATA_MAX_AGE_SECONDS) {
        return null;
      }
    }

    urlParams.delete('hash');

    // Sort parameters alphabetically
    const params: string[] = [];
    urlParams.forEach((value, key) => {
      params.push(`${key}=${value}`);
    });
    params.sort();

    const dataCheckString = params.join('\n');

    // Telegram HMAC calculation:
    // secret_key = HMAC_SHA256("WebAppData", botToken)
    // calculated_hash = HMAC_SHA256(dataCheckString, secret_key)
    const secretKey = crypto.createHmac('sha256', 'WebAppData').update(botToken).digest();
    const calculatedHash = crypto.createHmac('sha256', secretKey).update(dataCheckString).digest('hex');

    if (calculatedHash !== hash) {
      return null;
    }

    const userStr = urlParams.get('user');
    if (!userStr) return null;

    const parsedUser = JSON.parse(userStr);
    return {
      id: BigInt(parsedUser.id),
      first_name: parsedUser.first_name || 'Miner',
      last_name: parsedUser.last_name,
      username: parsedUser.username,
      language_code: parsedUser.language_code,
      is_premium: parsedUser.is_premium,
      photo_url: parsedUser.photo_url || undefined,
    };
  } catch (err) {
    console.error('Error verifying Telegram initData:', err);
    return null;
  }
}

/**
 * Express Middleware for authenticating requests via Telegram WebApp initData
 */
export function authMiddleware(req: Request, res: Response, next: NextFunction) {
  const isProduction = ENV.NODE_ENV === 'production';
  const authHeader = req.headers.authorization;
  const tgUserId = req.headers['x-telegram-user-id'] as string;
  const tgUsername = req.headers['x-telegram-username'] as string;
  const tgFirstName = req.headers['x-telegram-first-name'] as string;
  const devTelegramId = req.headers['x-dev-telegram-id'] as string;

  // 1. Check for standard Telegram initData in Authorization header or body
  let initData = '';
  if (authHeader && authHeader.startsWith('tma ')) {
    initData = authHeader.substring(4);
  } else if (req.body && req.body.initData) {
    initData = req.body.initData;
  }

  if (initData) {
    // A. If BOT_TOKEN is configured, verify HMAC signature
    if (ENV.BOT_TOKEN && ENV.BOT_TOKEN !== 'YOUR_BOT_TOKEN_HERE') {
      const user = verifyTelegramInitData(initData, ENV.BOT_TOKEN);
      if (user) {
        req.telegramUser = user;
        touchUserPresence(req.telegramUser.id);
        return next();
      }
      if (isProduction) {
        return res.status(401).json({
          error: 'Unauthorized',
          message: 'Invalid or expired Telegram WebApp signature. Please reopen the app from Telegram.',
        });
      }
    }

    // B. In non-production, if HMAC verification fails or BOT_TOKEN is default/dev, extract user payload from initData
    if (!isProduction) {
      try {
        const urlParams = new URLSearchParams(initData);
        const userStr = urlParams.get('user');
        if (userStr) {
          const parsed = JSON.parse(userStr);
          if (parsed && parsed.id) {
            req.telegramUser = {
              id: BigInt(parsed.id),
              first_name: parsed.first_name || 'Miner',
              username: parsed.username || null,
              language_code: parsed.language_code,
              is_premium: parsed.is_premium,
              photo_url: parsed.photo_url || undefined,
            };
            touchUserPresence(req.telegramUser.id);
            return next();
          }
        }
      } catch (e) {
        console.warn('Fallback initData user parsing failed:', e);
      }
    }
  }

  // 2. Direct Telegram User ID fallback (non-production only for dev headers/body IDs)
  const rawId = isProduction
    ? undefined
    : (tgUserId || devTelegramId || req.body?.devUserId || req.body?.userId);
  if (rawId) {
    const cleanDigits = String(rawId).replace(/[^0-9]/g, '');
    if (cleanDigits) {
      const userId = BigInt(cleanDigits);
      const rawName = tgFirstName || (req.headers['x-dev-username'] as string) || req.body?.devUsername || req.body?.firstName || 'Miner';
      const rawUname = tgUsername || (req.headers['x-dev-username'] as string) || req.body?.devUsername || req.body?.username || '';

      let name = String(rawName);
      try {
        name = decodeURIComponent(name);
      } catch {}

      let uname = String(rawUname);
      try {
        uname = decodeURIComponent(uname);
      } catch {}

      req.telegramUser = {
        id: userId,
        first_name: name,
        username: uname ? uname.toLowerCase() : undefined,
        photo_url: req.body?.photoUrl || undefined,
      };
      touchUserPresence(req.telegramUser.id);
      return next();
    }
  }

  return res.status(401).json({
    error: 'Unauthorized',
    message: 'Telegram authentication required',
  });
}
