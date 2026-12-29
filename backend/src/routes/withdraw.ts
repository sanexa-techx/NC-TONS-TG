import { Router } from "express";
import { pool } from "../db/db.js";
import { sendWithdrawalApprovalCard } from "../bot/notifications.js";
import { syncWithdrawalToNotion } from "../services/notionService.js";
import { sendAdminWithdrawalCard } from "../services/adminAlert.js";
import { getAppSettings } from "../services/appSettingsService.js";

const router = Router();

// Helper: Ensure user record exists with refreshed daily/weekly calendar cycles
export async function getOrCreateLimitTracker(client: any, userId: number | string | bigint) {
  const uid = userId.toString();
  await client.query(
    `INSERT INTO user_withdrawal_limits (user_id, tracked_date, tracked_week)
     VALUES ($1, CURRENT_DATE, DATE_TRUNC('week', CURRENT_DATE)::DATE)
     ON CONFLICT (user_id) DO NOTHING`,
    [uid]
  );

  // Fetch with row-level lock
  const res = await client.query(
    `SELECT *, 
            CURRENT_DATE as today_utc,
            DATE_TRUNC('week', CURRENT_DATE)::DATE as this_week_utc
     FROM user_withdrawal_limits 
     WHERE user_id = $1 FOR UPDATE`,
    [uid]
  );

  let tracker = res.rows[0];
  const todayStr = new Date(tracker.today_utc).toISOString().slice(0, 10);
  const trackedDateStr = new Date(tracker.tracked_date).toISOString().slice(0, 10);
  const thisWeekStr = new Date(tracker.this_week_utc).toISOString().slice(0, 10);
  const trackedWeekStr = new Date(tracker.tracked_week).toISOString().slice(0, 10);

  let needsUpdate = false;
  let newDailyExtra = Number(tracker.daily_extra_slots || 0);
  let newDailyAds = Number(tracker.daily_break_ads || 0);
  let newWeeklyExtra = Number(tracker.weekly_extra_slots || 0);
  let newWeeklyAds = Number(tracker.weekly_break_ads || 0);

  // Daily reset check
  if (todayStr !== trackedDateStr) {
    newDailyExtra = 0;
    newDailyAds = 0;
    needsUpdate = true;
  }

  // Weekly reset check
  if (thisWeekStr !== trackedWeekStr) {
    newWeeklyExtra = 0;
    newWeeklyAds = 0;
    needsUpdate = true;
  }

  if (needsUpdate) {
    const updateRes = await client.query(
      `UPDATE user_withdrawal_limits 
       SET tracked_date = CURRENT_DATE,
           daily_extra_slots = $1,
           daily_break_ads = $2,
           tracked_week = DATE_TRUNC('week', CURRENT_DATE)::DATE,
           weekly_extra_slots = $3,
           weekly_break_ads = $4,
           updated_at = NOW()
       WHERE user_id = $5
       RETURNING *`,
      [newDailyExtra, newDailyAds, newWeeklyExtra, newWeeklyAds, uid]
    );
    tracker = updateRes.rows[0];
  }

  return tracker;
}

