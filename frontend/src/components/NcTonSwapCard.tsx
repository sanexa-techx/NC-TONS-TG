import React, { useState } from 'react';
import { api } from '../services/api.js';
import { ArrowLeftRight, Loader2 } from 'lucide-react';
import { NcIcon, TonIcon } from './icons/index.js';

interface NcTonSwapCardProps {
  ncPer001Ton: number;
  userId?: number | string;
  onSwapped: () => void;
}

export const NcTonSwapCard: React.FC<NcTonSwapCardProps> = ({ ncPer001Ton, userId, onSwapped }) => {
  const [ncInput, setNcInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [msg, setMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const parsedNc = Math.floor(Number(ncInput) || 0);
  const previewTon = parsedNc > 0 ? ((parsedNc / Math.max(100, ncPer001Ton)) * 0.01).toFixed(6) : '0.000000';

  const handleSwap = async () => {
    if (loading) return;
    if (parsedNc < 1000) {
      setMsg({ type: 'err', text: 'Minimum swap is 1,000 $NC.' });
      return;
    }
    setLoading(true);
    setMsg(null);
    try {
      const res = await api.swapNcToTon(parsedNc, userId);
      setMsg({ type: 'ok', text: `Swapped ${res.swappedNc.toLocaleString()} $NC → +${res.receivedTon} $GRAM` });
      setNcInput('');
      onSwapped();
    } catch (e: any) {
      setMsg({ type: 'err', text: e?.message || 'Swap failed' });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="w-full obsidian-card rounded-2xl p-4 space-y-2.5 mb-3">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-1.5 text-xs font-black text-white">
          <ArrowLeftRight size={15} className="text-emerald-400" />
          <span className="flex items-center gap-1"><NcIcon className="w-3.5 h-3.5" />Swap Mined $NC → <TonIcon className="w-3.5 h-3.5" />$GRAM</span>
        </div>
        <span className="text-[10px] font-mono text-blue-300 font-bold">
          {ncPer001Ton.toLocaleString()} NC = 0.01 GRAM
        </span>
      </div>
      <p className="text-[10px] text-slate-400">
        Fuel $NC (missions/daily) is for mining only. Only Mined $NC swaps into $GRAM.
      </p>
      <div className="flex gap-2">
        <input
          type="number"
          min={1000}
          step={1000}
          value={ncInput}
          onChange={(e) => setNcInput(e.target.value)}
          placeholder="Mined $NC amount (min 1,000)"
          className="flex-1 bg-slate-900/90 border border-white/15 rounded-xl px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-blue-400"
        />
        <button
          onClick={handleSwap}
          disabled={loading}
          className="btn-mint-glass px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
        >
          {loading ? <Loader2 size={14} className="animate-spin" /> : 'Swap'}
        </button>
      </div>
      <div className="flex items-center justify-between text-[11px]">
        <span className="text-slate-400">You receive:</span>
        <span className="font-mono font-bold text-emerald-300">{previewTon} GRAM</span>
      </div>
      {msg && (
        <div className={`text-[11px] font-semibold ${msg.type === 'ok' ? 'text-emerald-300' : 'text-red-300'}`}>
          {msg.text}
        </div>
      )}
    </div>
  );
};
