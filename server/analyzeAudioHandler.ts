import { GoogleGenAI, Type } from '@google/genai';

const ALLOWED_MIME_TYPES = new Set([
  'audio/wav',
  'audio/wave',
  'audio/x-wav',
  'audio/webm',
  'audio/ogg',
  'audio/mp4',
]);

// Vercel serverless payload cap is 4.5 MB; 3.5 MB base64 keeps a safe margin
const MAX_BASE64_LENGTH = 3_500_000;

export interface HandlerResult {
  status: number;
  payload: Record<string, unknown>;
}

export async function handleAnalyzeAudio(rawBody: unknown): Promise<HandlerResult> {
  try {
    const apiKey = process.env.GEMINI_API_KEY?.trim();
    if (!apiKey || apiKey === 'PLACEHOLDER_API_KEY') {
      return {
        status: 503,
        payload: {
          error: 'Chave da API Gemini não configurada. Adicione GEMINI_API_KEY nas variáveis de ambiente.',
        },
      };
    }

    const body = (rawBody && typeof rawBody === 'object' ? rawBody : {}) as Record<string, unknown>;
    const audioBase64 = body.audioBase64;
    const mimeType = body.mimeType;

    if (typeof audioBase64 !== 'string' || audioBase64.length < 64) {
      return {
        status: 400,
        payload: { error: 'Áudio inválido ou muito curto para análise.' },
      };
    }

    if (audioBase64.length > MAX_BASE64_LENGTH) {
      return {
        status: 413,
        payload: { error: 'Trecho de áudio excede o limite permitido para análise.' },
      };
    }

    if (!/^[A-Za-z0-9+/=]+$/.test(audioBase64)) {
      return {
        status: 400,
        payload: { error: 'Formato base64 de áudio inválido.' },
      };
    }

    const resolvedMime =
      typeof mimeType === 'string' && ALLOWED_MIME_TYPES.has(mimeType) ? mimeType : 'audio/wav';

    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: {
        parts: [
          {
            inlineData: {
              mimeType: resolvedMime,
              data: audioBase64,
            },
          },
          {
            text:
              'Você é um engenheiro de áudio especialista em locução e pós-produção de voz. ' +
              'Analise este trecho de locução em português brasileiro. Avalie o ruído de fundo, a reverberação/acústica do ambiente, ' +
              'sibilância e presença vocal. Sugira parâmetros práticos para: ' +
              '1. Noise Gate (threshold entre -65 e -25 dB), ' +
              '2. Compressor (threshold em dB e ratio ex: "3.5:1"), ' +
              '3. Cortes de EQ específicos (ex: "HPF 85 Hz", "Corte -3 dB em 320 Hz"), ' +
              '4. Preset recomendado dentre: "Nenhum", "Voz Masculina", "Voz Feminina", "Rádio FM", "Podcast Pro", "Audiobook", "Publicidade", ' +
              '5. Uma recomendação direta em uma frase para melhorar a captação.',
          },
        ],
      },
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            noiseLevel: { type: Type.STRING },
            acoustics: { type: Type.STRING },
            suggestions: {
              type: Type.OBJECT,
              properties: {
                gateThreshold: { type: Type.NUMBER },
                compThreshold: { type: Type.NUMBER },
                compRatio: { type: Type.STRING },
                eqCleansing: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                },
                recommendedPreset: { type: Type.STRING },
                notes: { type: Type.STRING },
              },
              required: [
                'gateThreshold',
                'compThreshold',
                'compRatio',
                'eqCleansing',
                'recommendedPreset',
                'notes',
              ],
            },
          },
          required: ['noiseLevel', 'acoustics', 'suggestions'],
        },
      },
    });

    const rawText = response.text?.trim();
    if (!rawText) {
      return {
        status: 502,
        payload: { error: 'Resposta vazia do serviço de análise.' },
      };
    }

    const parsed = JSON.parse(rawText) as Record<string, unknown>;
    return { status: 200, payload: parsed };
  } catch (err: unknown) {
    console.error('Erro na análise de áudio:', err);
    const message = err instanceof Error ? err.message : 'Erro interno ao analisar áudio.';
    return {
      status: 500,
      payload: { error: message },
    };
  }
}
