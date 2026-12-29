import {
  MiningState,
  Mission,
  RewardConfig,
  UserProfile,
  WithdrawalRecord,
  GameFinishResponse,
  PromoCode,
  PromoRedeemResponse,
  OnlineStats,
  FriendStatsResponse,
  FriendClaimResponse,
  DailyStreakStatusResponse,
  DailyStreakClaimResponse,
  DailyAdStatusResponse,
  WithdrawalStatusResponse,
  LevelStatusResponse,
  LevelUpgradeResponse,
} from '../types/index.js';
import { getCachedFingerprint, getDeviceFingerprint } from '../utils/fingerprint.js';

/**
 * Automatically detects the authentic Telegram User identity from:
 * 1. window.Telegram.WebApp.initDataUnsafe.user (Official Telegram Mini App context)
 * 2. URL search params (?userId=... / ?tg_id=... / ?id=...)
 * 3. Cached session from previous login in localStorage
 * 4. Safe fallback
 */
export function getDetectedUser(): { id: string; username: string; firstName: string; photoUrl?: string } | null {
  if (typeof window === 'undefined') {
    return null;
  }

  // 1. Telegram WebApp SDK
  try {
    const tgUser = (window as any).Telegram?.WebApp?.initDataUnsafe?.user;
    if (tgUser?.id) {
      const id = String(tgUser.id);
      const username = tgUser.username || '';
      const firstName = tgUser.first_name || 'Miner';
      const photoUrl = tgUser.photo_url || '';
      localStorage.setItem('nctons_user_id', id);
      if (username) localStorage.setItem('nctons_username', username);
      if (firstName) localStorage.setItem('nctons_first_name', firstName);
      if (photoUrl) localStorage.setItem('nctons_photo_url', photoUrl);
      return { id, username, firstName, photoUrl };
    }
  } catch (err) {
    console.warn('[Telegram SDK] User read note:', err);
  }

  // 2. URL query parameters (e.g. ?userId=123456789 or ?tg_id=...)
  try {
    const params = new URLSearchParams(window.location.search);
    const urlId = params.get('userId') || params.get('tg_id') || params.get('id');
    if (urlId) {
      const cleanId = urlId.replace(/[^0-9]/g, '');
      if (cleanId && cleanId !== '9990001') {
        const username = params.get('username') || '';
        const firstName = params.get('firstName') || 'Miner';
        const photoUrl = params.get('photoUrl') || '';
        localStorage.setItem('nctons_user_id', cleanId);
        if (username) localStorage.setItem('nctons_username', username);
        if (firstName) localStorage.setItem('nctons_first_name', firstName);
        if (photoUrl) localStorage.setItem('nctons_photo_url', photoUrl);
        return { id: cleanId, username, firstName, photoUrl };
      }
    }
  } catch {}

  // 3. Cached session in localStorage (excluding legacy mock ID 9990001)
  const savedId = localStorage.getItem('nctons_user_id') || localStorage.getItem('nctons_telegram_user_id');
  if (savedId && savedId !== '9990001') {
    return {
      id: savedId,
      username: localStorage.getItem('nctons_username') || localStorage.getItem('nctons_telegram_username') || '',
      firstName: localStorage.getItem('nctons_first_name') || localStorage.getItem('nctons_telegram_first_name') || 'Miner',
      photoUrl: localStorage.getItem('nctons_photo_url') || '',
    };
  }

  // Clear legacy mock ID from localStorage if found
  if (savedId === '9990001') {
    localStorage.removeItem('nctons_user_id');
    localStorage.removeItem('nctons_telegram_user_id');
    localStorage.removeItem('nctons_username');
    localStorage.removeItem('nctons_first_name');
  }

  // 4. Safe persistent fallback for standalone browser & preview testing
  const fallbackId = '123456789';
  localStorage.setItem('nctons_user_id', fallbackId);
  return {
    id: fallbackId,
    username: 'miner_demo',
    firstName: 'Miner',
    photoUrl: '',
  };
}

/**
 * Ensures header values only contain Byte / ISO-8859-1 characters (code points 0-255).
 * Emojis and unicode characters are encoded so window.fetch never throws a TypeError.
 */