// Helper: Anti-multi-account Friend Invitation Gate (1st: 3, 2nd: +2 = 5 total, 3rd+: Free)
export async function getFriendInvitationGate(client: any, userId: number | string | bigint) {
  const uid = userId.toString();

  const priorWdRes = await client.query(
    `SELECT COUNT(*)::INT as count FROM withdrawals WHERE user_id = $1 AND status != 'REJECTED'`,
    [uid]
  );
  const priorWithdrawals = Number(priorWdRes.rows[0]?.count || 0);
  const stage = priorWithdrawals === 0 ? 1 : priorWithdrawals === 1 ? 2 : 3;
  const requiredFriends = stage === 1 ? 3 : stage === 2 ? 5 : 0;
  const isFreeForever = priorWithdrawals >= 2;

  await client.query("ALTER TABLE user_devices ADD COLUMN IF NOT EXISTS install_id VARCHAR(64) DEFAULT NULL");
  const inviterHashes = new Set<string>();
  const inviterInstalls = new Set<string>();
  const inviterIps = new Set<string>();

  const inviterRes = await client.query(
    `SELECT primary_device_hash FROM users WHERE id = $1`,
    [uid]
  );
  if (inviterRes.rows[0]?.primary_device_hash) {
    inviterHashes.add(String(inviterRes.rows[0].primary_device_hash));
  }

  const inviterDevicesRes = await client.query(
    `SELECT device_hash, install_id, ip_address FROM user_devices WHERE user_id = $1`,
    [uid]
  );
  for (const row of inviterDevicesRes.rows) {
    if (row.device_hash && !String(row.device_hash).startsWith('nohash:')) inviterHashes.add(String(row.device_hash));
    if (row.install_id) inviterInstalls.add(String(row.install_id));
    if (row.ip_address) inviterIps.add(String(row.ip_address));
  }

  const referredRes = await client.query(
    `SELECT DISTINCT u.id::TEXT as id, u.is_banned, u.risk_score, u.primary_device_hash, (EXISTS (SELECT 1 FROM game_sessions gs WHERE gs.user_id = u.id) OR EXISTS (SELECT 1 FROM user_daily_ads uda WHERE uda.user_id = u.id AND (COALESCE(uda.monetag_count, 0) + COALESCE(uda.adsgram_count, 0)) > 0) OR (u.last_seen_at IS NOT NULL AND (COALESCE(u.mined_nc_balance, 0) > 0 OR COALESCE(u.ton_balance, 0) > 0 OR COALESCE(u.nc_balance, 0) > 2000))) AS is_active_friend
     FROM users u
     WHERE u.id != $1
       AND (u.referred_by = $1 OR EXISTS (
         SELECT 1 FROM referrals r WHERE r.referrer_id = $1 AND r.referee_id = u.id
       ))`,
    [uid]
  );
  const referredUsers = referredRes.rows;

  const devicesByUser = new Map<string, { hashes: string[]; installs: string[]; ips: string[] }>();
  if (referredUsers.length > 0) {
    const refIds = referredUsers.map((u: any) => u.id);
    const refDevicesRes = await client.query(
      `SELECT user_id::TEXT as user_id, device_hash, install_id, ip_address FROM user_devices WHERE user_id = ANY($1::BIGINT[])`,
      [refIds]
    );
    for (const row of refDevicesRes.rows) {
      const key = String(row.user_id);
      if (!devicesByUser.has(key)) devicesByUser.set(key, { hashes: [], installs: [], ips: [] });
      const entry = devicesByUser.get(key)!;
      if (row.device_hash && !String(row.device_hash).startsWith('nohash:')) entry.hashes.push(String(row.device_hash));
      if (row.install_id) entry.installs.push(String(row.install_id));
      if (row.ip_address) entry.ips.push(String(row.ip_address));
    }
  }

  const seenHashes = new Set<string>();
  const seenInstalls = new Set<string>();
  const seenIps = new Set<string>();
  let validFriends = 0;
  let rejectedMultiAccounts = 0; let inactiveFriends = 0;

  for (const friend of referredUsers) { if (!friend.is_active_friend) { inactiveFriends += 1; continue; }
    const friendHashes = new Set<string>();
    const friendInstalls = new Set<string>();
    const friendIps = new Set<string>();
    if (friend.primary_device_hash) friendHashes.add(String(friend.primary_device_hash));
    const devEntry = devicesByUser.get(String(friend.id));
    if (devEntry) {
      for (const h of devEntry.hashes) friendHashes.add(h);
      for (const inst of devEntry.installs) friendInstalls.add(inst);
      for (const ip of devEntry.ips) friendIps.add(ip);
    }

    const isBannedOrRisky = Boolean(friend.is_banned) || Number(friend.risk_score || 0) >= 70;
    let isMulti = false;
    for (const h of friendHashes) {
      if (inviterHashes.has(h) || seenHashes.has(h)) {
        isMulti = true;
        break;
      }
    }
    if (!isMulti) {
      for (const inst of friendInstalls) {
        if (inviterInstalls.has(inst) || seenInstalls.has(inst)) {
          isMulti = true;
          break;
        }
      }
    }
    if (!isMulti) {
      for (const ip of friendIps) {
        if (inviterIps.has(ip) || seenIps.has(ip)) {
          isMulti = true;
          break;
        }
      }
    }

    if (isBannedOrRisky || isMulti) {
      rejectedMultiAccounts += 1;
    } else {
      validFriends += 1;
      for (const h of friendHashes) seenHashes.add(h);
      for (const inst of friendInstalls) seenInstalls.add(inst);
      for (const ip of friendIps) seenIps.add(ip);
    }
  }

  return {
    stage,
    priorWithdrawals,
    validFriends,
    totalReferred: referredUsers.length,
    rejectedMultiAccounts, inactiveFriends,
    requiredFriends,
    remainingFriends: Math.max(0, requiredFriends - validFriends),
    isFreeForever,
    isUnlocked: isFreeForever || validFriends >= requiredFriends,
  };
}

