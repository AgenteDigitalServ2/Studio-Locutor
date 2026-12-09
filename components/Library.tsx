import React, { useState } from 'react';
import { Recording } from '../types';
import { Check, Download, Mic, Pencil, Play, Trash2 } from 'lucide-react';

interface LibraryProps {
  recordings: Recording[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  onRename: (id: string, newName: string) => void;
  onDelete: (id: string) => void;
}

const Library: React.FC<LibraryProps> = ({
  recordings,
  selectedId,
  onSelect,
  onRename,
  onDelete,
}) => {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftName, setDraftName] = useState('');

  const formatDuration = (ms: number) => {
    const s = Math.floor(ms / 1000);
    const m = Math.floor(s / 60);
    return `${m.toString().padStart(2, '0')}:${(s % 60).toString().padStart(2, '0')}`;
  };

  const formatSize = (bytes: number) => {
    if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  const startRename = (rec: Recording) => {
    setEditingId(rec.id);
    setDraftName(rec.name);
  };

  const commitRename = (id: string) => {
    const trimmed = draftName.trim();
    if (trimmed) {
      onRename(id, trimmed);
    }
    setEditingId(null);
  };

  return (
    <section id="biblioteca" className="bg-zinc-900/60 p-5 rounded-xl border border-zinc-800 space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold text-zinc-200 tracking-tight">Biblioteca de Tomadas</h2>
        <span className="text-xs text-zinc-500 mono">
          {recordings.length} {recordings.length === 1 ? 'arquivo' : 'arquivos'}
        </span>
      </div>

      {recordings.length === 0 ? (
        <div className="py-12 px-4 flex flex-col items-center justify-center border border-dashed border-zinc-800 rounded-lg bg-zinc-950/40 text-center">
          <Mic className="w-7 h-7 text-zinc-600 mb-3" />
          <p className="text-sm font-medium text-zinc-400">Nenhuma tomada gravada ainda</p>
          <p className="text-xs text-zinc-600 mt-1">
            Suas gravações em WAV ficam salvas localmente neste navegador.
          </p>
        </div>
      ) : (
        <div className="space-y-2 max-h-[360px] overflow-y-auto pr-1">
          {recordings.map((rec) => {
            const isSelected = rec.id === selectedId;
            const isEditing = editingId === rec.id;
            const safeFilename = `${rec.name.replace(/[^a-zA-Z0-9À-ÿ_-]+/g, '_')}.wav`;

            return (
              <div
                key={rec.id}
                className={`rounded-lg p-3 border transition-colors flex items-center gap-3 ${
                  isSelected
                    ? 'bg-blue-600/10 border-blue-500/60'
                    : 'bg-zinc-950/60 border-zinc-800 hover:border-zinc-700'
                }`}
              >
                <button
                  type="button"
                  onClick={() => onSelect(rec.id)}
                  title="Selecionar e ouvir tomada"
                  className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 transition-colors ${
                    isSelected
                      ? 'bg-blue-600 text-white'
                      : 'bg-zinc-800 text-zinc-300 hover:bg-zinc-700'
                  }`}
                >
                  <Play className="w-3.5 h-3.5 ml-0.5" />
                </button>

                <div className="flex-1 min-w-0">
                  {isEditing ? (
                    <div className="flex items-center gap-1.5">
                      <input
                        type="text"
                        value={draftName}
                        onChange={(e) => setDraftName(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') commitRename(rec.id);
                          if (e.key === 'Escape') setEditingId(null);
                        }}
                        autoFocus
                        className="w-full bg-zinc-900 border border-zinc-700 rounded px-2 py-0.5 text-xs text-zinc-100 outline-none focus:border-blue-500"
                      />
                      <button
                        type="button"
                        onClick={() => commitRename(rec.id)}
                        className="p-1 text-emerald-400 hover:text-emerald-300"
                        title="Salvar nome"
                      >
                        <Check className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onSelect(rec.id)}
                      className="text-left w-full block"
                    >
                      <h4 className="text-xs font-semibold text-zinc-100 truncate">{rec.name}</h4>
                    </button>
                  )}

                  <p className="text-[11px] text-zinc-500 mono mt-0.5 truncate">
                    {formatDuration(rec.duration)} · {rec.config.sampleRate / 1000}kHz/{rec.config.bitDepth}b ·{' '}
                    {formatSize(rec.blob.size)}
                  </p>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  {!isEditing && (
                    <button
                      type="button"
                      onClick={() => startRename(rec)}
                      className="p-1.5 rounded text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800 transition-colors"
                      title="Renomear"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                  )}
                  <a
                    href={rec.url}
                    download={safeFilename}
                    className="p-1.5 rounded text-zinc-400 hover:text-blue-400 hover:bg-zinc-800 transition-colors"
                    title="Baixar WAV"
                  >
                    <Download className="w-3.5 h-3.5" />
                  </a>
                  <button
                    type="button"
                    onClick={() => onDelete(rec.id)}
                    className="p-1.5 rounded text-zinc-400 hover:text-red-400 hover:bg-zinc-800 transition-colors"
                    title="Excluir gravação"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
};

export default Library;
