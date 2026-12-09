import React from 'react';
import { PRESETS } from '../constants';
import { AudioProcessingState, EQPreset } from '../types';
import { Sparkles, Wind, ShieldCheck, BarChart3, SlidersHorizontal } from 'lucide-react';

interface ProcessingPanelProps {
  state: AudioProcessingState;
  setState: React.Dispatch<React.SetStateAction<AudioProcessingState>>;
}

const ProcessingPanel: React.FC<ProcessingPanelProps> = ({ state, setState }) => {
  const toggleFlag = (key: 'noiseReduction' | 'deEsser' | 'gate' | 'normalization') => {
    setState((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const gainDb = Math.round(20 * Math.log10(state.inputGain));

  return (
    <section id="processamento" className="bg-zinc-900/60 p-5 rounded-xl border border-zinc-800 space-y-6">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold text-zinc-200 tracking-tight">DSP em Tempo Real</h2>
        <span className="text-xs text-zinc-500 mono">Ativo na gravação</span>
      </div>

      {/* Input Gain */}
      <div className="space-y-2">
        <div className="flex items-center justify-between text-xs">
          <span className="text-zinc-400 flex items-center gap-1.5">
            <SlidersHorizontal className="w-3.5 h-3.5 text-zinc-500" />
            Ganho de Entrada
          </span>
          <span className="mono text-zinc-200 font-medium">
            {gainDb >= 0 ? `+${gainDb}` : gainDb} dB
          </span>
        </div>
        <input
          type="range"
          min="0.5"
          max="2.5"
          step="0.05"
          value={state.inputGain}
          onChange={(e) => setState((prev) => ({ ...prev, inputGain: Number(e.target.value) }))}
          className="w-full accent-blue-500 cursor-pointer"
        />
      </div>

      {/* DSP Toggles */}
      <div className="grid grid-cols-2 gap-2.5">
        {[
          { id: 'noiseReduction' as const, label: 'Redução de Ruído', sub: 'HPF 85Hz + 60Hz', Icon: Sparkles },
          { id: 'deEsser' as const, label: 'De-Esser Digital', sub: 'Corte 6.8kHz', Icon: Wind },
          { id: 'gate' as const, label: 'Adaptive Gate', sub: `${state.gateThresholdDb} dB`, Icon: ShieldCheck },
          { id: 'normalization' as const, label: 'Auto-Normalize', sub: 'Pico -1.0 dBFS', Icon: BarChart3 },
        ].map(({ id, label, sub, Icon }) => {
          const active = state[id];
          return (
            <button
              key={id}
              type="button"
              onClick={() => toggleFlag(id)}
              className={`flex flex-col items-start gap-1.5 p-3 rounded-lg border text-left transition-colors ${
                active
                  ? 'bg-blue-600/15 border-blue-500/70 text-zinc-100'
                  : 'bg-zinc-950/70 border-zinc-800 text-zinc-400 hover:border-zinc-700 hover:text-zinc-200'
              }`}
            >
              <div className="flex items-center justify-between w-full">
                <Icon className={`w-4 h-4 ${active ? 'text-blue-400' : 'text-zinc-500'}`} />
                <span className={`text-[11px] mono ${active ? 'text-blue-300' : 'text-zinc-600'}`}>
                  {active ? 'ON' : 'OFF'}
                </span>
              </div>
              <span className="text-xs font-medium leading-tight">{label}</span>
              <span className="text-[11px] text-zinc-500 mono">{sub}</span>
            </button>
          );
        })}
      </div>

      {/* Gate Threshold slider when Gate is enabled */}
      {state.gate && (
        <div className="space-y-2 pt-1 border-t border-zinc-800/80">
          <div className="flex items-center justify-between text-xs pt-2">
            <span className="text-zinc-400">Limiar do Noise Gate</span>
            <span className="mono text-zinc-200">{state.gateThresholdDb} dB</span>
          </div>
          <input
            type="range"
            min="-65"
            max="-20"
            step="1"
            value={state.gateThresholdDb}
            onChange={(e) => setState((prev) => ({ ...prev, gateThresholdDb: Number(e.target.value) }))}
            className="w-full accent-blue-500 cursor-pointer"
          />
        </div>
      )}

      {/* Voice Presets */}
      <div className="space-y-3 pt-2 border-t border-zinc-800/80">
        <h3 className="text-xs font-semibold text-zinc-400 uppercase tracking-wider">Presets de Locução</h3>
        <div className="space-y-1.5 max-h-60 overflow-y-auto pr-1">
          {PRESETS.map((preset) => {
            const selected = state.preset === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => setState((prev) => ({ ...prev, preset: preset.id as EQPreset }))}
                className={`w-full flex flex-col items-start px-3 py-2.5 rounded-lg border text-left transition-colors ${
                  selected
                    ? 'bg-zinc-100 border-zinc-100 text-zinc-950'
                    : 'bg-zinc-950/60 border-zinc-800/90 text-zinc-300 hover:border-zinc-700'
                }`}
              >
                <span className="text-xs font-semibold">{preset.label}</span>
                <span className={`text-[11px] ${selected ? 'text-zinc-600' : 'text-zinc-500'}`}>
                  {preset.description}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
};

export default ProcessingPanel;