function sanitizeHeader(val: string | number | null | undefined): string {
  if (val === null || val === undefined) return '';
  const str = String(val);
  return str.replace(/[^\x00-\xFF]/gu, (char) => encodeURIComponent(char));
}

export function getAuthHeaders(): Record<string, string> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };

  const tgWebApp = (window as any).Telegram?.WebApp;
  const initData = tgWebApp?.initData;
  const user = getDetectedUser();

  if (initData) {
    headers['Authorization'] = sanitizeHeader(`tma ${initData}`);
  }

  // Automatically attach detected user identity headers for authentication & authorization
  if (user?.id) {
    headers['X-Telegram-User-Id'] = sanitizeHeader(user.id);
    if (user.username) headers['X-Telegram-Username'] = sanitizeHeader(user.username);
    if (user.firstName) headers['X-Telegram-First-Name'] = sanitizeHeader(user.firstName);
    headers['X-Dev-Telegram-Id'] = sanitizeHeader(user.id);
    headers['X-Dev-Username'] = sanitizeHeader(user.username || user.firstName);
  }

  // Attach hardware fingerprint headers for anti-fraud validation
  const fp = getCachedFingerprint();
  if (fp) {
    headers['X-Device-Hash'] = sanitizeHeader(fp.deviceHash);
    headers['X-Install-Id'] = sanitizeHeader(fp.installId);
    headers['X-Canvas-Hash'] = sanitizeHeader(fp.canvasHash);
    headers['X-Webgl-Renderer'] = sanitizeHeader(fp.webglRenderer);
    headers['X-Is-Automation'] = String(fp.isAutomation);
  }

  return headers;
}

if (typeof window !== 'undefined') {
  getDeviceFingerprint().catch((e) => console.warn('[Fingerprint] init note:', e));
}

async function handleResponse<T>(res: Response): Promise<T> {
  const text = await res.text();
  let data: any = null;
  if (text && text.trim().length > 0) {
    try {
      data = JSON.parse(text);
    } catch {
      data = { message: text };
    }
  } else {
    data = {};
  }
  if (!res.ok) {
    throw new Error(data?.message || data?.error || `Request failed with status ${res.status}`);
  }
  return data as T;
}

