import { Router, Request, Response } from 'express';
import { pool } from '../db/db.js';
import { authMiddleware } from '../middleware/authMiddleware.js';
import { adminMiddleware } from '../middleware/adminMiddleware.js';
import { ENV, getAdminIds, isAdmin } from '../config/env.js';
import { bot } from '../bot/bot.js';

const router = Router();

let tableEnsured = false;
const lastSentByUser = new Map<string, number>();

async function ensureSupportTable() {
  if (tableEnsured) return;
  await pool.query(`
    CREATE TABLE IF NOT EXISTS support_messages (
      id SERIAL PRIMARY KEY,
      user_id BIGINT NOT NULL,
      first_name TEXT DEFAULT '',
      username TEXT DEFAULT '',
      miner_level INT DEFAULT 1,
      ton_balance TEXT DEFAULT '0',
      nc_balance TEXT DEFAULT '0',
      is_verified BOOLEAN DEFAULT FALSE,
      subject TEXT DEFAULT 'General',
      message TEXT NOT NULL,
      admin_reply TEXT,
      replied_by BIGINT,
      replied_at TIMESTAMPTZ,
      is_read_by_admin BOOLEAN DEFAULT FALSE,
      is_read_by_user BOOLEAN DEFAULT TRUE,
      created_at TIMESTAMPTZ DEFAULT NOW()
    )
  `);
  tableEnsured = true;
}

