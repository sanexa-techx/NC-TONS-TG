import { bot } from '../bot/bot.js';
import { getAppSettings, setAppSettings } from '../services/appSettingsService.js';
import { Request, Response } from 'express';
import { prisma, pool, memoryStore } from '../db/db.js';
import { Decimal } from '@prisma/client/runtime/library';
import { isAdmin } from '../config/env.js';

export async function getRewardConfigs(req: Request, res: Response) {
  try {
    const rawConfigs = await prisma.rewardConfig.findMany({
      orderBy: { action_type: 'asc' },
    });
    const configs = rawConfigs.map((c: any) => ({
      actionType: c.action_type || c.actionType,
      displayName: c.display_name || c.displayName || c.action_type || c.actionType,
      ncReward: Number(c.nc_reward !== undefined ? c.nc_reward : c.ncReward),
      tonReward: c.ton_reward !== undefined
        ? (typeof c.ton_reward === 'object' && c.ton_reward.toFixed ? c.ton_reward.toFixed(6) : c.ton_reward.toString())
        : (c.tonReward?.toString() || '0.000000'),
      updatedAt: c.updated_at || c.updatedAt,
      // Provide snake_case for backward compatibility
      action_type: c.action_type || c.actionType,
      display_name: c.display_name || c.displayName || c.action_type || c.actionType,
      nc_reward: Number(c.nc_reward !== undefined ? c.nc_reward : c.ncReward),
      ton_reward: c.ton_reward !== undefined ? c.ton_reward : c.tonReward,
    }));
    return res.json({ configs });
  } catch (err) {
    console.error('Error fetching reward configs:', err);
    return res.status(500).json({ error: 'Failed to fetch reward configs', message: (err as Error).message });
  }
}

export async function updateRewardConfig(req: Request, res: Response) {
  try {
    const actionType = req.body.actionType || req.body.action_type;
    const ncReward = req.body.ncReward !== undefined ? req.body.ncReward : req.body.nc_reward;
    const tonReward = req.body.tonReward !== undefined ? req.body.tonReward : req.body.ton_reward;
    const displayName = req.body.displayName || req.body.display_name;

    if (!actionType || ncReward === undefined || tonReward === undefined || isNaN(Number(ncReward)) || isNaN(Number(tonReward))) {
      return res.status(400).json({ error: 'Missing required fields: actionType, ncReward, tonReward' });
    }

    const updated = await prisma.rewardConfig.upsert({
      where: { action_type: actionType },
      update: {
        nc_reward: Number(ncReward),
        ton_reward: new Decimal(Number(tonReward).toFixed(6)),
        display_name: displayName || undefined,
        updated_at: new Date(),
      },
      create: {
        action_type: actionType,
        display_name: displayName || actionType,
        nc_reward: Number(ncReward),
        ton_reward: new Decimal(Number(tonReward).toFixed(6)),
        updated_at: new Date(),
      },
    });

    return res.json({
      success: true,
      config: {
        actionType: updated.action_type,
        displayName: updated.display_name,
        ncReward: updated.nc_reward,
        tonReward: updated.ton_reward.toFixed(6),
        updatedAt: updated.updated_at,
      },
    });
  } catch (err) {
    console.error('Error updating reward config:', err);
    return res.status(500).json({ error: 'Failed to update reward config', message: (err as Error).message });
  }
}

export async function createAdminMission(req: Request, res: Response) {
  try {
    const adminId = req.telegramUser!.id;
    const {
      title,
      description,
      category,
      taskType,
      actionUrl,
      telegramChatId,
      ncReward,
      tonReward,
      targetUsers,
      priority,
      requiresProof,
      proofInstructions,
      repeatIntervalMinutes,
    } = req.body;

    if (!title || !description || !actionUrl) {
      return res.status(400).json({ error: 'Missing required mission fields' });
    }

    const isScreenshot = taskType === 'screenshot_social' || Boolean(requiresProof);

    const mission = await prisma.dynamicMission.create({
      data: {
        creator_user_id: adminId,
        title,
        description,
        category: category || (isScreenshot ? 'social' : 'telegram'),
        task_type: taskType || (isScreenshot ? 'screenshot_social' : 'telegram_join'),
        action_url: actionUrl,
        telegram_chat_id: telegramChatId || null,
        nc_reward: Number(ncReward || 500),
        ton_reward: new Decimal(Number(tonReward || 0.0005).toFixed(6)),
        target_users: targetUsers ? Number(targetUsers) : null,
        priority: priority !== undefined ? Number(priority) : 10,
        is_active: true,
        requires_proof: isScreenshot,
        proof_instructions: proofInstructions || (isScreenshot ? 'Upload a screenshot showing you followed/subscribed' : null),
      },
    });

    const repeatMins = Math.max(0, Number(repeatIntervalMinutes || 0));
    if (pool && repeatMins > 0) {
      await pool.query('UPDATE dynamic_missions SET repeat_interval_minutes = $1 WHERE id = $2', [repeatMins, mission.id]).catch(() => {});
    }

    return res.json({ success: true, mission });
  } catch (err) {
    console.error('Error creating admin mission:', err);
    return res.status(500).json({ error: 'Failed to create mission', message: (err as Error).message });
  }
}

export async function updateAdminMission(req: Request, res: Response) {
  try {
    const missionId = parseInt(req.params.id, 10);
    const { title, description, actionUrl, telegramChatId, taskType, isActive, priority, ncReward, tonReward, targetUsers, repeatIntervalMinutes } = req.body;

    const data: any = {};
    if (title !== undefined) data.title = title;
    if (description !== undefined) data.description = description;
    if (actionUrl !== undefined) data.action_url = actionUrl;
    if (telegramChatId !== undefined) data.telegram_chat_id = telegramChatId || null;
    if (taskType !== undefined) data.task_type = taskType;
    if (typeof isActive === 'boolean') data.is_active = isActive;
    if (priority !== undefined) data.priority = Number(priority);
    if (ncReward !== undefined) data.nc_reward = Number(ncReward);
    if (tonReward !== undefined) data.ton_reward = new Decimal(Number(tonReward).toFixed(6));
    if (targetUsers !== undefined) data.target_users = targetUsers ? Number(targetUsers) : null;

    const updated = await prisma.dynamicMission.update({
      where: { id: missionId },
      data,
    });

    if (pool && repeatIntervalMinutes !== undefined) {
      await pool.query('UPDATE dynamic_missions SET repeat_interval_minutes = $1 WHERE id = $2', [Math.max(0, Number(repeatIntervalMinutes || 0)), missionId]).catch(() => {});
    }

    return res.json({ success: true, mission: updated });
  } catch (err) {
    console.error('Error updating mission:', err);
    return res.status(500).json({ error: 'Failed to update mission', message: (err as Error).message });
  }
}