async function getUserAllFreeFlag(client: any, userId: string): Promise<boolean> { try { await client.query("ALTER TABLE users ADD COLUMN IF NOT EXISTS is_all_free BOOLEAN DEFAULT FALSE"); const r = await client.query("SELECT COALESCE(is_all_free, FALSE) AS is_all_free FROM users WHERE id = $1", [userId]); return Boolean(r.rows[0]?.is_all_free); } catch { return false; } } // 1. GET Current Withdrawal Limits & Status
router.get("/limits", async (req, res) => {
  const rawUserId =
    req.query.userId ||
    req.telegramUser?.id ||
    req.headers["x-telegram-user-id"] ||
    req.headers["x-dev-telegram-id"];
  if (!rawUserId) return res.status(400).json({ error: "Missing userId" });
  const userId = rawUserId.toString();

  const client = await pool.connect();
  try {
    const tracker = await getOrCreateLimitTracker(client, userId);

    // Count today's non-rejected requests
    const dailyCountRes = await client.query(
      `SELECT COUNT(*)::INT as count FROM withdrawals 
       WHERE user_id = $1 
         AND DATE(created_at) = CURRENT_DATE 
         AND status != 'REJECTED'`,
      [userId.toString()]
    );
    const todayUsed = Number(dailyCountRes.rows[0]?.count || 0);

    // Count this week's non-rejected requests
    const weeklyCountRes = await client.query(
      `SELECT COUNT(*)::INT as count FROM withdrawals 
       WHERE user_id = $1 
         AND created_at >= DATE_TRUNC('week', CURRENT_DATE) 
         AND status != 'REJECTED'`,
      [userId.toString()]
    );
    const weekUsed = Number(weeklyCountRes.rows[0]?.count || 0);

    const dynLimits = await getAppSettings();
    const isAllFree = await getUserAllFreeFlag(client, userId); const maxDailyAllowed = isAllFree ? 9999 : dynLimits.dailyWithdrawLimit + Number(tracker.daily_extra_slots || 0);
    const maxWeeklyAllowed = isAllFree ? 9999 : dynLimits.weeklyWithdrawLimit + Number(tracker.weekly_extra_slots || 0);

    return res.json({
      daily: {
        used: todayUsed,
        allowed: maxDailyAllowed,
        isLimitReached: isAllFree ? false : todayUsed >= maxDailyAllowed,
        breakAdsWatched: Number(tracker.daily_break_ads || 0),
        breakAdsRequired: 30,
        extraSlotsEarned: Number(tracker.daily_extra_slots || 0),
      },
      weekly: {
        used: weekUsed,
        allowed: maxWeeklyAllowed,
        isLimitReached: isAllFree ? false : weekUsed >= maxWeeklyAllowed,
        breakAdsWatched: Number(tracker.weekly_break_ads || 0),
        breakAdsRequired: 150,
        extraSlotsEarned: Number(tracker.weekly_extra_slots || 0),
      },
      isAllFree, canWithdraw: isAllFree ? true : todayUsed < maxDailyAllowed && weekUsed < maxWeeklyAllowed,
    });
  } catch (err) {
    console.error("Fetch limits error:", err);
    return res.status(500).json({ error: "Failed to fetch withdrawal limits" });
  } finally {
    client.release();
  }
});

// 2. POST Record Ad Watch Towards Breaking Limits
router.post("/break-limit/watch-ad", async (req, res) => {
  const rawUserId =
    req.body.userId ||
    req.telegramUser?.id ||
    req.headers["x-telegram-user-id"] ||
    req.headers["x-dev-telegram-id"];
  const { target } = req.body; // target: 'daily' | 'weekly'
  if (!rawUserId || !["daily", "weekly"].includes(target)) {
    return res.status(400).json({ error: "Invalid target or missing userId" });
  }
  const userId = rawUserId.toString();

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const tracker = await getOrCreateLimitTracker(client, userId);

    let updatedSlots = 0;
    let message = "";

    if (target === "daily") {
      const newCount = Number(tracker.daily_break_ads || 0) + 1;
      let extra = Number(tracker.daily_extra_slots || 0);

      if (newCount >= 30) {
        extra += 1;
        await client.query(
          `UPDATE user_withdrawal_limits 
           SET daily_break_ads = 0, daily_extra_slots = $1, updated_at = NOW() 
           WHERE user_id = $2`,
          [extra, userId]
        );
        message = "🎉 Daily limit broken! +1 extra withdrawal unlocked for today.";
      } else {
        await client.query(
          `UPDATE user_withdrawal_limits 
           SET daily_break_ads = $1, updated_at = NOW() 
           WHERE user_id = $2`,
          [newCount, userId]
        );
        message = `Progress: ${newCount}/30 ads watched toward daily limit break.`;
      }
      updatedSlots = extra;
    }

    if (target === "weekly") {
      const newCount = Number(tracker.weekly_break_ads || 0) + 1;
      let extra = Number(tracker.weekly_extra_slots || 0);

      if (newCount >= 150) {
        extra += 1;
        await client.query(
          `UPDATE user_withdrawal_limits 
           SET weekly_break_ads = 0, weekly_extra_slots = $1, updated_at = NOW() 
           WHERE user_id = $2`,
          [extra, userId]
        );
        message = "🎉 Weekly limit broken! +1 extra withdrawal unlocked for this week.";
      } else {
        await client.query(
          `UPDATE user_withdrawal_limits 
           SET weekly_break_ads = $1, updated_at = NOW() 
           WHERE user_id = $2`,
          [newCount, userId]
        );
        message = `Progress: ${newCount}/150 ads watched toward weekly limit break.`;
      }
      updatedSlots = extra;
    }

    await client.query("COMMIT");
    return res.json({ success: true, message, extraSlots: updatedSlots });
  } catch (err) {
    await client.query("ROLLBACK");
    console.error("Failed to record break-limit ad:", err);
    return res.status(500).json({ error: "Failed to record break-limit ad" });
  } finally {
    client.release();
  }
});

