import { EQPreset } from './types';

export interface PresetCurve {
  id: EQPreset;
  label: string;
  description: string;
  lowGainDb: number;
  lowFreqHz: number;
  midGainDb: number;
  midFreqHz: number;
  midQ: number;
  highGainDb: number;
  highFreqHz: number;
  compThresholdDb: number;
  compRatio: number;
  makeupGain: number;
}

export const PRESETS: PresetCurve[] = [
  {
    id: EQPreset.NONE,
    label: 'Nenhum',
    description: 'Sinal limpo sem coloração de EQ',
    lowGainDb: 0,
    lowFreqHz: 140,
    midGainDb: 0,
    midFreqHz: 2400,
    midQ: 1.0,
    highGainDb: 0,
    highFreqHz: 7500,
    compThresholdDb: -16,
    compRatio: 1.5,
    makeupGain: 1.0,
  },
  {
    id: EQPreset.MALE,
    label: 'Voz Masculina',
    description: 'Corpo nos graves e definição nos médios',
    lowGainDb: 3.5,
    lowFreqHz: 120,
    midGainDb: 1.5,
    midFreqHz: 2200,
    midQ: 1.1,
    highGainDb: 2.0,
    highFreqHz: 7500,
    compThresholdDb: -20,
    compRatio: 3.0,
    makeupGain: 1.25,
  },
  {
    id: EQPreset.FEMALE,
    label: 'Voz Feminina',
    description: 'Clareza nos agudos e controle de graves',
    lowGainDb: -1.5,
    lowFreqHz: 130,
    midGainDb: 2.5,
    midFreqHz: 3000,
    midQ: 1.2,
    highGainDb: 3.5,
    highFreqHz: 8000,
    compThresholdDb: -20,
    compRatio: 3.0,
    makeupGain: 1.25,
  },
  {
    id: EQPreset.RADIO,
    label: 'Rádio FM',
    description: 'Compressão firme e alta presença vocal',
    lowGainDb: 4.5,
    lowFreqHz: 125,
    midGainDb: 3.5,
    midFreqHz: 2600,
    midQ: 1.0,
    highGainDb: 4.0,
    highFreqHz: 7200,
    compThresholdDb: -25,
    compRatio: 6.0,
    makeupGain: 1.65,
  },
  {
    id: EQPreset.PODCAST,
    label: 'Podcast Pro',
    description: 'Equilíbrio confortável para audições longas',
    lowGainDb: 2.0,
    lowFreqHz: 135,
    midGainDb: 2.0,
    midFreqHz: 2500,
    midQ: 1.1,
    highGainDb: 2.5,
    highFreqHz: 7500,
    compThresholdDb: -21,
    compRatio: 3.5,
    makeupGain: 1.35,
  },
  {
    id: EQPreset.BOOK,
    label: 'Audiobook',
    description: 'Naturalidade e dinâmica suave para narração',
    lowGainDb: 1.0,
    lowFreqHz: 140,
    midGainDb: 1.0,
    midFreqHz: 2400,
    midQ: 1.0,
    highGainDb: 1.2,
    highFreqHz: 8000,
    compThresholdDb: -18,
    compRatio: 2.4,
    makeupGain: 1.2,
  },
  {
    id: EQPreset.AD,
    label: 'Publicidade',
    description: 'Impacto comercial, brilho e corte na mixagem',
    lowGainDb: 3.0,
    lowFreqHz: 120,
    midGainDb: 4.0,
    midFreqHz: 2800,
    midQ: 1.2,
    highGainDb: 4.5,
    highFreqHz: 7500,
    compThresholdDb: -24,
    compRatio: 5.0,
    makeupGain: 1.55,
  },
];