export const api = {
  // Auth
  async verifyAuth(): Promise<{ user: UserProfile; mining: MiningState; botUsername?: string }> {
    const tgWebApp = (window as any).Telegram?.WebApp;
    const initData = tgWebApp?.initData || '';
    const user = getDetectedUser();
    const photoUrl = user?.photoUrl || tgWebApp?.initDataUnsafe?.user?.photo_url || localStorage.getItem('nctons_photo_url') || '';
    const res = await fetch('/api/auth/verify', {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify({
        initData,
        userId: user?.id,
        firstName: user?.firstName,
        username: user?.username,
        photoUrl: photoUrl || undefined,
      }),
    });
    const data = await handleResponse<{ user: UserProfile; mining: MiningState }>(res);
    if (data?.user?.photoUrl) {
      localStorage.setItem('nctons_photo_url', data.user.photoUrl);
    } else if (photoUrl) {
      data.user.photoUrl = photoUrl;
    }
    return data;
  },

  // User Profile
  async getUserProfile(userId?: string): Promise<UserProfile> {
    const url = userId ? `/api/user/profile/${userId}` : '/api/user/profile';
    const res = await fetch(url, {
      headers: getAuthHeaders(),
    });
    return handleResponse(res);
  },

  // Mining
  async syncMining(): Promise<MiningState> {
    const res = await fetch('/api/mining/sync', {
      method: 'POST',
      headers: getAuthHeaders(),
    });
    return handleResponse(res);
  },

  async rechargePower(method: 'nc' | 'ad'): Promise<{ success: boolean; message: string; mining: MiningState }> {
    const res = await fetch('/api/mining/recharge', {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify({ method }),
    });
    return handleResponse(res);
  },

  // Arcade Mini-Games
  async startGame(
    gameType: 'game_memory' | 'game_2048' | 'game_carrace' | 'game_tubesort' | 'game_archery' | 'game_candy'
  ): Promise<{ sessionId: string }> {
    const res = await fetch('/api/game/start', {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify({ gameType }),
    });
    return handleResponse(res);
  },

  async finishGame(
    sessionId: string,
    score: number,
    movesCount?: number
  ): Promise<GameFinishResponse> {
    const res = await fetch('/api/game/finish', {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify({ sessionId, score, movesCount }),
    });
    return handleResponse(res);
  },

  // Missions
  async getAvailableMissions(): Promise<{ missions: Mission[] }> {
    const res = await fetch('/api/missions/available', {
      headers: getAuthHeaders(),
    });
    return handleResponse(res);
  },

  async startMission(
    missionId: number
  ): Promise<{ success: boolean; missionId: number; startedAt: string; requiredEngagementSeconds: number }> {
    const res = await fetch('/api/missions/start', {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify({ missionId }),
    });
    return handleResponse(res);
  },

  async claimMission(
    missionId: number
  ): Promise<{ success: boolean; ncAwarded: number; tonAwarded: string; newNcBalance: string; newTonBalance: string }> {
    const res = await fetch('/api/missions/claim', {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify({ missionId }),
    });
    return handleResponse(res);
  },

  async startVisitMission(
    missionId: number,
    userId?: string | number
  ): Promise<{ success: boolean; minStaySeconds: number }> {
    const id = userId || getDetectedUser()?.id;
    const res = await fetch('/api/missions/visit/start', {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify({ missionId, userId: id }),
    });
    return handleResponse(res);
  },

  async claimVisitMission(
    missionId: number,
    userId?: string | number
  ): Promise<{
    success: boolean;
    reward: { nc: number; ton: number };
    newBalances: { nc_balance: string; ton_balance: string };
  }> {
    const id = userId || getDetectedUser()?.id;
    const res = await fetch('/api/missions/visit/claim', {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify({ missionId, userId: id }),
    });
    return handleResponse(res);
  },

  async createMission(missionData: any): Promise<{ success: boolean; mission: any }> {
    const res = await fetch('/api/missions/create', {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify(missionData),
    });
    return handleResponse(res);
  },

  // Withdrawals
  async requestWithdrawal(
    tonAddress: string,
    tonAmount: string
  ): Promise<{ success: boolean; message: string; withdrawal: WithdrawalRecord; remainingBalance: string }> {
    const res = await fetch('/api/withdraw/request', {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify({ tonAddress, tonAmount }),
    });
    return handleResponse(res);
  },

  async getWithdrawalHistory(): Promise<{ history: WithdrawalRecord[] }> {
    const res = await fetch('/api/withdraw/history', {
      headers: getAuthHeaders(),
    });
    return handleResponse(res);
  },

  async getWithdrawalStatus(userId?: string | number): Promise<WithdrawalStatusResponse> {
    const id = userId || getDetectedUser()?.id;
    const queryParam = id ? `?userId=${id}` : '';
    const res = await fetch(`/api/withdraw/status${queryParam}`, {
      headers: getAuthHeaders(),
    });
    return handleResponse(res);
  },

  async getWithdrawalLimits(userId?: string | number): Promise<any> {
    const id = userId || getDetectedUser()?.id;
    const queryParam = id ? `?userId=${id}` : '';
    const res = await fetch(`/api/withdraw/limits${queryParam}`, {
      headers: getAuthHeaders(),
    });
    return handleResponse(res);
  },

  async getAccountVerificationStatus(userId?: string | number): Promise<{
    isVerified: boolean;
    verifiedAt: string | null;
    feeTon: string;
    feeNano: string;
    adminReceiverWallet: string;
  }> {
    const id = userId || getDetectedUser()?.id;
    const queryParam = id ? `?userId=${id}` : '';
    const res = await fetch(`/api/withdraw/verification-status${queryParam}`, {
      headers: getAuthHeaders(),
    });
    return handleResponse(res);
  },

  async verifyAccountWithBoc(
    boc: string,
    senderAddress?: string,
    userId?: string | number
  ): Promise<{
    success: boolean;
    message: string;
    isVerified: boolean;
    verifiedAt: string;
  }> {
    const id = userId || getDetectedUser()?.id;
    const res = await fetch('/api/withdraw/verify-account', {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify({ boc, senderAddress, userId: id?.toString() }),
    });
    return handleResponse(res);
  },

  async watchBreakLimitAd(target: 'daily' | 'weekly', userId?: string | number): Promise<{
    success: boolean;
    message: string;
    extraSlots: number;
  }> {
    const id = userId || getDetectedUser()?.id;
    const res = await fetch('/api/withdraw/break-limit/watch-ad', {
      method: 'POST',
      headers: { ...getAuthHeaders(), 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId: id?.toString(), target }),
    });
    return handleResponse(res);
  },

  async watchWithdrawalLimitAd(userId?: string | number): Promise<{
    success: boolean;
    message: string;
    reward: { nc: number; ton: number };
    limits: any;
  }> {
    const id = userId || getDetectedUser()?.id;
    const res = await fetch('/api/withdraw/watch-ad', {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify({ userId: id }),
    });
    return handleResponse(res);
  },

  // Admin
  async getRewardConfigs(): Promise<{ configs: RewardConfig[] }> {
    const res = await fetch('/api/admin/config', {
      headers: getAuthHeaders(),
    });
    const data = (await handleResponse(res)) as any;
    const configs = (data.configs || []).map((c: any) => ({
      actionType: c.actionType || c.action_type || '',
      displayName: c.displayName || c.display_name || c.actionType || c.action_type || '',
      ncReward: Number(c.ncReward !== undefined ? c.ncReward : (c.nc_reward !== undefined ? c.nc_reward : 0)),
      tonReward: (c.tonReward || c.ton_reward || '0.000000').toString(),
      updatedAt: c.updatedAt || c.updated_at,
    }));
    return { configs };
  },

  async updateRewardConfig(data: {
    actionType: string;
    ncReward: number;
    tonReward: number;
    displayName?: string;
  }): Promise<{ success: boolean; config: RewardConfig }> {
    const res = await fetch('/api/admin/config', {
      method: 'PUT',
      headers: getAuthHeaders(),
      body: JSON.stringify(data),
    });
    return handleResponse(res);
  },

  async getAdminMissions(): Promise<{ success: boolean; missions: any[] }> {
    const res = await fetch('/api/admin/missions', {
      headers: getAuthHeaders(),
    });
    return handleResponse(res);
  },

  async createAdminMission(data: any): Promise<{ success: boolean; mission: any }> {
    const res = await fetch('/api/admin/missions', {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify(data),
    });
    return handleResponse(res);
  },

  async updateAdminMission(id: number, data: any): Promise<{ success: boolean; mission: any }> {
    const res = await fetch(`/api/admin/missions/${id}`, {
      method: 'PUT',
      headers: getAuthHeaders(),
      body: JSON.stringify(data),
    });
    return handleResponse(res);
  },

  async deleteAdminMission(id: number): Promise<{ success: boolean; message?: string }> {
    const res = await fetch(`/api/admin/missions/${id}`, {
      method: 'DELETE',
      headers: getAuthHeaders(),
    });
    return handleResponse(res);
  },

  async getAdminStats(): Promise<{ totalUsers: number; activeMissionsCount: number; pendingWithdrawalsCount: number }> {
    const res = await fetch('/api/admin/stats', {
      headers: getAuthHeaders(),
    });
    return handleResponse(res);
  },

  // Daily Streak Rewards Admin
  async getDailyStreakConfigs(): Promise<{
    days: Array<{
      dayNumber: number;
      ncReward: number;
      tonReward: string;
      batteryBonusPct: number;
      updatedAt?: string;
    }>;
  }> {
    const res = await fetch('/api/admin/daily-rewards', {
      headers: getAuthHeaders(),
    });
    return handleResponse(res);
  },

  async updateDailyStreakConfig(
    day: number,
    data: { ncReward: number; tonReward: number | string; batteryBonusPct?: number }
  ): Promise<{ success: boolean; day: any }> {
    const res = await fetch(`/api/admin/daily-rewards/${day}`, {
      method: 'PUT',
      headers: getAuthHeaders(),
      body: JSON.stringify(data),
    });
    return handleResponse(res);
  },

  // Referral Milestones Admin
  async getReferralMilestones(): Promise<{
    milestones: Array<{
      targetCount: number;
      displayName: string;
      ncReward: number;
      tonReward: string;
      updatedAt?: string;
    }>;
  }> {
    const res = await fetch('/api/admin/referral-milestones', {
      headers: getAuthHeaders(),
    });
    return handleResponse(res);
  },

  async updateReferralMilestone(
    targetCount: number,
    data: { ncReward: number; tonReward: number | string; displayName?: string }
  ): Promise<{ success: boolean; milestone: any }> {
    const res = await fetch(`/api/admin/referral-milestones/${targetCount}`, {
      method: 'PUT',
      headers: getAuthHeaders(),
      body: JSON.stringify(data),
    });
    return handleResponse(res);
  },

  // Claim Referral Milestone (User)
  async claimMilestoneReward(
    userId: string | number,
    targetCount: number
  ): Promise<{ success: boolean; claimed: any; newBalances: any }> {
    const res = await fetch('/api/friends/claim-milestone', {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify({ userId, targetCount }),
    });
    return handleResponse(res);
  },

  // Promo Codes
  async redeemPromo(code: string, userId?: string | number): Promise<PromoRedeemResponse> {
    const res = await fetch('/api/promos/redeem', {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify({ code, userId }),
    });
    return handleResponse(res);
  },

  // Admin Promo Management
  async getAdminPromos(): Promise<{ promos: PromoCode[] }> {
    const res = await fetch('/api/admin/promos', {
      headers: getAuthHeaders(),
    });
    return handleResponse(res);
  },

  async createAdminPromo(data: {
    code: string;
    ncReward: number;
    tonReward: number;
    maxClaims: number | null;
  }): Promise<{ success: boolean; promo: PromoCode }> {
    const res = await fetch('/api/admin/promos', {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify(data),
    });
    return handleResponse(res);
  },

  async toggleAdminPromo(id: number): Promise<{ success: boolean; is_active: boolean }> {
    const res = await fetch(`/api/admin/promos/${id}/toggle`, {
      method: 'PUT',
      headers: getAuthHeaders(),
    });
    return handleResponse(res);
  },

  async deleteAdminPromo(id: number): Promise<{ success: boolean; message: string }> {
    const res = await fetch(`/api/admin/promos/${id}`, {
      method: 'DELETE',
      headers: getAuthHeaders(),
    });
    return handleResponse(res);
  },

  // Online Players Telemetry
  async getOnlineStats(): Promise<OnlineStats> {
    const res = await fetch('/api/stats/online');
    return handleResponse(res);
  },

  async pingOnlineStatus(userId?: string): Promise<OnlineStats> {
    const res = await fetch('/api/stats/ping', {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify({ userId }),
    });
    return handleResponse(res);
  },

  // Referral System & Friends Hub
  async getFriendStats(userId?: string | number): Promise<FriendStatsResponse> {
    const query = userId ? `?userId=${userId}` : '';
    const res = await fetch(`/api/friends/stats${query}`, {
      headers: getAuthHeaders(),
    });
    return handleResponse(res);
  },

  async claimFriendRewards(userId?: string | number): Promise<FriendClaimResponse> {
    const res = await fetch('/api/friends/claim', {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify({ userId }),
    });
    return handleResponse(res);
  },


  // Daily Streak & Reward System
  async getDailyStatus(userId?: string | number): Promise<DailyStreakStatusResponse> {
    const id = userId || getDetectedUser()?.id;
    const queryParam = id ? `?userId=${id}` : '';
    const res = await fetch(`/api/daily/status${queryParam}`, {
      headers: getAuthHeaders(),
    });
    return handleResponse(res);
  },

  async claimDailyReward(userId?: string | number): Promise<DailyStreakClaimResponse> {
    const id = userId || getDetectedUser()?.id;
    const res = await fetch('/api/daily/claim', {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify({ userId: id }),
    });
    return handleResponse(res);
  },

  // Dual Ad Networks (Adsgram & Monetag)
  async getAdStatus(userId?: string | number): Promise<DailyAdStatusResponse> {
    const id = userId || getDetectedUser()?.id;
    const queryParam = id ? `?userId=${id}` : '';
    const res = await fetch(`/api/ads/status${queryParam}`, {
      headers: getAuthHeaders(),
    });
    return handleResponse(res);
  },

  async claimAdReward(
    provider: 'monetag' | 'miniads' | 'adsgram',
    userId?: string | number
  ): Promise<{
    success: boolean;
    cooldown?: number;
    currentCount?: number;
    maxDaily?: number;
    reward: { nc: number; ton: number; tier?: number };
    newBalances: any;
  }> {
    const id = userId || getDetectedUser()?.id;
    const res = await fetch('/api/ads/claim', {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify({ provider, userId: id }),
    });
    return handleResponse(res);
  },

  async claimComboReward(
    userId?: string | number
  ): Promise<{
    success: boolean;
    reward: { nc: number; ton: number };
    newBalances: any;
  }> {
    const id = userId || getDetectedUser()?.id;
    const res = await fetch('/api/ads/claim-combo', {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify({ userId: id }),
    });
    return handleResponse(res);
  },

  // Level & Rig Upgrade System
  async getLevelStatus(userId?: string | number): Promise<LevelStatusResponse> {
    const id = userId || getDetectedUser()?.id;
    const queryParam = id ? `?userId=${id}` : '';
    const res = await fetch(`/api/level/status${queryParam}`, {
      headers: getAuthHeaders(),
    });
    return handleResponse(res);
  },

  async upgradeLevel(userId?: string | number): Promise<LevelUpgradeResponse> {
    const id = userId || getDetectedUser()?.id;
    const res = await fetch('/api/level/upgrade', {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify({ userId: id }),
    });
    return handleResponse(res);
  },
  async getAppSettings(): Promise<any> {
    const res = await fetch('/api/app-settings');
    return handleResponse(res);
  },

  async updateAppSettings(payload: Record<string, any>): Promise<any> {
    const res = await fetch('/api/admin/app-settings', {
      method: 'PUT',
      headers: getAuthHeaders(),
      body: JSON.stringify(payload),
    });
    return handleResponse(res);
  },

  async swapNcToTon(ncAmount: number, userId?: string | number): Promise<any> {
    const id = userId || getDetectedUser()?.id;
    const res = await fetch('/api/wallet/swap', {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify({ ncAmount, userId: id }),
    });
    return handleResponse(res);
  },

  async purchaseShopItem(itemId: string, userId?: string | number): Promise<any> {
    const id = userId || getDetectedUser()?.id;
    const res = await fetch('/api/shop/purchase', {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify({ itemId, userId: id }),
    });
    return handleResponse(res);
  },

  // v2: Admin Players & Anti-Fraud Flags