// 2b. GET ACCOUNT VERIFICATION STATUS (0.05 TON Anti-Bot Verification)
router.get("/verification-status", async (req, res) => {
  const rawUserId =
    req.query.userId ||
    req.telegramUser?.id ||
    req.headers["x-telegram-user-id"] ||
    req.headers["x-dev-telegram-id"];
  if (!rawUserId) return res.status(400).json({ error: "Missing userId" });
  const userId = rawUserId.toString();

  const client = await pool.connect();
  try {
    const isAllFree = await getUserAllFreeFlag(client, userId); const rawFriendGate = await getFriendInvitationGate(client, userId); const friendGate = isAllFree ? { ...rawFriendGate, isFreeForever: true, isUnlocked: true, requiredFriends: 0, remainingFriends: 0 } : rawFriendGate;
    const liveSettings = await getAppSettings();
    return res.json({
      isVerified: true,
      minWithdrawalTon: isAllFree ? 0.0001 : liveSettings.minWithdrawalTon, isAllFree,
      isFirstWithdrawalEligible: friendGate.priorWithdrawals === 0,
      firstTestWithdrawTon: 0.001,
      friendGate,
    });
  } catch (err) {
    console.error("Error fetching verification status:", err);
    return res.status(500).json({ error: "Failed to fetch verification status" });
  } finally {
    client.release();
  }
});

// 2c. VERIFY ACCOUNT VIA BOC PROOF (0.05 TON Anti-Bot Fee)
router.post("/verify-account", async (req, res) => {
  const rawUserId =
    req.body.userId ||
    req.telegramUser?.id ||
    req.headers["x-telegram-user-id"] ||
    req.headers["x-dev-telegram-id"];
  if (!rawUserId) return res.status(400).json({ error: "Missing userId" });
  const userId = rawUserId.toString();

  const { boc, senderAddress } = req.body;
  if (!boc || typeof boc !== "string" || boc.trim().length < 20) {
    return res.status(400).json({ error: "Invalid or missing TON transaction BOC proof" });
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    // Check if user exists
    const userRes = await client.query(
      `SELECT id, is_verified, verified_at, username, first_name FROM users WHERE id = $1 FOR UPDATE`,
      [userId]
    );
    const user = userRes.rows[0];
    if (!user) {
      await client.query("ROLLBACK");
      return res.status(404).json({ error: "User not found" });
    }

    if (user.is_verified) {
      await client.query("ROLLBACK");
      return res.json({
        success: true,
        message: "Account is already verified! All withdrawal locks are removed.",
        isVerified: true,
        verifiedAt: user.verified_at,
      });
    }

    // Update user record: is_verified = TRUE, verified_at = NOW(), verification_boc = boc
    const updateRes = await client.query(
      `UPDATE users 
       SET is_verified = TRUE, 
           verified_at = NOW(), 
           verification_boc = $1 
       WHERE id = $2 
       RETURNING id, is_verified, verified_at`,
      [boc.trim(), userId]
    );

    const updatedUser = updateRes.rows[0];

    const verifyCfg = await getAppSettings();
    const adminWallet =
      verifyCfg.verificationReceiverWallet ||
      process.env.ADMIN_RECEIVER_WALLET ||
      process.env.ADMIN_WALLET_ADDRESS ||
      "UQC7H_l-uAuupnB1tplVxMCKeImLbv1vzJhKnVDDJyg9V97v";

    const feeAmount = Number(verifyCfg.walletVerificationFeeTon || 0.05);
    const feeNanoStr = String(Math.round(feeAmount * 1e9));
    const feeLabel = feeAmount.toFixed(4).replace(/\.?0+$/, "");

    // Record in wallet_verifications audit table
    await client.query(
      `INSERT INTO wallet_verifications (user_id, amount_nano, amount_ton, boc, receiver_wallet, sender_wallet, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, NOW())`,
      [userId, feeNanoStr, feeAmount, boc.trim(), adminWallet, senderAddress || null]
    );

    await client.query("COMMIT");

    console.log(`[Verification] User ${userId} successfully verified with ${feeLabel} GRAM BOC proof!`);

    return res.json({
      success: true,
      message: `Account verified successfully! ${feeLabel} GRAM fee verified and withdrawal locks removed.`,
      isVerified: true,
      verifiedAt: updatedUser.verified_at,
    });
  } catch (err: any) {
    await client.query("ROLLBACK");
    console.error("Account verification failed:", err);
    return res.status(500).json({ error: "Failed to process verification proof", details: err?.message });
  } finally {
    client.release();
  }
});

