// src/services/adService.ts
// Singleton Ad Engine:
// - Interstitial Ads: Mini Empire Ads (MiniAds) ONLY (Auto Ads initialized once on load + non-blocking natural-break interstitials; NO Monetag, NO GigaPub, NO custom auto-interstitial timers)
// - Rewarded & Mission Ads: Monetag + Mini Empire Ads (MiniAds) ONLY (GigaPub removed)
// - One ad at a time (strict mutex lock with auto-notify on unlock), never in a loop, reward MiniAds ONLY when r.done === true

export type AdProvider = "monetag" | "miniads";
export type AdType = "interstitial" | "rewarded";

export interface MiniAdsResult {
  done: boolean;
  state?: "no_fill" | "busy" | "error" | string;
  description?: string;
  test?: boolean;
  message?: string;
}

export interface MiniAdsController {
  show: (options?: { type?: "interstitial" | "rewarded" }) => Promise<MiniAdsResult>;
}

export interface AdModalState {
  isOpen: boolean;
  provider: "MONETAG" | "MINIADS";
  secondsLeft: number;
  totalSeconds: number;
  isSimulated: boolean;
  rewardText?: string;
  onComplete?: () => void;
  onDismiss?: () => void;
}

export interface AdServiceState {
  secondsUntilNextInterstitial: number;
  nextInterstitialProvider: "MINIADS";
  lastInterstitialProvider: "miniads";
  isPlayingGame: boolean;
  interstitialQueued: boolean;
  isAdPlaying: boolean;
  comboStep: 1 | 2 | 3;
  comboCompletions: number;
  modal: AdModalState;
  appOpenTriggered: boolean;
}

declare global {
  interface Window {
    __NC_AD_ENGINE_INITIALIZED__?: boolean;
    MiniAds?: {
      init: (params: { blockId: string; botId: string }) => MiniAdsController;
    };
    show_11886350?: (options?: any) => Promise<any>;
    show_MONETAG_ZONE_ID?: (options?: any) => Promise<any>;
    show_MONETAG?: (options?: any) => Promise<any>;
  }
}

const MINI_ADS_BLOCK_ID = "mb-33665a33b4";
const MINI_ADS_BOT_ID = "9231928826";
const MONETAG_ZONE_ID = "11886350";
const MUTEX_COOLDOWN_MS = 1500;

let miniAdsSingleton: MiniAdsController | null = null;

export function getMiniAdsController(): MiniAdsController | null {
  if (miniAdsSingleton) return miniAdsSingleton;
  if (
    typeof window !== "undefined" &&
    window.MiniAds &&
    typeof window.MiniAds.init === "function"
  ) {
    try {
      miniAdsSingleton = window.MiniAds.init({
        blockId: MINI_ADS_BLOCK_ID,
        botId: MINI_ADS_BOT_ID,
      });
      console.log("[AdService] MiniAds singleton initialized (Auto Ads active).");
    } catch (err) {
      console.warn("[AdService] MiniAds.init error:", err);
    }
  }
  return miniAdsSingleton;
}

if (typeof window !== "undefined") {
  getMiniAdsController();
}

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`${label} timed out`)), ms);
    promise.then(
      (val) => {
        clearTimeout(timer);
        resolve(val);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      }
    );
  });
}

class AdService {
  private isAdmin: boolean = false;
  private isPlayingGame: boolean = false;
  private interstitialQueued: boolean = false;
  private isAdPlaying: boolean = false;
  private adLockUntil: number = 0;
  private lockNotifyTimeoutId: any = null;
  private comboStep: 1 | 2 | 3 = 1;
  private comboCompletions: number = 0;
  private isInitialized: boolean = false;
  private currentUserId: string = "";
  private countdownTimerId: any = null;

  private modalState: AdModalState = {
    isOpen: false,
    provider: "MONETAG",
    secondsLeft: 5,
    totalSeconds: 5,
    isSimulated: true,
  };

  private listeners: Set<(state: AdServiceState) => void> = new Set();