async getAdminPlayers(): Promise<any> {
const res = await fetch('/api/admin/players', { headers: getAuthHeaders() });
return handleResponse(res);
},

async warnAdminPlayer(userId: string, reason?: string): Promise<any> {
const res = await fetch(`/api/admin/players/${userId}/warn`, {
method: 'POST',
headers: getAuthHeaders(),
body: JSON.stringify({ reason }),
});
return handleResponse(res);
},

async banAdminPlayer(userId: string, ban: boolean, reason?: string): Promise<any> {
const res = await fetch(`/api/admin/players/${userId}/ban`, {
method: 'POST',
headers: getAuthHeaders(),
body: JSON.stringify({ ban, reason }),
});
return handleResponse(res);
},

async messageAdminPlayer(userId: string, message: string): Promise<any> {
  const res = await fetch(`/api/admin/players/${userId}/message`, {
    method: 'POST',
    headers: getAuthHeaders(),
    body: JSON.stringify({ message }),
  });
  return handleResponse(res);
},

async freezeAdminPlayerPayout(userId: string, frozen: boolean): Promise<any> {
  const res = await fetch(`/api/admin/players/${userId}/freeze-payout`, {
    method: 'POST',
    headers: getAuthHeaders(),
    body: JSON.stringify({ frozen }),
  });
  return handleResponse(res);
},

