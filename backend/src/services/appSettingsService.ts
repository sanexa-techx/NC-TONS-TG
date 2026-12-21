import { pool } from '../db/db.js';

export type UiTheme = 'obsidian' | 'frost' | 'minimal-dark' | 'clay-3d' | 'carbon-gold';

export interface AppSettings {
  uiTheme: UiTheme;
  interstitialSeconds: number;
  minWithdrawalTon: number;
  walletVerificationFeeTon: number;
verificationReceiverWallet: string;
  ncPer001Ton: number;
monetagGateRequired: number;
dailyWithdrawLimit: number;
weeklyWithdrawLimit: number;
tier1MaxTon: number;
reactionChannel: string;
reactionPostId: string;
reactionRewardNc: number;
}

export const VALID_UI_THEMES: UiTheme[] = ['obsidian', 'frost', 'minimal-dark', 'clay-3d', 'carbon-gold'];
const DEFAULT_RECEIVER = process.env.ADMIN_RECEIVER_WALLET || 'UQC7H_l-uAuupnB1tplVxMCKeImLbv1vzJhKnVDDJyg9V97v';

const DEFAULT_SETTINGS: AppSettings = {
  uiTheme: 'obsidian',
  interstitialSeconds: 60,
  minWithdrawalTon: 0.1,
  walletVerificationFeeTon: 0.05,
  ncPer001Ton: 10000,
verificationReceiverWallet: DEFAULT_RECEIVER,
monetagGateRequired: 4,
dailyWithdrawLimit: 1,
weeklyWithdrawLimit: 5,
tier1MaxTon: 0.5,
reactionChannel: '@deimminingofficial',
reactionPostId: '',
reactionRewardNc: 300,
};

const memorySettings: AppSettings = { ...DEFAULT_SETTINGS };

export async function getAppSettings(): Promise<AppSettings> {
  try {
    const res = await pool.query('SELECT key, value FROM app_settings');
    const out: AppSettings = { ...DEFAULT_SETTINGS };
    for (const row of res.rows) {
      const k = row.key;
      const v = String(row.value);
      if (k === 'ui_theme' && VALID_UI_THEMES.includes(v as UiTheme)) out.uiTheme = v as UiTheme;
      else if (k === 'interstitial_seconds') { const n = parseInt(v, 10); if (!isNaN(n) && n >= 15 && n <= 600) out.interstitialSeconds = n; }
      else if (k === 'min_withdrawal_ton') { const n = parseFloat(v); if (!isNaN(n) && n >= 0.001) out.minWithdrawalTon = n; }
      else if (k === 'wallet_verification_fee_ton') { const n = parseFloat(v); if (!isNaN(n) && n >= 0) out.walletVerificationFeeTon = n; }
      else if (k === 'nc_per_001_ton') { const n = parseInt(v, 10); if (!isNaN(n) && n >= 100) out.ncPer001Ton = n; }
      else if (k === 'verification_receiver_wallet' && v.trim().length > 10) out.verificationReceiverWallet = v.trim();
      else if (k === 'monetag_gate_required') { const n = parseInt(v, 10); if (!isNaN(n) && n >= 0 && n <= 100) out.monetagGateRequired = n; }
      else if (k === 'daily_withdraw_limit') { const n = parseInt(v, 10); if (!isNaN(n) && n >= 1 && n <= 50) out.dailyWithdrawLimit = n; }
      else if (k === 'weekly_withdraw_limit') { const n = parseInt(v, 10); if (!isNaN(n) && n >= 1 && n <= 200) out.weeklyWithdrawLimit = n; }
      else if (k === 'tier1_max_ton') { const n = parseFloat(v); if (!isNaN(n) && n >= 0.05 && n <= 1000) out.tier1MaxTon = n; }
      else if (k === 'reaction_channel' && v.trim()) out.reactionChannel = v.trim();
      else if (k === 'reaction_post_id') out.reactionPostId = v.trim();
      else if (k === 'reaction_reward_nc') { const n = parseInt(v, 10); if (!isNaN(n) && n >= 10 && n <= 100000) out.reactionRewardNc = n; }
    }
    Object.assign(memorySettings, out);
    return out;
  } catch {
    return { ...memorySettings };
  }
}