export async function getAdminMissions(req: Request, res: Response) {
  try {
    let rawMissions: any[] = [];
    try {
      rawMissions = await prisma.dynamicMission.findMany({
        orderBy: [{ priority: 'desc' }, { created_at: 'desc' }],
      });
    } catch (dbErr) {
      if (pool) {
        const result = await pool.query('SELECT * FROM dynamic_missions ORDER BY priority DESC, created_at DESC');
        rawMissions = result.rows;
      }
    }

    const repeatMap = new Map<number, number>();
    if (pool) {
      try {
        const repRes = await pool.query('SELECT id, COALESCE(repeat_interval_minutes, 0) AS repeat_interval_minutes FROM dynamic_missions');
        for (const r of repRes.rows) {
          repeatMap.set(Number(r.id), Number(r.repeat_interval_minutes || 0));
        }
      } catch (e) {}
    }

    const missions = (rawMissions || []).map((m: any) => ({
      id: m.id,
      title: m.title,
      description: m.description,
      category: m.category,
      taskType: m.task_type || m.taskType,
      actionUrl: m.action_url || m.actionUrl,
      telegramChatId: m.telegram_chat_id || m.telegramChatId,
      ncReward: Number(m.nc_reward !== undefined ? m.nc_reward : m.ncReward),
      tonReward: m.ton_reward instanceof Decimal ? m.ton_reward.toFixed(6) : (Number(m.ton_reward || m.tonReward || 0).toFixed(6)),
      targetUsers: m.target_users !== undefined ? m.target_users : m.targetUsers,
      completedCount: m.completed_count !== undefined ? m.completed_count : (m.completedCount || 0),
      isActive: m.is_active !== undefined ? Boolean(m.is_active) : Boolean(m.isActive),
      priority: m.priority !== undefined ? m.priority : 0,
      requiresProof: Boolean(m.requires_proof || m.requiresProof),
      proofInstructions: m.proof_instructions || m.proofInstructions,
      createdAt: m.created_at || m.createdAt,
      repeatIntervalMinutes: repeatMap.get(Number(m.id)) ?? Number(m.repeat_interval_minutes || 0),
    }));

    return res.json({ success: true, missions });
  } catch (err) {
    console.error('Error fetching admin missions:', err);
    return res.status(500).json({ error: 'Failed to fetch admin missions', message: (err as Error).message });
  }
}

export async function deleteAdminMission(req: Request, res: Response) {
  try {
    const missionId = parseInt(req.params.id, 10);
    if (!missionId || isNaN(missionId)) {
      return res.status(400).json({ error: 'Invalid mission ID' });
    }

    // 1. Delete cascading references in pool
    if (pool) {
      try {
        await pool.query('DELETE FROM task_proof_submissions WHERE mission_id = $1', [missionId]);
      } catch (e) {}
      try {
        await pool.query('DELETE FROM mission_visit_sessions WHERE mission_id = $1', [missionId]);
      } catch (e) {}
      try {
        await pool.query('DELETE FROM mission_visits WHERE mission_id = $1', [missionId]);
      } catch (e) {}
      try {
        await pool.query('DELETE FROM user_mission_claims WHERE mission_id = $1', [missionId]);
      } catch (e) {}
      try {
        await pool.query('DELETE FROM mission_claims WHERE mission_id = $1', [missionId]);
      } catch (e) {}
      try {
        await pool.query('DELETE FROM dynamic_missions WHERE id = $1', [missionId]);
      } catch (e) {}
    }

    // 2. Also delete using prisma
    try {
      if ((prisma as any).taskProofSubmission?.deleteMany) {
        await (prisma as any).taskProofSubmission.deleteMany({ where: { mission_id: missionId } }).catch(() => {});
      }
      if ((prisma as any).missionVisitSession?.deleteMany) {
        await (prisma as any).missionVisitSession.deleteMany({ where: { mission_id: missionId } }).catch(() => {});
      }
      if ((prisma as any).missionClaim?.deleteMany) {
        await (prisma as any).missionClaim.deleteMany({ where: { mission_id: missionId } }).catch(() => {});
      }
      if (prisma.dynamicMission?.delete) {
        await prisma.dynamicMission.delete({
          where: { id: missionId },
        }).catch(() => {});
      }
    } catch (e) {}

    // 3. Fallback for mock memory store
    if (memoryStore && memoryStore.missions) {
      memoryStore.missions = memoryStore.missions.filter((m: any) => m.id !== missionId);
      memoryStore.claims = memoryStore.claims.filter((c: any) => c.mission_id !== missionId);
      memoryStore.taskProofSubmissions = memoryStore.taskProofSubmissions.filter((s: any) => s.mission_id !== missionId);
    }

    return res.json({ success: true, message: `Mission #${missionId} deleted successfully` });
  } catch (err) {
    console.error('Error deleting mission:', err);
    return res.status(500).json({ error: 'Failed to delete mission', message: (err as Error).message });
  }
}

export async function getAdminStats(req: Request, res: Response) {
  try {
    const [totalUsers, activeMissionsCount, pendingWithdrawalsCount] = await Promise.all([
      prisma.user.count(),
      prisma.dynamicMission.count({ where: { is_active: true } }),
      prisma.withdrawal.count({ where: { status: 'PENDING' } }),
    ]);

    return res.json({
      totalUsers,
      activeMissionsCount,
      pendingWithdrawalsCount,
    });
  } catch (err) {
    console.error('Error fetching admin stats:', err);
    return res.status(500).json({ error: 'Failed to fetch stats', message: (err as Error).message });
  }
}

