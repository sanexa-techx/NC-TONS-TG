export interface UserProfile {
  id: string;
  firstName: string;
  username?: string | null;
  isAdmin: boolean;
  isVerified?: boolean;
  verifiedAt?: string | null;
  photoUrl?: string | null;
  minerLevel?: number;
  tonBalance?: string;
  ncBalance?: string;
  minedNcBalance?: string;
  powerPercentage?: number;
  powerCapacityHours?: number;
  referralCount?: number;
  createdAt?: string;
}

export interface MiningState {
  userId: string;
  tonBalance: string;
  ncBalance: string;
  minedNcBalance?: string;
  accruedMinedNc?: string;
  powerPercentage: number;
  powerCapacityHours: number;
  tonHashratePerSec: string;
  accruedTon: string;
  elapsedSeconds: number;
  activeSeconds: number;
  lastSyncAt: string;
  isMiningActive: boolean;
}

export interface Mission {
  id: number;
  title: string;
  description: string;
  category: string;
  taskType: 'telegram_join' | 'visit_url' | 'bot_launch' | 'screenshot_social' | string;
  actionUrl: string;
  telegramChatId?: string | null;
  ncReward: number;
  tonReward: string;
  targetUsers?: number | null;
  completedCount: number;
  isCompleted: boolean;
  isSoldOut: boolean;
  requiresProof?: boolean;
  proofInstructions?: string;
  proofStatus?: 'PENDING_REVIEW' | 'APPROVED' | 'REJECTED' | null;
}

export interface WithdrawalRecord {
  id: number;
  tonAddress: string;
  tonAmount: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  createdAt: string;
}

export interface RewardConfig {
  actionType: string;
  displayName: string;
  ncReward: number;
  tonReward: string;
  updatedAt?: string;
}

export type ActiveGameType = 'game_memory' | 'game_2048' | 'game_carrace' | 'game_tubesort' | 'game_archery' | 'game_candy';

export interface GameStartResponse {
  sessionId: string;
  durationSec?: number;
}

export interface GameFinishResponse {
  success: boolean;
  reward: {
    nc: number;
    ton: string;
  };
  newBalances: {
    nc: string;
    ton: string;
  };
  ncAwarded?: number;
  tonAwarded?: string;
  newNcBalance?: string;
  newTonBalance?: string;
}

export interface PromoCode {
  id: number;
  code: string;
  nc_reward: number;
  ton_reward: string;
  max_claims: number | null;
  claimed_count: number;
  is_active: boolean;
  created_at: string;
}

export interface PromoRedeemResponse {
  success: boolean;
  reward: {
    nc: number;
    ton: string;
  };
  newBalances: {
    nc_balance: string;
    ton_balance: string;
  };
}

export interface OnlineStats {
  onlineCount: number;
  peak24h: number;
  activeRealUsers?: number;
  timestamp?: number;
}

export interface ReferralStats {
  referral_count: number;
  unclaimed_referral_nc: string;
  unclaimed_referral_ton: string;
  total_referral_nc: string;
  total_referral_ton: string;
}

export interface ReferralFriend {
  bonus_nc: number;
  bonus_ton: string;
  is_premium: boolean;
  created_at: string;
  first_name: string;
  username: string | null;
}

export interface ReferralMilestoneItem {
  targetCount: number;
  displayName: string;
  ncReward: number;
  tonReward: string;
  isClaimed: boolean;
  canClaim: boolean;
}

export interface ReferralRates {
  standard: {
    nc: number;
    ton: string;
  };
  premium: {
    nc: number;
    ton: string;
  };
}

export interface FriendStatsResponse {
  stats: ReferralStats;
  friends: ReferralFriend[];
  milestones?: ReferralMilestoneItem[];
  rates?: ReferralRates;
  botUsername: string;
}