export async function setAppSettings(partial: Partial<AppSettings>): Promise<AppSettings> {
  const next: AppSettings = { ...(await getAppSettings()) };
  if (partial.uiTheme && VALID_UI_THEMES.includes(partial.uiTheme)) next.uiTheme = partial.uiTheme;
  if (partial.interstitialSeconds !== undefined) { const n = Math.round(Number(partial.interstitialSeconds)); if (!isNaN(n) && n >= 15 && n <= 600) next.interstitialSeconds = n; }
  if (partial.minWithdrawalTon !== undefined) { const n = Number(partial.minWithdrawalTon); if (!isNaN(n) && n >= 0.001 && n <= 1000) next.minWithdrawalTon = Number(n.toFixed(6)); }
  if (partial.walletVerificationFeeTon !== undefined) { const n = Number(partial.walletVerificationFeeTon); if (!isNaN(n) && n >= 0 && n <= 100) next.walletVerificationFeeTon = Number(n.toFixed(6)); }
  if (partial.ncPer001Ton !== undefined) { const n = Math.round(Number(partial.ncPer001Ton)); if (!isNaN(n) && n >= 100 && n <= 10000000) next.ncPer001Ton = n; }
  if (partial.verificationReceiverWallet !== undefined && partial.verificationReceiverWallet.trim().length > 10) next.verificationReceiverWallet = partial.verificationReceiverWallet.trim();
  if (partial.monetagGateRequired !== undefined) { const n = Math.round(Number(partial.monetagGateRequired)); if (!isNaN(n) && n >= 0 && n <= 100) next.monetagGateRequired = n; }
  if (partial.dailyWithdrawLimit !== undefined) { const n = Math.round(Number(partial.dailyWithdrawLimit)); if (!isNaN(n) && n >= 1 && n <= 50) next.dailyWithdrawLimit = n; }
  if (partial.weeklyWithdrawLimit !== undefined) { const n = Math.round(Number(partial.weeklyWithdrawLimit)); if (!isNaN(n) && n >= 1 && n <= 200) next.weeklyWithdrawLimit = n; }
  if (partial.tier1MaxTon !== undefined) { const n = Number(partial.tier1MaxTon); if (!isNaN(n) && n >= 0.05 && n <= 1000) next.tier1MaxTon = Number(n.toFixed(6)); }
  if (partial.reactionChannel !== undefined && partial.reactionChannel.trim()) next.reactionChannel = partial.reactionChannel.trim();
  if (partial.reactionPostId !== undefined) next.reactionPostId = partial.reactionPostId.trim();
  if (partial.reactionRewardNc !== undefined) { const n = Math.round(Number(partial.reactionRewardNc)); if (!isNaN(n) && n >= 10 && n <= 100000) next.reactionRewardNc = n; }
  Object.assign(memorySettings, next);
  try {
    const pairs: Array<[string, string]> = [
      ['ui_theme', next.uiTheme],
      ['interstitial_seconds', String(next.interstitialSeconds)],
      ['min_withdrawal_ton', String(next.minWithdrawalTon)],
      ['wallet_verification_fee_ton', String(next.walletVerificationFeeTon)],
      ['nc_per_001_ton', String(next.ncPer001Ton)],
      ['verification_receiver_wallet', next.verificationReceiverWallet],
      ['monetag_gate_required', String(next.monetagGateRequired)],
      ['daily_withdraw_limit', String(next.dailyWithdrawLimit)],
      ['weekly_withdraw_limit', String(next.weeklyWithdrawLimit)],
      ['tier1_max_ton', String(next.tier1MaxTon)],
      ['reaction_channel', next.reactionChannel],
      ['reaction_post_id', next.reactionPostId],
      ['reaction_reward_nc', String(next.reactionRewardNc)],
    ];
    for (const [k, v] of pairs) {
      await pool.query(
        `INSERT INTO app_settings (key, value, updated_at) VALUES ($1, $2, NOW()) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()`,
        [k, v]
      );
    }
  } catch {}
  return next;
}