// ==========================================
// 4. DAILY STREAK REWARDS MANAGEMENT
// ==========================================
export async function getDailyStreakConfigs(req: Request, res: Response) {
  try {
    const raw = await prisma.dailyStreakReward.findMany({
      orderBy: { day_number: 'asc' },
    });
    const days = raw.map((d: any) => ({
      dayNumber: d.day_number,
      ncReward: d.nc_reward,
      tonReward: d.ton_reward instanceof Decimal ? d.ton_reward.toFixed(6) : Number(d.ton_reward).toFixed(6),
      batteryBonusPct: d.battery_bonus_pct || 0,
      updatedAt: d.updated_at,
    }));
    return res.json({ days });
  } catch (err: any) {
    console.error('Error fetching daily streak configs:', err);
    return res.status(500).json({ error: 'Failed to fetch daily streak configs', message: err.message });
  }
}

export async function updateDailyStreakConfig(req: Request, res: Response) {
  try {
    const dayNumber = parseInt(req.params.day || req.body.dayNumber, 10);
    const { ncReward, tonReward, batteryBonusPct } = req.body;

    if (isNaN(dayNumber) || ncReward === undefined || tonReward === undefined) {
      return res.status(400).json({ error: 'Missing required fields: dayNumber, ncReward, tonReward' });
    }

    const updated = await prisma.dailyStreakReward.upsert({
      where: { day_number: dayNumber },
      update: {
        nc_reward: Number(ncReward),
        ton_reward: new Decimal(Number(tonReward).toFixed(6)),
        battery_bonus_pct: batteryBonusPct !== undefined ? Number(batteryBonusPct) : 0,
        updated_at: new Date(),
      },
      create: {
        day_number: dayNumber,
        nc_reward: Number(ncReward),
        ton_reward: new Decimal(Number(tonReward).toFixed(6)),
        battery_bonus_pct: batteryBonusPct !== undefined ? Number(batteryBonusPct) : 0,
        updated_at: new Date(),
      },
    });

    return res.json({
      success: true,
      day: {
        dayNumber: updated.day_number,
        ncReward: updated.nc_reward,
        tonReward: updated.ton_reward.toFixed(6),
        batteryBonusPct: updated.battery_bonus_pct,
        updatedAt: updated.updated_at,
      },
    });
  } catch (err: any) {
    console.error('Error updating daily streak config:', err);
    return res.status(500).json({ error: 'Failed to update daily streak config', message: err.message });
  }
}

// ==========================================
// 5. REFERRAL MILESTONES (1, 3, 7, 10)
// ==========================================
export async function getReferralMilestones(req: Request, res: Response) {
  try {
    const raw = await prisma.referralMilestone.findMany({
      orderBy: { target_count: 'asc' },
    });
    const milestones = raw.map((m: any) => ({
      targetCount: m.target_count,
      displayName: m.display_name,
      ncReward: m.nc_reward,
      tonReward: m.ton_reward instanceof Decimal ? m.ton_reward.toFixed(6) : Number(m.ton_reward).toFixed(6),
      updatedAt: m.updated_at,
    }));
    return res.json({ milestones });
  } catch (err: any) {
    console.error('Error fetching referral milestones:', err);
    return res.status(500).json({ error: 'Failed to fetch referral milestones', message: err.message });
  }
}

export async function updateReferralMilestone(req: Request, res: Response) {
  try {
    const targetCount = parseInt(req.params.count || req.body.targetCount, 10);
    const { ncReward, tonReward, displayName } = req.body;

    if (isNaN(targetCount) || ncReward === undefined || tonReward === undefined) {
      return res.status(400).json({ error: 'Missing required fields: targetCount, ncReward, tonReward' });
    }

    const updated = await prisma.referralMilestone.upsert({
      where: { target_count: targetCount },
      update: {
        nc_reward: Number(ncReward),
        ton_reward: new Decimal(Number(tonReward).toFixed(6)),
        display_name: displayName || undefined,
        updated_at: new Date(),
      },
      create: {
        target_count: targetCount,
        display_name: displayName || `${targetCount} Referrals Milestone`,
        nc_reward: Number(ncReward),
        ton_reward: new Decimal(Number(tonReward).toFixed(6)),
        updated_at: new Date(),
      },
    });

    return res.json({
      success: true,
      milestone: {
        targetCount: updated.target_count,
        displayName: updated.display_name,
        ncReward: updated.nc_reward,
        tonReward: updated.ton_reward.toFixed(6),
        updatedAt: updated.updated_at,
      },
    });
  } catch (err: any) {
    console.error('Error updating referral milestone:', err);
    return res.status(500).json({ error: 'Failed to update referral milestone', message: err.message });
  }
}
export async function getPublicAppSettings(_req: Request, res: Response) {
  try {
    return res.json(await getAppSettings());
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Failed to load app settings' });
  }
}

export async function saveAdminAppSettings(req: Request, res: Response) {
  try {
    const body = req.body || {};
    const updated = await setAppSettings({
      uiTheme: body.uiTheme,
      interstitialSeconds: body.interstitialSeconds,
      minWithdrawalTon: body.minWithdrawalTon ?? body.minWithdrawTon,
      walletVerificationFeeTon: body.walletVerificationFeeTon ?? body.verifyFeeTon,
      verificationReceiverWallet: body.verificationReceiverWallet ?? body.adminReceiverWallet,
      ncPer001Ton: body.ncPer001Ton ?? body.swapNcPer001Ton,
      monetagGateRequired: body.monetagGateRequired,
      dailyWithdrawLimit: body.dailyWithdrawLimit,
      weeklyWithdrawLimit: body.weeklyWithdrawLimit,
      tier1MaxTon: body.tier1MaxTon,
      reactionChannel: body.reactionChannel,
      reactionPostId: body.reactionPostId,
      reactionRewardNc: body.reactionRewardNc,
    });
    return res.json({ success: true, settings: updated });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Failed to update app settings' });
  }
}

