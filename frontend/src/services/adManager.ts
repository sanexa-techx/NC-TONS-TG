// src/services/adManager.ts
// Wrapper around adService:
// - Interstitial Ads: Mini Empire Ads (MiniAds) ONLY
// - Rewarded Ads: Monetag + Mini Empire Ads (MiniAds) ONLY (GigaPub removed)

import { adService } from "./adService.js";

export interface TierRewardInfo {
  nc: number;
  ton: number;
  tier: number;
  tierLabel: string;
  count: number;
  maxDaily: number;
  fuelBoost: number;
}

export interface RewardedResult {
  success: boolean;
  provider?: "MONETAG" | "MINIADS";
  reason?: string;
  cooldownRemaining?: number;
  dailyProgress?: { total: number; max: number };
  reward?: TierRewardInfo;
}

export function calculateTierReward(count: number): TierRewardInfo {
  const next = count + 1;
  if (next <= 20) return { nc: 150, ton: 0.00001, tier: 1, tierLabel: "Tier 1", count: next, maxDaily: 100, fuelBoost: 25 };
  if (next <= 50) return { nc: 200, ton: 0.000002, tier: 2, tierLabel: "Tier 2", count: next, maxDaily: 100, fuelBoost: 50 };
  return { nc: 300, ton: 0, tier: 3, tierLabel: "Tier 3", count: next, maxDaily: 100, fuelBoost: 100 };
}

export interface InterstitialResult {
  shown: boolean;
  provider?: "MINIADS";
  reason?: string;
  cooldownRemaining?: number;
}

interface AdState {
  lastInterstitialTime: number;
  lastRewardedTime: number;
  lastRewardedByProvider: {
    monetag: number;
    miniads: number;
  };
  counts: {
    monetag: number;
    miniads: number;
  };
  dailyCaps: {
    monetag: number;
    miniads: number;
  };
}

const AD_STATE: AdState = {
  lastInterstitialTime: 0,
  lastRewardedTime: 0,
  lastRewardedByProvider: { monetag: 0, miniads: 0 },
  counts: { monetag: 0, miniads: 0 },
  dailyCaps: { monetag: 100, miniads: 100 },
};

const REWARDED_COOLDOWN_MS = 5000;

export function setGameActive(active: boolean) {
  adService.setIsPlayingGame(active);
}
export const setGameActiveState = setGameActive;

export function isGameActive(): boolean {
  return adService.getIsPlayingGame();
}

export const Providers = {
  async showMonetagRewarded(): Promise<boolean> {
    return await adService.showMonetagAd("rewarded", "Monetag Rewarded Ad");
  },
  async showMiniAdsRewarded() {
    return await adService.showMiniAdsRewarded();
  },
  async showMiniAdsInterstitial(): Promise<boolean> {
    return await adService.showMiniAdsInterstitial("adManager");
  },
};

export async function showSmartRewardedAd(ignoreCooldown = false): Promise<RewardedResult> {
  const now = Date.now();
  const totalCap = AD_STATE.dailyCaps.monetag + AD_STATE.dailyCaps.miniads;
  const totalCount = AD_STATE.counts.monetag + AD_STATE.counts.miniads;

  if (!adService.canPlayAd()) {
    return { success: false, reason: "An ad is currently playing or cooling down. Please wait." };
  }

  if (!ignoreCooldown && now - AD_STATE.lastRewardedTime < REWARDED_COOLDOWN_MS) {
    const remaining = Math.ceil((REWARDED_COOLDOWN_MS - (now - AD_STATE.lastRewardedTime)) / 1000);
    return { success: false, reason: `Please wait ${remaining}s before watching another ad.`, cooldownRemaining: remaining };
  }

  const network: "monetag" | "miniads" = totalCount % 2 === 0 ? "monetag" : "miniads";

  if (network === "monetag") {
    const success = await Providers.showMonetagRewarded();
    if (success) {
      AD_STATE.counts.monetag += 1;
      AD_STATE.lastRewardedTime = Date.now();
      AD_STATE.lastRewardedByProvider.monetag = Date.now();
      return {
        success: true,
        provider: "MONETAG",
        reward: calculateTierReward(AD_STATE.counts.monetag - 1),
        dailyProgress: { total: AD_STATE.counts.monetag + AD_STATE.counts.miniads, max: totalCap },
      };
    }
    return { success: false, provider: "MONETAG", reason: "Monetag ad playback cancelled. Please try again." };
  } else {
    const res = await Providers.showMiniAdsRewarded();
    if (res.done === true) {
      AD_STATE.counts.miniads += 1;
      AD_STATE.lastRewardedTime = Date.now();
      AD_STATE.lastRewardedByProvider.miniads = Date.now();
      return {
        success: true,
        provider: "MINIADS",
        reward: calculateTierReward(AD_STATE.counts.miniads - 1),
        dailyProgress: { total: AD_STATE.counts.monetag + AD_STATE.counts.miniads, max: totalCap },
      };
    }
    return { success: false, provider: "MINIADS", reason: res.message || "No ad available right now, try again later." };
  }
}

