import React, { useEffect, useRef, useState } from 'react';
import { Recording } from '../types';
import { Download, Pause, Play, Sparkles, Volume2 } from 'lucide-react';

interface AudioPlayerProps {
  recording: Recording;
  onAnalyze?: () => void;
  analyzing?: boolean;
}

const AudioPlayer: React.FC<AudioPlayerProps> = ({ recording, onAnalyze, analyzing = false }) => {
  const audioRef = useRef<HTMLAudioElement>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(recording.duration / 1000);
  const [volume, setVolume] = useState(1);

  useEffect(() => {
    setIsPlaying(false);
    setCurrentTime(0);
    setDuration(recording.duration / 1000);
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
  }, [recording.id, recording.duration]);

  const togglePlay = async () => {
    const audio = audioRef.current;
    if (!audio) return;
    if (isPlaying) {
      audio.pause();
      setIsPlaying(false);
    } else {
      await audio.play();
      setIsPlaying(true);
    }
  };

  const handleSeek = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = Number(e.target.value);
    if (audioRef.current) {
      audioRef.current.currentTime = val;
    }
    setCurrentTime(val);
  };

  const handleVolume = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = Number(e.target.value);
    setVolume(val);
    if (audioRef.current) {
      audioRef.current.volume = val;
    }
  };

  const formatSec = (sec: number) => {
    if (!Number.isFinite(sec) || sec < 0) return '00:00';
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  const safeFilename = `${recording.name.replace(/[^a-zA-Z0-9À-ÿ_-]+/g, '_')}.wav`;

  return (
    <div className="bg-zinc-900/70 border border-zinc-800 p-4 rounded-xl space-y-3">
      <audio
        ref={audioRef}
        src={recording.url}
        onTimeUpdate={() => setCurrentTime(audioRef.current?.currentTime ?? 0)}
        onLoadedMetadata={() => {
          const d = audioRef.current?.duration;
          if (d && Number.isFinite(d)) setDuration(d);
        }}
        onEnded={() => {
          setIsPlaying(false);
          setCurrentTime(0);
        }}
        className="hidden"
      />

      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={togglePlay}
            aria-label={isPlaying ? 'Pausar gravação' : 'Reproduzir gravação'}
            className="w-10 h-10 bg-blue-600 hover:bg-blue-500 rounded-full flex items-center justify-center text-white transition-colors shrink-0"
          >
            {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 ml-0.5" />}
          </button>

          <div className="min-w-0">
            <p className="text-sm font-semibold text-zinc-100 truncate">{recording.name}</p>
            <p className="text-xs text-zinc-400 mono">
              {(recording.config.sampleRate / 1000).toFixed(1)} kHz · {recording.config.bitDepth}-bit ·{' '}
              {recording.config.channels === 'mono' ? 'Mono' : 'Estéreo'}
              {recording.presetUsed && recording.presetUsed !== 'Nenhum' ? ` · ${recording.presetUsed}` : ''}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {onAnalyze && (
            <button
              type="button"
              onClick={onAnalyze}
              disabled={analyzing}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium bg-zinc-800 hover:bg-zinc-700 text-blue-300 border border-zinc-700 disabled:opacity-50 transition-colors whitespace-nowrap"
            >
              <Sparkles className="w-3.5 h-3.5" />
              {analyzing ? 'Analisando...' : 'Analisar Acústica'}
            </button>
          )}
          <a
            href={recording.url}
            download={safeFilename}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium bg-zinc-100 hover:bg-white text-zinc-950 transition-colors whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            Exportar WAV
          </a>
        </div>
      </div>

      {/* Seek & Volume */}
      <div className="flex items-center gap-3 pt-1">
        <span className="text-[11px] mono text-zinc-400 w-11">{formatSec(currentTime)}</span>
        <input
          type="range"
          min="0"
          max={Math.max(0.1, duration)}
          step="0.05"
          value={Math.min(currentTime, duration)}
          onChange={handleSeek}
          className="flex-1 accent-blue-500 cursor-pointer"
        />
        <span className="text-[11px] mono text-zinc-500 w-11 text-right">{formatSec(duration)}</span>

        <div className="hidden sm:flex items-center gap-1.5 pl-2 border-l border-zinc-800">
          <Volume2 className="w-3.5 h-3.5 text-zinc-500" />
          <input
            type="range"
            min="0"
            max="1"
            step="0.05"
            value={volume}
            onChange={handleVolume}
            className="w-16 accent-zinc-400 cursor-pointer"
            aria-label="Volume de reprodução"
          />
        </div>
      </div>
    </div>
  );
};

export default AudioPlayer;
