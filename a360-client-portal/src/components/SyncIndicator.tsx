import { useSync } from '../hooks/useSync';

export function SyncIndicator() {
  const { status, syncing, triggerSync } = useSync();

  const formatDate = (dateStr: string | null) => {
    if (!dateStr) return 'Nunca';
    const date = new Date(dateStr);
    return date.toLocaleString('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2 text-xs text-muted-foreground">
        <span
          className={`w-2 h-2 ${
            status?.lastSyncSuccess === false
              ? 'bg-destructive'
              : status?.lastSyncAt
                ? 'bg-foreground'
                : 'bg-muted-foreground'
          }`}
        />
        <span>Última sync: {formatDate(status?.lastSyncAt ?? null)}</span>
      </div>
      <button
        onClick={triggerSync}
        disabled={syncing}
        className="w-full text-xs px-3 py-1.5 bg-background border border-border text-muted-foreground hover:text-foreground hover:bg-accent transition-colors disabled:opacity-50"
      >
        {syncing ? 'Sincronizando...' : 'Sincronizar agora'}
      </button>
    </div>
  );
}