async setAdminPlayerAllFree(userId: string, isAllFree: boolean): Promise<any> {
    const res = await fetch(`/api/admin/players/${userId}/all-free`, {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify({ isAllFree }),
    });
    return handleResponse(res);
  },

  async banAdminPlayerCluster(userId: string, reason?: string): Promise<any> {
  const res = await fetch(`/api/admin/players/${userId}/ban-cluster`, {
    method: 'POST',
    headers: getAuthHeaders(),
    body: JSON.stringify({ reason }),
  });
  return handleResponse(res);
},

async getAdminPlayerReferrals(userId: string): Promise<{ referrerId: string; totalReferrals: number; referrals: any[] }> { const res = await fetch(`/api/admin/players/${userId}/referrals`, { headers: getAuthHeaders(), }); return handleResponse(res); }, async getArcadeStatus(userId?: string | number): Promise<any> {
  const id = userId || getDetectedUser()?.id;
  const res = await fetch(`/api/games/status${id ? '?userId=' + id : ''}`, {
    headers: getAuthHeaders(),
  });
  return handleResponse(res);
},

async getAdminPlayerLinkedAccounts(userId: string): Promise<{ userId: string; totalLinked: number; linked: any[] }> {
    const res = await fetch(`/api/admin/players/${userId}/linked`, {
      headers: getAuthHeaders(),
    });
    return handleResponse(res);
  },

  async refillArcadeTickets(userId?: string | number): Promise<any> {
  const id = userId || getDetectedUser()?.id;
  const res = await fetch('/api/games/refill-ad', {
    method: 'POST',
    headers: getAuthHeaders(),
    body: JSON.stringify({ userId: id }),
  });
  return handleResponse(res);
},

