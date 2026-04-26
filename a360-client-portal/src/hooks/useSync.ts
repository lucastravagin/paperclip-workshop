import { useState, useCallback, useEffect, useRef } from 'react';
import { api } from '../api/client';
import type { SyncStatusDTO } from '../../shared/types.js';

export function useSync(pollIntervalMs = 60_000) {
  const [status, setStatus] = useState<SyncStatusDTO | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const fetchStatus = useCallback(async () => {
    try {
      const data = await api.get<SyncStatusDTO>('/api/sync/status');
      setStatus(data);
      setError(null);
    } catch {
      // Silently fail — status will show stale data
    }
  }, []);

  const triggerSync = useCallback(async () => {
    setSyncing(true);
    setError(null);
    try {
      await api.post('/api/sync/trigger');
      // Wait a moment then refresh status
      setTimeout(fetchStatus, 2000);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao sincronizar.');
    } finally {
      setSyncing(false);
    }
  }, [fetchStatus]);

  useEffect(() => {
    fetchStatus();
    intervalRef.current = setInterval(fetchStatus, pollIntervalMs);
    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
  }, [fetchStatus, pollIntervalMs]);

  return { status, syncing, error, triggerSync, fetchStatus };
}
