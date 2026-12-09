import React, { useEffect, useRef, useState } from 'react';

interface VUMeterProps {
  analyser: AnalyserNode | null;
}

const VUMeter: React.FC<VUMeterProps> = ({ analyser }) => {
  const [levelPct, setLevelPct] = useState(0);
  const [peakPct, setPeakPct] = useState(0);
  const [dbDisplay, setDbDisplay] = useState(-60);
  const [isClipping, setIsClipping] = useState(false);

  const animationRef = useRef<number | undefined>(undefined);
  const peakRef = useRef(0);
  const peakHoldUntilRef = useRef(0);
  const clipHoldUntilRef = useRef(0);

  useEffect(() => {
    if (!analyser) {
      setLevelPct(0);
      setPeakPct(0);
      setDbDisplay(-60);
      setIsClipping(false);
      return;
    }

    const timeData = new Float32Array(analyser.fftSize);

    const update = () => {
      analyser.getFloatTimeDomainData(timeData);

      let sumSq = 0;
      let maxSample = 0;
      for (let i = 0; i < timeData.length; i++) {
        const abs = Math.abs(timeData[i]);
        if (abs > maxSample) maxSample = abs;
        sumSq += timeData[i] * timeData[i];
      }

      const rms = Math.sqrt(sumSq / timeData.length);
      const rmsDb = rms > 1e-5 ? Math.max(-60, Math.min(0, 20 * Math.log10(rms))) : -60;
      const pct = ((rmsDb + 60) / 60) * 100;

      const now = performance.now();
      if (pct >= peakRef.current) {
        peakRef.current = pct;
        peakHoldUntilRef.current = now + 900;
      } else if (now > peakHoldUntilRef.current) {
        peakRef.current = Math.max(pct, peakRef.current - 1.2);
      }

      if (maxSample >= 0.98) {
        clipHoldUntilRef.current = now + 1200;
      }

      setLevelPct(pct);
      setPeakPct(peakRef.current);
      setDbDisplay(Math.round(rmsDb));
      setIsClipping(now < clipHoldUntilRef.current);

      animationRef.current = requestAnimationFrame(update);
    };

    update();

    return () => {
      if (animationRef.current) cancelAnimationFrame(animationRef.current);
    };
  }, [analyser]);

  return (
    <div className="flex flex-col gap-1.5 w-full">
      <div className="flex justify-between items-center text-[11px] text-zinc-500 mono px-0.5">
        <span>-60dB</span>
        <span>-36dB</span>
        <span>-18dB</span>
        <span>-6dB</span>
        <span className={isClipping ? 'text-red-400 font-semibold' : ''}>
          {dbDisplay <= -60 ? '-∞ dB' : `${dbDisplay} dB`}
        </span>
      </div>

      <div className="relative h-5 bg-zinc-950 rounded overflow-hidden border border-zinc-800">
        <div className="absolute inset-0 flex pointer-events-none">
          <div className="h-full w-[70%] border-r border-zinc-900 bg-emerald-500/5" />
          <div className="h-full w-[20%] border-r border-zinc-900 bg-amber-500/5" />
          <div className="h-full w-[10%] bg-red-500/5" />
        </div>

        <div
          className={`absolute inset-y-0 left-0 transition-[width] duration-75 ${
            levelPct > 90 ? 'bg-red-500' : levelPct > 70 ? 'bg-amber-500' : 'bg-emerald-500'
          }`}
          style={{ width: `${levelPct}%` }}
        />

        <div
          className="absolute inset-y-0 w-0.5 bg-zinc-100"
          style={{ left: `${Math.min(99.5, peakPct)}%` }}
        />
      </div>

      {isClipping && (
        <div className="text-center text-[11px] text-red-400 font-medium">
          Saturação detectada (0 dBFS) — reduza o ganho de entrada
        </div>
      )}
    </div>
  );
};

export default VUMeter;