async claimArcadeDailyQuest(userId?: string | number): Promise<any> {
  const id = userId || getDetectedUser()?.id;
  const res = await fetch('/api/games/claim-daily-quest', {
    method: 'POST',
    headers: getAuthHeaders(),
    body: JSON.stringify({ userId: id }),
  });
  return handleResponse(res);
},

// v2: Bot Scheduled Repeating Messages & Reaction Verify
async getScheduledMessages(): Promise<any> {
const res = await fetch('/api/admin/scheduled-messages', { headers: getAuthHeaders() });
return handleResponse(res);
},

async createScheduledMessage(payload: { targetChat: string; messageText: string; intervalMinutes: number; isEnabled?: boolean }): Promise<any> {
const res = await fetch('/api/admin/scheduled-messages', {
method: 'POST',
headers: getAuthHeaders(),
body: JSON.stringify(payload),
});
return handleResponse(res);
},

async updateScheduledMessage(id: number, payload: { targetChat?: string; messageText?: string; intervalMinutes?: number; isEnabled?: boolean }): Promise<any> {
const res = await fetch(`/api/admin/scheduled-messages/${id}`, {
method: 'PUT',
headers: getAuthHeaders(),
body: JSON.stringify(payload),
});
return handleResponse(res);
},

async deleteScheduledMessage(id: number): Promise<any> {
const res = await fetch(`/api/admin/scheduled-messages/${id}`, {
method: 'DELETE',
headers: getAuthHeaders(),
});
return handleResponse(res);
},