  constructor() {
    if (typeof localStorage !== "undefined") {
      const savedCombo = localStorage.getItem("nc_ad_combo_step");
      if (savedCombo === "1" || savedCombo === "2" || savedCombo === "3") {
        this.comboStep = parseInt(savedCombo, 10) as 1 | 2 | 3;
      }
      const savedCompletions = localStorage.getItem("nc_ad_combo_completions");
      if (savedCompletions) {
        this.comboCompletions = parseInt(savedCompletions, 10) || 0;
      }
    }
  }

  public init(userId: string | number) {
    this.currentUserId = String(userId || "");
    getMiniAdsController();

    if (typeof window !== "undefined") {
      if (window.__NC_AD_ENGINE_INITIALIZED__) {
        return;
      }
      window.__NC_AD_ENGINE_INITIALIZED__ = true;
    }

    if (this.isInitialized) return;
    this.isInitialized = true;

    if (!this.countdownTimerId && typeof window !== "undefined") {
      this.countdownTimerId = setInterval(() => this.tick(), 1000);
    }

    this.notify();
  }

  public canPlayAd(): boolean {
    const now = Date.now();
    if (this.isAdPlaying) return false;
    if (now < this.adLockUntil) return false;
    return true;
  }

  private acquireLock() {
    if (this.lockNotifyTimeoutId) {
      clearTimeout(this.lockNotifyTimeoutId);
      this.lockNotifyTimeoutId = null;
    }
    this.isAdPlaying = true;
    this.notify();
  }

  private releaseLock() {
    this.adLockUntil = Date.now() + MUTEX_COOLDOWN_MS;
    this.isAdPlaying = false;
    this.notify();

    if (this.lockNotifyTimeoutId) {
      clearTimeout(this.lockNotifyTimeoutId);
    }
    this.lockNotifyTimeoutId = setTimeout(() => {
      this.lockNotifyTimeoutId = null;
      this.notify();
    }, MUTEX_COOLDOWN_MS + 50);
  }

  private tick() {
    if (this.modalState.isOpen) {
      if (this.modalState.secondsLeft > 0) {
        this.modalState.secondsLeft -= 1;
        this.notify();
      } else if (this.modalState.secondsLeft === 0) {
        this.modalState.secondsLeft = -1;
        this.notify();
        setTimeout(() => {
          if (this.modalState.isOpen) {
            this.completeModal();
          }
        }, 1500);
      }
    }
  }

  public setIsAdmin(admin: boolean) {
    this.isAdmin = Boolean(admin);
    if (this.isAdmin) {
      this.interstitialQueued = false;
      this.notify();
    }
  }

  public setInterstitialInterval(_seconds: number) {}
  public scheduleNextInterstitial(_seconds?: number) {}
  public resetInterstitialTimer(_seconds?: number) {}

  public isMonetagAvailable(): boolean {
    if (typeof window === "undefined") return false;
    return (
      typeof window.show_11886350 === "function" ||
      typeof window.show_MONETAG_ZONE_ID === "function" ||
      typeof (window as any)[`show_${MONETAG_ZONE_ID}`] === "function" ||
      typeof (window as any).show_MONETAG === "function"
    );
  }

  public isMiniAdsAvailable(): boolean {
    return Boolean(getMiniAdsController());
  }

  private showModalFallback(rewardText?: string): Promise<boolean> {
    return new Promise((resolve) => {
      this.modalState = {
        isOpen: true,
        provider: "MONETAG",
        secondsLeft: 5,
        totalSeconds: 5,
        isSimulated: true,
        rewardText,
        onComplete: () => {
          this.modalState.isOpen = false;
          this.notify();
          resolve(true);
        },
        onDismiss: () => {
          this.modalState.isOpen = false;
          this.notify();
          resolve(false);
        },
      };
      this.notify();
    });
  }