export async function swapNcToTon(req: Request, res: Response) {
  try {
    const userId = (req as any).telegramUser?.id?.toString() || req.body?.userId?.toString();
    if (!userId) return res.status(401).json({ error: 'Unauthorized' });
    const ncAmount = Math.floor(Number(req.body?.ncAmount || 0));
    if (isNaN(ncAmount) || ncAmount < 1000) return res.status(400).json({ error: 'Minimum swap is 1,000 $NC.' });
    const settings = await getAppSettings();
    const tonCredit = Number(((ncAmount / settings.ncPer001Ton) * 0.01).toFixed(6));
    if (tonCredit <= 0) return res.status(400).json({ error: 'Swap amount is too small.' });
    const userRes = await pool.query('SELECT COALESCE(mined_nc_balance, 0) AS mined_nc_balance, nc_balance, ton_balance FROM users WHERE id = $1', [userId]);
    const user = userRes.rows[0];
    if (!user) return res.status(404).json({ error: 'User not found' });
    const currentMinedNc = parseFloat(user.mined_nc_balance?.toString() || '0');
    if (currentMinedNc < ncAmount) return res.status(400).json({ error: `Insufficient mined $NC balance (${Math.floor(currentMinedNc)} mined NC available). Fuel $NC from missions/daily login can only be used for mining.` });
    const upd = await pool.query(
      `UPDATE users SET mined_nc_balance = COALESCE(mined_nc_balance, 0) - $1, ton_balance = ton_balance + $2 WHERE id = $3 RETURNING COALESCE(mined_nc_balance, 0) AS mined_nc_balance, nc_balance, ton_balance`,
      [ncAmount, tonCredit, userId]
    );
    const row = upd.rows[0];
    return res.json({
      success: true,
      swappedNc: ncAmount,
      receivedTon: tonCredit.toFixed(6),
      newBalances: {
        minedNc: row?.mined_nc_balance?.toString() || String(currentMinedNc - ncAmount),
        nc: row?.nc_balance?.toString() || String(user.nc_balance || 0),
        ton: row?.ton_balance?.toString() || String(tonCredit),
      },
    });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Swap failed' });
  }
}

export async function purchaseShopItem(req: Request, res: Response) {
  try {
    const userId = (req as any).telegramUser?.id?.toString() || req.body?.userId?.toString();
    if (!userId) return res.status(401).json({ error: 'Unauthorized' });
    const itemId = String(req.body?.itemId || '');
    const catalog: Record<string, { costNc: number; label: string }> = {
      refill_nc: { costNc: 100, label: '100% Battery Refill' },
      boost_2x: { costNc: 400, label: '2x Mining Speed Boost' },
      capacity_plus4: { costNc: 600, label: '+4h Battery Capacity' },
    };
    const item = catalog[itemId];
    if (!item) return res.status(400).json({ error: 'Unknown shop item' });
    const userRes = await pool.query('SELECT nc_balance FROM users WHERE id = $1', [userId]);
    const user = userRes.rows[0];
    if (!user) return res.status(404).json({ error: 'User not found' });
    const currentNc = parseFloat(user.nc_balance?.toString() || '0');
    if (currentNc < item.costNc) return res.status(400).json({ error: `Need ${item.costNc} $NC for ${item.label}.` });
    const sql =
      itemId === 'capacity_plus4'
        ? `UPDATE users SET nc_balance = nc_balance - $1, power_capacity_hours = LEAST(24, COALESCE(power_capacity_hours, 8) + 4), power_percentage = 100 WHERE id = $2 RETURNING nc_balance, power_percentage, power_capacity_hours`
        : `UPDATE users SET nc_balance = nc_balance - $1, power_percentage = 100, last_sync_at = NOW() WHERE id = $2 RETURNING nc_balance, power_percentage, power_capacity_hours`;
    const upd = await pool.query(sql, [item.costNc, userId]);
    const row = upd.rows[0];
    return res.json({
      success: true,
      itemId,
      message: `${item.label} activated!`,
      newNcBalance: row?.nc_balance?.toString() || String(currentNc - item.costNc),
      powerPercentage: Number(row?.power_percentage ?? 100),
      powerCapacityHours: Number(row?.power_capacity_hours ?? 8),
    });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Purchase failed' });
  }
}

