import crypto from "crypto";
import { Router, Request, Response } from "express";
import { pool } from "../db/db.js";
import { getUserWithdrawalLimits, watchWithdrawalLimitAd } from "../controllers/withdrawController.js";

const router = Router();
export const AD_COOLDOWN_SECONDS = 5;
export const MAX_ADS_PER_PROVIDER = 100;

export function calculateAdReward(currentCount: number): { nc: number; ton: number; tier: number } {
  const nextAdNumber = currentCount + 1;

  if (nextAdNumber <= 20) {
    return { nc: 150, ton: 0.000010, tier: 1 };
  } else if (nextAdNumber <= 50) {
    return { nc: 200, ton: 0.000002, tier: 2 };
  } else {
    return { nc: 300, ton: 0.000000, tier: 3 };
  }
}

export const AD_LIMITS = {
  adsgram: { max: MAX_ADS_PER_PROVIDER, minWithdraw: 0 },
  monetag: { max: MAX_ADS_PER_PROVIDER, minWithdraw: 4 },
  miniads: { max: MAX_ADS_PER_PROVIDER, minWithdraw: 0 },
};

// GET /api/ads/status
router.get("/status", async (req, res) => {
  const userId =
    req.query.userId ||
    req.headers["x-telegram-user-id"] ||
    req.headers["x-dev-telegram-id"] ||
    (req as any).telegramUser?.id;
  if (!userId) return res.status(400).json({ error: "Missing userId" });

  try {
    let resDb;
    try {
      resDb = await pool.query(
        `SELECT adsgram_count, monetag_count, COALESCE(miniads_count, 0) as miniads_count, limit_ads_count,
                EXTRACT(EPOCH FROM (NOW() - last_ad_at))::INT as elapsed_seconds
         FROM user_daily_ads 
         WHERE user_id = $1 AND ad_date = CURRENT_DATE`,
        [userId]
      );
    } catch {
      resDb = await pool.query(
        `SELECT adsgram_count, monetag_count, limit_ads_count,
                EXTRACT(EPOCH FROM (NOW() - last_ad_at))::INT as elapsed_seconds
         FROM user_daily_ads 
         WHERE user_id = $1 AND ad_date = CURRENT_DATE`,
        [userId]
      );
    }

    const record = resDb.rows[0] || {
      adsgram_count: 0,
      monetag_count: 0,
      miniads_count: 0,
      limit_ads_count: 0,
      elapsed_seconds: 999,
    };
    const elapsed = record.elapsed_seconds != null ? Number(record.elapsed_seconds) : 999;
    const cooldownRemaining = Math.max(0, AD_COOLDOWN_SECONDS - elapsed);

    let limits: any = null;
    try {
      limits = await getUserWithdrawalLimits(userId);
    } catch {}

    const adsgramCount = Number(record.adsgram_count || 0);
    const monetagCount = Number(record.monetag_count || 0);
    const miniadsCount = Number(record.miniads_count || 0);

    return res.json({
      adsgram: { watched: adsgramCount, max: MAX_ADS_PER_PROVIDER, requiredForWithdraw: 0, isWithdrawUnlocked: true },
      monetag: { watched: monetagCount, max: MAX_ADS_PER_PROVIDER, requiredForWithdraw: 4, isWithdrawUnlocked: monetagCount >= 4 },
      miniads: { watched: miniadsCount, max: MAX_ADS_PER_PROVIDER, requiredForWithdraw: 0, isWithdrawUnlocked: true },
      totalWatched: adsgramCount + monetagCount + miniadsCount,
      totalMax: MAX_ADS_PER_PROVIDER * 3,
      cooldownRemaining,
      canWithdraw: limits ? limits.canWithdraw : monetagCount >= 4,
      withdrawalLimits: limits,
    });
  } catch (err) {
    console.error("Ad status error:", err);
    return res.status(500).json({ error: "Failed to fetch ad status" });
  }
});