async sendScheduledMessageNow(id: number): Promise<any> {
const res = await fetch(`/api/admin/scheduled-messages/${id}/send-now`, {
method: 'POST',
headers: getAuthHeaders(),
});
return handleResponse(res);
},

async verifyChannelReaction(userId?: string | number): Promise<any> {
const id = userId || getDetectedUser()?.id;
const res = await fetch('/api/missions/verify-reaction', {
method: 'POST',
headers: getAuthHeaders(),
body: JSON.stringify({ userId: id }),
});
return handleResponse(res);
},

  // Mandatory Channel & Group Gatekeeper
  async getMembershipStatus(userId?: string | number): Promise<{ allJoined: boolean; channels: any[] }> {
    const id = userId || getDetectedUser()?.id;
    const queryParam = id ? `?userId=${id}` : '';
    const res = await fetch(`/api/membership/status${queryParam}`, {
      headers: getAuthHeaders(),
    });
    return handleResponse(res);
  },

  // In-App Notifications & Player-to-Admin Support Messaging
  async getNotifications(): Promise<{ isAdmin: boolean; unreadCount: number; messages: any[] }> {
    const res = await fetch('/api/notifications', {
      headers: getAuthHeaders(),
    });
    return handleResponse(res);
  },

  async sendAdminNotificationMessage(message: string, subject?: string): Promise<any> {
    const res = await fetch('/api/notifications/send', {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify({ message, subject }),
    });
    return handleResponse(res);
  },

  async markNotificationsRead(id?: number): Promise<any> {
    const res = await fetch('/api/notifications/mark-read', {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify(id ? { id } : {}),
    });
    return handleResponse(res);
  },

  async replyToNotification(id: number, reply: string): Promise<any> {
    const res = await fetch(`/api/notifications/${id}/reply`, {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify({ reply }),
    });
    return handleResponse(res);
  },
};