// 3. WITHDRAWAL SUBMISSION VERIFICATION (Enforce 1/day & 5/week)
router.post("/request", async (req, res) => {
  const rawUserId =
    req.telegramUser?.id ||
    req.body.userId ||
    req.headers["x-telegram-user-id"] ||
    req.headers["x-dev-telegram-id"];
  if (!rawUserId) return res.status(400).json({ error: "Missing userId" });
  const userId = rawUserId.toString();

  const { tonAddress, amountTon, tonAmount } = req.body;
  const rawAmount = amountTon !== undefined ? amountTon : tonAmount;
  const parsedAmount = parseFloat(rawAmount);

  if (!tonAddress || typeof tonAddress !== "string" || tonAddress.length < 24) {
    return res.status(400).json({ error: "Invalid TON wallet address" });
  }

  if (isNaN(parsedAmount) || parsedAmount <= 0) {
    return res.status(400).json({ error: "Invalid withdrawal amount" });
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    await client.query("ALTER TABLE users ADD COLUMN IF NOT EXISTS is_payout_frozen BOOLEAN DEFAULT FALSE"); await client.query("ALTER TABLE users ADD COLUMN IF NOT EXISTS is_all_free BOOLEAN DEFAULT FALSE"); const userRes = await client.query(`SELECT id, ton_balance, miner_level, username, first_name, is_banned, ban_reason, risk_score, is_verified, COALESCE(is_payout_frozen, FALSE) AS is_payout_frozen, COALESCE(is_all_free, FALSE) AS is_all_free FROM users WHERE id = $1 FOR UPDATE`, [userId]); const user = userRes.rows[0]; if (!user) { await client.query("ROLLBACK"); return res.status(404).json({ error: "User not found" }); } if (user.is_banned) { await client.query("ROLLBACK"); return res.status(403).json({ error: "Your account is flagged for security violations.", reason: user.ban_reason || "Violation of Fair-Play Security Policy" }); } if (user.is_payout_frozen) { await client.query("ROLLBACK"); return res.status(403).json({ error: "Your withdrawal is temporarily under security review. Please contact support." }); } const isAllFree = Boolean(user.is_all_free); const currentTon = parseFloat(user.ton_balance?.toString() || "0"); if (currentTon < parsedAmount) { await client.query("ROLLBACK"); return res.status(400).json({ error: `Insufficient TON balance. Available: ${currentTon.toFixed(4)} TON, Requested: ${parsedAmount.toFixed(4)} TON` }); } const liveSettings = await getAppSettings(); if (!isAllFree) { if (parsedAmount < 0.001) { await client.query("ROLLBACK"); return res.status(400).json({ error: "Minimum withdrawal amount is 0.001 GRAM" }); } // A. Verify baseline Monetag quota (Monetag is the main/sole ad provider)
    const adCheck = await client.query(
      `SELECT adsgram_count, monetag_count 
       FROM user_daily_ads 
       WHERE user_id = $1 AND ad_date = CURRENT_DATE`,
      [userId]
    );
    const counts = adCheck.rows[0] || { adsgram_count: 0, monetag_count: 0 };
    const adsgramCount = Number(counts.adsgram_count || 0);
    const monetagCount = Number(counts.monetag_count || 0);
    const gateCfg = await getAppSettings();
    const isGateUnlocked = monetagCount >= gateCfg.monetagGateRequired;

    if (!isGateUnlocked) {
      await client.query("ROLLBACK");
      return res.status(403).json({
        error: "Daily ad requirement not met! Watch 4 Monetag ads first.",
      });
    }

    // B. Check Daily Limit (1/day + daily_extra_slots)
    const tracker = await getOrCreateLimitTracker(client, userId);

    const dailyUsageRes = await client.query(
      `SELECT COUNT(*)::INT as count FROM withdrawals 
       WHERE user_id = $1 AND DATE(created_at) = CURRENT_DATE AND status != 'REJECTED'`,
      [userId]
    );
    const dailyUsed = Number(dailyUsageRes.rows[0]?.count || 0);
    const dailyAllowed = 1 + Number(tracker.daily_extra_slots || 0);

    if (dailyUsed >= dailyAllowed) {
      await client.query("ROLLBACK");
      return res.status(429).json({
        error: "Daily withdrawal limit reached (1/day).",
        limitType: "daily",
        progress: `${tracker.daily_break_ads}/30`,
        message: "You have used your daily withdrawal quota. Watch 30 ads to break the limit!",
      });
    }

    // C. Check Weekly Limit (5/week + weekly_extra_slots)
    const weeklyUsageRes = await client.query(
      `SELECT COUNT(*)::INT as count FROM withdrawals 
       WHERE user_id = $1 AND created_at >= DATE_TRUNC('week', CURRENT_DATE) AND status != 'REJECTED'`,
      [userId]
    );
    const weeklyUsed = Number(weeklyUsageRes.rows[0]?.count || 0);
    const weeklyAllowed = 5 + Number(tracker.weekly_extra_slots || 0);

    if (weeklyUsed >= weeklyAllowed) {
      await client.query("ROLLBACK");
      return res.status(429).json({
        error: "Weekly withdrawal limit reached (5/week).",
        limitType: "weekly",
        progress: `${tracker.weekly_break_ads}/150`,
        message: "You have used your weekly limit of 5 withdrawals. Watch 150 ads to break the limit!",
      });
    }

    /* D. User lock, ban, freeze & balance moved above
    const userRes = await client.query(
      `SELECT id, ton_balance, miner_level, username, first_name, is_banned, ban_reason, risk_score, is_verified, COALESCE(is_payout_frozen, FALSE) AS is_payout_frozen FROM users WHERE id = $1 FOR UPDATE`,
      [userId]
    );
    const user = userRes.rows[0];
    if (!user) {
      await client.query("ROLLBACK");
      return res.status(404).json({ error: "User not found" });
    }

    // Block banned users immediately
    if (user.is_banned) {
      await client.query("ROLLBACK");
      return res.status(403).json({
        error: "Your account is flagged for security violations.",
        reason: user.ban_reason || "Violation of Fair-Play Security Policy",
      });
    }
    if (user.is_payout_frozen) { await client.query("ROLLBACK"); return res.status(403).json({ error: "Your withdrawal is temporarily under security review. Please contact support." }); } */ const sharedWalletRes = await client.query("SELECT user_id FROM withdrawals WHERE LOWER(TRIM(ton_address)) = LOWER(TRIM($1)) AND user_id != $2 LIMIT 1", [tonAddress, userId]); if (sharedWalletRes.rows.length > 0) { await pool.query("UPDATE users SET risk_score = LEAST(100, COALESCE(risk_score, 0) + 40) WHERE id = $1", [userId]); await client.query("ROLLBACK"); return res.status(403).json({ error: "This GRAM wallet address is already linked to another account. Multi-accounts are not accepted." }); }
    const friendGate = await getFriendInvitationGate(client, userId);
    const isFirstWithdrawal = friendGate.priorWithdrawals === 0;
    const isFirstTestWithdrawal =
      isFirstWithdrawal && Math.abs(parsedAmount - 0.001) < 0.00005;

    if (!friendGate.isUnlocked) {
      await client.query("ROLLBACK");
      const ruleText =
        friendGate.stage === 1
          ? `Invite ${friendGate.remainingFriends} more unique friend(s) (${friendGate.validFriends}/3) to unlock your 1st withdrawal.`
          : `Invite ${friendGate.remainingFriends} more unique friend(s) (${friendGate.validFriends}/5 total) to unlock your 2nd withdrawal.`;
      return res.status(403).json({
        error: `Friend invitation required: ${ruleText} Multi-accounts are not accepted.`,
        friendGateRequired: true,
        friendGate,
      });
    }

    if (!isFirstTestWithdrawal && parsedAmount < liveSettings.minWithdrawalTon) {
      await client.query("ROLLBACK");
      return res.status(400).json({
        error: isFirstWithdrawal
          ? `Minimum withdrawal is ${liveSettings.minWithdrawalTon} GRAM (or enter 0.001 GRAM for your first-time test payout).`
          : `Minimum withdrawal is ${liveSettings.minWithdrawalTon} GRAM.`,
      });
    }

    /* balance already checked above
    if (currentTon < parsedAmount) {
      await client.query("ROLLBACK");
      return res.status(400).json({
        error: `Insufficient TON balance. Available: ${currentTon.toFixed(4)} TON, Requested: ${parsedAmount.toFixed(4)} TON`,
      });
    }

    */ const userLevel = Number(user.miner_level || 1);
    const tier1Cap = liveSettings.tier1MaxTon || 0.5;
    if (userLevel < 2 && parsedAmount > tier1Cap) {
      await client.query("ROLLBACK");
      return res.status(403).json({
        error: `Level 2 required to withdraw more than ${tier1Cap} TON.`,
        details: {
          currentLevel: userLevel,
          requiredLevel: 2,
          maxWithdrawForLevel: tier1Cap,
          requestedAmount: parsedAmount,
          message:
            "Level 1 miners can withdraw up to 0.50 TON. Upgrade your rig to Level 2 by watching 50 ads in one day to unlock payouts above 0.5 TON!",
        },
      });
    }

    } // E. Deduct balance and create withdrawal
    await client.query(
      `UPDATE users SET ton_balance = ton_balance - $1 WHERE id = $2`,
      [parsedAmount, userId]
    );

    const insertRes = await client.query(
      `INSERT INTO withdrawals (user_id, ton_address, ton_amount, status)
       VALUES ($1, $2, $3, 'PENDING')
       RETURNING id, user_id, ton_address, ton_amount, status, created_at`,
      [userId, tonAddress.trim(), parsedAmount]
    );
    const withdrawal = insertRes.rows[0];

    await client.query("COMMIT");

    // Notification to admin channel with fraud diagnostics
    try {
      await sendAdminWithdrawalCard(withdrawal.id);
    } catch (botErr: any) {
      console.warn("[Bot] Failed to send admin approval card:", botErr.message);
    }

    syncWithdrawalToNotion({
      id: withdrawal.id,
      userId: BigInt(user.id),
      tonAddress: withdrawal.ton_address,
      tonAmount: Number(withdrawal.ton_amount).toFixed(4),
      status: withdrawal.status,
      createdAt: withdrawal.created_at,
    }).catch((err) =>
      console.warn("[Notion] Sync withdrawal notice:", err.message)
    );

    const remainingBal = (currentTon - parsedAmount).toFixed(6);

    return res.json({
      success: true,
      message: "Withdrawal request submitted for admin approval",
      withdrawal: {
        id: withdrawal.id,
        tonAddress: withdrawal.ton_address,
        tonAmount: Number(withdrawal.ton_amount).toFixed(4),
        status: withdrawal.status,
        createdAt: withdrawal.created_at,
      },
      remainingBalance: remainingBal,
    });
  } catch (err) {
    await client.query("ROLLBACK");
    console.error("Withdrawal transaction failed:", err);
    return res.status(500).json({ error: "Withdrawal transaction failed" });
  } finally {
    client.release();
  }
});

