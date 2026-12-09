export type SampleRate = 44100 | 48000;
export type BitDepth = 16 | 24;
export type ChannelMode = 'mono' | 'stereo';

export enum EQPreset {
  NONE = 'Nenhum',
  MALE = 'Voz Masculina',
  FEMALE = 'Voz Feminina',
  RADIO = 'Rádio FM',
  PODCAST = 'Podcast Pro',
  BOOK = 'Audiobook',
  AD = 'Publicidade',
}

export interface RecordingConfig {
  sampleRate: SampleRate;
  bitDepth: BitDepth;
  channels: ChannelMode;
}

export interface AudioProcessingState {
  noiseReduction: boolean;
  deEsser: boolean;
  gate: boolean;
  normalization: boolean;
  preset: EQPreset;
  inputGain: number; // 0.5 to 2.5 linear multiplier
  gateThresholdDb: number; // -65 to -20 dB
}

export interface Recording {
  id: string;
  name: string;
  blob: Blob;
  duration: number;
  timestamp: number;
  url: string;
  config: RecordingConfig;
  mimeType: string;
  presetUsed?: string;
}

export interface AiAnalysisResult {
  noiseLevel: string;
  acoustics: string;
  suggestions: {
    gateThreshold: number;
    compThreshold: number;
    compRatio: string;
    eqCleansing: string[];
    recommendedPreset: string;
    notes: string;
  };
}
