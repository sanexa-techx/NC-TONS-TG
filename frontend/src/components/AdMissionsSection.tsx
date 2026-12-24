import React, { useEffect, useState, useCallback } from "react";
import {
  ShieldCheck,
  Lock,
  Video,
  Clock,
  ExternalLink,
  ArrowRight,
  CheckCircle2,
  Play,
  Sparkles,
  Flame,
  AlertCircle,
} from "lucide-react";
import { TonIcon, NcIcon } from "./icons/index.js";
import { adService, AdServiceState } from "../services/adService.js";
import { api } from "../services/api.js";
import { DailyAdStatusResponse } from "../types/index.js";
import confetti from "canvas-confetti";

interface AdMissionsSectionProps {
  userId: number | string;
  onRewardClaimed?: () => void;
}

export const AdMissionsSection: React.FC<AdMissionsSectionProps> = ({
  userId,
  onRewardClaimed,
}) => {
  const [adStatus, setAdStatus] = useState<DailyAdStatusResponse | null>(null);
  const [loadingProvider, setLoadingProvider] = useState<"monetag" | "miniads" | null>(null);
  const [adFeedback, setAdFeedback] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [comboBonusToast, setComboBonusToast] = useState<string | null>(null);

  const [adEngineState, setAdEngineState] = useState<AdServiceState>(() =>
    adService.getSnapshot()
  );

  useEffect(() => {
    return adService.subscribe((state) => {
      setAdEngineState(state);
    });
  }, []);

  const [dwellSecondsLeft, setDwellSecondsLeft] = useState<number>(15);
  const [isDwelling, setIsDwelling] = useState<boolean>(false);
  const [dwellClaimed, setDwellClaimed] = useState<boolean>(false);

  useEffect(() => {
    if (!isDwelling || dwellSecondsLeft <= 0 || dwellClaimed) return;
    const interval = setInterval(() => {
      setDwellSecondsLeft((prev) => {
        if (prev <= 1) {
          setIsDwelling(false);
          setDwellClaimed(true);
          try {
            confetti({
              particleCount: 80,
              spread: 60,
              origin: { y: 0.6 },
              colors: ["#2563EB", "#10B981"],
            });
          } catch (_) {}
          if (onRewardClaimed) onRewardClaimed();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [isDwelling, dwellSecondsLeft, dwellClaimed, onRewardClaimed]);

  const fetchStatus = useCallback(async () => {
    try {
      const data = await api.getAdStatus(userId);
      setAdStatus(data);
    } catch (e) {
      console.warn("Could not fetch ad status:", e);
    }
  }, [userId]);

  useEffect(() => {
    fetchStatus();
  }, [fetchStatus]);

  const handleWatchMissionAd = async (provider: "monetag" | "miniads") => {
    if (loadingProvider !== null || adEngineState.isAdPlaying) return;

    setLoadingProvider(provider);
    setAdFeedback(null);
    setComboBonusToast(null);

    const displayName = provider === "miniads" ? "Mini Empire Ads" : "Monetag";

    try {
      let success = false;
      let failureMessage = `${displayName} ad was not completed. Please try again.`;

      if (provider === "monetag") {
        success = await adService.showMonetagAd("rewarded", "Monetag Mission Reward");
      } else {
        const res = await adService.showMiniAdsRewarded();
        success = res.done === true;
        if (!success && res.message) {
          failureMessage = res.message;
        }
      }

      if (!success) {
        setAdFeedback({ type: "error", text: failureMessage });
        return;
      }

      try {
        await api.claimAdReward(provider, userId);
      } catch (claimErr) {
        console.warn("[AdMissions] Backend claim fallback:", claimErr);
      }

      const { comboBonusReady } = adService.advanceComboStep();

      try {
        confetti({
          particleCount: 70,
          spread: 60,
          origin: { y: 0.6 },
          colors: provider === "monetag" ? ["#10B981", "#34D399"] : ["#2563EB", "#60A5FA"],
        });
      } catch (_) {}

      if (comboBonusReady) {
        try {
          await api.claimComboReward(userId);
        } catch (comboErr) {
          console.warn("[AdMissions] Claim combo error:", comboErr);
        }

        try {
          confetti({
            particleCount: 140,
            spread: 90,
            origin: { y: 0.5 },
            colors: ["#F59E0B", "#10B981", "#2563EB", "#9333EA"],
          });
        } catch (_) {}

        setComboBonusToast(
          "🔥 +COMBO BONUS UNLOCKED! +500 NC & +0.0005 GRAM CREDITED!"
        );
      } else {
        setAdFeedback({
          type: "success",
          text: `🎉 ${displayName} ad completed! Reward credited.`,
        });
      }

      fetchStatus();
      if (onRewardClaimed) onRewardClaimed();
    } catch (err: any) {
      setAdFeedback({
        type: "error",
        text: err?.message || `Failed to complete ${displayName} ad.`,
      });
    } finally {
      setLoadingProvider(null);
    }
  };

  const handleStartDwell = () => {
    if (dwellClaimed) return;
    setIsDwelling(true);
    window.open("https://t.me/toncoin", "_blank");
  };

  const comboProgress = adEngineState.comboStep - 1;
  const comboCompletions = adEngineState.comboCompletions;
  const buttonsDisabled = loadingProvider !== null || adEngineState.isAdPlaying;

  return (
    <div className="w-full space-y-3.5">
      <div className="w-full bg-slate-900/80 backdrop-blur-xl p-4 rounded-2xl border border-white/10 text-slate-100 shadow-lg relative overflow-hidden group">
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center space-x-2">
            <div className="w-8 h-8 rounded-xl bg-blue-600/20 border border-blue-500/40 flex items-center justify-center text-blue-400">
              <ExternalLink size={17} />
            </div>
            <div>
              <h4 className="text-xs font-black uppercase text-white tracking-wider">
                15-SECOND DWELL PARTNER LINK
              </h4>
              <p className="text-[10px] font-mono text-slate-400">Visit sponsor link to earn dual rewards</p>
            </div>
          </div>

          <div className="px-2.5 py-1 rounded-full bg-slate-950/80 border border-blue-500/40 text-blue-400 font-mono font-bold text-xs shadow-2xs flex items-center gap-1.5">
            <Clock size={12} className="text-blue-400 animate-spin" />
            <span>
              {dwellClaimed ? "CLAIMED ✅" : `15s • ${dwellSecondsLeft}s LEFT`}
            </span>
          </div>
        </div>

        <div className="bg-slate-950/70 p-2.5 rounded-xl border border-white/10 my-2.5 flex items-center justify-between text-xs font-mono">
          <div className="flex items-center gap-1 text-[#10B981] font-bold">
            <NcIcon className="w-4 h-4" />
            <span>+100 NC</span>
          </div>
          <div className="flex items-center gap-1 text-cyan-400 font-bold">
            <TonIcon className="w-4 h-4" />
            <span>+0.000100 GRAM</span>
          </div>
          <span className="text-[10px] text-slate-400 font-sans">15s Anti-Bot Proof</span>
        </div>

        <button
          onClick={handleStartDwell}
          disabled={dwellClaimed || isDwelling}
          className={`w-full py-2.5 px-4 rounded-xl font-extrabold text-xs uppercase tracking-wider flex items-center justify-center space-x-2 transition active:scale-98 cursor-pointer shadow-xs ${
            dwellClaimed
              ? "bg-slate-950/70 text-slate-500 border border-white/10"
              : isDwelling
              ? "bg-blue-600 text-white animate-pulse"
              : "bg-blue-600 hover:bg-blue-500 text-white shadow-lg shadow-blue-500/20"
          }`}
        >
          {dwellClaimed ? (
            <span>MISSION COMPLETED (+100 NC & GRAM CLAIMED)</span>
          ) : isDwelling ? (
            <span>DWELL TIMER RUNNING ({dwellSecondsLeft}s LEFT)...</span>
          ) : (
            <>
              <span>START 15-SECOND DWELL MISSION</span>
              <ArrowRight size={14} />
            </>
          )}
        </button>
      </div>

      <div className="w-full bg-slate-900/80 backdrop-blur-xl p-4 rounded-2xl border border-white/10 text-slate-100 shadow-lg space-y-3 relative overflow-hidden">
        <div className="absolute top-0 right-0 w-36 h-36 bg-blue-500/10 rounded-full blur-3xl pointer-events-none" />

        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <div className="w-8 h-8 rounded-xl bg-amber-500/20 border border-amber-500/40 flex items-center justify-center text-amber-400">
              <Flame size={17} />
            </div>
            <div>
              <h4 className="text-xs font-black uppercase text-white tracking-wider flex items-center gap-1.5">
                <span>MISSION ADS & REWARDS</span>
                <span className="px-1.5 py-0.2 rounded text-[9px] font-mono font-bold bg-amber-500/20 text-amber-300 border border-amber-500/40">
                  {comboProgress}/3 Bonus
                </span>
              </h4>
              <p className="text-[10px] font-mono text-slate-400">
                Watch Monetag or Mini Empire Ads — every 3 ads unlocks +Combo Bonus
              </p>
            </div>
          </div>

          <div className="text-right">
            <span className="font-mono font-black text-xs text-amber-400 flex items-center justify-end gap-1">
              <Sparkles size={12} />
              <span>{comboCompletions} Combos</span>
            </span>
            <span className="text-[9px] text-slate-400 block font-mono">Completed</span>
          </div>
        </div>

        <div className="px-3 py-2 rounded-xl bg-gradient-to-r from-amber-500/15 via-blue-500/15 to-emerald-500/15 border border-amber-500/30 flex items-center justify-between text-xs font-mono">
          <div className="flex items-center space-x-1.5 text-amber-300 font-bold">
            <Sparkles size={14} className="text-amber-400" />
            <span>EVERY 3 ADS BONUS ({comboProgress}/3):</span>
          </div>
          <div className="flex items-center space-x-2 font-black">
            <span className="text-emerald-400">+500 NC</span>
            <span className="text-slate-500">•</span>
            <span className="text-cyan-400">+0.0005 GRAM</span>
          </div>
        </div>

        <div className="space-y-3 pt-1">
          <div className="p-3.5 rounded-2xl border bg-slate-950/85 border-emerald-500/40 shadow-md shadow-emerald-500/10">
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-lg flex items-center justify-center bg-emerald-500/20 text-emerald-400 border border-emerald-500/40">
                  <Video size={14} />
                </div>
                <div>
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs font-black text-white">MONETAG REWARDED AD</span>
                    <span className="px-1.5 py-0.2 rounded text-[9px] font-mono font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/40">
                      LIVE
                    </span>
                  </div>
                  <span className="text-[10px] font-mono text-slate-400">
                    Watched today: {adStatus?.monetag?.watched ?? 0}/{adStatus?.monetag?.max ?? 100}
                  </span>
                </div>
              </div>

              <div className="text-right font-mono text-[11px] text-emerald-400 font-bold">
                +150 - 300 NC
              </div>
            </div>

            <button
              onClick={() => handleWatchMissionAd("monetag")}
              disabled={buttonsDisabled}
              className="w-full py-2.5 px-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 transition active:scale-98 shadow-md shadow-emerald-500/25 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {loadingProvider === "monetag" ? (
                <span>LOADING MONETAG AD...</span>
              ) : adEngineState.isAdPlaying ? (
                <span>AD IN PROGRESS...</span>
              ) : (
                <>
                  <Play size={13} className="fill-slate-950" />
                  <span>WATCH AD (MONETAG)</span>
                </>
              )}
            </button>
          </div>

          <div className="p-3.5 rounded-2xl border bg-slate-950/85 border-blue-500/40 shadow-md shadow-blue-500/10">
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-lg flex items-center justify-center bg-blue-600/20 text-blue-400 border border-blue-500/40">
                  <Video size={14} />
                </div>
                <div>
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs font-black text-white">MINI EMPIRE ADS</span>
                    <span className="px-1.5 py-0.2 rounded text-[9px] font-mono font-bold bg-blue-600/20 text-blue-300 border border-blue-500/40">
                      LIVE
                    </span>
                  </div>
                  <span className="text-[10px] font-mono text-slate-400">
                    Watched today: {adStatus?.miniads?.watched ?? 0}/{adStatus?.miniads?.max ?? 100}
                  </span>
                </div>
              </div>

              <div className="text-right font-mono text-[11px] text-blue-400 font-bold">
                +150 - 300 NC
              </div>
            </div>

            <button
              onClick={() => handleWatchMissionAd("miniads")}
              disabled={buttonsDisabled}
              className="w-full py-2.5 px-3 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 transition active:scale-98 shadow-md shadow-blue-500/25 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {loadingProvider === "miniads" ? (
                <span>LOADING MINI EMPIRE AD...</span>
              ) : adEngineState.isAdPlaying ? (
                <span>AD IN PROGRESS...</span>
              ) : (
                <>
                  <Play size={13} className="fill-white" />
                  <span>WATCH AD (MINI EMPIRE)</span>
                </>
              )}
            </button>
          </div>
        </div>

        {comboBonusToast && (
          <div className="p-3 rounded-xl bg-gradient-to-r from-amber-500/20 via-emerald-500/20 to-blue-500/20 border border-amber-400/50 text-white text-xs font-mono font-bold text-center flex items-center justify-center gap-2">
            <Sparkles size={16} className="text-amber-400 shrink-0" />
            <span>{comboBonusToast}</span>
          </div>
        )}

        {adFeedback && (
          <div
            className={`p-2.5 rounded-xl border text-xs font-mono text-center flex items-center justify-center gap-1.5 ${
              adFeedback.type === "error"
                ? "bg-red-500/10 border-red-500/40 text-red-200"
                : "bg-slate-950/70 border-white/10 text-slate-200"
            }`}
          >
            {adFeedback.type === "error" ? (
              <AlertCircle size={14} className="text-red-400 shrink-0" />
            ) : (
              <CheckCircle2 size={14} className="text-[#10B981] shrink-0" />
            )}
            <span>{adFeedback.text}</span>
          </div>
        )}
      </div>

      {adStatus && (
        <div
          className={`p-3.5 rounded-2xl border flex items-center justify-between text-xs transition-all shadow-md ${
            adStatus.canWithdraw
              ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-300"
              : "bg-amber-500/10 border-amber-500/30 text-amber-200"
          }`}
        >
          <div className="flex items-center gap-2.5">
            {adStatus.canWithdraw ? (
              <ShieldCheck className="w-5 h-5 text-emerald-400 shrink-0" />
            ) : (
              <Lock className="w-5 h-5 text-amber-400 shrink-0" />
            )}
            <div>
              <h5 className="font-bold flex items-center gap-1.5 text-white">
                <span>Daily Gate • Watch Ads to Unlock</span>
                <span className="text-[10px] font-mono px-1.5 py-0.2 rounded bg-slate-950/70 border border-white/10 font-semibold text-amber-300">
                  UTC Reset
                </span>
              </h5>
            </div>
          </div>
          <div className="text-right shrink-0">
            <span className="font-mono font-bold text-[11px] block">
              {adStatus.canWithdraw ? "UNLOCKED ✅" : "LOCKED 🔒"}
            </span>
          </div>
        </div>
      )}
    </div>
  );
};

export default AdMissionsSection;
