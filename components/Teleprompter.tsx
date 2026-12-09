import React, { useEffect, useRef, useState } from 'react';
import { Check, Pencil, RotateCcw } from 'lucide-react';

interface TeleprompterProps {
  text: string;
  isActive: boolean;
  onTextChange: (text: string) => void;
}

const Teleprompter: React.FC<TeleprompterProps> = ({ text, isActive, onTextChange }) => {
  const [fontSize, setFontSize] = useState(24);
  const [scrollSpeed, setScrollSpeed] = useState(2);
  const [isEditing, setIsEditing] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let frameId: number | undefined;
    let lastTime = performance.now();
    let accumulator = 0;

    const tick = (now: number) => {
      const dt = (now - lastTime) / 1000;
      lastTime = now;

      if (scrollRef.current && scrollSpeed > 0) {
        const pxPerSec = scrollSpeed * 18;
        accumulator += pxPerSec * dt;
        if (accumulator >= 1) {
          const step = Math.floor(accumulator);
          scrollRef.current.scrollTop += step;
          accumulator -= step;
        }
      }

      frameId = requestAnimationFrame(tick);
    };

    if (isActive && !isEditing && scrollSpeed > 0) {
      frameId = requestAnimationFrame(tick);
    }

    return () => {
      if (frameId) cancelAnimationFrame(frameId);
    };
  }, [isActive, isEditing, scrollSpeed]);

  const resetScroll = () => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = 0;
    }
  };

  return (
    <div className="bg-zinc-950 border border-zinc-800 rounded-xl overflow-hidden flex flex-col h-64">
      <div className="flex items-center justify-between gap-4 px-3 py-2 bg-zinc-900/70 border-b border-zinc-800 flex-wrap">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setIsEditing(!isEditing)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
              isEditing
                ? 'bg-emerald-600 text-white hover:bg-emerald-500'
                : 'bg-zinc-800 text-zinc-200 hover:bg-zinc-700'
            }`}
          >
            {isEditing ? (
              <>
                <Check className="w-3.5 h-3.5" />
                Salvar roteiro
              </>
            ) : (
              <>
                <Pencil className="w-3.5 h-3.5" />
                Editar roteiro
              </>
            )}
          </button>

          {!isEditing && (
            <button
              type="button"
              onClick={resetScroll}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs text-zinc-400 hover:text-zinc-100 bg-zinc-800/70 hover:bg-zinc-800 transition-colors"
              title="Voltar ao início do texto"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Início
            </button>
          )}
        </div>

        {!isEditing && (
          <div className="flex items-center gap-4">
            <div className="flex items-center gap-2">
              <span className="text-[11px] text-zinc-400">Velocidade</span>
              <input
                type="range"
                min="0"
                max="10"
                step="1"
                value={scrollSpeed}
                onChange={(e) => setScrollSpeed(Number(e.target.value))}
                className="w-20 accent-blue-500 cursor-pointer"
              />
              <span className="text-[11px] mono text-zinc-300 w-4">{scrollSpeed}</span>
            </div>

            <div className="flex items-center gap-1.5">
              <span className="text-[11px] text-zinc-400">Fonte</span>
              <button
                type="button"
                onClick={() => setFontSize((f) => Math.max(14, f - 2))}
                className="w-7 h-7 bg-zinc-800 hover:bg-zinc-700 rounded text-xs font-medium text-zinc-200"
              >
                -
              </button>
              <button
                type="button"
                onClick={() => setFontSize((f) => Math.min(54, f + 2))}
                className="w-7 h-7 bg-zinc-800 hover:bg-zinc-700 rounded text-xs font-medium text-zinc-200"
              >
                +
              </button>
            </div>
          </div>
        )}
      </div>

      <div className="flex-1 relative overflow-hidden">
        {isEditing ? (
          <textarea
            className="w-full h-full bg-transparent p-4 outline-none text-zinc-200 resize-none text-sm leading-relaxed"
            placeholder="Cole ou digite seu roteiro de locução aqui..."
            value={text}
            onChange={(e) => onTextChange(e.target.value)}
          />
        ) : (
          <div
            ref={scrollRef}
            className="w-full h-full px-6 py-5 overflow-y-auto no-scrollbar"
            style={{ fontSize: `${fontSize}px`, lineHeight: '1.55' }}
          >
            <div className="pb-56 text-zinc-200 font-medium whitespace-pre-wrap">
              {text || 'Clique em "Editar roteiro" para adicionar o texto da sua locução.'}
            </div>
          </div>
        )}
        <div className="absolute top-1/2 left-0 right-0 h-px bg-blue-500/35 pointer-events-none" />
      </div>
    </div>
  );
};

export default Teleprompter;