// POST /api/ads/claim
router.post("/claim", async (req, res) => {
  const userId =
    req.body.userId ||
    req.headers["x-telegram-user-id"] ||
    req.headers["x-dev-telegram-id"] ||
    (req as any).telegramUser?.id;
  const provider = req.body.provider;

  if (!userId || !["monetag", "miniads", "adsgram"].includes(provider)) {
    return res.status(400).json({ error: "Invalid parameters" });
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query(`INSERT INTO users (id, first_name) VALUES ($1, 'Miner') ON CONFLICT (id) DO NOTHING`, [userId]);

    const adRes = await client.query(
      `SELECT *, EXTRACT(EPOCH FROM (NOW() - last_ad_at))::INT as elapsed_seconds
       FROM user_daily_ads 
       WHERE user_id = $1 AND ad_date = CURRENT_DATE 
       FOR UPDATE`,
      [userId]
    );
    const record = adRes.rows[0];

    if (record && record.last_ad_at && record.elapsed_seconds != null && record.elapsed_seconds < AD_COOLDOWN_SECONDS) {
      const remainingSeconds = AD_COOLDOWN_SECONDS - record.elapsed_seconds;
      await client.query("ROLLBACK");
      return res.status(429).json({
        error: "Ad cooldown active",
        remainingSeconds,
        message: `Please wait ${remainingSeconds}s before watching another ad.`,
      });
    }

    const currentCount = record
      ? provider === "monetag"
        ? Number(record.monetag_count || 0)
        : provider === "miniads"
        ? Number(record.miniads_count || 0)
        : Number(record.adsgram_count || 0)
      : 0;

    if (currentCount >= MAX_ADS_PER_PROVIDER) {
      await client.query("ROLLBACK");
      return res.status(403).json({
        error: `Daily limit reached for ${provider} (${MAX_ADS_PER_PROVIDER}/${MAX_ADS_PER_PROVIDER}). Resets at 00:00 UTC.`,
      });
    }

    const reward = calculateAdReward(currentCount);
    const countCol =
      provider === "monetag"
        ? "monetag_count"
        : provider === "miniads"
        ? "miniads_count"
        : "adsgram_count";

    try {
      await client.query(
        `INSERT INTO user_daily_ads (user_id, ad_date, ${countCol}, last_ad_at)
         VALUES ($1, CURRENT_DATE, 1, NOW())
         ON CONFLICT (user_id, ad_date) 
         DO UPDATE SET ${countCol} = COALESCE(user_daily_ads.${countCol}, 0) + 1, last_ad_at = NOW()`,
        [userId]
      );
    } catch {
      try {
        await client.query(`ALTER TABLE user_daily_ads ADD COLUMN IF NOT EXISTS miniads_count INT DEFAULT 0;`);
        await client.query(
          `INSERT INTO user_daily_ads (user_id, ad_date, ${countCol}, last_ad_at)
           VALUES ($1, CURRENT_DATE, 1, NOW())
           ON CONFLICT (user_id, ad_date) 
           DO UPDATE SET ${countCol} = COALESCE(user_daily_ads.${countCol}, 0) + 1, last_ad_at = NOW()`,
          [userId]
        );
      } catch (colErr) {
        console.warn("Could not write miniads_count column, continuing claim:", colErr);
      }
    }

    const updatedUser = await client.query(
      `UPDATE users SET nc_balance = nc_balance + $1, ton_balance = ton_balance + $2 WHERE id = $3 RETURNING nc_balance, ton_balance`,
      [reward.nc, reward.ton, userId]
    );

    await client.query("COMMIT");
    return res.json({
      success: true,
      cooldown: AD_COOLDOWN_SECONDS,
      currentCount: currentCount + 1,
      maxDaily: MAX_ADS_PER_PROVIDER,
      reward: { nc: reward.nc, ton: reward.ton, tier: reward.tier },
      newBalances: updatedUser.rows[0],
    });
  } catch (err) {
    await client.query("ROLLBACK");
    console.error("Ad claim error:", err);
    return res.status(500).json({ error: "Failed to record ad view" });
  } finally {
    client.release();
  }
});