export async function showSpecificRewardedAd(
  provider: "monetag" | "miniads",
  ignoreCooldown = false
): Promise<RewardedResult> {
  const now = Date.now();
  const totalCap = AD_STATE.dailyCaps.monetag + AD_STATE.dailyCaps.miniads;

  if (!adService.canPlayAd()) {
    return { success: false, reason: "An ad is currently playing or cooling down." };
  }

  const lastTime = AD_STATE.lastRewardedByProvider[provider] || 0;
  if (!ignoreCooldown && now - lastTime < REWARDED_COOLDOWN_MS) {
    const remaining = Math.ceil((REWARDED_COOLDOWN_MS - (now - lastTime)) / 1000);
    return { success: false, reason: `Wait ${remaining}s before watching another ${provider.toUpperCase()} ad.`, cooldownRemaining: remaining };
  }

  if (provider === "monetag") {
    const ok = await Providers.showMonetagRewarded();
    if (!ok) return { success: false, provider: "MONETAG", reason: "Monetag ad was not completed." };
    AD_STATE.counts.monetag += 1;
    AD_STATE.lastRewardedTime = Date.now();
    AD_STATE.lastRewardedByProvider.monetag = Date.now();
    return { success: true, provider: "MONETAG", dailyProgress: { total: AD_STATE.counts.monetag + AD_STATE.counts.miniads, max: totalCap } };
  }

  const res = await Providers.showMiniAdsRewarded();
  if (res.done !== true) {
    return { success: false, provider: "MINIADS", reason: res.message || "No ad available right now, try again later." };
  }

  AD_STATE.counts.miniads += 1;
  AD_STATE.lastRewardedTime = Date.now();
  AD_STATE.lastRewardedByProvider.miniads = Date.now();
  return { success: true, provider: "MINIADS", dailyProgress: { total: AD_STATE.counts.monetag + AD_STATE.counts.miniads, max: totalCap } };
}

export async function triggerAlternatingInterstitial(_ignoreCooldown = false): Promise<InterstitialResult> {
  const shown = await adService.showMiniAdsInterstitial("adManager");
  if (shown) {
    AD_STATE.lastInterstitialTime = Date.now();
    return { shown: true, provider: "MINIADS" };
  }
  return { shown: false, provider: "MINIADS", reason: "Interstitial skipped or unavailable" };
}

export function getAdStats() {
  const now = Date.now();
  const totalWatched = AD_STATE.counts.monetag + AD_STATE.counts.miniads;
  const totalCap = AD_STATE.dailyCaps.monetag + AD_STATE.dailyCaps.miniads;

  return {
    counts: { ...AD_STATE.counts, adsgram: 0 },
    dailyCaps: { ...AD_STATE.dailyCaps, adsgram: 100 },
    totalWatched,
    totalCap,
    providerCooldowns: {
      monetag: Math.max(0, Math.ceil((AD_STATE.lastRewardedByProvider.monetag + REWARDED_COOLDOWN_MS - now) / 1000)),
      miniads: Math.max(0, Math.ceil((AD_STATE.lastRewardedByProvider.miniads + REWARDED_COOLDOWN_MS - now) / 1000)),
    },
    rewardedCooldownRemaining: Math.max(0, Math.ceil((AD_STATE.lastRewardedTime + REWARDED_COOLDOWN_MS - now) / 1000)),
    interstitialCooldownRemaining: 0,
    interstitialCooldownLeft: 0,
    nextInterstitialProvider: "MINIADS" as const,
  };
}

export const getAdManagerStats = getAdStats;
