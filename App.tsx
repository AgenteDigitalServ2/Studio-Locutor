import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AudioEngine, extractAnalysisSnippetBase64 } from './services/audioEngine';
import { analyzeAudioEnvironment } from './services/geminiService';
import {
  deleteRecording,
  loadRecordings,
  loadSavedConfig,
  loadSavedProcessing,
  loadTeleprompterText,
  saveConfig,
  saveProcessing,
  saveRecording,
  saveTeleprompterText,
  updateRecordingName,
} from './services/storageService';
import {
  AiAnalysisResult,
  AudioProcessingState,
  EQPreset,
  Recording,
  RecordingConfig,
} from './types';
import Waveform from './components/Waveform';
import VUMeter from './components/VUMeter';
import ProcessingPanel from './components/ProcessingPanel';
import Library from './components/Library';
import Teleprompter from './components/Teleprompter';
import AudioPlayer from './components/AudioPlayer';
import {
  AlertCircle,
  CheckCircle2,
  FileText,
  Mic,
  RefreshCw,
  Sliders,
  Sparkles,
  Square,
  X,
} from 'lucide-react';

const App: React.FC = () => {
  const [isRecording, setIsRecording] = useState(false);
  const [recordings, setRecordings] = useState<Recording[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [recordingTime, setRecordingTime] = useState(0);
  const [teleprompterText, setTeleprompterText] = useState(() => loadTeleprompterText());
  const [showTeleprompter, setShowTeleprompter] = useState(false);

  const [config, setConfig] = useState<RecordingConfig>(() => loadSavedConfig());
  const [processing, setProcessing] = useState<AudioProcessingState>(() => loadSavedProcessing());

  const [micError, setMicError] = useState<string | null>(null);
  const [actualSampleRate, setActualSampleRate] = useState<number>(config.sampleRate);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  const [aiAnalyzing, setAiAnalyzing] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiFeedback, setAiFeedback] = useState<AiAnalysisResult | null>(null);

  const engineRef = useRef<AudioEngine | null>(null);
  const timerRef = useRef<number | undefined>(undefined);
  const startStampRef = useRef<number>(0);
  const processingRef = useRef<AudioProcessingState>(processing);
  const recordingsRef = useRef<Recording[]>([]);
  const [analyser, setAnalyser] = useState<AnalyserNode | null>(null);

  processingRef.current = processing;
  recordingsRef.current = recordings;

  // Load persisted recordings on mount
  useEffect(() => {
    let active = true;
    loadRecordings().then((items) => {
      if (!active) {
        items.forEach((r) => URL.revokeObjectURL(r.url));
        return;
      }
      setRecordings(items);
      if (items.length > 0) {
        setSelectedId(items[0].id);
      }
    });

    return () => {
      active = false;
      recordingsRef.current.forEach((r) => URL.revokeObjectURL(r.url));
    };
  }, []);

  // Persist user preferences
  useEffect(() => {
    saveTeleprompterText(teleprompterText);
  }, [teleprompterText]);

  useEffect(() => {
    saveConfig(config);
  }, [config]);

  useEffect(() => {
    saveProcessing(processing);
    engineRef.current?.updateProcessing(processing);
  }, [processing]);

  const startEngine = useCallback(async (targetConfig: RecordingConfig) => {
    setMicError(null);
    engineRef.current?.close();
    setAnalyser(null);

    try {
      const engine = new AudioEngine();
      await engine.init(targetConfig, processingRef.current);
      engineRef.current = engine;
      setAnalyser(engine.getAnalyser());
      setActualSampleRate(engine.getActualSampleRate());
    } catch (err) {
      const msg =
        err instanceof Error && err.name === 'NotAllowedError'
          ? 'Permissão de microfone negada. Libere o acesso ao microfone no navegador para gravar.'
          : 'Não foi possível iniciar o dispositivo de áudio. Verifique se há um microfone conectado.';
      setMicError(msg);
    }
  }, []);

  useEffect(() => {
    startEngine(config);
    return () => {
      engineRef.current?.close();
    };
  }, [config, startEngine]);

  const selectedRecording = useMemo(() => {
    if (recordings.length === 0) return null;
    return recordings.find((r) => r.id === selectedId) ?? recordings[0];
  }, [recordings, selectedId]);

  const showNotice = (msg: string) => {
    setStatusNotice(msg);
    window.setTimeout(() => {
      setStatusNotice((current) => (current === msg ? null : current));
    }, 3500);
  };

  const toggleRecording = async () => {
    if (!engineRef.current) {
      await startEngine(config);
      if (!engineRef.current) return;
    }

    if (!isRecording) {
      await engineRef.current.startRecording();
      setIsRecording(true);
      setRecordingTime(0);
      startStampRef.current = performance.now();
      timerRef.current = window.setInterval(() => {
        setRecordingTime(Math.floor(performance.now() - startStampRef.current));
      }, 50);
    } else {
      window.clearInterval(timerRef.current);
      const result = engineRef.current.stopRecording();
      setIsRecording(false);

      if (result.blob.size <= 44 || result.durationMs < 150) {
        setRecordingTime(0);
        showNotice('Gravação muito curta descartada.');
        return;
      }

      const id =
        typeof crypto !== 'undefined' && crypto.randomUUID
          ? crypto.randomUUID()
          : Math.random().toString(36).slice(2, 11);

      const newRecording: Recording = {
        id,
        name: `Tomada ${recordings.length + 1}`,
        blob: result.blob,
        duration: result.durationMs || recordingTime,
        timestamp: Date.now(),
        url: URL.createObjectURL(result.blob),
        config: {
          ...config,
          sampleRate: (result.actualSampleRate === 44100 ? 44100 : 48000) as RecordingConfig['sampleRate'],
        },
        mimeType: 'audio/wav',
        presetUsed: processing.preset,
      };

      setRecordings((prev) => [newRecording, ...prev]);
      setSelectedId(newRecording.id);
      await saveRecording(newRecording);
      showNotice(`${newRecording.name} salva em WAV (${config.bitDepth}-bit).`);
    }
  };

  const discardCurrentRecording = () => {
    window.clearInterval(timerRef.current);
    if (isRecording && engineRef.current) {
      engineRef.current.cancelRecording();
      setIsRecording(false);
      showNotice('Tomada atual descartada.');
    }
    setRecordingTime(0);
  };

  const handleRename = async (id: string, newName: string) => {
    setRecordings((prev) => prev.map((r) => (r.id === id ? { ...r, name: newName } : r)));
    await updateRecordingName(id, newName);
  };

  const handleDelete = async (id: string) => {
    const target = recordings.find((r) => r.id === id);
    if (target) {
      URL.revokeObjectURL(target.url);
    }
    const next = recordings.filter((r) => r.id !== id);
    setRecordings(next);
    if (selectedId === id) {
      setSelectedId(next[0]?.id ?? null);
    }
    await deleteRecording(id);
  };

  const runAiAnalysis = async () => {
    if (!selectedRecording) return;
    setAiAnalyzing(true);
    setAiError(null);

    try {
      const { base64, mimeType } = await extractAnalysisSnippetBase64(selectedRecording.blob);
      const result = await analyzeAudioEnvironment(base64, mimeType);
      setAiFeedback(result);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erro ao analisar acústica.';
      setAiError(msg);
    } finally {
      setAiAnalyzing(false);
    }
  };

  const applyAiSuggestions = () => {
    if (!aiFeedback) return;
    const clampedGate = Math.max(-65, Math.min(-20, Math.round(aiFeedback.suggestions.gateThreshold)));
    const matchedPreset = Object.values(EQPreset).find(
      (p) => p.toLowerCase() === aiFeedback.suggestions.recommendedPreset.toLowerCase()
    );

    setProcessing((prev) => ({
      ...prev,
      noiseReduction: true,
      gate: true,
      gateThresholdDb: clampedGate,
      normalization: true,
      preset: matchedPreset ?? prev.preset,
    }));
    showNotice('Sugestões acústicas aplicadas ao DSP em tempo real.');
  };

  const formatTime = (ms: number) => {
    const s = Math.floor(ms / 1000);
    const m = Math.floor(s / 60);
    const cs = Math.floor((ms % 1000) / 10);
    return `${m.toString().padStart(2, '0')}:${(s % 60).toString().padStart(2, '0')}.${cs
      .toString()
      .padStart(2, '0')}`;
  };

  return (
    <div className="min-h-screen bg-[#09090b] text-zinc-100 flex flex-col">
      {/* Top Bar Contract: 3 zones */}
      <header className="sticky top-0 z-40 bg-zinc-950/90 backdrop-blur-md border-b border-zinc-800/90">
        <div className="max-w-6xl mx-auto px-6 py-3.5 flex items-center justify-between gap-8">
          <a
            href="#gravador"
            className="text-lg font-bold tracking-tight text-white whitespace-nowrap shrink-0 font-display"
          >
            StudioPro
          </a>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-zinc-400">
            <a href="#gravador" className="hover:text-white transition-colors whitespace-nowrap shrink-0">
              Gravador
            </a>
            <a href="#processamento" className="hover:text-white transition-colors whitespace-nowrap shrink-0">
              Processamento
            </a>
            <a href="#biblioteca" className="hover:text-white transition-colors whitespace-nowrap shrink-0">
              Biblioteca
            </a>
          </nav>

          <div className="shrink-0">
            <button
              type="button"
              onClick={() => setShowTeleprompter((v) => !v)}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 border ${
                showTeleprompter
                  ? 'bg-blue-600 border-blue-500 text-white'
                  : 'bg-zinc-900 border-zinc-700 text-zinc-200 hover:border-zinc-500'
              }`}
            >
              <FileText className="w-3.5 h-3.5" />
              {showTeleprompter ? 'Ocultar Teleprompter' : 'Abrir Teleprompter'}
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-6xl w-full mx-auto px-4 sm:px-6 py-8 grid lg:grid-cols-12 gap-6 flex-1">
        <div className="lg:col-span-8 space-y-6">
          {micError && (
            <div className="bg-red-950/50 border border-red-800/80 rounded-xl p-4 flex items-center justify-between gap-4">
              <div className="flex items-center gap-3 text-sm text-red-200">
                <AlertCircle className="w-5 h-5 text-red-400 shrink-0" />
                <span>{micError}</span>
              </div>
              <button
                type="button"
                onClick={() => startEngine(config)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-red-600 hover:bg-red-500 text-white shrink-0 whitespace-nowrap"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Tentar novamente
              </button>
            </div>
          )}

          {showTeleprompter && (
            <Teleprompter
              text={teleprompterText}
              isActive={isRecording}
              onTextChange={setTeleprompterText}
            />
          )}

          {/* Main Studio Console */}
          <section
            id="gravador"
            className="bg-zinc-900/70 border border-zinc-800 p-6 sm:p-8 rounded-2xl space-y-8"
          >
            <div className="flex items-center justify-between gap-4 flex-wrap">
              <div className="text-xs text-zinc-400 mono">
                {(actualSampleRate / 1000).toFixed(1)} kHz · {config.bitDepth}-bit WAV ·{' '}
                {config.channels === 'mono' ? 'Mono' : 'Estéreo'}
              </div>
              <div className="text-xs font-medium text-zinc-400">
                {isRecording ? (
                  <span className="text-red-400">Gravando sinal processado</span>
                ) : (
                  <span>Pronto para gravar</span>
                )}
              </div>
            </div>

            <div className="text-center py-2">
              <div
                className={`text-5xl sm:text-6xl mono font-light tracking-tight ${
                  isRecording ? 'text-white' : 'text-zinc-400'
                }`}
              >
                {formatTime(recordingTime)}
              </div>
            </div>

            <div className="space-y-4">
              <Waveform analyser={analyser} isRecording={isRecording} />
              <VUMeter analyser={analyser} />
            </div>

            <div className="flex items-center justify-center gap-6 pt-2">
              <button
                type="button"
                disabled={isRecording}
                onClick={() =>
                  setConfig((prev) => ({
                    ...prev,
                    channels: prev.channels === 'mono' ? 'stereo' : 'mono',
                  }))
                }
                className="w-11 h-11 flex items-center justify-center rounded-full bg-zinc-800 border border-zinc-700 text-zinc-300 hover:text-white hover:border-zinc-500 disabled:opacity-40 transition-colors"
                title={`Alternar canal (atual: ${config.channels === 'mono' ? 'Mono' : 'Estéreo'})`}
              >
                <Sliders className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={toggleRecording}
                aria-label={isRecording ? 'Parar gravação' : 'Iniciar gravação'}
                className={`w-20 h-20 rounded-full flex items-center justify-center transition-transform active:scale-95 border-4 ${
                  isRecording
                    ? 'bg-zinc-100 hover:bg-white text-zinc-950 border-zinc-300'
                    : 'bg-red-600 hover:bg-red-500 text-white border-red-400/30'
                }`}
              >
                {isRecording ? <Square className="w-7 h-7 fill-current" /> : <Mic className="w-7 h-7" />}
              </button>

              <button
                type="button"
                disabled={!isRecording && recordingTime === 0}
                onClick={discardCurrentRecording}
                className="w-11 h-11 flex items-center justify-center rounded-full bg-zinc-800 border border-zinc-700 text-zinc-300 hover:text-red-300 hover:border-red-700 disabled:opacity-35 transition-colors"
                title="Descartar tomada atual"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {statusNotice && (
              <div className="flex items-center justify-center gap-2 text-xs text-emerald-300">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>{statusNotice}</span>
              </div>
            )}
          </section>

          {/* Audio Format Config */}
          <div className="grid sm:grid-cols-2 gap-4">
            <div className="bg-zinc-900/60 border border-zinc-800 px-4 py-3.5 rounded-xl flex items-center justify-between gap-4">
              <span className="text-xs text-zinc-400 font-medium">Taxa de Amostragem</span>
              <select
                disabled={isRecording}
                className="bg-zinc-950 border border-zinc-700 text-xs rounded-lg px-2.5 py-1.5 outline-none text-zinc-200 disabled:opacity-50"
                value={config.sampleRate}
                onChange={(e) =>
                  setConfig((prev) => ({
                    ...prev,
                    sampleRate: Number(e.target.value) as RecordingConfig['sampleRate'],
                  }))
                }
              >
                <option value={44100}>44.1 kHz</option>
                <option value={48000}>48.0 kHz</option>
              </select>
            </div>

            <div className="bg-zinc-900/60 border border-zinc-800 px-4 py-3.5 rounded-xl flex items-center justify-between gap-4">
              <span className="text-xs text-zinc-400 font-medium">Profundidade WAV</span>
              <select
                disabled={isRecording}
                className="bg-zinc-950 border border-zinc-700 text-xs rounded-lg px-2.5 py-1.5 outline-none text-zinc-200 disabled:opacity-50"
                value={config.bitDepth}
                onChange={(e) =>
                  setConfig((prev) => ({
                    ...prev,
                    bitDepth: Number(e.target.value) as RecordingConfig['bitDepth'],
                  }))
                }
              >
                <option value={16}>16-bit PCM</option>
                <option value={24}>24-bit PCM</option>
              </select>
            </div>
          </div>

          {/* Selected Take Player */}
          {selectedRecording && !isRecording && (
            <AudioPlayer
              recording={selectedRecording}
              onAnalyze={runAiAnalysis}
              analyzing={aiAnalyzing}
            />
          )}

          {aiError && (
            <div className="bg-amber-950/40 border border-amber-800/70 rounded-xl p-4 flex items-center gap-3 text-xs text-amber-200">
              <AlertCircle className="w-4 h-4 text-amber-400 shrink-0" />
              <span>{aiError}</span>
            </div>
          )}

          {aiFeedback && (
            <section className="bg-zinc-900/80 border border-blue-500/40 p-5 rounded-xl space-y-4">
              <div className="flex items-start justify-between gap-4 flex-wrap">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 text-sm font-semibold text-blue-200">
                    <Sparkles className="w-4 h-4 text-blue-400" />
                    <span>Diagnóstico Acústico da IA</span>
                  </div>
                  <p className="text-xs text-zinc-300">
                    Ambiente: <span className="text-white font-medium">{aiFeedback.acoustics}</span> · Ruído:{' '}
                    <span className="text-white font-medium">{aiFeedback.noiseLevel}</span>
                  </p>
                </div>

                <button
                  type="button"
                  onClick={applyAiSuggestions}
                  className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-blue-600 hover:bg-blue-500 text-white transition-colors whitespace-nowrap"
                >
                  Aplicar sugestões no DSP
                </button>
              </div>

              <div className="grid sm:grid-cols-3 gap-2.5 text-xs mono">
                <div className="bg-zinc-950 border border-zinc-800 p-3 rounded-lg">
                  <div className="text-[11px] text-zinc-500">Noise Gate</div>
                  <div className="text-zinc-100 font-medium mt-0.5">
                    {aiFeedback.suggestions.gateThreshold} dB
                  </div>
                </div>
                <div className="bg-zinc-950 border border-zinc-800 p-3 rounded-lg">
                  <div className="text-[11px] text-zinc-500">Compressor</div>
                  <div className="text-zinc-100 font-medium mt-0.5">
                    {aiFeedback.suggestions.compThreshold} dB · {aiFeedback.suggestions.compRatio}
                  </div>
                </div>
                <div className="bg-zinc-950 border border-zinc-800 p-3 rounded-lg">
                  <div className="text-[11px] text-zinc-500">Preset Ideal</div>
                  <div className="text-zinc-100 font-medium mt-0.5 truncate">
                    {aiFeedback.suggestions.recommendedPreset}
                  </div>
                </div>
              </div>

              {aiFeedback.suggestions.eqCleansing?.length > 0 && (
                <div className="text-xs text-zinc-300">
                  <span className="text-zinc-500">Cortes de EQ sugeridos: </span>
                  {aiFeedback.suggestions.eqCleansing.join(' · ')}
                </div>
              )}

              {aiFeedback.suggestions.notes && (
                <p className="text-xs text-zinc-400 leading-relaxed">{aiFeedback.suggestions.notes}</p>
              )}
            </section>
          )}
        </div>

        <div className="lg:col-span-4 space-y-6">
          <ProcessingPanel state={processing} setState={setProcessing} />
          <Library
            recordings={recordings}
            selectedId={selectedRecording?.id ?? null}
            onSelect={(id) => setSelectedId(id)}
            onRename={handleRename}
            onDelete={handleDelete}
          />
        </div>
      </main>
    </div>
  );
};

export default App;