  public async showMonetagAd(
    type: AdType = "rewarded",
    rewardText?: string
  ): Promise<boolean> {
    if (type === "interstitial") return false;
    if (!this.canPlayAd()) return false;
    this.acquireLock();

    let result = false;
    try {
      if (this.isMonetagAvailable()) {
        const fn =
          window.show_11886350 ||
          window.show_MONETAG_ZONE_ID ||
          (window as any)[`show_${MONETAG_ZONE_ID}`] ||
          (window as any).show_MONETAG;

        if (typeof fn === "function") {
          try {
            await withTimeout(
              Promise.resolve(fn({ ymid: this.currentUserId || "miner" })),
              20000,
              "Monetag ad"
            );
            result = true;
          } catch (e) {
            console.warn("[AdService] Monetag primary call failed, trying pop:", e);
            try {
              await withTimeout(Promise.resolve(fn("pop")), 15000, "Monetag pop");
              result = true;
            } catch (popErr) {
              console.warn("[AdService] Monetag pop failed, showing Monetag modal:", popErr);
              result = await this.showModalFallback(rewardText);
            }
          }
        }
      } else {
        console.log("[AdService] Monetag SDK not loaded, showing Monetag modal...");
        result = await this.showModalFallback(rewardText);
      }
    } catch (err) {
      console.warn("[AdService] Monetag unexpected error:", err);
      result = await this.showModalFallback(rewardText);
    } finally {
      this.releaseLock();
    }

    return result;
  }

  public async showMiniAdsRewarded(): Promise<MiniAdsResult> {
    if (this.isAdPlaying) {
      return {
        done: false,
        state: "busy",
        message: "An ad is already playing. Please wait.",
      };
    }

    const ad = getMiniAdsController();
    if (!ad) {
      return {
        done: false,
        state: "error",
        description: "MiniAds SDK not loaded",
        message: "Mini Empire Ads SDK did not load. Open inside Telegram (@DEIMmining_bot) and try again.",
      };
    }

    this.acquireLock();
    try {
      const r = await ad.show();
      if (r && r.done === true) {
        return {
          done: true,
          test: Boolean(r.test),
          state: r.state,
          description: r.description,
        };
      }
      const state = r?.state || "error";
      const description = r?.description;
      const message =
        state === "no_fill"
          ? "No Mini Empire ad available right now, try again later."
          : state === "busy"
          ? "Another ad is currently playing. Please wait."
          : description
          ? `Mini Empire Ads (${state}): ${description}`
          : "Ad was not completed. Please watch the full ad to earn the reward.";
      return { done: false, state, description, message };
    } catch (err: any) {
      const state = err?.state || "error";
      const description = err?.description || err?.message;
      const message =
        state === "no_fill"
          ? "No Mini Empire ad available right now, try again later."
          : state === "busy"
          ? "Another ad is currently playing. Please wait."
          : description
          ? `Mini Empire Ads (${state}): ${description}`
          : "Could not show Mini Empire ad. Try again later.";
      console.warn("[AdService] MiniAds rewarded rejected:", { state, description });
      return { done: false, state, description, message };
    } finally {
      this.releaseLock();
    }
  }

  public async showMiniAdsInterstitial(reason: string = "natural_break"): Promise<boolean> {
    if (this.isAdmin || this.isPlayingGame || this.isAdPlaying) return false;

    const ad = getMiniAdsController();
    if (!ad) return false;

    console.log(`[AdService] Triggering MiniAds interstitial (${reason})...`);
    ad.show({ type: "interstitial" }).catch(() => {});
    return true;
  }

  public async showAd(
    provider: AdProvider,
    type: AdType = "rewarded",
    rewardText?: string
  ): Promise<boolean> {
    if (type === "interstitial") {
      return await this.showMiniAdsInterstitial("showAd");
    }
    if (provider === "monetag") {
      return await this.showMonetagAd("rewarded", rewardText);
    }
    if (provider === "miniads") {
      const r = await this.showMiniAdsRewarded();
      return r.done === true;
    }
    return false;
  }

  public async triggerAppOpenInterstitial(): Promise<boolean> {
    return false;
  }

