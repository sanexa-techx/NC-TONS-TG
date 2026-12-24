import { useState, useCallback } from "react";
import { adService } from "../services/adService.js";

export const setGameActive = (active: boolean) => {
  adService.setIsPlayingGame(active);
};
export const setGameActiveState = setGameActive;

export const isGameActive = () => adService.getIsPlayingGame();

export interface AdStatusData {
  adsgram?: {
    watched: number;
    max: number;
    requiredForWithdraw: number;
    isWithdrawUnlocked: boolean;
  };
  monetag: {
    watched: number;
    max: number;
    requiredForWithdraw: number;
    isWithdrawUnlocked: boolean;
  };
  miniads?: {
    watched: number;
    max: number;
    requiredForWithdraw: number;
    isWithdrawUnlocked: boolean;
  };
  totalWatched: number;
  totalMax: number;
  cooldownRemaining: number;
  canWithdraw: boolean;
  withdrawalLimits?: any;
}

export function useAdManager(userId: string | number | bigint, _onReward?: any) {
  const [adStatus, setAdStatus] = useState<AdStatusData | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  const fetchAdStatus = useCallback(async () => {
    if (!userId) return;
    try {
      const res = await fetch(`/api/ads/status?userId=${userId}`);
      if (res.ok) {
        const data = await res.json();
        setAdStatus(data);
      }
    } catch (err) {
      console.error("Failed to fetch ad status:", err);
    }
  }, [userId]);

  const claimAdOnServer = async (provider: "monetag" | "miniads") => {
    const res = await fetch("/api/ads/claim", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId: userId.toString(), provider }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "Failed to claim ad");
    await fetchAdStatus();
    return data;
  };

  const showMonetagRewarded = useCallback(async () => {
    setIsLoading(true);
    try {
      const watched = await adService.showMonetagAd("rewarded", "Monetag Rewarded Ad");
      if (!watched) throw new Error("Monetag ad was not completed.");
      return await claimAdOnServer("monetag");
    } finally {
      setIsLoading(false);
    }
  }, [userId, fetchAdStatus]);

  const showMiniAdsRewarded = useCallback(async () => {
    setIsLoading(true);
    try {
      const res = await adService.showMiniAdsRewarded();
      if (res.done !== true) {
        throw new Error(res.message || "No ad available right now, try again later.");
      }
      return await claimAdOnServer("miniads");
    } finally {
      setIsLoading(false);
    }
  }, [userId, fetchAdStatus]);

  const triggerInterstitial = useCallback(
    async (reason: string = "navigation"): Promise<boolean> => {
      return await adService.showMiniAdsInterstitial(reason);
    },
    []
  );

  const showPreGameAd = useCallback(async () => {
    return await triggerInterstitial("game_start");
  }, [triggerInterstitial]);

  const showPostGameAd = useCallback(async () => {
    return await adService.onGameEnd();
  }, []);

  const showWithdrawalLimitAd = useCallback(
    async (target: "daily" | "weekly") => {
      setIsLoading(true);
      try {
        const res = await fetch("/api/withdraw/break-limit/watch-ad", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ userId: userId.toString(), target }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Failed to record limit break ad");
        await fetchAdStatus();
        return data;
      } finally {
        setIsLoading(false);
      }
    },
    [userId, fetchAdStatus]
  );

  const showLimitBreakAd = useCallback(async () => {
    await adService.showMonetagAd("rewarded", "Withdrawal Limit Breaker");
  }, []);

  return {
    adStatus,
    isLoading,
    fetchAdStatus,
    showMiniAdsRewarded,
    showMonetagRewarded,
    showWithdrawalLimitAd,
    triggerInterstitial,
    showPreGameAd,
    showPostGameAd,
    showLimitBreakAd,
  };
}