// POST /api/ads/claim-combo
router.post("/claim-combo", async (req, res) => {
  const userId =
    req.body.userId ||
    req.headers["x-telegram-user-id"] ||
    req.headers["x-dev-telegram-id"] ||
    (req as any).telegramUser?.id;

  if (!userId) return res.status(400).json({ error: "Missing userId" });

  const COMBO_BONUS_NC = 500;
  const COMBO_BONUS_TON = 0.000500;

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query(`INSERT INTO users (id, first_name) VALUES ($1, 'Miner') ON CONFLICT (id) DO NOTHING`, [userId]);
    const updatedUser = await client.query(
      `UPDATE users SET nc_balance = nc_balance + $1, ton_balance = ton_balance + $2 WHERE id = $3 RETURNING nc_balance, ton_balance`,
      [COMBO_BONUS_NC, COMBO_BONUS_TON, userId]
    );
    await client.query("COMMIT");
    return res.json({
      success: true,
      reward: { nc: COMBO_BONUS_NC, ton: COMBO_BONUS_TON },
      newBalances: updatedUser.rows[0],
    });
  } catch (err) {
    await client.query("ROLLBACK");
    console.error("Combo claim error:", err);
    return res.status(500).json({ error: "Failed to claim combo bonus" });
  } finally {
    client.release();
  }
});

// Mini Empire Ads S2S Reward Verification Endpoint: GET /mads-reward?user=[userId]
// Verifies sig = HMAC_SHA256(MADS_SECRET, block + ":" + user + ":" + ts) (hex)
// Rejects ts older than 10 minutes; rewards once per (user, ts).
export async function handleMadsReward(req: Request, res: Response) {
  const secret = process.env.MADS_SECRET;
  if (!secret) {
    console.error("[MiniAds S2S] MADS_SECRET environment variable is not configured.");
    return res.status(503).json({ ok: false, error: "MADS_SECRET not configured on server" });
  }

  const block = String(req.query.block || "").trim();
  const user = String(req.query.user || "").trim();
  const ts = String(req.query.ts || "").trim();
  const sig = String(req.query.sig || "").trim().toLowerCase();

  if (!block || !user || !ts || !sig) {
    return res.status(400).json({ ok: false, error: "Missing required query parameters (block, user, ts, sig)" });
  }

  const tsNum = Number(ts);
  if (!Number.isFinite(tsNum) || tsNum <= 0) {
    return res.status(400).json({ ok: false, error: "Invalid timestamp" });
  }
  const tsSeconds = tsNum > 1e12 ? Math.floor(tsNum / 1000) : Math.floor(tsNum);
  const nowSeconds = Math.floor(Date.now() / 1000);
  if (nowSeconds - tsSeconds > 600 || tsSeconds - nowSeconds > 60) {
    return res.status(403).json({ ok: false, error: "Timestamp expired" });
  }

  const expectedSig = crypto
    .createHmac("sha256", secret)
    .update(`${block}:${user}:${ts}`)
    .digest("hex")
    .toLowerCase();

  const sigBuf = Buffer.from(sig, "utf8");
  const expectedBuf = Buffer.from(expectedSig, "utf8");
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    console.warn(`[MiniAds S2S] Invalid signature for user=${user} block=${block}`);
    return res.status(403).json({ ok: false, error: "Invalid signature" });
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    await client.query(`
      CREATE TABLE IF NOT EXISTS mads_reward_logs (
        user_id TEXT NOT NULL,
        ts TEXT NOT NULL,
        block_id TEXT,
        created_at TIMESTAMPTZ DEFAULT NOW(),
        PRIMARY KEY (user_id, ts)
      );
    `);

    const insertLog = await client.query(
      `INSERT INTO mads_reward_logs (user_id, ts, block_id)
       VALUES ($1, $2, $3)
       ON CONFLICT (user_id, ts) DO NOTHING
       RETURNING user_id`,
      [user, ts, block]
    );

    if (insertLog.rowCount === 0) {
      await client.query("COMMIT");
      return res.status(200).json({ ok: true, alreadyRewarded: true });
    }

    await client.query(`INSERT INTO users (id, first_name) VALUES ($1, 'Miner') ON CONFLICT (id) DO NOTHING`, [user]);
    await client.query(`ALTER TABLE user_daily_ads ADD COLUMN IF NOT EXISTS miniads_count INT DEFAULT 0;`);

    const dailyRes = await client.query(
      `SELECT COALESCE(miniads_count, 0) as miniads_count
       FROM user_daily_ads
       WHERE user_id = $1 AND ad_date = CURRENT_DATE
       FOR UPDATE`,
      [user]
    );
    const currentCount = dailyRes.rows[0] ? Number(dailyRes.rows[0].miniads_count || 0) : 0;
    const reward = calculateAdReward(currentCount);

    await client.query(
      `INSERT INTO user_daily_ads (user_id, ad_date, miniads_count, last_ad_at)
       VALUES ($1, CURRENT_DATE, 1, NOW())
       ON CONFLICT (user_id, ad_date)
       DO UPDATE SET miniads_count = COALESCE(user_daily_ads.miniads_count, 0) + 1, last_ad_at = NOW()`,
      [user]
    );

    await client.query(
      `UPDATE users SET nc_balance = nc_balance + $1, ton_balance = ton_balance + $2 WHERE id = $3`,
      [reward.nc, reward.ton, user]
    );

    await client.query("COMMIT");
    console.log(`[MiniAds S2S] Verified & credited user=${user} block=${block} ts=${ts}: +${reward.nc} NC, +${reward.ton} GRAM`);
    return res.status(200).json({ ok: true, reward });
  } catch (err) {
    await client.query("ROLLBACK");
    console.error("[MiniAds S2S] Reward processing error:", err);
    return res.status(500).json({ ok: false, error: "Internal server error" });
  } finally {
    client.release();
  }
}

