import { AiAnalysisResult } from '../types';

export async function analyzeAudioEnvironment(
  audioBase64: string,
  mimeType = 'audio/wav'
): Promise<AiAnalysisResult> {
  const response = await fetch('/api/analyze-audio', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ audioBase64, mimeType }),
  });

  const payload = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(payload?.error || 'Não foi possível concluir a análise acústica.');
  }

  return payload as AiAnalysisResult;
}
