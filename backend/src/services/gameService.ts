import crypto from 'crypto';
import { prisma, pool } from '../db/db.js';
import { Decimal } from '@prisma/client/runtime/library';

export type ValidGameType = 'game_archery' | 'game_candy' | 'game_memory' | 'game_2048' | 'game_carrace' | 'game_tubesort';

export const VALID_GAME_TYPES: ValidGameType[] = ['game_archery', 'game_candy', 'game_memory', 'game_2048', 'game_carrace', 'game_tubesort'];

export const MAX_ARCADE_TICKETS = 6;
export const TICKET_REGEN_SECONDS = 20 * 60;
export const DAILY_QUEST_TARGET = 3;
export const DAILY_QUEST_NC_REWARD = 300;
export const DAILY_QUEST_TON_REWARD = '0.000150';

// Anti-cheat minimum time threshold in seconds (balanced minimums)
export const TIMING_THRESHOLDS: Record<ValidGameType, number> = {
  game_memory: 8,
  game_carrace: 25,
  game_2048: 18,
  game_tubesort: 12,
  game_archery: 8,
  game_candy: 8,
};

export const STAR_THRESHOLDS: Record<ValidGameType, { s2: number; s3: number }> = {
  game_archery: { s2: 500, s3: 900 },
  game_candy: { s2: 900, s3: 1500 },
  game_2048: { s2: 1600, s3: 2400 },
  game_tubesort: { s2: 12, s3: 18 },
  game_memory: { s2: 240, s3: 320 },
  game_carrace: { s2: 450, s3: 800 },
};

const DEFAULT_REWARDS: Record<ValidGameType, { nc: number; ton: Decimal }> = {
  game_memory: { nc: 45, ton: new Decimal('0.000015') },
  game_2048: { nc: 60, ton: new Decimal('0.000020') },
  game_carrace: { nc: 50, ton: new Decimal('0.000025') },
  game_tubesort: { nc: 55, ton: new Decimal('0.000020') },
  game_archery: { nc: 65, ton: new Decimal('0.000025') },
  game_candy: { nc: 70, ton: new Decimal('0.000025') },
};

export interface ArcadeStatus {
  tickets: number;
  maxTickets: number;
  nextRegenSec: number;
  playedToday: string[];
  dailyQuestTarget: number;
  dailyQuestClaimed: boolean;
  dailyQuestReward: { nc: number; ton: string };
  bestScores: Record<string, number>;
}

let arcadeTableEnsured = false;