  public async triggerAlternatingInterstitial(reason: string = "natural_break"): Promise<boolean> {
    if (this.isAdmin) return false;
    if (this.isPlayingGame && reason !== "game_end" && reason !== "game_queued") {
      this.interstitialQueued = true;
      this.notify();
      return false;
    }
    return await this.showMiniAdsInterstitial(reason);
  }

  public setIsPlayingGame(playing: boolean) {
    this.isPlayingGame = playing;

    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("nc_game_mode_changed", { detail: { active: playing } }));
    }

    if (!playing && this.interstitialQueued) {
      this.interstitialQueued = false;
      this.showMiniAdsInterstitial("game_queued").catch(() => {});
    }

    this.notify();
  }

  public getIsPlayingGame(): boolean {
    return this.isPlayingGame;
  }

  public onGameEnd(): Promise<boolean> {
    this.isPlayingGame = false;
    const wasQueued = this.interstitialQueued;
    this.interstitialQueued = false;
    this.notify();

    if (this.isAdmin) {
      return Promise.resolve(false);
    }
    return this.showMiniAdsInterstitial(wasQueued ? "game_queued" : "game_end");
  }

  public getComboStep(): 1 | 2 | 3 {
    return this.comboStep;
  }

  public getComboCompletions(): number {
    return this.comboCompletions;
  }

  public isComboStepUnlocked(step: 1 | 2 | 3): boolean {
    return this.comboStep === step;
  }

  public advanceComboStep(): { completedStep: 1 | 2 | 3; nextStep: 1 | 2 | 3; comboBonusReady: boolean } {
    const completedStep = this.comboStep;
    let nextStep: 1 | 2 | 3 = 1;
    let comboBonusReady = false;

    if (this.comboStep === 1) {
      nextStep = 2;
    } else if (this.comboStep === 2) {
      nextStep = 3;
    } else if (this.comboStep === 3) {
      comboBonusReady = true;
      nextStep = 1;
      this.comboCompletions += 1;
      if (typeof localStorage !== "undefined") {
        localStorage.setItem("nc_ad_combo_completions", String(this.comboCompletions));
      }
    }

    this.comboStep = nextStep;
    if (typeof localStorage !== "undefined") {
      localStorage.setItem("nc_ad_combo_step", String(this.comboStep));
    }

    this.notify();
    return { completedStep, nextStep, comboBonusReady };
  }

  public resetComboCycle() {
    this.comboStep = 1;
    if (typeof localStorage !== "undefined") {
      localStorage.setItem("nc_ad_combo_step", "1");
    }
    this.notify();
  }

  public completeModal() {
    if (this.modalState.isOpen) {
      const onComplete = this.modalState.onComplete;
      this.modalState.isOpen = false;
      this.notify();
      if (onComplete) onComplete();
    }
  }

  public dismissModal() {
    if (this.modalState.onDismiss) {
      this.modalState.onDismiss();
    } else {
      this.modalState.isOpen = false;
      this.notify();
    }
  }

  public getSnapshot(): AdServiceState {
    return {
      secondsUntilNextInterstitial: 0,
      nextInterstitialProvider: "MINIADS",
      lastInterstitialProvider: "miniads",
      isPlayingGame: this.isPlayingGame,
      interstitialQueued: this.interstitialQueued,
      isAdPlaying: this.isAdPlaying,
      comboStep: this.comboStep,
      comboCompletions: this.comboCompletions,
      modal: { ...this.modalState },
      appOpenTriggered: true,
    };
  }

  public subscribe(listener: (state: AdServiceState) => void): () => void {
    this.listeners.add(listener);
    listener(this.getSnapshot());
    return () => this.listeners.delete(listener);
  }

  private notify() {
    const snapshot = this.getSnapshot();
    this.listeners.forEach((listener) => {
      try {
        listener(snapshot);
      } catch (e) {
        console.error("[AdService] Listener error:", e);
      }
    });
  }
}

export const adService = new AdService();
export default adService;
