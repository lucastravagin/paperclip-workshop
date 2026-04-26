import { useState, useEffect, useRef, useCallback } from 'react';

// ---------------------------------------------------------------------------
// Types (mirrors server GenerationEvent)
// ---------------------------------------------------------------------------

interface GenerationEvent {
  jobId: string;
  timestamp: string;
  type: 'step_start' | 'step_progress' | 'step_complete' | 'step_error' | 'job_complete';
  deliverableType?: string;
  deliverableLabel?: string;
  message: string;
  detail?: string;
  fileSize?: number;
  filePath?: string;
}

interface GenerationProgressProps {
  jobId: string;
  onComplete?: () => void;
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const AUTH_TOKEN_KEY = 'a360_jwt';

function formatElapsed(startMs: number): string {
  const elapsed = Math.floor((Date.now() - startMs) / 1000);
  const mins = Math.floor(elapsed / 60);
  const secs = elapsed % 60;
  if (mins > 0) return `${mins}m ${secs}s`;
  return `${secs}s`;
}

function formatTime(iso: string): string {
  try {
    const d = new Date(iso);
    return d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  } catch {
    return '';
  }
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export function GenerationProgress({ jobId, onComplete }: GenerationProgressProps) {
  const [events, setEvents] = useState<GenerationEvent[]>([]);
  const [connected, setConnected] = useState(false);
  const [done, setDone] = useState(false);
  const [expandedErrors, setExpandedErrors] = useState<Set<number>>(new Set());
  const scrollRef = useRef<HTMLDivElement>(null);
  const startTimeRef = useRef(Date.now());
  const [elapsed, setElapsed] = useState('0s');
  const abortRef = useRef<AbortController | null>(null);

  // Elapsed timer
  useEffect(() => {
    if (done) return;
    const interval = setInterval(() => {
      setElapsed(formatElapsed(startTimeRef.current));
    }, 1000);
    return () => clearInterval(interval);
  }, [done]);

  // Auto-scroll
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [events]);

  // SSE connection via fetch (supports Authorization header)
  const connectSSE = useCallback(async () => {
    const token = localStorage.getItem(AUTH_TOKEN_KEY);
    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const response = await fetch(`/api/generate/${jobId}/stream`, {
        headers: {
          'Authorization': token ? `Bearer ${token}` : '',
          'Accept': 'text/event-stream',
        },
        signal: controller.signal,
      });

      if (!response.ok || !response.body) {
        setConnected(false);
        return;
      }

      setConnected(true);
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { done: readerDone, value } = await reader.read();
        if (readerDone) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() ?? '';

        for (const line of lines) {
          if (line.startsWith('data: ')) {
            try {
              const event: GenerationEvent = JSON.parse(line.slice(6));
              setEvents(prev => [...prev, event]);

              if (event.type === 'job_complete') {
                setDone(true);
                onComplete?.();
              }
            } catch {
              // Skip malformed JSON
            }
          }
        }
      }
    } catch (err) {
      if ((err as Error).name !== 'AbortError') {
        setConnected(false);
      }
    }
  }, [jobId, onComplete]);

  useEffect(() => {
    connectSSE();
    return () => {
      abortRef.current?.abort();
    };
  }, [connectSSE]);

  const toggleError = (index: number) => {
    setExpandedErrors(prev => {
      const next = new Set(prev);
      if (next.has(index)) next.delete(index);
      else next.add(index);
      return next;
    });
  };

  // Summary counts
  const successCount = events.filter(e => e.type === 'step_complete').length;
  const errorCount = events.filter(e => e.type === 'step_error').length;
  const jobCompleteEvent = events.find(e => e.type === 'job_complete');

  return (
    <div className="card">
      {/* Header */}
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <h3 className="text-sm font-semibold text-foreground">Progresso da Geração</h3>
          {!done && connected && (
            <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
              <span className="w-1.5 h-1.5 bg-foreground animate-pulse-dot inline-block" />
              ao vivo
            </span>
          )}
          {!done && !connected && events.length === 0 && (
            <span className="text-xs text-muted-foreground">conectando...</span>
          )}
        </div>
        <span className="text-xs text-muted-foreground font-mono">{elapsed}</span>
      </div>

      {/* Timeline */}
      <div
        ref={scrollRef}
        className="max-h-64 overflow-y-auto space-y-1 mb-3"
      >
        {events.map((event, i) => (
          <div key={i} className="flex items-start gap-2 text-xs">
            {/* Icon */}
            <span className="flex-shrink-0 mt-0.5 w-4 text-center">
              {event.type === 'step_start' && (
                <span className="inline-block w-1.5 h-1.5 bg-muted-foreground" />
              )}
              {event.type === 'step_progress' && (
                <span className="inline-block w-1.5 h-1.5 bg-foreground animate-pulse-dot" />
              )}
              {event.type === 'step_complete' && (
                <span className="text-foreground">✓</span>
              )}
              {event.type === 'step_error' && (
                <span style={{ color: 'oklch(0.637 0.237 25.331)' }}>✗</span>
              )}
              {event.type === 'job_complete' && (
                <span className="text-foreground">■</span>
              )}
            </span>

            {/* Content */}
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2">
                <span className="text-muted-foreground font-mono flex-shrink-0">
                  {formatTime(event.timestamp)}
                </span>
                <span
                  className={`truncate ${
                    event.type === 'step_progress' ? 'text-muted-foreground italic' :
                    event.type === 'step_error' ? 'text-destructive' :
                    event.type === 'job_complete' ? 'text-foreground font-semibold' :
                    'text-foreground'
                  }`}
                >
                  {event.message}
                </span>
                {event.type === 'step_complete' && event.fileSize && (
                  <span className="flex-shrink-0 text-muted-foreground bg-secondary px-1.5 py-0.5 text-[10px] font-mono">
                    {formatFileSize(event.fileSize)}
                  </span>
                )}
              </div>

              {/* Expandable error detail */}
              {event.type === 'step_error' && event.detail && (
                <div className="mt-0.5">
                  <button
                    onClick={() => toggleError(i)}
                    className="text-[10px] text-muted-foreground hover:text-foreground underline transition-colors"
                  >
                    {expandedErrors.has(i) ? 'ocultar detalhe' : 'ver detalhe'}
                  </button>
                  {expandedErrors.has(i) && (
                    <div className="mt-1 text-[10px] text-muted-foreground bg-secondary p-2 font-mono whitespace-pre-wrap break-all">
                      {event.detail}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        ))}

        {/* Loading indicator when no events yet */}
        {events.length === 0 && !done && (
          <div className="text-xs text-muted-foreground italic py-2">
            Aguardando eventos de geração...
          </div>
        )}
      </div>

      {/* Summary card */}
      {jobCompleteEvent && (
        <div className={`text-xs px-3 py-2 border ${
          errorCount === 0
            ? 'border-foreground/20 bg-foreground/5 text-foreground'
            : 'border-destructive/20 bg-destructive/5 text-foreground'
        }`}>
          <div className="flex items-center justify-between">
            <span className="font-semibold">{jobCompleteEvent.message}</span>
            <span className="text-muted-foreground font-mono">{elapsed}</span>
          </div>
          <div className="flex gap-4 mt-1 text-muted-foreground">
            <span>✓ {successCount} sucesso</span>
            {errorCount > 0 && (
              <span style={{ color: 'oklch(0.637 0.237 25.331)' }}>✗ {errorCount} erro(s)</span>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