export async function ensureArcadeTable(): Promise<void> {
  if (arcadeTableEnsured) return;
  await pool.query(`
    CREATE TABLE IF NOT EXISTS user_arcade_state (
      user_id BIGINT PRIMARY KEY,
      tickets INT NOT NULL DEFAULT 6,
      last_regen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      played_today_date DATE NOT NULL DEFAULT CURRENT_DATE,
      played_today_games TEXT NOT NULL DEFAULT '[]',
      daily_quest_claimed BOOLEAN NOT NULL DEFAULT FALSE,
      best_scores JSONB NOT NULL DEFAULT '{}'::jsonb,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);
  arcadeTableEnsured = true;
}

function getTodayDateStr(): string {
  return new Date().toISOString().slice(0, 10);
}

function parsePlayedToday(raw: unknown): string[] {
  if (Array.isArray(raw)) return raw.filter((x): x is string => typeof x === 'string');
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
    } catch {
      return [];
    }
  }
  return [];
}

function parseBestScores(raw: unknown): Record<string, number> {
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    const out: Record<string, number> = {};
    for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
      const n = Number(v);
      if (Number.isFinite(n)) out[k] = n;
    }
    return out;
  }
  return {};
}

export async function getOrSyncArcadeState(userId: bigint): Promise<ArcadeStatus> {
  await ensureArcadeTable();

  const uid = userId.toString();
  await pool.query(
    `INSERT INTO user_arcade_state (user_id, tickets, last_regen_at, played_today_date, played_today_games, daily_quest_claimed, best_scores, updated_at)
     VALUES ($1, $2, NOW(), CURRENT_DATE, '[]', FALSE, '{}'::jsonb, NOW())
     ON CONFLICT (user_id) DO NOTHING`,
    [uid, MAX_ARCADE_TICKETS]
  );

  const res = await pool.query(
    `SELECT user_id, tickets, last_regen_at, played_today_date, played_today_games, daily_quest_claimed, best_scores
     FROM user_arcade_state
     WHERE user_id = $1`,
    [uid]
  );

  const row = res.rows[0];
  let tickets = Math.max(0, Math.min(MAX_ARCADE_TICKETS, Number(row.tickets ?? MAX_ARCADE_TICKETS)));
  let lastRegenAt = row.last_regen_at ? new Date(row.last_regen_at) : new Date();
  let playedToday = parsePlayedToday(row.played_today_games);
  let dailyQuestClaimed = Boolean(row.daily_quest_claimed);
  const bestScores = parseBestScores(row.best_scores);

  const todayStr = getTodayDateStr();
  const rowDateStr = row.played_today_date instanceof Date
    ? row.played_today_date.toISOString().slice(0, 10)
    : String(row.played_today_date || '').slice(0, 10);

  let needsUpdate = false;

  // Reset daily quest progress when date rolls over
  if (rowDateStr !== todayStr) {
    playedToday = [];
    dailyQuestClaimed = false;
    needsUpdate = true;
  }

  // Auto-regenerate 1 ticket per TICKET_REGEN_SECONDS (20 min) up to MAX_ARCADE_TICKETS (6)
  const nowMs = Date.now();
  const lastRegenMs = lastRegenAt.getTime();
  let nextRegenSec = 0;

  if (tickets < MAX_ARCADE_TICKETS) {
    const elapsedSec = Math.max(0, Math.floor((nowMs - lastRegenMs) / 1000));
    const gained = Math.floor(elapsedSec / TICKET_REGEN_SECONDS);
    if (gained > 0) {
      tickets = Math.min(MAX_ARCADE_TICKETS, tickets + gained);
      if (tickets >= MAX_ARCADE_TICKETS) {
        lastRegenAt = new Date(nowMs);
      } else {
        lastRegenAt = new Date(lastRegenMs + gained * TICKET_REGEN_SECONDS * 1000);
      }
      needsUpdate = true;
    }

    if (tickets < MAX_ARCADE_TICKETS) {
      const remElapsed = Math.max(0, Math.floor((nowMs - lastRegenAt.getTime()) / 1000));
      nextRegenSec = Math.max(1, TICKET_REGEN_SECONDS - remElapsed);
    }
  } else {
    lastRegenAt = new Date(nowMs);
  }

  if (needsUpdate) {
    await pool.query(
      `UPDATE user_arcade_state
       SET tickets = $2,
           last_regen_at = $3,
           played_today_date = CURRENT_DATE,
           played_today_games = $4,
           daily_quest_claimed = $5,
           updated_at = NOW()
       WHERE user_id = $1`,
      [uid, tickets, lastRegenAt.toISOString(), JSON.stringify(playedToday), dailyQuestClaimed]
    );
  }

  return {
    tickets,
    maxTickets: MAX_ARCADE_TICKETS,
    nextRegenSec,
    playedToday,
    dailyQuestTarget: DAILY_QUEST_TARGET,
    dailyQuestClaimed,
    dailyQuestReward: { nc: DAILY_QUEST_NC_REWARD, ton: DAILY_QUEST_TON_REWARD },
    bestScores,
  };
}

export class GameService {
  /**
   * Returns current Arcade ticket count, regen timer, daily quest status, and personal best scores
   */
  static async getArcadeStatus(userId: bigint): Promise<ArcadeStatus> {
    return getOrSyncArcadeState(userId);
  }

  /**
   * Grants +2 Arcade Tickets after watching a rewarded ad (capped at MAX_ARCADE_TICKETS = 6)
   */
  static async refillTicketsWithAd(userId: bigint): Promise<ArcadeStatus> {
    const current = await getOrSyncArcadeState(userId);
    const nextTickets = Math.min(MAX_ARCADE_TICKETS, current.tickets + 2);
    const uid = userId.toString();

    await pool.query(
      `UPDATE user_arcade_state
       SET tickets = $2,
           last_regen_at = CASE WHEN $2 >= $3 THEN NOW() ELSE last_regen_at END,
           updated_at = NOW()
       WHERE user_id = $1`,
      [uid, nextTickets, MAX_ARCADE_TICKETS]
    );

    return getOrSyncArcadeState(userId);
  }

  /**
   * Claims the daily 3-game quest reward (+300 Fuel NC & +0.000150 GRAM) once 3 different games are played today
   */
  static async claimDailyQuest(userId: bigint): Promise<{
    success: boolean;
    reward: { nc: number; ton: string };
    newBalances: { nc: string; ton: string; nc_balance: string; ton_balance: string };
    arcadeStatus: ArcadeStatus;
  }> {
    const current = await getOrSyncArcadeState(userId);
    if (current.dailyQuestClaimed) {
      throw new Error('Daily arcade quest already claimed today.');
    }
    if (current.playedToday.length < DAILY_QUEST_TARGET) {
      throw new Error(
        `Play ${DAILY_QUEST_TARGET} different arcade games today to claim (${current.playedToday.length}/${DAILY_QUEST_TARGET}).`
      );
    }

    const uid = userId.toString();
    await pool.query(
      `UPDATE user_arcade_state
       SET daily_quest_claimed = TRUE,
           updated_at = NOW()
       WHERE user_id = $1`,
      [uid]
    );

    const tonDec = new Decimal(DAILY_QUEST_TON_REWARD);
    const updatedUser = await prisma.user.update({
      where: { id: userId },
      data: {
        nc_balance: { increment: BigInt(DAILY_QUEST_NC_REWARD) },
        ton_balance: { increment: tonDec },
      },
    });

    const newNcBal = updatedUser.nc_balance.toString();
    const newTonBal = updatedUser.ton_balance instanceof Decimal
      ? updatedUser.ton_balance.toFixed(6)
      : Number(updatedUser.ton_balance).toFixed(6);

    const arcadeStatus = await getOrSyncArcadeState(userId);

    return {
      success: true,
      reward: { nc: DAILY_QUEST_NC_REWARD, ton: DAILY_QUEST_TON_REWARD },
      newBalances: {
        nc: newNcBal,
        ton: newTonBal,
        nc_balance: newNcBal,
        ton_balance: newTonBal,
      },
      arcadeStatus,
    };
  }

  /**
   * Starts a new game session, deducts 1 arcade ticket, and stores it in game_sessions
   */
  static async startSession(
    userId: bigint,
    gameType: string
  ): Promise<{ sessionId: string; arcadeStatus: ArcadeStatus }> {
    if (!VALID_GAME_TYPES.includes(gameType as ValidGameType)) {
      throw new Error(`Invalid gameType '${gameType}'. Must be one of: ${VALID_GAME_TYPES.join(', ')}`);
    }

    const current = await getOrSyncArcadeState(userId);
    if (current.tickets <= 0) {
      throw new Error('Out of Arcade Tickets! Wait for recharge or watch a quick ad for +2 tickets.');
    }

    const uid = userId.toString();
    const nextTickets = current.tickets - 1;
    await pool.query(
      `UPDATE user_arcade_state
       SET tickets = $2,
           last_regen_at = CASE WHEN $3 = $4 THEN NOW() ELSE last_regen_at END,
           updated_at = NOW()
       WHERE user_id = $1`,
      [uid, nextTickets, current.tickets, MAX_ARCADE_TICKETS]
    );

    const sessionId = crypto.randomUUID ? crypto.randomUUID() : crypto.randomBytes(24).toString('hex');
    const startedAt = new Date();

    await prisma.gameSession.create({
      data: {
        id: sessionId,
        user_id: userId,
        game_type: gameType,
        status: 'ACTIVE',
        started_at: startedAt,
      },
    });

    const arcadeStatus = await getOrSyncArcadeState(userId);

    return { sessionId, arcadeStatus };
  }

  /**
   * Finishes an active game round, enforces anti-cheat thresholds, computes 3-star rewards, updates daily quest & personal bests, and awards tokens
   */
  static async finishSession(
    userId: bigint,
    sessionId: string,
    score: number,
    movesCount?: number
  ): Promise<{
    success: boolean;
    stars: number;
    multiplier: number;
    isNewBest: boolean;
    reward: { nc: number; ton: string };
    newBalances: { nc: string; ton: string; nc_balance?: string; ton_balance?: string };
    ncAwarded: number;
    tonAwarded: string;
    newNcBalance: string;
    newTonBalance: string;
    arcadeStatus: ArcadeStatus;
  }> {
    const session = await prisma.gameSession.findUnique({
      where: { id: sessionId },
    });

    if (!session) {
      throw new Error('Invalid or expired game session');
    }

    if (session.user_id.toString() !== userId.toString()) {
      throw new Error('Session does not belong to the authenticated user');
    }

    if (session.status !== 'ACTIVE') {
      throw new Error('Game session is already finished or closed');
    }

    const safeScore = Math.max(0, Math.floor(score));

    // Invalidate session immediately to prevent replay attacks
    await prisma.gameSession.update({
      where: { id: sessionId },
      data: {
        status: 'COMPLETED',
        finished_at: new Date(),
        score: safeScore,
      },
    });

    const now = Date.now();
    const startedTime = new Date(session.started_at).getTime();
    const elapsedSeconds = (now - startedTime) / 1000;

    const gameType = session.game_type as ValidGameType;
    const minThresholdSec = TIMING_THRESHOLDS[gameType] ?? 8;

    if (elapsedSeconds < minThresholdSec) {
      throw new Error(
        `Round completed too quickly (${elapsedSeconds.toFixed(1)}s < ${minThresholdSec}s). Anti-cheat triggered.`
      );
    }

    let effectiveMetric = safeScore;
    if (gameType === 'game_tubesort') {
      const effectiveMoves = movesCount !== undefined ? movesCount : score;
      if (effectiveMoves < 6) {
        throw new Error(
          `Insufficient moves count (${effectiveMoves} < 6). Anti-cheat triggered.`
        );
      }
      effectiveMetric = effectiveMoves;
    }

    // Compute 3-star tier (1★ = 1.0x, 2★ = 1.5x, 3★ = 2.2x)
    const threshold = STAR_THRESHOLDS[gameType];
    let stars = 1;
    let multiplier = 1.0;
    if (threshold) {
      if (effectiveMetric >= threshold.s3) {
        stars = 3;
        multiplier = 2.2;
      } else if (effectiveMetric >= threshold.s2) {
        stars = 2;
        multiplier = 1.5;
      }
    }

    // Query current rates from reward_configs for this specific game type
    const config = await prisma.rewardConfig.findUnique({
      where: { action_type: gameType },
    });

    const baseNc = config ? config.nc_reward : DEFAULT_REWARDS[gameType].nc;
    const baseTon = config
      ? (config.ton_reward instanceof Decimal ? config.ton_reward : new Decimal(config.ton_reward))
      : DEFAULT_REWARDS[gameType].ton;

    const ncReward = Math.round(baseNc * multiplier);
    const tonReward = baseTon.mul(new Decimal(multiplier.toString()));
    const tonRewardStr = tonReward.toFixed(6);

    // Atomically credit nc_balance and ton_balance to user
    const updatedUser = await prisma.user.update({
      where: { id: userId },
      data: {
        nc_balance: { increment: BigInt(ncReward) },
        ton_balance: { increment: new Decimal(tonRewardStr) },
      },
    });

    const newNcBal = updatedUser.nc_balance.toString();
    const newTonBal = updatedUser.ton_balance instanceof Decimal
      ? updatedUser.ton_balance.toFixed(6)
      : Number(updatedUser.ton_balance).toFixed(6);

    // Update played_today_games and best_scores in user_arcade_state
    const currentState = await getOrSyncArcadeState(userId);
    const nextPlayedToday = currentState.playedToday.includes(gameType)
      ? currentState.playedToday
      : [...currentState.playedToday, gameType];

    const prevBest = Number(currentState.bestScores[gameType] ?? 0);
    const isNewBest = safeScore > prevBest;
    const nextBestScores = {
      ...currentState.bestScores,
      ...(isNewBest ? { [gameType]: safeScore } : {}),
    };

    const uid = userId.toString();
    await pool.query(
      `UPDATE user_arcade_state
       SET played_today_date = CURRENT_DATE,
           played_today_games = $2,
           best_scores = $3::jsonb,
           updated_at = NOW()
       WHERE user_id = $1`,
      [uid, JSON.stringify(nextPlayedToday), JSON.stringify(nextBestScores)]
    );

    const arcadeStatus = await getOrSyncArcadeState(userId);

    return {
      success: true,
      stars,
      multiplier,
      isNewBest,
      reward: {
        nc: ncReward,
        ton: tonRewardStr,
      },
      newBalances: {
        nc: newNcBal,
        ton: newTonBal,
        nc_balance: newNcBal,
        ton_balance: newTonBal,
      },
      ncAwarded: ncReward,
      tonAwarded: tonRewardStr,
      newNcBalance: newNcBal,
      newTonBalance: newTonBal,
      arcadeStatus,
    };
  }
}