function escapeHtml(input: string): string { return input.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); } export async function getAdminPlayers(req: Request, res: Response) {
  try {
    await pool.query('ALTER TABLE users ADD COLUMN IF NOT EXISTS total_online_seconds BIGINT DEFAULT 0'); await pool.query('ALTER TABLE users ADD COLUMN IF NOT EXISTS is_payout_frozen BOOLEAN DEFAULT FALSE'); await pool.query('ALTER TABLE users ADD COLUMN IF NOT EXISTS is_all_free BOOLEAN DEFAULT FALSE'); await pool.query('ALTER TABLE user_devices ADD COLUMN IF NOT EXISTS install_id VARCHAR(64) DEFAULT NULL'); const rawSearch = typeof req.query?.search === 'string' ? req.query.search.trim() : ''; const hasSearch = rawSearch.length > 0; const searchLike = `%${rawSearch}%`; const [summaryRes, result] = await Promise.all([pool.query(`WITH dev_counts AS (SELECT d1.user_id, COUNT(DISTINCT d2.user_id)::int AS cnt FROM user_devices d1 JOIN user_devices d2 ON ((d1.device_hash = d2.device_hash AND d1.device_hash NOT LIKE 'nohash:%') OR (d1.install_id IS NOT NULL AND d1.install_id = d2.install_id)) GROUP BY d1.user_id), ip_counts AS (SELECT d1.user_id, COUNT(DISTINCT d2.user_id)::int AS cnt FROM user_devices d1 JOIN user_devices d2 ON d1.ip_address = d2.ip_address WHERE d1.ip_address IS NOT NULL GROUP BY d1.user_id), wallet_counts AS (SELECT w1.user_id, COUNT(DISTINCT w2.user_id)::int AS cnt FROM withdrawals w1 JOIN withdrawals w2 ON LOWER(TRIM(w1.ton_address)) = LOWER(TRIM(w2.ton_address)) WHERE w1.ton_address IS NOT NULL AND w2.user_id != w1.user_id GROUP BY w1.user_id) SELECT COUNT(*)::int AS total, COUNT(*) FILTER (WHERE COALESCE(u.is_verified, FALSE))::int AS verified, COUNT(*) FILTER (WHERE COALESCE(u.is_banned, FALSE))::int AS banned, COUNT(*) FILTER (WHERE COALESCE(u.last_seen_at, u.last_sync_at, u.created_at) >= NOW() - INTERVAL '2 minutes')::int AS online, COUNT(*) FILTER (WHERE COALESCE(u.is_payout_frozen, FALSE))::int AS frozen, COUNT(*) FILTER (WHERE COALESCE(u.is_all_free, FALSE))::int AS all_free, COUNT(*) FILTER (WHERE COALESCE(dc.cnt, 0) > 1 OR COALESCE(wc.cnt, 0) > 0)::int AS red, COUNT(*) FILTER (WHERE NOT (COALESCE(dc.cnt, 0) > 1 OR COALESCE(wc.cnt, 0) > 0) AND COALESCE(ic.cnt, 0) > 1)::int AS yellow, COUNT(*) FILTER (WHERE NOT (COALESCE(dc.cnt, 0) > 1 OR COALESCE(wc.cnt, 0) > 0) AND COALESCE(ic.cnt, 0) <= 1)::int AS green, COUNT(*) FILTER (WHERE COALESCE(u.risk_score, 0) >= 60 OR EXISTS (SELECT 1 FROM user_devices ud WHERE ud.user_id = u.id AND COALESCE(ud.is_emulator, FALSE)))::int AS bot_emu FROM users u LEFT JOIN dev_counts dc ON dc.user_id = u.id LEFT JOIN ip_counts ic ON ic.user_id = u.id LEFT JOIN wallet_counts wc ON wc.user_id = u.id`), pool.query(`SELECT u.id, u.username, u.first_name, u.ton_balance, u.nc_balance, COALESCE(u.mined_nc_balance, 0) AS mined_nc_balance, u.is_verified, u.is_banned, u.ban_reason, COALESCE(u.warning_count, 0) AS warning_count, u.created_at, u.referred_by, (SELECT COUNT(DISTINCT r.id)::int FROM users r WHERE r.id != u.id AND (r.referred_by = u.id OR EXISTS (SELECT 1 FROM referrals ref_t WHERE ref_t.referrer_id = u.id AND ref_t.referee_id = r.id))) AS referral_count, (SELECT COUNT(DISTINCT r.id)::int FROM users r WHERE r.id != u.id AND (r.referred_by = u.id OR EXISTS (SELECT 1 FROM referrals ref_t WHERE ref_t.referrer_id = u.id AND ref_t.referee_id = r.id)) AND NOT COALESCE(r.is_banned, FALSE) AND COALESCE(r.risk_score, 0) < 70 AND (EXISTS (SELECT 1 FROM game_sessions gs WHERE gs.user_id = r.id) OR EXISTS (SELECT 1 FROM user_daily_ads uda WHERE uda.user_id = r.id AND (COALESCE(uda.monetag_count, 0) + COALESCE(uda.adsgram_count, 0)) > 0) OR (r.last_seen_at IS NOT NULL AND (COALESCE(r.mined_nc_balance, 0) > 0 OR COALESCE(r.ton_balance, 0) > 0 OR COALESCE(r.nc_balance, 0) > 2000))) AND NOT EXISTS (SELECT 1 FROM user_devices d1 JOIN user_devices d2 ON d1.device_hash = d2.device_hash WHERE d1.user_id = u.id AND d2.user_id = r.id AND d1.device_hash IS NOT NULL) AND NOT EXISTS (SELECT 1 FROM user_devices d1 JOIN user_devices d2 ON d1.ip_address = d2.ip_address WHERE d1.user_id = u.id AND d2.user_id = r.id AND d1.ip_address IS NOT NULL)) AS valid_referral_count, (SELECT COALESCE(ref.first_name, ref.username, ref.id::text) FROM users ref WHERE ref.id = u.referred_by LIMIT 1) AS referred_by_name, COALESCE(u.last_seen_at, u.last_sync_at, u.created_at) AS last_active_ts, COALESCE(u.total_online_seconds, 0) AS total_online_seconds, COALESCE(u.is_payout_frozen, FALSE) AS is_payout_frozen, COALESCE(u.is_all_free, FALSE) AS is_all_free, (SELECT COUNT(DISTINCT w2.user_id)::int FROM withdrawals w1 JOIN withdrawals w2 ON LOWER(TRIM(w1.ton_address)) = LOWER(TRIM(w2.ton_address)) WHERE w1.user_id = u.id AND w2.user_id != u.id) AS shared_wallet_count, (SELECT COUNT(DISTINCT d2.user_id)::int FROM user_devices d1 JOIN user_devices d2 ON ((d1.device_hash = d2.device_hash AND d1.device_hash NOT LIKE 'nohash:%') OR (d1.install_id IS NOT NULL AND d1.install_id = d2.install_id)) WHERE d1.user_id = u.id) AS device_acct_count, (SELECT COUNT(DISTINCT d2.user_id)::int FROM user_devices d1 JOIN user_devices d2 ON d1.ip_address = d2.ip_address WHERE d1.user_id = u.id AND d1.ip_address IS NOT NULL) AS ip_acct_count, COALESCE(u.risk_score, 0) AS risk_score, u.last_ip_address, EXISTS (SELECT 1 FROM user_devices ud WHERE ud.user_id = u.id AND COALESCE(ud.is_emulator, FALSE)) AS is_bot_or_emu FROM users u ${hasSearch ? "WHERE u.id::text ILIKE $1 OR COALESCE(u.first_name, '') ILIKE $1 OR COALESCE(u.username, '') ILIKE $1" : ""} ORDER BY COALESCE(u.last_seen_at, u.last_sync_at, u.created_at) DESC NULLS LAST LIMIT 500`, hasSearch ? [searchLike] : [])]);
  
    const now = Date.now();
    let verified = 0, online = 0, frozen = 0, allFree = 0, red = 0, yellow = 0, green = 0;
    const players = result.rows.map((r: any) => {
      const devCount = Number(r.device_acct_count || 0);
      const ipCount = Number(r.ip_acct_count || 0);
      const sharedWalletCount = Number(r.shared_wallet_count || 0); const riskColor = (devCount > 1 || sharedWalletCount > 0) ? 'red' : ipCount > 1 ? 'yellow' : 'green'; if (r.is_payout_frozen) frozen++; if (r.is_all_free) allFree++;
      if (riskColor === 'red') red++; else if (riskColor === 'yellow') yellow++; else green++;
      if (r.is_verified) verified++;
      const lastActive = r.last_active_ts;
      const isOnline = lastActive ? (now - new Date(lastActive).getTime()) <= 2 * 60 * 1000 : false;
      if (isOnline) online++;
      return {
        id: String(r.id),
        firstName: r.first_name || '',
        username: r.username || '',
        isVerified: Boolean(r.is_verified),
        isBanned: Boolean(r.is_banned),
        banReason: r.ban_reason || null,
        warningCount: Number(r.warning_count || 0),
        flag: riskColor,
        deviceAccounts: devCount,
        ipAccounts: ipCount,
        isOnline,
        tonBalance: Number(r.ton_balance || 0).toFixed(5), ncBalance: String(r.nc_balance || 0), minedNcBalance: Number(r.mined_nc_balance || 0).toFixed(1), isPayoutFrozen: Boolean(r.is_payout_frozen), isAllFree: Boolean(r.is_all_free), sharedWalletAccounts: sharedWalletCount, lastOnline: lastActive, onlineSeconds: Number(r.total_online_seconds || 0), joinedAt: r.created_at, referralCount: Number(r.referral_count || 0), validReferralCount: Number(r.valid_referral_count || 0), referredBy: r.referred_by ? String(r.referred_by) : null, referredByName: r.referred_by_name || null, riskScore: Number(r.risk_score || 0), isBotOrEmu: Boolean(r.is_bot_or_emu) || Number(r.risk_score || 0) >= 60, lastIp: r.last_ip_address || null,
      };
    });
    const s = summaryRes.rows[0] || {}; return res.json({ summary: { total: Number(s.total || 0), verified: Number(s.verified || 0), banned: Number(s.banned || 0), online: Number(s.online || 0), frozen: Number(s.frozen || 0), allFree: Number(s.all_free || 0), red: Number(s.red || 0), yellow: Number(s.yellow || 0), green: Number(s.green || 0), botEmu: Number(s.bot_emu || 0) }, players });
  } catch (err: any) { return res.status(500).json({ error: err?.message || 'Failed to fetch players' }); }
}