// 4. GET Withdrawal History
router.get("/history", async (req, res) => {
  const rawUserId =
    req.telegramUser?.id ||
    req.query.userId ||
    req.headers["x-telegram-user-id"] ||
    req.headers["x-dev-telegram-id"];
  if (!rawUserId) return res.status(400).json({ error: "Missing userId" });
  const userId = rawUserId.toString();

  try {
    const historyRes = await pool.query(
      `SELECT id, ton_address, ton_amount, status, created_at 
       FROM withdrawals 
       WHERE user_id = $1 
       ORDER BY created_at DESC 
       LIMIT 20`,
      [userId]
    );

    return res.json({
      history: historyRes.rows.map((w: any) => ({
        id: w.id,
        tonAddress: w.ton_address,
        tonAmount: Number(w.ton_amount).toFixed(4),
        status: w.status,
        createdAt: w.created_at,
      })),
    });
  } catch (err) {
    console.error("Fetch withdrawal history error:", err);
    return res.status(500).json({ error: "Failed to fetch withdrawal history" });
  }
});

// 5. GET Overall Withdrawal Status (combines gate, limits, level)
router.get("/status", async (req, res) => {
  const rawUserId =
    req.query.userId ||
    req.telegramUser?.id ||
    req.headers["x-telegram-user-id"] ||
    req.headers["x-dev-telegram-id"];
  if (!rawUserId) return res.status(400).json({ error: "Missing userId" });
  const userId = rawUserId.toString();

  const client = await pool.connect();
  try {
    const tracker = await getOrCreateLimitTracker(client, userId);

    const dailyCountRes = await client.query(
      `SELECT COUNT(*)::INT as count FROM withdrawals 
       WHERE user_id = $1 
         AND DATE(created_at) = CURRENT_DATE 
         AND status != 'REJECTED'`,
      [userId.toString()]
    );
    const todayUsed = Number(dailyCountRes.rows[0]?.count || 0);

    const weeklyCountRes = await client.query(
      `SELECT COUNT(*)::INT as count FROM withdrawals 
       WHERE user_id = $1 
         AND created_at >= DATE_TRUNC('week', CURRENT_DATE) 
         AND status != 'REJECTED'`,
      [userId.toString()]
    );
    const weekUsed = Number(weeklyCountRes.rows[0]?.count || 0);

    const dynLimits = await getAppSettings();
    const isAllFree = await getUserAllFreeFlag(client, userId); const maxDailyAllowed = isAllFree ? 9999 : dynLimits.dailyWithdrawLimit + Number(tracker.daily_extra_slots || 0);
    const maxWeeklyAllowed = isAllFree ? 9999 : dynLimits.weeklyWithdrawLimit + Number(tracker.weekly_extra_slots || 0);

    const adCheck = await client.query(
      `SELECT adsgram_count, monetag_count 
       FROM user_daily_ads 
       WHERE user_id = $1 AND ad_date = CURRENT_DATE`,
      [userId.toString()]
    );
    const counts = adCheck.rows[0] || { adsgram_count: 0, monetag_count: 0 };
    const adsgramWatched = Number(counts.adsgram_count || 0);
    const monetagWatched = Number(counts.monetag_count || 0);
    const isGateUnlocked = isAllFree ? true : monetagWatched >= dynLimits.monetagGateRequired;

    const userRes = await client.query(
      `SELECT miner_level FROM users WHERE id = $1`,
      [userId.toString()]
    );
    const userLevel = Number(userRes.rows[0]?.miner_level || 1);
    const canWithdrawOverHalfTon = isAllFree ? true : userLevel >= 2;

    const friendGate = await getFriendInvitationGate(client, userId);

    const canWithdraw =
      (isAllFree || friendGate.isUnlocked) &&
      isGateUnlocked &&
      todayUsed < maxDailyAllowed &&
      weekUsed < maxWeeklyAllowed;

    let blockReason: string | null = null;
    if (!friendGate.isUnlocked) {
      blockReason =
        friendGate.stage === 1
          ? `Friend invitation required: Invite ${friendGate.remainingFriends} more unique friend(s) (${friendGate.validFriends}/3) for your 1st withdrawal. Multi-accounts are not accepted.`
          : `Friend invitation required: Invite ${friendGate.remainingFriends} more unique friend(s) (${friendGate.validFriends}/5 total) for your 2nd withdrawal. Multi-accounts are not accepted.`;
    } else if (!isGateUnlocked) {
      blockReason =
        `Daily withdrawal gate locked: Watch ${dynLimits.monetagGateRequired} Monetag ads today`;
    } else if (todayUsed >= maxDailyAllowed) {
      blockReason = `Daily withdrawal limit reached (${todayUsed}/${maxDailyAllowed}). Watch 30 ads to break limit!`;
    } else if (weekUsed >= maxWeeklyAllowed) {
      blockReason = `Weekly withdrawal limit reached (${weekUsed}/${maxWeeklyAllowed}). Watch 150 ads to break limit!`;
    }

    return res.json({
      success: true,
      daily: {
        used: todayUsed,
        allowed: maxDailyAllowed,
        isLimitReached: isAllFree ? false : todayUsed >= maxDailyAllowed,
        breakAdsWatched: Number(tracker.daily_break_ads || 0),
        breakAdsRequired: 30,
        extraSlotsEarned: Number(tracker.daily_extra_slots || 0),
      },
      weekly: {
        used: weekUsed,
        allowed: maxWeeklyAllowed,
        isLimitReached: isAllFree ? false : weekUsed >= maxWeeklyAllowed,
        breakAdsWatched: Number(tracker.weekly_break_ads || 0),
        breakAdsRequired: 150,
        extraSlotsEarned: Number(tracker.weekly_extra_slots || 0),
      },
      gate: {
        adsgramWatched,
        adsgramRequired: 0,
        monetagWatched,
        monetagRequired: dynLimits.monetagGateRequired,
        isUnlocked: isGateUnlocked,
      },
      level: {
        currentLevel: userLevel,
        canWithdrawOverHalfTon,
        maxWithdrawTon: canWithdrawOverHalfTon ? null : dynLimits.tier1MaxTon,
      },
      friendGate,
      canWithdraw,
      isAllFree, blockReason: isAllFree ? null : blockReason,
    });
  } catch (err) {
    console.error("Fetch withdrawal status error:", err);
    return res.status(500).json({ error: "Failed to fetch withdrawal status" });
  } finally {
    client.release();
  }
});

export default router;
