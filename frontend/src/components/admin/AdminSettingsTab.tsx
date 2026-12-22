import React, { useEffect, useState } from 'react';
import { api } from '../../services/api.js';
import { adService } from '../../services/adService.js';
import { UiTheme } from '../../types/index.js';

export const AdminSettingsTab: React.FC<{ onFeedback: (fb: { type: 'success' | 'error'; text: string }) => void }> = ({ onFeedback }) => {
  const [uiTheme, setUiTheme] = useState<UiTheme>('obsidian');
  const [adSec, setAdSec] = useState('60');
  const [minWd, setMinWd] = useState('0.10');
  const [verifyFee, setVerifyFee] = useState('0.05');
  const [swapRate, setSwapRate] = useState('10000');
  const [receiverWallet, setReceiverWallet] = useState('');
  const [monetagGate, setMonetagGate] = useState('4');
  const [dailyWdLimit, setDailyWdLimit] = useState('1');
  const [weeklyWdLimit, setWeeklyWdLimit] = useState('5');
  const [tier1Max, setTier1Max] = useState('0.5');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    api.getAppSettings().then((s: any) => {
      if (s.uiTheme) setUiTheme(s.uiTheme as UiTheme);
      if (s.interstitialSeconds !== undefined) setAdSec(String(s.interstitialSeconds));
      const wd = s.minWithdrawalTon ?? s.minWithdrawTon;
      if (wd !== undefined) setMinWd(String(wd));
      const vf = s.walletVerificationFeeTon ?? s.verifyFeeTon;
      if (vf !== undefined) setVerifyFee(String(vf));
      const sr = s.ncPer001Ton ?? s.swapNcPer001Ton;
      if (sr !== undefined) setSwapRate(String(sr));
      if (s.verificationReceiverWallet) setReceiverWallet(String(s.verificationReceiverWallet));
      if (s.monetagGateRequired !== undefined) setMonetagGate(String(s.monetagGateRequired));
      if (s.dailyWithdrawLimit !== undefined) setDailyWdLimit(String(s.dailyWithdrawLimit));
      if (s.weeklyWithdrawLimit !== undefined) setWeeklyWdLimit(String(s.weeklyWithdrawLimit));
      if (s.tier1MaxTon !== undefined) setTier1Max(String(s.tier1MaxTon));
    }).catch(() => {});
  }, []);

  const handleSave = async () => {
    setSaving(true);
    try {
      const secNum = Number(adSec) || 60;
      const saved: any = await api.updateAppSettings({
        uiTheme,
        interstitialSeconds: secNum,
        minWithdrawalTon: Number.isFinite(Number(minWd)) ? Number(minWd) : 0.1,
        walletVerificationFeeTon: Number.isFinite(Number(verifyFee)) ? Number(verifyFee) : 0.05,
        ncPer001Ton: Number.isFinite(Number(swapRate)) ? Number(swapRate) : 10000,
        verificationReceiverWallet: receiverWallet.trim() || undefined,
        monetagGateRequired: Number.isFinite(Number(monetagGate)) ? Number(monetagGate) : 4,
        dailyWithdrawLimit: Number.isFinite(Number(dailyWdLimit)) ? Number(dailyWdLimit) : 1,
        weeklyWithdrawLimit: Number.isFinite(Number(weeklyWdLimit)) ? Number(weeklyWdLimit) : 5,
        tier1MaxTon: Number.isFinite(Number(tier1Max)) ? Number(tier1Max) : 0.5,
      });
      if (saved?.walletVerificationFeeTon !== undefined) setVerifyFee(String(saved.walletVerificationFeeTon));
      if (saved?.ncPer001Ton !== undefined) setSwapRate(String(saved.ncPer001Ton));
      if (saved?.minWithdrawalTon !== undefined) setMinWd(String(saved.minWithdrawalTon));
      if (saved?.verificationReceiverWallet) setReceiverWallet(String(saved.verificationReceiverWallet));
      adService.setInterstitialInterval(secNum);
      localStorage.setItem('nctons_ui_theme', uiTheme);
      onFeedback({ type: 'success', text: 'Global settings, limits & receiver wallet saved live!' });
    } catch (err) {
      onFeedback({ type: 'error', text: (err as Error).message || 'Failed to save settings' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="w-full space-y-4 mb-4">
      <div className="obsidian-card rounded-2xl p-4 space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-[11px] font-mono text-slate-400 mb-1">Interstitial Ad (sec)</label>
            <input type="number" min="15" max="600" value={adSec} onChange={(e) => setAdSec(e.target.value)} className="w-full bg-slate-950/70 border border-white/10 rounded-lg px-3 py-2 text-sm text-white font-mono" />
          </div>
          <div>
            <label className="block text-[11px] font-mono text-slate-400 mb-1">Min Withdraw (GRAM)</label>
            <input type="number" step="0.01" value={minWd} onChange={(e) => setMinWd(e.target.value)} className="w-full bg-slate-950/70 border border-white/10 rounded-lg px-3 py-2 text-sm text-white font-mono" />
          </div>
          <div>
            <label className="block text-[11px] font-mono text-slate-400 mb-1">Verify Fee (GRAM)</label>
            <input type="number" step="0.01" value={verifyFee} onChange={(e) => setVerifyFee(e.target.value)} className="w-full bg-slate-950/70 border border-white/10 rounded-lg px-3 py-2 text-sm text-white font-mono" />
          </div>
          <div>
            <label className="block text-[11px] font-mono text-slate-400 mb-1">Mined NC / 0.01 GRAM</label>
            <input type="number" step="100" value={swapRate} onChange={(e) => setSwapRate(e.target.value)} className="w-full bg-slate-950/70 border border-white/10 rounded-lg px-3 py-2 text-sm text-white font-mono" />
          </div>
          <div>
            <label className="block text-[11px] font-mono text-slate-400 mb-1">Monetag Gate Ads</label>
            <input type="number" min="0" max="50" value={monetagGate} onChange={(e) => setMonetagGate(e.target.value)} className="w-full bg-slate-950/70 border border-white/10 rounded-lg px-3 py-2 text-sm text-white font-mono" />
          </div>
          <div>
            <label className="block text-[11px] font-mono text-slate-400 mb-1">Tier-1 Max (GRAM)</label>
            <input type="number" step="0.1" value={tier1Max} onChange={(e) => setTier1Max(e.target.value)} className="w-full bg-slate-950/70 border border-white/10 rounded-lg px-3 py-2 text-sm text-white font-mono" />
          </div>
          <div>
            <label className="block text-[11px] font-mono text-slate-400 mb-1">Daily WD Limit</label>
            <input type="number" min="1" max="20" value={dailyWdLimit} onChange={(e) => setDailyWdLimit(e.target.value)} className="w-full bg-slate-950/70 border border-white/10 rounded-lg px-3 py-2 text-sm text-white font-mono" />
          </div>
          <div>
            <label className="block text-[11px] font-mono text-slate-400 mb-1">Weekly WD Limit</label>
            <input type="number" min="1" max="50" value={weeklyWdLimit} onChange={(e) => setWeeklyWdLimit(e.target.value)} className="w-full bg-slate-950/70 border border-white/10 rounded-lg px-3 py-2 text-sm text-white font-mono" />
          </div>
        </div>

        <div>
          <label className="block text-[11px] font-mono text-slate-400 mb-1">Verification Fee Receiver GRAM Wallet</label>
          <input type="text" value={receiverWallet} onChange={(e) => setReceiverWallet(e.target.value)} placeholder="UQ..." className="w-full bg-slate-950/70 border border-white/10 rounded-lg px-3 py-2 text-xs text-emerald-300 font-mono" />
        </div>

        <div>
          <label className="block text-[11px] font-mono text-slate-400 mb-2">Global UI Theme</label>
          <div className="grid grid-cols-5 gap-1.5">
            {(['obsidian', 'frost', 'minimal-dark', 'clay-3d', 'carbon-gold'] as UiTheme[]).map((t) => (
              <button key={t} type="button" onClick={() => { setUiTheme(t); document.documentElement.setAttribute('data-theme', t); }} className={`py-2 px-1 rounded-lg text-[10px] font-mono font-bold capitalize border ${uiTheme === t ? 'bg-blue-600 border-blue-400 text-white' : 'bg-slate-900/60 border-white/10 text-slate-400'}`}>
                {t}
              </button>
            ))}
          </div>
        </div>

        <button type="button" disabled={saving} onClick={handleSave} className="w-full py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-mono font-bold disabled:opacity-50">
          {saving ? 'Saving...' : 'Save Global Settings Live'}
        </button>
      </div>
    </div>
  );
};
