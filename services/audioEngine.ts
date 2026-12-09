import { PRESETS } from '../constants';
import { AudioProcessingState, BitDepth, ChannelMode, EQPreset, RecordingConfig } from '../types';

export interface StopRecordingResult {
  blob: Blob;
  actualSampleRate: number;
  durationMs: number;
}

function encodeWav(
  channelsData: Float32Array[],
  sampleRate: number,
  bitDepth: BitDepth
): Blob {
  const numChannels = channelsData.length;
  const numSamples = channelsData[0]?.length ?? 0;
  const bytesPerSample = bitDepth / 8;
  const blockAlign = numChannels * bytesPerSample;
  const dataSize = numSamples * blockAlign;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);

  const writeString = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  // RIFF header
  writeString(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeString(8, 'WAVE');

  // fmt subchunk
  writeString(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM
  view.setUint16(20, 1, true); // Linear PCM
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, bitDepth, true);

  // data subchunk
  writeString(36, 'data');
  view.setUint32(40, dataSize, true);

  let offset = 44;
  if (bitDepth === 16) {
    for (let i = 0; i < numSamples; i++) {
      for (let ch = 0; ch < numChannels; ch++) {
        const clamped = Math.max(-1, Math.min(1, channelsData[ch][i]));
        const sample = clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff;
        view.setInt16(offset, sample, true);
        offset += 2;
      }
    }
  } else {
    // 24-bit signed little-endian PCM
    for (let i = 0; i < numSamples; i++) {
      for (let ch = 0; ch < numChannels; ch++) {
        const clamped = Math.max(-1, Math.min(1, channelsData[ch][i]));
        const intVal = Math.round(clamped < 0 ? clamped * 0x800000 : clamped * 0x7fffff);
        view.setUint8(offset, intVal & 0xff);
        view.setUint8(offset + 1, (intVal >> 8) & 0xff);
        view.setUint8(offset + 2, (intVal >> 16) & 0xff);
        offset += 3;
      }
    }
  }

  return new Blob([buffer], { type: 'audio/wav' });
}

function mergeBuffers(chunks: Float32Array[]): Float32Array {
  let totalLength = 0;
  for (const chunk of chunks) {
    totalLength += chunk.length;
  }
  const result = new Float32Array(totalLength);
  let offset = 0;
  for (const chunk of chunks) {
    result.set(chunk, offset);
    offset += chunk.length;
  }
  return result;
}

export async function extractAnalysisSnippetBase64(blob: Blob): Promise<{ base64: string; mimeType: string }> {
  const arrayBuffer = await blob.arrayBuffer();
  const tempCtx = new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();

  try {
    const decoded = await tempCtx.decodeAudioData(arrayBuffer.slice(0));
    const targetRate = 16000;
    const maxDurationSec = 15;
    const durationSec = Math.min(decoded.duration, maxDurationSec);
    const frameCount = Math.max(1, Math.floor(durationSec * targetRate));

    const offlineCtx = new OfflineAudioContext(1, frameCount, targetRate);
    const source = offlineCtx.createBufferSource();
    source.buffer = decoded;
    source.connect(offlineCtx.destination);
    source.start(0, 0, durationSec);

    const rendered = await offlineCtx.startRendering();
    const monoWav = encodeWav([rendered.getChannelData(0)], targetRate, 16);

    const base64 = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => {
        const dataUrl = reader.result as string;
        resolve(dataUrl.split(',')[1] || '');
      };
      reader.onerror = () => reject(new Error('Falha ao ler áudio para análise.'));
      reader.readAsDataURL(monoWav);
    });

    return { base64, mimeType: 'audio/wav' };
  } finally {
    await tempCtx.close();
  }
}

export class AudioEngine {
  private context: AudioContext | null = null;
  private stream: MediaStream | null = null;
  private source: MediaStreamAudioSourceNode | null = null;

