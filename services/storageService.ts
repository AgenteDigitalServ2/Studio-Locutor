import { AudioProcessingState, EQPreset, Recording, RecordingConfig } from '../types';

const DB_NAME = 'studiopro_audio_db';
const DB_VERSION = 1;
const STORE_NAME = 'recordings';

const PREFS_KEYS = {
  TELEPROMPTER_TEXT: 'studiopro_teleprompter_text',
  RECORDING_CONFIG: 'studiopro_recording_config',
  PROCESSING_STATE: 'studiopro_processing_state',
};

interface StoredRecordingRecord {
  id: string;
  name: string;
  blob: Blob;
  duration: number;
  timestamp: number;
  config: RecordingConfig;
  mimeType: string;
  presetUsed?: string;
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function loadRecordings(): Promise<Recording[]> {
  try {
    const db = await openDatabase();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const request = store.getAll();

      request.onsuccess = () => {
        const rows = (request.result as StoredRecordingRecord[]) || [];
        rows.sort((a, b) => b.timestamp - a.timestamp);
        const mapped: Recording[] = rows.map((row) => ({
          ...row,
          mimeType: row.mimeType || 'audio/wav',
          url: URL.createObjectURL(row.blob),
        }));
        resolve(mapped);
      };
      request.onerror = () => reject(request.error);
    });
  } catch (err) {
    console.error('Erro ao carregar gravações do IndexedDB:', err);
    return [];
  }
}

export async function saveRecording(recording: Recording): Promise<void> {
  try {
    const db = await openDatabase();
    const record: StoredRecordingRecord = {
      id: recording.id,
      name: recording.name,
      blob: recording.blob,
      duration: recording.duration,
      timestamp: recording.timestamp,
      config: recording.config,
      mimeType: recording.mimeType,
      presetUsed: recording.presetUsed,
    };

    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const req = store.put(record);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  } catch (err) {
    console.error('Erro ao salvar gravação no IndexedDB:', err);
  }
}

export async function updateRecordingName(id: string, name: string): Promise<void> {
  try {
    const db = await openDatabase();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const getReq = store.get(id);
      getReq.onsuccess = () => {
        const item = getReq.result as StoredRecordingRecord | undefined;
        if (!item) {
          resolve();
          return;
        }
        item.name = name;
        const putReq = store.put(item);
        putReq.onsuccess = () => resolve();
        putReq.onerror = () => reject(putReq.error);
      };
      getReq.onerror = () => reject(getReq.error);
    });
  } catch (err) {
    console.error('Erro ao renomear gravação:', err);
  }
}

export async function deleteRecording(id: string): Promise<void> {
  try {
    const db = await openDatabase();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const req = store.delete(id);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  } catch (err) {
    console.error('Erro ao excluir gravação:', err);
  }
}

export function loadTeleprompterText(): string {
  try {
    return localStorage.getItem(PREFS_KEYS.TELEPROMPTER_TEXT) ?? '';
  } catch {
    return '';
  }
}

export function saveTeleprompterText(text: string): void {
  try {
    localStorage.setItem(PREFS_KEYS.TELEPROMPTER_TEXT, text);
  } catch {
    // ignore quota errors
  }
}

export function loadSavedConfig(): RecordingConfig {
  try {
    const raw = localStorage.getItem(PREFS_KEYS.RECORDING_CONFIG);
    if (raw) return JSON.parse(raw) as RecordingConfig;
  } catch {
    // fallback
  }
  return { sampleRate: 48000, bitDepth: 24, channels: 'mono' };
}

export function saveConfig(config: RecordingConfig): void {
  try {
    localStorage.setItem(PREFS_KEYS.RECORDING_CONFIG, JSON.stringify(config));
  } catch {
    // ignore
  }
}

export function loadSavedProcessing(): AudioProcessingState {
  try {
    const raw = localStorage.getItem(PREFS_KEYS.PROCESSING_STATE);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<AudioProcessingState>;
      return {
        noiseReduction: Boolean(parsed.noiseReduction),
        deEsser: Boolean(parsed.deEsser),
        gate: Boolean(parsed.gate),
        normalization: Boolean(parsed.normalization),
        preset: parsed.preset ?? EQPreset.NONE,
        inputGain: typeof parsed.inputGain === 'number' ? parsed.inputGain : 1,
        gateThresholdDb: typeof parsed.gateThresholdDb === 'number' ? parsed.gateThresholdDb : -45,
      };
    }
  } catch {
    // fallback
  }
  return {
    noiseReduction: false,
    deEsser: false,
    gate: false,
    normalization: false,
    preset: EQPreset.NONE,
    inputGain: 1,
    gateThresholdDb: -45,
  };
}

export function saveProcessing(state: AudioProcessingState): void {
  try {
    localStorage.setItem(PREFS_KEYS.PROCESSING_STATE, JSON.stringify(state));
  } catch {
    // ignore
  }
}