router.get("/mads-reward", handleMadsReward);
router.post("/limit-claim", watchWithdrawalLimitAd);

router.post("/dev-set", async (req, res) => {
  const { userId, adsgram, monetag, limitAds, addTon } = req.body;
  if (!userId) return res.status(400).json({ error: "Missing userId" });

  const client = await pool.connect();
  try {
    await client.query(`INSERT INTO users (id, first_name) VALUES ($1, 'Miner') ON CONFLICT (id) DO NOTHING`, [userId]);
    await client.query(
      `INSERT INTO user_daily_ads (user_id, ad_date, adsgram_count, monetag_count, limit_ads_count)
       VALUES ($1, CURRENT_DATE, 0, 0, 0) ON CONFLICT (user_id, ad_date) DO NOTHING`,
      [userId]
    );
    await client.query(
      `UPDATE user_daily_ads SET adsgram_count = $1, monetag_count = $2 WHERE user_id = $3 AND ad_date = CURRENT_DATE`,
      [Number(adsgram ?? 0), Number(monetag ?? 4), userId]
    );
    if (limitAds !== undefined) {
      await client.query(
        `UPDATE user_daily_ads SET limit_ads_count = $1 WHERE user_id = $2 AND ad_date = CURRENT_DATE`,
        [Number(limitAds), userId]
      );
    }
    if (addTon) {
      await client.query(`UPDATE users SET ton_balance = ton_balance + $1 WHERE id = $2`, [Number(addTon), userId]);
    }
    return res.json({ success: true, message: "Dev ad counts updated successfully" });
  } catch (err) {
    console.error("Dev set error:", err);
    return res.status(500).json({ error: "Dev set failed" });
  } finally {
    client.release();
  }
});

export default router;
