import { getAppSettings, setAppSettings } from '../services/appSettingsService.js';
import { Request, Response } from 'express';
import { prisma, pool, memoryStore } from '../db/db.js';
import { Decimal } from '@prisma/client/runtime/library';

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

    return res.json({ success: true, mission });
  } catch (err) {
    console.error('Error creating admin mission:', err);
    return res.status(500).json({ error: 'Failed to create mission', message: (err as Error).message });
  }
}

export async function updateAdminMission(req: Request, res: Response) {
  try {
    const missionId = parseInt(req.params.id, 10);
    const { isActive, priority, ncReward, tonReward, targetUsers } = req.body;

    const data: any = {};
    if (typeof isActive === 'boolean') data.is_active = isActive;
    if (priority !== undefined) data.priority = Number(priority);
    if (ncReward !== undefined) data.nc_reward = Number(ncReward);
    if (tonReward !== undefined) data.ton_reward = new Decimal(Number(tonReward).toFixed(6));
    if (targetUsers !== undefined) data.target_users = targetUsers ? Number(targetUsers) : null;

    const updated = await prisma.dynamicMission.update({
      where: { id: missionId },
      data,
    });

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
    const { uiTheme, interstitialSeconds, minWithdrawalTon, walletVerificationFeeTon, ncPer001Ton } = req.body || {};
    const updated = await setAppSettings({ uiTheme, interstitialSeconds, minWithdrawalTon, walletVerificationFeeTon, ncPer001Ton });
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
    const userRes = await pool.query('SELECT nc_balance, ton_balance FROM users WHERE id = $1', [userId]);
    const user = userRes.rows[0];
    if (!user) return res.status(404).json({ error: 'User not found' });
    const currentNc = parseFloat(user.nc_balance?.toString() || '0');
    if (currentNc < ncAmount) return res.status(400).json({ error: `Insufficient $NC balance (${Math.floor(currentNc)} NC available).` });
    const upd = await pool.query(
      `UPDATE users SET nc_balance = nc_balance - $1, ton_balance = ton_balance + $2, updated_at = NOW() WHERE id = $3 RETURNING nc_balance, ton_balance`,
      [ncAmount, tonCredit, userId]
    );
    const row = upd.rows[0];
    return res.json({
      success: true,
      swappedNc: ncAmount,
      receivedTon: tonCredit.toFixed(6),
      newBalances: { nc: row?.nc_balance?.toString() || String(currentNc - ncAmount), ton: row?.ton_balance?.toString() || String(tonCredit) },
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
        ? `UPDATE users SET nc_balance = nc_balance - $1, power_capacity_hours = LEAST(24, COALESCE(power_capacity_hours, 8) + 4), power_percentage = 100, updated_at = NOW() WHERE id = $2 RETURNING nc_balance, power_percentage, power_capacity_hours`
        : `UPDATE users SET nc_balance = nc_balance - $1, power_percentage = 100, last_sync_at = NOW(), updated_at = NOW() WHERE id = $2 RETURNING nc_balance, power_percentage, power_capacity_hours`;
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