  // DSP nodes
  private inputGainNode: GainNode | null = null;
  private hpFilter: BiquadFilterNode | null = null;
  private humNotchFilter: BiquadFilterNode | null = null;
  private hissFilter: BiquadFilterNode | null = null;
  private deEsserFilter: BiquadFilterNode | null = null;
  private eqLow: BiquadFilterNode | null = null;
  private eqMid: BiquadFilterNode | null = null;
  private eqHigh: BiquadFilterNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private makeupGainNode: GainNode | null = null;
  private gateGainNode: GainNode | null = null;
  private analyser: AnalyserNode | null = null;
  private processorNode: ScriptProcessorNode | null = null;
  private silentSink: GainNode | null = null;

  private config: RecordingConfig = {
    sampleRate: 48000,
    bitDepth: 24,
    channels: 'mono',
  };

  private processing: AudioProcessingState = {
    noiseReduction: false,
    deEsser: false,
    gate: false,
    normalization: false,
    preset: EQPreset.NONE,
    inputGain: 1,
    gateThresholdDb: -45,
  };

  private isCapturing = false;
  private recordedLeft: Float32Array[] = [];
  private recordedRight: Float32Array[] = [];
  private gateEnvelope = 1;
  private liveGateGain = 1;

  async init(config: RecordingConfig, initialProcessing?: AudioProcessingState) {
    this.config = { ...config };
    if (initialProcessing) {
      this.processing = { ...initialProcessing };
    }

    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    this.context = new AudioCtx({
      sampleRate: config.sampleRate,
    });

    this.stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        channelCount: config.channels === 'stereo' ? 2 : 1,
        sampleRate: config.sampleRate,
        echoCancellation: false,
        noiseSuppression: false,
        autoGainControl: false,
      },
    });

    const channelCount: number = config.channels === 'stereo' ? 2 : 1;

    this.source = this.context.createMediaStreamSource(this.stream);
    this.inputGainNode = this.context.createGain();
    this.hpFilter = this.context.createBiquadFilter();
    this.humNotchFilter = this.context.createBiquadFilter();
    this.hissFilter = this.context.createBiquadFilter();
    this.deEsserFilter = this.context.createBiquadFilter();
    this.eqLow = this.context.createBiquadFilter();
    this.eqMid = this.context.createBiquadFilter();
    this.eqHigh = this.context.createBiquadFilter();
    this.compressor = this.context.createDynamicsCompressor();
    this.makeupGainNode = this.context.createGain();
    this.gateGainNode = this.context.createGain();

    this.analyser = this.context.createAnalyser();
    this.analyser.fftSize = 2048;
    this.analyser.smoothingTimeConstant = 0.78;

    this.processorNode = this.context.createScriptProcessor(4096, channelCount, channelCount);
    this.silentSink = this.context.createGain();
    this.silentSink.gain.value = 0;

    // Configure filter topologies
    this.hpFilter.type = 'highpass';
    this.humNotchFilter.frequency.value = 60;
    this.humNotchFilter.Q.value = 8;
    this.hissFilter.type = 'lowpass';

    this.deEsserFilter.type = 'peaking';
    this.deEsserFilter.frequency.value = 6800;
    this.deEsserFilter.Q.value = 2.8;

    this.eqLow.type = 'lowshelf';
    this.eqMid.type = 'peaking';
    this.eqHigh.type = 'highshelf';

    this.compressor.knee.value = 12;
    this.compressor.attack.value = 0.005;
    this.compressor.release.value = 0.16;

    // Connect DSP graph -> analyser & capture processor
    this.source.connect(this.inputGainNode);
    this.inputGainNode.connect(this.hpFilter);
    this.hpFilter.connect(this.humNotchFilter);
    this.humNotchFilter.connect(this.hissFilter);
    this.hissFilter.connect(this.deEsserFilter);
    this.deEsserFilter.connect(this.eqLow);
    this.eqLow.connect(this.eqMid);
    this.eqMid.connect(this.eqHigh);
    this.eqHigh.connect(this.compressor);
    this.compressor.connect(this.makeupGainNode);
    this.makeupGainNode.connect(this.gateGainNode);

    this.gateGainNode.connect(this.analyser);
    this.makeupGainNode.connect(this.processorNode);
    this.processorNode.connect(this.silentSink);
    this.silentSink.connect(this.context.destination);

    this.processorNode.onaudioprocess = (event) => {
      const inputBuffer = event.inputBuffer;
      const numChannels = inputBuffer.numberOfChannels;
      const length = inputBuffer.length;
      const left = inputBuffer.getChannelData(0);
      const right = numChannels > 1 ? inputBuffer.getChannelData(1) : null;

      // Compute block RMS for live VU/Waveform gate reflection + sample-accurate gate
      let sumSq = 0;
      for (let i = 0; i < length; i++) {
        sumSq += left[i] * left[i];
      }
      const rms = Math.sqrt(sumSq / length);
      const rmsDb = rms > 1e-6 ? 20 * Math.log10(rms) : -100;

      if (this.processing.gate && this.gateGainNode && this.context) {
        const targetLiveGain = rmsDb >= this.processing.gateThresholdDb ? 1 : 0.03;
        this.liveGateGain = targetLiveGain;
        this.gateGainNode.gain.setTargetAtTime(targetLiveGain, this.context.currentTime, 0.025);
      } else if (this.gateGainNode && this.context && this.liveGateGain !== 1) {
        this.liveGateGain = 1;
        this.gateGainNode.gain.setTargetAtTime(1, this.context.currentTime, 0.02);
      }

      if (!this.isCapturing) return;

      const outL = new Float32Array(length);
      const outR = this.config.channels === 'stereo' ? new Float32Array(length) : null;

      if (this.processing.gate) {
        const thresholdLinear = Math.pow(10, this.processing.gateThresholdDb / 20);
        const attackCoeff = 0.08;
        const releaseCoeff = 0.004;

        for (let i = 0; i < length; i++) {
          const sampleL = left[i];
          const sampleR = right ? right[i] : sampleL;
          const level = Math.max(Math.abs(sampleL), Math.abs(sampleR));
          const target = level >= thresholdLinear ? 1 : 0.02;
          const coeff = target > this.gateEnvelope ? attackCoeff : releaseCoeff;
          this.gateEnvelope += (target - this.gateEnvelope) * coeff;

          outL[i] = sampleL * this.gateEnvelope;
          if (outR) outR[i] = sampleR * this.gateEnvelope;
        }
      } else {
        outL.set(left);
        if (outR) {
          outR.set(right ?? left);
        }
      }

      this.recordedLeft.push(outL);
      if (outR) {
        this.recordedRight.push(outR);
      }
    };

    this.updateProcessing(this.processing);
  }

  updateProcessing(nextState: AudioProcessingState) {
    this.processing = { ...nextState };
    if (!this.context) return;

    const now = this.context.currentTime;
    const preset = PRESETS.find((p) => p.id === nextState.preset) ?? PRESETS[0];

    this.inputGainNode?.gain.setTargetAtTime(nextState.inputGain, now, 0.02);

    // High-pass + 60Hz hum + hiss filter
    if (this.hpFilter) {
      this.hpFilter.frequency.setTargetAtTime(nextState.noiseReduction ? 85 : 15, now, 0.02);
    }
    if (this.humNotchFilter) {
      this.humNotchFilter.type = nextState.noiseReduction ? 'notch' : 'allpass';
    }
    if (this.hissFilter) {
      this.hissFilter.frequency.setTargetAtTime(nextState.noiseReduction ? 12500 : 20000, now, 0.02);
    }

    // De-Esser
    if (this.deEsserFilter) {
      this.deEsserFilter.gain.setTargetAtTime(nextState.deEsser ? -6.5 : 0, now, 0.02);
    }

    // 3-Band EQ Preset
    if (this.eqLow && this.eqMid && this.eqHigh) {
      this.eqLow.frequency.setTargetAtTime(preset.lowFreqHz, now, 0.02);
      this.eqLow.gain.setTargetAtTime(preset.lowGainDb, now, 0.02);

      this.eqMid.frequency.setTargetAtTime(preset.midFreqHz, now, 0.02);
      this.eqMid.Q.setTargetAtTime(preset.midQ, now, 0.02);
      this.eqMid.gain.setTargetAtTime(preset.midGainDb, now, 0.02);

      this.eqHigh.frequency.setTargetAtTime(preset.highFreqHz, now, 0.02);
      this.eqHigh.gain.setTargetAtTime(preset.highGainDb, now, 0.02);
    }

    // Broadcast Compressor + Auto-Normalize Boost
    if (this.compressor && this.makeupGainNode) {
      const compThreshold = nextState.normalization
        ? Math.min(preset.compThresholdDb, -22)
        : preset.compThresholdDb;
      const compRatio = nextState.normalization
        ? Math.max(preset.compRatio, 4.0)
        : preset.compRatio;
      const makeup = nextState.normalization
        ? Math.max(preset.makeupGain, 1.45)
        : preset.makeupGain;

      this.compressor.threshold.setTargetAtTime(compThreshold, now, 0.03);
      this.compressor.ratio.setTargetAtTime(compRatio, now, 0.03);
      this.makeupGainNode.gain.setTargetAtTime(makeup, now, 0.03);
    }
  }

  async ensureActive() {
    if (this.context && this.context.state === 'suspended') {
      await this.context.resume();
    }
  }

  async startRecording() {
    await this.ensureActive();
    this.recordedLeft = [];
    this.recordedRight = [];
    this.gateEnvelope = 1;
    this.isCapturing = true;
  }

  cancelRecording() {
    this.isCapturing = false;
    this.recordedLeft = [];
    this.recordedRight = [];
  }

  stopRecording(): StopRecordingResult {
    this.isCapturing = false;
    const sampleRate = this.context?.sampleRate ?? this.config.sampleRate;

    const mergedLeft = mergeBuffers(this.recordedLeft);
    const channels: Float32Array[] = [mergedLeft];

    if (this.config.channels === 'stereo') {
      const mergedRight = mergeBuffers(this.recordedRight);
      channels.push(mergedRight.length === mergedLeft.length ? mergedRight : mergedLeft.slice());
    }

    // Apply post-capture peak normalization to -1.0 dBFS when enabled
    if (this.processing.normalization && mergedLeft.length > 0) {
      let peak = 0;
      for (const ch of channels) {
        for (let i = 0; i < ch.length; i++) {
          const abs = Math.abs(ch[i]);
          if (abs > peak) peak = abs;
        }
      }
      if (peak > 0.001) {
        const targetPeak = 0.89125; // -1.0 dBFS
        const scale = Math.min(6, targetPeak / peak);
        for (const ch of channels) {
          for (let i = 0; i < ch.length; i++) {
            ch[i] *= scale;
          }
        }
      }
    }

    this.recordedLeft = [];
    this.recordedRight = [];

    const blob = encodeWav(channels, sampleRate, this.config.bitDepth);
    const durationMs = Math.round((mergedLeft.length / sampleRate) * 1000);

    return {
      blob,
      actualSampleRate: sampleRate,
      durationMs,
    };
  }

  getAnalyser() {
    return this.analyser;
  }

  getActualSampleRate(): number {
    return this.context?.sampleRate ?? this.config.sampleRate;
  }

  getChannelMode(): ChannelMode {
    return this.config.channels;
  }

  close() {
    this.isCapturing = false;
    if (this.processorNode) {
      this.processorNode.onaudioprocess = null;
      this.processorNode.disconnect();
    }
    if (this.stream) {
      this.stream.getTracks().forEach((track) => track.stop());
    }
    if (this.context) {
      this.context.close();
    }
    this.context = null;
    this.stream = null;
    this.analyser = null;
  }
}