export interface FriendClaimResponse {
  success: boolean;
  claimed: {
    nc: number;
    ton: number;
  };
  newBalances: {
    nc_balance: string;
    ton_balance: string;
  };
}

export interface DailyStreakRewardItem {
  day_number: number;
  nc_reward: number;
  ton_reward: string;
  battery_bonus_pct: number;
}

export interface DailyStreakStatusResponse {
  currentStreak: number;
  canClaim: boolean;
  nextStreak: number;
  ladder: DailyStreakRewardItem[];
}

export interface DailyStreakClaimResponse {
  success: boolean;
  streak: number;
  reward: {
    nc: number;
    ton: number;
    batteryBoost: number;
  };
  updatedBalances: {
    nc_balance: string;
    ton_balance: string;
    power_percentage: number;
    daily_streak: number;
  };
}

export interface AdNetworkStats {
  watched: number;
  max: number;
  requiredForWithdraw: number;
  isWithdrawUnlocked: boolean;
}

export interface DailyAdStatusResponse {
  adsgram: AdNetworkStats;
  monetag: AdNetworkStats;
  miniads?: AdNetworkStats;
  totalWatched?: number;
  totalMax?: number;
  cooldownRemaining?: number;
  canWithdraw: boolean;
  withdrawalLimits?: {
    daily: WithdrawalLimitTier;
    weekly: WithdrawalLimitTier;
    gate: {
      adsgramWatched: number;
      adsgramRequired: number;
      monetagWatched: number;
      monetagRequired: number;
      isUnlocked: boolean;
    };
    canWithdraw: boolean;
  };
}

export interface WithdrawalLimitTier {
  limit: number;
  used: number;
  remaining: number;
  adsWatched: number;
  adsRequired: number;
  isUnlocked: boolean;
}

export interface WithdrawalStatusResponse {
  success: boolean;
  daily: WithdrawalLimitTier;
  weekly: WithdrawalLimitTier;
  gate: {
    adsgramWatched: number;
    adsgramRequired: number;
    monetagWatched: number;
    monetagRequired: number;
    isUnlocked: boolean;
  };
  level: {
    currentLevel: number;
    canWithdrawOverHalfTon: boolean;
    maxWithdrawTon: number | null;
  };
  canWithdraw: boolean;
  blockReason?: string | null;
}

export interface LevelStatusResponse {
  success: boolean;
  currentLevel: number;
  nextLevel: number;
  currentHashrate: string;
  nextHashrate: string;
  adsWatchedToday: number;
  adsgramWatched: number;
  monetagWatched: number;
  adsRequired: number;
  adsRemaining: number;
  progressPercent: number;
  canLevelUp: boolean;
  hasLeveledUpToday: boolean;
  maxWithdrawTon: number | null;
  canWithdrawOverHalfTon: boolean;
}

export interface LevelUpgradeResponse {
  success: boolean;
  message: string;
  newLevel: number;
  newHashrate: string;
  bonusNc: number;
  canWithdrawOverHalfTon: boolean;
}

export interface AccountVerificationStatusResponse {
  isVerified: boolean;
  verifiedAt: string | null;
  feeTon: string;
  feeNano: string;
  adminReceiverWallet: string;
}

export interface AccountVerificationResult {
  success: boolean;
  message: string;
  isVerified: boolean;
  verifiedAt: string;
}
export type UiTheme = 'obsidian' | 'frost' | 'minimal-dark' | 'clay-3d' | 'carbon-gold';

export interface AppSettings {
  uiTheme: UiTheme;
  interstitialSeconds: number;
  minWithdrawalTon: number;
  walletVerificationFeeTon: number;
  ncPer001Ton: number;
  verificationReceiverWallet?: string;
  monetagGateRequired?: number;
  dailyWithdrawLimit?: number;
  weeklyWithdrawLimit?: number;
  tier1MaxTon?: number;
  reactionChannel?: string;
  reactionPostId?: string;
  reactionRewardNc?: number;
}