function escapeHtml(input: string): string {
  return String(input || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function serializeRow(r: any) {
  return {
    id: Number(r.id),
    userId: String(r.user_id),
    firstName: r.first_name || 'Miner',
    username: r.username || '',
    minerLevel: Number(r.miner_level || 1),
    tonBalance: String(r.ton_balance || '0'),
    ncBalance: String(r.nc_balance || '0'),
    isVerified: Boolean(r.is_verified),
    subject: r.subject || 'General',
    message: r.message || '',
    adminReply: r.admin_reply || null,
    repliedBy: r.replied_by ? String(r.replied_by) : null,
    repliedAt: r.replied_at || null,
    isReadByAdmin: Boolean(r.is_read_by_admin),
    isReadByUser: Boolean(r.is_read_by_user),
    createdAt: r.created_at,
  };
}

router.get('/', authMiddleware, async (req: Request, res: Response) => {
  try {
    await ensureSupportTable();
    const userId = req.telegramUser?.id?.toString();
    if (!userId) return res.status(401).json({ error: 'Unauthorized' });

    const admin = isAdmin(userId);
    if (admin) {
      const [countRes, rowsRes] = await Promise.all([
        pool.query(`SELECT COUNT(*)::int AS cnt FROM support_messages WHERE is_read_by_admin = FALSE`),
        pool.query(`SELECT * FROM support_messages ORDER BY is_read_by_admin ASC, created_at DESC LIMIT 100`),
      ]);
      return res.json({
        isAdmin: true,
        unreadCount: Number(countRes.rows[0]?.cnt || 0),
        messages: rowsRes.rows.map(serializeRow),
      });
    } else {
      const [countRes, rowsRes] = await Promise.all([
        pool.query(`SELECT COUNT(*)::int AS cnt FROM support_messages WHERE user_id = $1 AND is_read_by_user = FALSE`, [userId]),
        pool.query(`SELECT * FROM support_messages WHERE user_id = $1 ORDER BY created_at DESC LIMIT 50`, [userId]),
      ]);
      return res.json({
        isAdmin: false,
        unreadCount: Number(countRes.rows[0]?.cnt || 0),
        messages: rowsRes.rows.map(serializeRow),
      });
    }
  } catch (err: any) {
    console.error('[Notifications] GET error:', err);
    return res.status(500).json({ error: err?.message || 'Failed to load notifications' });
  }
});

router.post('/send', authMiddleware, async (req: Request, res: Response) => {
  try {
    await ensureSupportTable();
    const tgUser = req.telegramUser;
    if (!tgUser?.id) return res.status(401).json({ error: 'Unauthorized' });

    const userId = tgUser.id.toString();
    const rawMessage = String(req.body?.message || '').trim();
    const rawSubject = String(req.body?.subject || 'General').trim().slice(0, 60) || 'General';

    if (!rawMessage) return res.status(400).json({ error: 'Please write a message before sending.' });
    if (rawMessage.length > 1000) return res.status(400).json({ error: 'Message is too long (max 1000 characters).' });

    const now = Date.now();
    const prev = lastSentByUser.get(userId) || 0;
    if (!isAdmin(userId) && now - prev < 15000) {
      const waitSec = Math.ceil((15000 - (now - prev)) / 1000);
      return res.status(429).json({ error: `Please wait ${waitSec}s before sending another message.` });
    }
    lastSentByUser.set(userId, now);

    const userRes = await pool.query(
      `SELECT first_name, username, miner_level, ton_balance, nc_balance, is_verified,
              (SELECT COUNT(*)::int FROM users r WHERE r.referred_by = users.id) AS referral_count
       FROM users WHERE id = $1`,
      [userId]
    );
    const u = userRes.rows[0] || {};
    const firstName = u.first_name || tgUser.first_name || 'Miner';
    const username = u.username || tgUser.username || '';
    const minerLevel = Number(u.miner_level || 1);
    const tonBalance = Number(u.ton_balance || 0).toFixed(5);
    const ncBalance = String(u.nc_balance || 0);
    const isVerified = Boolean(u.is_verified);
    const referralCount = Number(u.referral_count || 0);

    const ins = await pool.query(
      `INSERT INTO support_messages
        (user_id, first_name, username, miner_level, ton_balance, nc_balance, is_verified, subject, message, is_read_by_admin, is_read_by_user)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, FALSE, TRUE)
       RETURNING *`,
      [userId, firstName, username, minerLevel, tonBalance, ncBalance, isVerified, rawSubject, rawMessage]
    );
    const item = serializeRow(ins.rows[0]);

    if (bot?.telegram) {
      const botText =
        `📬 <b>New Player Message (#${item.id})</b>\n\n` +
        `👤 <b>Player:</b> ${escapeHtml(firstName)}${username ? ` (@${escapeHtml(username)})` : ''}\n` +
        `🆔 <b>User ID:</b> <code>${userId}</code>\n` +
        `⚡ <b>Level:</b> LVL ${minerLevel} | ${isVerified ? '✅ Verified' : '⏳ Unverified'}\n` +
        `💰 <b>Balance:</b> ${tonBalance} GRAM | ${Number(ncBalance).toLocaleString()} NC | 👥 ${referralCount} refs\n` +
        `🏷️ <b>Topic:</b> ${escapeHtml(rawSubject)}\n\n` +
        `💬 <b>Message:</b>\n${escapeHtml(rawMessage)}`;

      const targets = new Set<string>(Array.from(getAdminIds()));
      const adminChannelId = (process.env.ADMIN_CHANNEL_ID || ENV.ADMIN_CHANNEL_ID || '').trim();
      if (adminChannelId) targets.add(adminChannelId);

      await Promise.allSettled(
        Array.from(targets).map((chatId) =>
          bot!.telegram.sendMessage(chatId, botText, { parse_mode: 'HTML' }).catch((e) => {
            console.warn(`[Notifications] Failed to deliver bot DM to ${chatId}:`, e?.message || e);
          })
        )
      );
    }

    return res.json({ success: true, message: 'Message delivered to Admin!', item });
  } catch (err: any) {
    console.error('[Notifications] SEND error:', err);
    return res.status(500).json({ error: err?.message || 'Failed to send message to admin' });
  }
});

router.post('/mark-read', authMiddleware, async (req: Request, res: Response) => {
  try {
    await ensureSupportTable();
    const userId = req.telegramUser?.id?.toString();
    if (!userId) return res.status(401).json({ error: 'Unauthorized' });

    const id = req.body?.id ? Number(req.body.id) : null;
    if (isAdmin(userId)) {
      if (id && !Number.isNaN(id)) {
        await pool.query(`UPDATE support_messages SET is_read_by_admin = TRUE WHERE id = $1`, [id]);
      } else {
        await pool.query(`UPDATE support_messages SET is_read_by_admin = TRUE WHERE is_read_by_admin = FALSE`);
      }
    } else {
      if (id && !Number.isNaN(id)) {
        await pool.query(`UPDATE support_messages SET is_read_by_user = TRUE WHERE id = $1 AND user_id = $2`, [id, userId]);
      } else {
        await pool.query(`UPDATE support_messages SET is_read_by_user = TRUE WHERE user_id = $1 AND is_read_by_user = FALSE`, [userId]);
      }
    }

    return res.json({ success: true });
  } catch (err: any) {
    console.error('[Notifications] MARK-READ error:', err);
    return res.status(500).json({ error: err?.message || 'Failed to mark notifications as read' });
  }
});

router.post('/:id/reply', authMiddleware, adminMiddleware, async (req: Request, res: Response) => {
  try {
    await ensureSupportTable();
    const adminId = req.telegramUser?.id?.toString();
    const msgId = Number(req.params.id);
    const reply = String(req.body?.reply || '').trim();

    if (!msgId || Number.isNaN(msgId)) return res.status(400).json({ error: 'Invalid message ID' });
    if (!reply) return res.status(400).json({ error: 'Reply text is required' });

    const upd = await pool.query(
      `UPDATE support_messages
       SET admin_reply = $1, replied_by = $2, replied_at = NOW(), is_read_by_admin = TRUE, is_read_by_user = FALSE
       WHERE id = $3
       RETURNING *`,
      [reply, adminId, msgId]
    );
    if (!upd.rows[0]) return res.status(404).json({ error: 'Message not found' });
    const item = serializeRow(upd.rows[0]);

    if (bot?.telegram) {
      const preview = item.message.length > 100 ? `${item.message.slice(0, 100)}...` : item.message;
      await bot.telegram
        .sendMessage(
          item.userId,
          `📩 <b>Reply from Admin</b>\n\n` +
            `<i>Your message: "${escapeHtml(preview)}"</i>\n\n` +
            `💬 <b>Admin:</b>\n${escapeHtml(reply)}`,
          { parse_mode: 'HTML' }
        )
        .catch(() => {});
    }

    return res.json({ success: true, item });
  } catch (err: any) {
    console.error('[Notifications] REPLY error:', err);
    return res.status(500).json({ error: err?.message || 'Failed to send reply' });
  }
});

export default router;