export async function getAdminPlayerReferrals(req: Request, res: Response) { try { const id = String(req.params.id || '').trim(); if (!id) return res.status(400).json({ error: 'Player ID is required' }); const result = await pool.query(`SELECT r.id, r.first_name, r.username, r.ton_balance, r.nc_balance, COALESCE(r.mined_nc_balance, 0) AS mined_nc_balance, r.is_verified, r.is_banned, r.ban_reason, r.created_at, COALESCE(r.last_seen_at, r.last_sync_at, r.created_at) AS last_active_ts, EXISTS (SELECT 1 FROM user_devices d1 JOIN user_devices d2 ON d1.device_hash = d2.device_hash WHERE d1.user_id = $1 AND d2.user_id = r.id AND d1.device_hash IS NOT NULL) AS same_device_as_referrer, EXISTS (SELECT 1 FROM user_devices d1 JOIN user_devices d2 ON d1.ip_address = d2.ip_address WHERE d1.user_id = $1 AND d2.user_id = r.id AND d1.ip_address IS NOT NULL) AS same_ip_as_referrer, (EXISTS (SELECT 1 FROM game_sessions gs WHERE gs.user_id = r.id) OR EXISTS (SELECT 1 FROM user_daily_ads uda WHERE uda.user_id = r.id AND (COALESCE(uda.monetag_count, 0) + COALESCE(uda.adsgram_count, 0)) > 0) OR (r.last_seen_at IS NOT NULL AND (COALESCE(r.mined_nc_balance, 0) > 0 OR COALESCE(r.ton_balance, 0) > 0 OR COALESCE(r.nc_balance, 0) > 2000))) AS is_active_friend FROM users r WHERE r.id != $1 AND (r.referred_by = $1 OR EXISTS (SELECT 1 FROM referrals ref_t WHERE ref_t.referrer_id = $1 AND ref_t.referee_id = r.id)) ORDER BY r.created_at DESC LIMIT 500`, [id]); const now = Date.now(); const referrals = result.rows.map((r: any) => { const lastActive = r.last_active_ts; const isOnline = lastActive ? (now - new Date(lastActive).getTime()) <= 2 * 60 * 1000 : false; return { id: String(r.id), firstName: r.first_name || '', username: r.username || '', tonBalance: Number(r.ton_balance || 0).toFixed(5), ncBalance: String(r.nc_balance || 0), minedNcBalance: Number(r.mined_nc_balance || 0).toFixed(1), isVerified: Boolean(r.is_verified), isBanned: Boolean(r.is_banned), banReason: r.ban_reason || null, isOnline, joinedAt: r.created_at, lastOnline: lastActive, sameDeviceAsReferrer: Boolean(r.same_device_as_referrer), sameIpAsReferrer: Boolean(r.same_ip_as_referrer), isActiveFriend: Boolean(r.is_active_friend) }; }); return res.json({ referrerId: id, totalReferrals: referrals.length, referrals }); } catch (err: any) { return res.status(500).json({ error: err?.message || 'Failed to fetch referred accounts' }); } } export async function getAdminPlayerLinkedAccounts(req: Request, res: Response) { try { const id = String(req.params.id || '').trim(); if (!id) return res.status(400).json({ error: 'Player ID is required' }); await pool.query('ALTER TABLE user_devices ADD COLUMN IF NOT EXISTS install_id VARCHAR(64) DEFAULT NULL'); const result = await pool.query(`WITH target_dev AS ( SELECT device_hash, install_id, ip_address FROM user_devices WHERE user_id = $1 ), target_wal AS ( SELECT LOWER(TRIM(ton_address)) AS addr FROM withdrawals WHERE user_id = $1 AND ton_address IS NOT NULL ), matches AS ( SELECT u.id, u.first_name, u.username, u.ton_balance, u.nc_balance, COALESCE(u.mined_nc_balance, 0) AS mined_nc_balance, u.is_verified, u.is_banned, COALESCE(u.risk_score, 0) AS risk_score, u.created_at, COALESCE(u.last_seen_at, u.last_sync_at, u.created_at) AS last_active_ts, EXISTS ( SELECT 1 FROM user_devices ud JOIN target_dev td ON ud.install_id = td.install_id WHERE ud.user_id = u.id AND td.install_id IS NOT NULL ) AS same_install_id, EXISTS ( SELECT 1 FROM user_devices ud JOIN target_dev td ON ud.device_hash = td.device_hash WHERE ud.user_id = u.id AND td.device_hash IS NOT NULL AND td.device_hash NOT LIKE 'nohash:%' ) AS same_device_hash, EXISTS ( SELECT 1 FROM user_devices ud JOIN target_dev td ON ud.ip_address = td.ip_address WHERE ud.user_id = u.id AND td.ip_address IS NOT NULL ) AS same_ip, EXISTS ( SELECT 1 FROM withdrawals w JOIN target_wal tw ON LOWER(TRIM(w.ton_address)) = tw.addr WHERE w.user_id = u.id ) AS same_wallet, EXISTS ( SELECT 1 FROM user_devices ud WHERE ud.user_id = u.id AND COALESCE(ud.is_emulator, FALSE) ) AS is_bot_or_emu FROM users u WHERE u.id != $1 ) SELECT * FROM matches WHERE same_install_id OR same_device_hash OR same_ip OR same_wallet ORDER BY same_install_id DESC, same_device_hash DESC, same_wallet DESC, created_at DESC LIMIT 100`, [id]); const now = Date.now(); const linked = result.rows.map((r: any) => { const lastActive = r.last_active_ts; const isOnline = lastActive ? (now - new Date(lastActive).getTime()) <= 2 * 60 * 1000 : false; return { id: String(r.id), firstName: r.first_name || '', username: r.username || '', tonBalance: Number(r.ton_balance || 0).toFixed(5), ncBalance: String(r.nc_balance || 0), minedNcBalance: Number(r.mined_nc_balance || 0).toFixed(1), isVerified: Boolean(r.is_verified), isBanned: Boolean(r.is_banned), riskScore: Number(r.risk_score || 0), isBotOrEmu: Boolean(r.is_bot_or_emu) || Number(r.risk_score || 0) >= 60, isOnline, joinedAt: r.created_at, lastOnline: lastActive, sameInstallId: Boolean(r.same_install_id), sameDeviceHash: Boolean(r.same_device_hash), sameIp: Boolean(r.same_ip), sameWallet: Boolean(r.same_wallet), }; }); return res.json({ userId: id, totalLinked: linked.length, linked }); } catch (err: any) { return res.status(500).json({ error: err?.message || 'Failed to fetch linked accounts' }); } } export async function messageAdminPlayer(req: Request, res: Response) { try { const id = req.params.id; const text = String(req.body?.message || '').trim(); if (!text) return res.status(400).json({ error: 'Message text is required' }); if (!bot?.telegram) return res.status(503).json({ error: 'Telegram bot is currently offline' }); await bot.telegram.sendMessage(id, `📩 <b>Message from Admin</b>

${escapeHtml(text)}`, { parse_mode: 'HTML' }); return res.json({ success: true, message: 'Personal message sent via bot!' }); } catch (err: any) { return res.status(500).json({ error: err?.message || 'Failed to send message' }); } } export async function freezeAdminPlayerPayout(req: Request, res: Response) { try { const id = req.params.id; const rawFreeze = req.body?.freeze !== undefined ? req.body.freeze : req.body?.frozen; const freeze = rawFreeze !== undefined ? Boolean(rawFreeze) : true; await pool.query('ALTER TABLE users ADD COLUMN IF NOT EXISTS is_payout_frozen BOOLEAN DEFAULT FALSE'); const upd = await pool.query(`UPDATE users SET is_payout_frozen = $1 WHERE id = $2 RETURNING id, is_payout_frozen`, [freeze, id]); if (!upd.rows[0]) return res.status(404).json({ error: 'Player not found' }); return res.json({ success: true, player: upd.rows[0] }); } catch (err: any) { return res.status(500).json({ error: err?.message || 'Failed to update payout freeze status' }); } } export async function setAdminPlayerAllFree(req: Request, res: Response) { try { const id = req.params.id; const isAllFree = req.body?.isAllFree !== undefined ? Boolean(req.body.isAllFree) : true; await pool.query('ALTER TABLE users ADD COLUMN IF NOT EXISTS is_all_free BOOLEAN DEFAULT FALSE'); await pool.query('ALTER TABLE user_devices ADD COLUMN IF NOT EXISTS install_id VARCHAR(64) DEFAULT NULL'); const upd = await pool.query(`UPDATE users SET is_all_free = $1 WHERE id = $2 RETURNING id, is_all_free`, [isAllFree, id]); if (!upd.rows[0]) return res.status(404).json({ error: 'Player not found' }); try { if (bot?.telegram) { await bot.telegram.sendMessage(id, isAllFree ? '👑 <b>VIP All-Free Unlocked!</b>\n\nAdmin has removed all withdrawal rules &amp; limits for your account. You can now withdraw freely.' : 'ℹ️ <b>Standard Rules Restored</b>\n\nYour account has been returned to standard withdrawal rules.', { parse_mode: 'HTML' }); } } catch {} return res.json({ success: true, player: upd.rows[0] }); } catch (err: any) { return res.status(500).json({ error: err?.message || 'Failed to update All-Free status' }); } } export async function banAdminPlayerCluster(req: Request, res: Response) { try { const id = req.params.id; const banReason = String(req.body?.reason || req.body?.banReason || 'Multi-account / shared wallet cluster ban').trim(); const linked = await pool.query(`SELECT DISTINCT user_id::text AS uid FROM user_devices WHERE device_hash IN (SELECT device_hash FROM user_devices WHERE user_id = $1 AND device_hash IS NOT NULL) UNION SELECT DISTINCT user_id::text AS uid FROM withdrawals WHERE LOWER(TRIM(ton_address)) IN (SELECT LOWER(TRIM(ton_address)) FROM withdrawals WHERE user_id = $1 AND ton_address IS NOT NULL)`, [id]); const ids = Array.from(new Set([String(id), ...linked.rows.map((r: any) => String(r.uid))])).filter((uid) => !isAdmin(uid)); if (ids.length === 0) return res.status(400).json({ error: 'Admin accounts cannot be banned' }); await pool.query(`UPDATE users SET is_banned = TRUE, ban_reason = $1 WHERE id::text = ANY($2::text[])`, [banReason, ids]); return res.json({ success: true, bannedCount: ids.length, bannedIds: ids }); } catch (err: any) { return res.status(500).json({ error: err?.message || 'Failed to ban player cluster' }); } } export async function warnAdminPlayer(req: Request, res: Response) {
  try {
    const id = req.params.id;
    const message = String(req.body?.reason || req.body?.message || 'Fair-play warning from admin.').trim();
    const upd = await pool.query(`UPDATE users SET warning_count = COALESCE(warning_count, 0) + 1 WHERE id = $1 RETURNING id, warning_count`, [id]);
    if (!upd.rows[0]) return res.status(404).json({ error: 'Player not found' });
    try { await bot?.telegram?.sendMessage(id, `⚠️ <b>Warning from Admin</b>\n\n${message}`, { parse_mode: 'HTML' }); } catch {}
    return res.json({ success: true, player: upd.rows[0] });
  } catch (err: any) { return res.status(500).json({ error: err?.message || 'Failed to warn player' }); }
}

