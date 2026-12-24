// src/services/smartAdManager.ts
// Re-exports from adManager.ts (Interstitials: Mini Empire Ads only; Rewarded: Monetag + Mini Empire Ads)
export {
  setGameActive,
  setGameActiveState,
  isGameActive,
  Providers,
  showSmartRewardedAd,
  showSpecificRewardedAd,
  triggerAlternatingInterstitial,
  calculateTierReward,
  getAdStats,
  getAdManagerStats,
  type RewardedResult,
  type InterstitialResult,
  type TierRewardInfo,
} from "./adManager.js";
