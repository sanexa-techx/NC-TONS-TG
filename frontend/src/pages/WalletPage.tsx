import React, { useEffect, useState, useCallback } from 'react';
import { TonConnectButton, useTonAddress } from '@tonconnect/ui-react';
import { WithdrawalRecord, DailyAdStatusResponse, LevelStatusResponse } from '../types/index.js';
import { api } from '../services/api.js';
import { Wallet, ArrowDownRight, Clock, CheckCircle2, XCircle, AlertCircle, Loader2, ShieldCheck, Lock, Users } from 'lucide-react';
import { TonIcon, NcIcon } from '../components/icons/index.js';
import { PromoRedeemCard } from '../components/PromoRedeemCard.js';
import { useAdManager } from '../hooks/useAdManager.js';
import { LegalModal } from '../components/LegalModal.js';
import WithdrawalLimitsCard from '../components/WithdrawalLimitsCard.js';
import { NcTonSwapCard } from '../components/NcTonSwapCard.js';
import { useLanguage } from '../i18n/LanguageContext.js';

interface WalletPageProps {
  tonBalance: string;
  onWithdrawalRequested: () => void;
  onPromoRedeemed?: () => void;
  userId?: number | string;
  ncBalance?: string;
  minedNcBalance?: string;
}

export const WalletPage: React.FC<WalletPageProps> = ({
  tonBalance,
  onWithdrawalRequested,
  onPromoRedeemed,
  userId,
  ncBalance = '0',
  minedNcBalance = '0',
}) => {
  const { t } = useLanguage();
  const connectedAddress = useTonAddress();
  const [tonAddress, setTonAddress] = useState<string>('');
  const [tonAmount, setTonAmount] = useState<string>('');
  const [history, setHistory] = useState<WithdrawalRecord[]>([]);
  const [loadingHistory, setLoadingHistory] = useState<boolean>(true);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [statusMessage, setStatusMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [adStatus, setAdStatus] = useState<DailyAdStatusResponse | null>(null);
  const [limitsRefreshKey, setLimitsRefreshKey] = useState<number>(0);
  const [levelStatus, setLevelStatus] = useState<LevelStatusResponse | null>(null);
  const [legalModalTab, setLegalModalTab] = useState<'terms' | 'privacy' | null>(null);
  const [friendGate, setFriendGate] = useState<{
    stage: number;
    priorWithdrawals: number;
    validFriends: number;
    totalReferred: number;
    rejectedMultiAccounts: number;
    requiredFriends: number;
    remainingFriends: number;
    isFreeForever: boolean;
    isUnlocked: boolean;
  } | null>(null);
  const [isFirstWithdrawalEligible, setIsFirstWithdrawalEligible] = useState<boolean>(false);
  const [isAllFree, setIsAllFree] = useState<boolean>(false);
  const [minWithdrawTon, setMinWithdrawTon] = useState<number>(0.1);
  const [ncPer001Ton, setNcPer001Ton] = useState<number>(10000);

  const fetchGateStatus = useCallback(async () => {
    try {
      const data = await api.getAccountVerificationStatus(userId);
      if ((data as any)?.friendGate) {
        setFriendGate((data as any).friendGate);
      }
      if (typeof (data as any)?.isFirstWithdrawalEligible === 'boolean') {
        setIsFirstWithdrawalEligible(Boolean((data as any).isFirstWithdrawalEligible));
      }
      if (typeof (data as any)?.isAllFree === 'boolean') {
        setIsAllFree(Boolean((data as any).isAllFree));
      }
      if ((data as any).minWithdrawalTon) setMinWithdrawTon(Number((data as any).minWithdrawalTon));
      api.getAppSettings().then((s) => { if (s?.minWithdrawalTon) setMinWithdrawTon(Number(s.minWithdrawalTon)); if (s?.ncPer001Ton) setNcPer001Ton(Number(s.ncPer001Ton)); }).catch(() => {});
    } catch (e) {
      console.warn('Could not fetch friend gate status:', e);
    }
  }, [userId]);

  const fetchWithdrawalStatus = useCallback(() => {
    setLimitsRefreshKey((k) => k + 1);
  }, []);

  const fetchAdStatus = useCallback(async () => {
    try {
      const data = await api.getAdStatus(userId);
      setAdStatus(data);
    } catch (e) {
      console.warn('Could not fetch ad status for wallet gate:', e);
    }
  }, [userId]);

  const { triggerInterstitial } = useAdManager(
    userId || '',
    () => {
      fetchWithdrawalStatus();
      fetchAdStatus();
    }
  );

  // Auto-fill connected GRAM address if available
  useEffect(() => {
    if (connectedAddress) {
      setTonAddress(connectedAddress);
    }
  }, [connectedAddress]);

  const fetchLevelStatus = useCallback(async () => {
    try {
      const data = await api.getLevelStatus(userId);
      setLevelStatus(data);
    } catch (e) {
      console.warn('Could not fetch level status for wallet:', e);
    }
  }, [userId]);

  const fetchHistory = useCallback(async () => {
    try {
      const res = await api.getWithdrawalHistory();
      setHistory(res.history);
    } catch (err) {
      console.warn('Could not load withdrawal history:', (err as Error).message);
    } finally {
      setLoadingHistory(false);
    }
  }, []);

  useEffect(() => {
    fetchHistory();
    fetchAdStatus();
    fetchWithdrawalStatus();
    fetchLevelStatus();
    fetchGateStatus();
  }, [fetchHistory, fetchAdStatus, fetchWithdrawalStatus, fetchLevelStatus, fetchGateStatus]);

  const hasNoPriorWithdrawal =
    isFirstWithdrawalEligible ||
    (!loadingHistory && history.filter((h) => h.status !== 'REJECTED').length === 0);
  const parsedAmountNum = parseFloat(tonAmount);
  const isFirstTestSelected =
    hasNoPriorWithdrawal &&
    !isNaN(parsedAmountNum) &&
    Math.abs(parsedAmountNum - 0.001) < 0.00005;
  const effectiveMinWithdraw = isAllFree ? 0.0001 : hasNoPriorWithdrawal ? 0.001 : minWithdrawTon;
  const isFriendGateUnlocked = isAllFree || (friendGate ? friendGate.isUnlocked : false);

  const handleWithdraw = async (e: React.FormEvent) => {
    e.preventDefault();
    triggerInterstitial('withdraw');
    setStatusMessage(null);

    const amountNum = parseFloat(tonAmount);
    const isTestPayout =
      hasNoPriorWithdrawal &&
      !isNaN(amountNum) &&
      Math.abs(amountNum - 0.001) < 0.00005;

    if (!isAllFree && friendGate && !friendGate.isUnlocked) {
      setStatusMessage({
        type: 'error',
        text:
          friendGate.stage === 1
            ? `Friend invitation required: Invite ${friendGate.remainingFriends} more unique friend(s) (${friendGate.validFriends}/3) to unlock your 1st withdrawal. Multi-accounts are not accepted.`
            : `Friend invitation required: Invite ${friendGate.remainingFriends} more unique friend(s) (${friendGate.validFriends}/5 total) to unlock your 2nd withdrawal. Multi-accounts are not accepted.`,
      });
      return;
    }

    if (isNaN(amountNum) || amountNum <= 0 || (!isAllFree && !isTestPayout && amountNum < minWithdrawTon)) {
      setStatusMessage({
        type: 'error',
        text: hasNoPriorWithdrawal
          ? `Minimum withdrawal is ${minWithdrawTon} GRAM (or enter 0.001 GRAM for your first-time test payout).`
          : `Minimum withdrawal is ${minWithdrawTon} GRAM.`,
      });
      return;
    }
    if (!isAllFree && levelStatus && !levelStatus.canWithdrawOverHalfTon && amountNum > 0.5) {
      setStatusMessage({
        type: 'error',
        text: 'Level 2 required to withdraw more than 0.5 GRAM! Watch 50 ads today in Missions to level up.',
      });
      return;
    }

    setSubmitting(true);

    try {
      const res = await api.requestWithdrawal(tonAddress, tonAmount);
      setStatusMessage({
        type: 'success',
        text: `Withdrawal request #${res.withdrawal.id} dispatched to Admin Channel for review.`,
      });
      setTonAmount('');
      setIsFirstWithdrawalEligible(false);
      fetchGateStatus();
      fetchHistory();
      fetchAdStatus();
      fetchWithdrawalStatus();
      fetchLevelStatus();
      onWithdrawalRequested();
    } catch (err) {
      setStatusMessage({
        type: 'error',
        text: (err as Error).message || 'Withdrawal failed',
      });
      fetchAdStatus();
      fetchWithdrawalStatus();
      fetchLevelStatus();
    } finally {
      setSubmitting(false);
    }
  };

  const handleSetMax = () => {
    const balNum = parseFloat(tonBalance);
    if (balNum > 0) {
      // If Level 1, limit MAX to 0.5 GRAM
      if (!isAllFree && levelStatus && !levelStatus.canWithdrawOverHalfTon && balNum > 0.5) {
        setTonAmount('0.5000');
        setStatusMessage({
          type: 'error',
          text: 'Notice: Level 1 payout cap is 0.5 GRAM. Amount set to 0.5000 GRAM. Level up to Level 2 to withdraw your entire balance!',
        });
      } else {
        setTonAmount(balNum.toFixed(4));
      }
    }
  };

  return (
    <div className="flex flex-col items-center w-full max-w-md mx-auto px-4 pb-24 pt-2">
      {/* Header */}
      <div className="w-full flex items-center justify-between py-2 mb-3">
        <div className="flex items-center space-x-2">
          <div className="w-8 h-8 rounded-xl bg-blue-600/20 border border-blue-400/30 flex items-center justify-center text-blue-300">
            <Wallet size={18} />
          </div>
          <div>
            <h2 className="text-base font-black text-white">{t.wallet.title}</h2>
            <p className="text-[11px] text-slate-400">{t.wallet.subtitle}</p>
          </div>
        </div>

        {/* GRAM Connect Button */}
        <div>
          <TonConnectButton className="scale-90" />
        </div>
      </div>

      {/* HIGHLIGHTED HERO BALANCE: Withdrawable Real $TON */}
      <div className="w-full btn-cobalt-glass rounded-2xl p-4 border-2 border-blue-400/90 shadow-[0_0_26px_rgba(37,99,235,0.45)] backdrop-blur-md flex items-center justify-between mb-2.5">
        <div>
          <div className="flex items-center gap-1.5">
            <p className="text-[10px] uppercase font-black text-blue-200 tracking-wider">{t.wallet.withdrawableGram}</p>
            <span className="px-1.5 py-0.5 rounded-md bg-blue-500/30 border border-blue-300/50 text-[9px] font-mono font-bold text-white">{t.wallet.payoutReady}</span>
          </div>
          <div className="text-2xl font-black font-mono text-white tracking-tight mt-1 drop-shadow-[0_0_12px_rgba(59,130,246,0.85)] flex items-baseline gap-1.5">
            <span>{Number(tonBalance || 0).toFixed(4)}</span>
            <span className="text-xs text-blue-300">GRAM</span>
          </div>
        </div>
        <div className="w-11 h-11 rounded-2xl bg-blue-500/30 border border-blue-300 flex items-center justify-center shadow-[0_0_18px_rgba(59,130,246,0.7)] animate-pulse">
          <TonIcon className="w-7 h-7" />
        </div>
      </div>

      {/* HIGHLIGHTED DUAL NC CARDS: Swappable Mined $NC vs Mining Fuel $NC */}
      <div className="w-full grid grid-cols-2 gap-2.5 mb-3">
        <div className="rounded-2xl p-3 bg-emerald-950/60 border-2 border-emerald-400/80 shadow-[0_0_18px_rgba(16,185,129,0.3)] flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-[9px] font-mono font-black uppercase text-emerald-300">{t.wallet.minedNc}</span>
            <span className="px-1.5 py-0.5 rounded bg-emerald-500/25 border border-emerald-400/50 text-[8px] font-mono font-bold text-emerald-200">{t.wallet.swappable}</span>
          </div>
          <div className="text-lg font-black font-mono text-white mt-1 flex items-center gap-1.5">
            <NcIcon className="w-4 h-4 shrink-0" />
            <span>{Number(minedNcBalance || 0).toLocaleString(undefined, { maximumFractionDigits: 1 })}</span>
          </div>
          <span className="text-[9px] text-emerald-300/90 font-mono">{t.wallet.convertToGram}</span>
        </div>

        <div className="rounded-2xl p-3 bg-amber-950/50 border border-amber-400/60 shadow-[0_0_14px_rgba(245,158,11,0.2)] flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-[9px] font-mono font-black uppercase text-amber-300">{t.wallet.fuelNc}</span>
            <span className="px-1.5 py-0.5 rounded bg-amber-500/20 border border-amber-400/40 text-[8px] font-mono font-bold text-amber-200">{t.wallet.miningTag}</span>
          </div>
          <div className="text-lg font-black font-mono text-amber-100 mt-1 flex items-center gap-1">
            <NcIcon className="w-3.5 h-3.5 text-amber-300" />
            <span>{Number(ncBalance || 0).toLocaleString(undefined, { maximumFractionDigits: 0 })}</span>
          </div>
          <span className="text-[9px] text-amber-300/85 font-mono">{t.wallet.powersRig}</span>
        </div>
      </div>

      {isAllFree && (
        <div className="w-full mb-3 p-3 rounded-2xl bg-gradient-to-r from-amber-500/20 via-emerald-500/20 to-amber-500/20 border border-amber-400/60 flex items-center justify-between gap-2">
          <div>
            <div className="text-[11px] font-black font-mono text-amber-200 uppercase">👑 VIP ALL-FREE UNLOCKED</div>
            <div className="text-[10px] font-mono text-emerald-200/90 mt-0.5">All withdrawal limits, friend rules, ad gate &amp; tier caps removed by Admin.</div>
          </div>
          <span className="shrink-0 px-2 py-1 rounded-lg bg-emerald-500/30 border border-emerald-400/50 text-[9px] font-mono font-black text-emerald-100">FREE</span>
        </div>
      )}

      {/* AT-A-GLANCE PAYOUT CHECKLIST STRIP */}
      <div className="w-full grid grid-cols-3 gap-1.5 mb-3">
        <div className={`p-2 rounded-xl border text-center ${isFriendGateUnlocked ? 'bg-emerald-500/15 border-emerald-400/60 text-emerald-300' : 'bg-amber-500/15 border-amber-400/70 text-amber-200 shadow-[0_0_12px_rgba(245,158,11,0.25)]'}`}> 
          <div className="text-[9px] font-mono uppercase opacity-80">1. Friends</div>
          <div className="text-[10px] font-black font-mono mt-0.5">{friendGate?.isFreeForever ? '✓ FREE' : isFriendGateUnlocked ? `✓ ${friendGate?.validFriends ?? 0}/${friendGate?.requiredFriends ?? 3}` : `🔒 ${friendGate?.validFriends ?? 0}/${friendGate?.requiredFriends ?? 3}`}</div>
        </div>
        <div className={`p-2 rounded-xl border text-center ${adStatus?.canWithdraw ? 'bg-emerald-500/15 border-emerald-400/60 text-emerald-300' : 'bg-amber-500/15 border-amber-400/70 text-amber-200'}`}>
          <div className="text-[9px] font-mono uppercase opacity-80">2. Ad Gate</div>
          <div className="text-[10px] font-black font-mono mt-0.5">{isAllFree ? '✓ VIP FREE' : adStatus?.canWithdraw ? '✓ OPEN' : `${adStatus?.monetag?.watched ?? 0}/${(adStatus?.monetag as any)?.required ?? 4} ADS`}</div>
        </div>
        <div className={`p-2 rounded-xl border text-center ${hasNoPriorWithdrawal ? 'bg-emerald-500/15 border-emerald-400/60 text-emerald-200' : 'bg-blue-500/15 border-blue-400/60 text-blue-200'}`}>
          <div className="text-[9px] font-mono uppercase opacity-80">{isAllFree ? '3. VIP Min' : hasNoPriorWithdrawal ? '3. 1st Test Min' : '3. Min Payout'}</div>
          <div className="text-[10px] font-black font-mono mt-0.5 text-white">{isAllFree ? 'ANY' : `${effectiveMinWithdraw} GRAM`}</div>
        </div>
      </div>

      {/* HIGHLIGHTED SWAP CARD */}
      <div className="w-full rounded-2xl ring-1 ring-emerald-400/45 shadow-[0_0_20px_rgba(16,185,129,0.18)] mb-3">
        <NcTonSwapCard ncPer001Ton={ncPer001Ton} userId={userId} onSwapped={onWithdrawalRequested} />
      </div>

      {/* Withdrawal Form */}
      <div className="w-full obsidian-card p-4 rounded-2xl border-2 border-blue-400/45 shadow-[0_0_24px_rgba(37,99,235,0.2)] mb-6">
        <h3 className="text-xs font-black font-mono uppercase text-white mb-3 flex items-center space-x-1.5">
          <ArrowDownRight size={16} className="text-blue-400" />
          <span>Request GRAM Payout</span>
        </h3>

        {statusMessage && (
          <div
            className={`p-3 mb-4 rounded-xl text-xs flex items-center space-x-2 ${
              statusMessage.type === 'success'
                ? 'bg-[#ECFDF5] text-[#059669] border border-emerald-200'
                : 'bg-[#FEF2F2] text-[#DC2626] border border-red-200'
            }`}
          >
            {statusMessage.type === 'success' ? <CheckCircle2 size={16} /> : <AlertCircle size={16} />}
            <span>{statusMessage.text}</span>
          </div>
        )}

        {/* Daily Ad Withdrawal Gatekeeper HUD */}
        {adStatus && (
          <div
            className={`p-3 rounded-xl border flex items-center justify-between text-xs mb-3 transition-all backdrop-blur-xl ${
              adStatus.canWithdraw
                ? 'bg-emerald-950/40 border-emerald-500/40 text-emerald-300'
                : 'bg-amber-500/10 border border-amber-500/30 text-amber-200'
            }`}
          >
            <div className="flex items-center space-x-2.5">
              {adStatus.canWithdraw ? (
                <ShieldCheck size={18} className="text-emerald-400 shrink-0" />
              ) : (
                <Lock size={18} className="text-amber-400 shrink-0" />
              )}
              <div>
                <div className="font-bold text-[11px] flex items-center gap-1.5">
                  <span className="text-white">Daily Withdrawal Gate</span>
                  <span className="font-mono text-[9px] px-1.5 py-0.5 rounded bg-slate-950/70 border border-white/10 text-white font-semibold">
                    {adStatus.canWithdraw ? 'UNLOCKED' : 'LOCKED'}
                  </span>
                </div>
                <div className="text-[10px] opacity-80 mt-0.5 font-mono text-slate-300">
                  Monetag Gate Ads: {adStatus.monetag.watched}/{((adStatus.monetag as any).required ?? 5)}
                </div>
              </div>
            </div>
            <span className="text-[10px] font-mono font-bold">
              {adStatus.canWithdraw ? '✅ Verified' : '🔒 Views Req.'}
            </span>
          </div>
        )}

        {/* Withdrawal Quotas & Limit Breaker Engine */}
        {userId && (
          <WithdrawalLimitsCard
            key={limitsRefreshKey}
            userId={userId}
            onLimitUnlocked={() => {
              fetchWithdrawalStatus();
              fetchAdStatus();
            }}
          />
        )}

        {/* Miner Level Payout Tier HUD */}
        {levelStatus && (
          <div
            className={`p-3 rounded-xl border flex items-center justify-between text-xs mb-3.5 transition-all backdrop-blur-xl ${
              levelStatus.canWithdrawOverHalfTon
                ? 'bg-blue-500/15 border border-blue-500/30 text-blue-300'
                : 'bg-amber-500/10 border border-amber-500/30 text-amber-200'
            }`}
          >
            <div className="flex items-center space-x-2.5">
              {levelStatus.canWithdrawOverHalfTon ? (
                <ShieldCheck size={18} className="text-blue-400 shrink-0" />
              ) : (
                <Lock size={18} className="text-amber-400 shrink-0" />
              )}
              <div>
                <div className="font-bold text-[11px] flex items-center gap-1.5">
                  <span className="text-white">Rig Level {levelStatus.currentLevel} Payout Tier</span>
                  <span className="font-mono text-[9px] px-1.5 py-0.5 rounded bg-slate-950/70 border border-white/10 text-white font-semibold">
                    {levelStatus.canWithdrawOverHalfTon ? 'UNLIMITED' : 'MAX 0.5 GRAM'}
                  </span>
                </div>
                <div className="text-[10px] opacity-80 mt-0.5 text-slate-300">
                  {levelStatus.canWithdrawOverHalfTon
                    ? 'High-Roller VIP unlocked: Withdraw any amount over 0.5 GRAM'
                    : `Level 1 payout limit: 0.5 GRAM max (${levelStatus.adsWatchedToday}/50 ads today to unlock Level 2)`}
                </div>
              </div>
            </div>
            <span className="text-[10px] font-mono font-bold">
              {levelStatus.canWithdrawOverHalfTon ? '⚡ VIP' : 'Tier 1'}
            </span>
          </div>
        )}

        <form onSubmit={handleWithdraw} className="space-y-3">
          <div>
            <div className="flex justify-between items-center mb-1">
              <label className="text-[11px] font-mono text-slate-300 font-semibold uppercase">
                GRAM Wallet Address
              </label>
              {connectedAddress && (
                <span className="text-[10px] text-blue-400 font-mono font-bold">Connected</span>
              )}
            </div>
            <input
              type="text"
              value={tonAddress}
              onChange={(e) => setTonAddress(e.target.value)}
              placeholder="UQD..."
              required
              className="w-full bg-slate-950/70 border border-white/10 rounded-xl px-3 py-2.5 text-xs text-white placeholder-slate-500 font-mono focus:outline-none focus:border-blue-400"
            />
          </div>

          <div>
            <div className="flex justify-between items-center mb-1">
              <label className="text-[11px] font-mono text-slate-300 font-semibold uppercase">
                Amount (Min: {effectiveMinWithdraw} GRAM{hasNoPriorWithdrawal ? ' Test' : ''} • {levelStatus?.canWithdrawOverHalfTon ? 'Max: Unlimited' : 'Tier 1 Max: 0.5 GRAM'})
              </label>
              <button
                type="button"
                onClick={handleSetMax}
                className="text-[10px] text-blue-400 font-bold font-mono hover:underline cursor-pointer"
              >
                MAX
              </button>
            </div>
            <div className="relative">
              <input
                type="number"
                step="0.0001"
                min={effectiveMinWithdraw}
                value={tonAmount}
                onChange={(e) => setTonAmount(e.target.value)}
                placeholder={hasNoPriorWithdrawal ? '0.001' : minWithdrawTon.toFixed(4)}
                required
                className="w-full bg-slate-950/70 border border-white/10 rounded-xl px-3 py-2.5 text-xs text-white placeholder-slate-500 font-mono focus:outline-none focus:border-blue-400 pr-12"
              />
              <span className="absolute right-3 top-2.5 text-xs font-mono text-slate-400 flex items-center space-x-1">
                <TonIcon className="w-3.5 h-3.5" />
                <span className="text-slate-300 font-semibold">GRAM</span>
              </span>
            </div>
            {hasNoPriorWithdrawal && (
              <div className="mt-2 p-2 rounded-xl bg-emerald-500/15 border border-emerald-400/40 flex items-center justify-between gap-2">
                <span className="text-[10px] font-mono text-emerald-200 leading-tight">
                  First-Time Test Payout: Withdraw 0.001 GRAM on your 1st payout (requires 3 unique friends + ad gate).
                </span>
                <button
                  type="button"
                  onClick={() => setTonAmount('0.001')}
                  className="shrink-0 px-2 py-1 rounded-lg bg-emerald-500/25 hover:bg-emerald-500/40 border border-emerald-300/50 text-[10px] font-mono font-bold text-emerald-100 cursor-pointer"
                >
                  Use 0.001
                </button>
              </div>
            )}
          </div>

          {/* Friend Invitation Rule HUD Card (replaces Wallet Verification) */}
          <div
            className={`my-3 p-3 rounded-xl border transition-all backdrop-blur-xl ${
              isFriendGateUnlocked
                ? 'bg-emerald-950/40 border-emerald-500/40 text-emerald-200'
                : 'bg-amber-500/10 border-amber-500/35 text-amber-200'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Users size={16} className={isFriendGateUnlocked ? 'text-emerald-400 shrink-0' : 'text-amber-400 shrink-0'} />
                <span className="text-[11px] font-bold text-white">Friend Invitation Rule</span>
              </div>
              <span className={`font-mono text-[9px] px-2 py-0.5 rounded border font-bold ${
                friendGate?.isFreeForever
                  ? 'bg-emerald-500/25 border-emerald-400/50 text-emerald-200'
                  : isFriendGateUnlocked
                    ? 'bg-emerald-500/20 border-emerald-400/40 text-emerald-300'
                    : 'bg-slate-950/70 border-white/15 text-amber-200'
              }`}>
                {friendGate?.isFreeForever
                  ? 'FREE FOREVER'
                  : friendGate?.stage === 2
                    ? `2ND PAYOUT • ${friendGate.validFriends}/5`
                    : `1ST PAYOUT • ${friendGate?.validFriends ?? 0}/3`}
              </span>
            </div>

            {!friendGate?.isFreeForever && (
              <div className="mt-2 w-full h-1.5 rounded-full bg-slate-950/80 overflow-hidden border border-white/10">
                <div
                  className={`h-full transition-all duration-300 ${isFriendGateUnlocked ? 'bg-emerald-400' : 'bg-amber-400'}`}
                  style={{
                    width: `${Math.min(100, Math.round(((friendGate?.validFriends ?? 0) / Math.max(1, friendGate?.requiredFriends ?? 3)) * 100))}%`,
                  }}
                />
              </div>
            )}

            <p className="mt-2 text-[10px] font-mono text-slate-300 leading-relaxed">
              1st withdrawal: 3 friends • 2nd withdrawal: +2 friends (5 total) • 3rd+: Free. Multi-accounts are not accepted.
            </p>

            {friendGate && friendGate.rejectedMultiAccounts > 0 && (
              <div className="mt-1.5 text-[10px] font-mono text-red-300 flex items-center gap-1">
                <AlertCircle size={12} className="shrink-0" />
                <span>{friendGate.rejectedMultiAccounts} referred account(s) excluded (multi-account / banned / high risk).</span>
              </div>
            )}
          </div>

          <button
            type="submit"
            disabled={submitting || !isFriendGateUnlocked}
            className={`w-full py-3 px-4 rounded-xl font-black text-xs uppercase tracking-wider transition-all flex items-center justify-center space-x-2 ${
              !isFriendGateUnlocked
                ? 'btn-smoked-glass text-slate-400 cursor-not-allowed border border-white/10'
                : isFirstTestSelected
                  ? 'bg-emerald-600/85 hover:bg-emerald-500/90 border border-emerald-300/60 text-white cursor-pointer shadow-[0_0_20px_rgba(16,185,129,0.45)]'
                  : 'btn-cobalt-glass cursor-pointer text-blue-100 shadow-[0_0_20px_rgba(37,99,235,0.4)]'
            }`}
          >
            {submitting ? (
              <>
                <Loader2 size={16} className="animate-spin text-blue-300" />
                <span>Processing Request...</span>
              </>
            ) : !isFriendGateUnlocked ? (
              <>
                <Lock size={15} />
                <span>
                  Locked • Invite {friendGate?.remainingFriends ?? 3} More Friend(s) ({friendGate?.validFriends ?? 0}/{friendGate?.requiredFriends ?? 3})
                </span>
              </>
            ) : isFirstTestSelected ? (
              <span>Test First Withdrawal (0.001 GRAM)</span>
            ) : (
              <span>{t.wallet.withdrawNow}</span>
            )}
          </button>
        </form>
      </div>

      {/* Dynamic Promo Code Redeem Card */}
      <PromoRedeemCard
        onRedeemSuccess={() => {
          if (onPromoRedeemed) {
            onPromoRedeemed();
          } else {
            onWithdrawalRequested();
          }
        }}
        className="mb-6"
      />

      {/* Payout History */}
      <div className="w-full">
        <h3 className="text-xs font-bold font-mono uppercase text-slate-400 mb-2 px-1">
          Recent Payout Requests
        </h3>

        {loadingHistory ? (
          <div className="py-6 text-center text-xs text-slate-400">Loading history...</div>
        ) : history.length === 0 ? (
          <div className="bg-slate-900/80 backdrop-blur-xl border border-white/10 rounded-2xl p-4 text-center text-xs text-slate-400 shadow-lg">
            No withdrawal requests yet.
          </div>
        ) : (
          <div className="space-y-2">
            {history.map((record) => (
              <div
                key={record.id}
                className="obsidian-card-sm p-3 rounded-xl border border-white/10 shadow-md flex items-center justify-between text-xs backdrop-blur-md"
              >
                <div>
                  <div className="font-mono font-bold text-white flex items-center space-x-1.5">
                    <TonIcon className="w-3.5 h-3.5" />
                    <span>{record.tonAmount} GRAM</span>
                    <span className="text-[10px] text-slate-400 font-normal">
                      #{record.id}
                    </span>
                  </div>
                  <div className="text-[10px] text-slate-400 font-mono mt-0.5 truncate max-w-[180px]">
                    {record.tonAddress}
                  </div>
                </div>

                <div className="flex flex-col items-end">
                  {record.status === 'APPROVED' ? (
                    <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-400/40 text-[10px] font-bold font-mono flex items-center space-x-1">
                      <CheckCircle2 size={10} />
                      <span>APPROVED</span>
                    </span>
                  ) : record.status === 'REJECTED' ? (
                    <span className="px-2 py-0.5 rounded-full bg-red-950/60 text-red-300 border border-red-500/40 text-[10px] font-bold font-mono flex items-center space-x-1">
                      <XCircle size={10} />
                      <span>REFUNDED</span>
                    </span>
                  ) : (
                    <span className="px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-400/40 text-[10px] font-bold font-mono flex items-center space-x-1">
                      <Clock size={10} />
                      <span>PENDING</span>
                    </span>
                  )}
                  <span className="text-[9px] text-slate-400 font-mono mt-1">
                    {new Date(record.createdAt).toLocaleDateString()}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Legal & Compliance Footer Links */}
      <div className="w-full mt-6 mb-2 pt-4 border-t border-white/10 flex items-center justify-center gap-3 text-[11px] font-mono text-slate-400">
        <button
          onClick={() => setLegalModalTab('terms')}
          className="hover:text-blue-400 underline underline-offset-4 transition-colors cursor-pointer"
        >
          Terms &amp; Conditions
        </button>
        <span>•</span>
        <button
          onClick={() => setLegalModalTab('privacy')}
          className="hover:text-blue-400 underline underline-offset-4 transition-colors cursor-pointer"
        >
          Privacy Policy
        </button>
      </div>

      {/* Embedded Legal Modal */}
      <LegalModal
        isOpen={legalModalTab !== null}
        initialTab={legalModalTab || 'terms'}
        onClose={() => setLegalModalTab(null)}
      />
    </div>
  );
};