export async function banAdminPlayer(req: Request, res: Response) {
  try {
    const id = req.params.id;
    const isBanned = req.body?.ban !== undefined ? Boolean(req.body.ban) : (req.body?.isBanned !== undefined ? Boolean(req.body.isBanned) : true);
    const banReason = String(req.body?.reason || req.body?.banReason || 'Violation of Fair-Play Policy').trim();
    if (isBanned && isAdmin(id)) return res.status(400).json({ error: 'Admin accounts cannot be banned' }); const upd = await pool.query(`UPDATE users SET is_banned = $1, ban_reason = $2 WHERE id = $3 RETURNING id, is_banned, ban_reason`, [isBanned, isBanned ? banReason : null, id]);
    if (!upd.rows[0]) return res.status(404).json({ error: 'Player not found' });
    try { await bot?.telegram?.sendMessage(id, isBanned ? `🚫 <b>Account Banned</b>\n\nReason: ${banReason}` : '✅ <b>Account Unbanned</b>\n\nYour account access has been restored.', { parse_mode: 'HTML' }); } catch {}
    return res.json({ success: true, player: upd.rows[0] });
  } catch (err: any) { return res.status(500).json({ error: err?.message || 'Failed to update ban status' }); }
}

export async function getScheduledMessages(_req: Request, res: Response) {
  try {
    const result = await pool.query(`SELECT * FROM scheduled_bot_messages ORDER BY id DESC`);
    return res.json({ success: true, messages: result.rows });
  } catch (err: any) { return res.status(500).json({ error: err?.message || 'Failed to fetch scheduled messages' }); }
}

export async function createScheduledMessage(req: Request, res: Response) {
  try {
    const b = req.body || {}; const target_chat = b.target_chat ?? b.targetChat; const message_text = b.message_text ?? b.messageText; const interval_minutes = b.interval_minutes ?? b.intervalMinutes; const is_enabled = b.is_enabled ?? b.isEnabled;
    const ins = await pool.query(
      `INSERT INTO scheduled_bot_messages (target_chat, message_text, interval_minutes, is_enabled) VALUES ($1, $2, $3, $4) RETURNING *`,
      [target_chat, message_text, Math.max(1, Number(interval_minutes || 60)), is_enabled !== false]
    );
    return res.json({ success: true, message: ins.rows[0] });
  } catch (err: any) { return res.status(500).json({ error: err?.message || 'Failed to create scheduled message' }); }
}

export async function updateScheduledMessage(req: Request, res: Response) {
  try {
    const id = req.params.id;
    const b = req.body || {}; const target_chat = b.target_chat ?? b.targetChat; const message_text = b.message_text ?? b.messageText; const interval_minutes = b.interval_minutes ?? b.intervalMinutes; const is_enabled = b.is_enabled ?? b.isEnabled;
    const upd = await pool.query(
      `UPDATE scheduled_bot_messages SET target_chat = COALESCE($1, target_chat), message_text = COALESCE($2, message_text), interval_minutes = COALESCE($3, interval_minutes), is_enabled = COALESCE($4, is_enabled) WHERE id = $5 RETURNING *`,
      [target_chat ?? null, message_text ?? null, interval_minutes !== undefined ? Math.max(1, Number(interval_minutes)) : null, is_enabled ?? null, id]
    );
    if (!upd.rows[0]) return res.status(404).json({ error: 'Scheduled message not found' });
    return res.json({ success: true, message: upd.rows[0] });
  } catch (err: any) { return res.status(500).json({ error: err?.message || 'Failed to update scheduled message' }); }
}

export async function deleteScheduledMessage(req: Request, res: Response) {
  try {
    const del = await pool.query(`DELETE FROM scheduled_bot_messages WHERE id = $1 RETURNING id`, [req.params.id]);
    if (!del.rows[0]) return res.status(404).json({ error: 'Scheduled message not found' });
    return res.json({ success: true, deletedId: del.rows[0].id });
  } catch (err: any) { return res.status(500).json({ error: err?.message || 'Failed to delete scheduled message' }); }
}

export async function sendScheduledMessageNow(req: Request, res: Response) {
  try {
    const r = await pool.query(`SELECT * FROM scheduled_bot_messages WHERE id = $1`, [req.params.id]);
    const row = r.rows[0];
    if (!row) return res.status(404).json({ error: 'Scheduled message not found' });
    await bot?.telegram?.sendMessage(row.target_chat, row.message_text, { parse_mode: 'HTML' });
    await pool.query(`UPDATE scheduled_bot_messages SET last_sent_at = NOW() WHERE id = $1`, [row.id]);
    return res.json({ success: true, sentId: row.id });
  } catch (err: any) { return res.status(500).json({ error: err?.message || 'Failed to send scheduled message' }); }
}

export async function verifyChannelReaction(req: Request, res: Response) {
  try {
    const userId = (req as any).telegramUser?.id?.toString() || req.body?.userId?.toString();
    if (!userId) return res.status(401).json({ error: 'Unauthorized' });
    const settings = await getAppSettings();
    const channel = req.body?.chatId || settings.reactionChannel;
    const postId = req.body?.messageId || settings.reactionPostId;
    const r = await pool.query(
      `SELECT emoji FROM channel_reaction_logs WHERE user_id = $1 AND ($2::text IS NULL OR chat_id = $2::text) AND ($3::text IS NULL OR message_id::text = $3::text) ORDER BY created_at DESC LIMIT 1`,
      [userId, channel ? String(channel) : null, postId ? String(postId) : null]
    );
    if (!r.rows[0]) return res.status(400).json({ verified: false, error: 'Reaction not detected yet. Please react to the channel post first.' });
    return res.json({ verified: true, emoji: r.rows[0].emoji, rewardNc: settings.reactionRewardNc || 0 });
  } catch (err: any) { return res.status(500).json({ error: err?.message || 'Failed to verify reaction' }); }
}

