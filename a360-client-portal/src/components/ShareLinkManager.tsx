import { useState, useEffect, useCallback, type FormEvent } from 'react';
import { api } from '../api/client';
import { DELIVERABLE_LABELS } from '../../shared/constants.js';
import type { ShareLinkDTO, CreateShareLinkRequest } from '../../shared/types.js';

interface ShareLinkManagerProps {
  clientId: string;
}

const DELIVERABLE_TYPES = Object.keys(DELIVERABLE_LABELS);

export function ShareLinkManager({ clientId }: ShareLinkManagerProps) {
  const [links, setLinks] = useState<ShareLinkDTO[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [loading, setLoading] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Form state
  const [expiryDays, setExpiryDays] = useState(30);
  const [chatEnabled, setChatEnabled] = useState(true);
  const [selectedTypes, setSelectedTypes] = useState<string[]>([]);

  const fetchLinks = useCallback(async () => {
    try {
      const data = await api.get<ShareLinkDTO[]>(`/api/share/links/${clientId}`);
      setLinks(data);
    } catch {
      // Silently fail
    }
  }, [clientId]);

  useEffect(() => {
    fetchLinks();
  }, [fetchLinks]);

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const body: CreateShareLinkRequest = {
        clientRecordId: clientId,
        expiresInDays: expiryDays,
        chatEnabled,
        allowedDeliverableTypes: selectedTypes.length > 0 ? selectedTypes : undefined,
      };
      await api.post('/api/share', body);
      setShowForm(false);
      setSelectedTypes([]);
      await fetchLinks();
    } catch {
      // Error handled by API client
    } finally {
      setLoading(false);
    }
  };

  const handleRevoke = async (id: string) => {
    try {
      await api.delete(`/api/share/${id}`);
      await fetchLinks();
    } catch {
      // Error handled by API client
    }
  };

  const handleCopy = async (token: string, id: string) => {
    const url = `${window.location.origin}/share/${token}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      // Clipboard API may not be available
    }
  };

  const toggleType = (type: string) => {
    setSelectedTypes(prev =>
      prev.includes(type) ? prev.filter(t => t !== type) : [...prev, type]
    );
  };

  const activeLinks = links.filter(l => !l.revokedAt && new Date(l.expiresAt) > new Date());

  return (
    <div className="card">
      <div className="flex items-center justify-between mb-3">
        <h3 className="text-sm font-semibold text-foreground">Compartilhar</h3>
        <button
          onClick={() => setShowForm(!showForm)}
          className="text-xs px-3 py-1 bg-secondary text-secondary-foreground hover:bg-accent transition-colors font-medium"
        >
          {showForm ? 'Cancelar' : '+ Novo link'}
        </button>
      </div>

      {/* Create form */}
      {showForm && (
        <form onSubmit={handleCreate} className="mb-4 p-3 bg-background border border-border space-y-3">
          <div>
            <label className="block text-xs text-muted-foreground mb-1">Expiração (dias)</label>
            <input
              type="number"
              min={1}
              max={365}
              value={expiryDays}
              onChange={e => setExpiryDays(Number(e.target.value))}
              className="input-field text-sm"
            />
          </div>

          <div>
            <label className="flex items-center gap-2 text-xs text-muted-foreground cursor-pointer">
              <input
                type="checkbox"
                checked={chatEnabled}
                onChange={e => setChatEnabled(e.target.checked)}
                className="border-border"
              />
              Chat habilitado
            </label>
          </div>

          <div>
            <label className="block text-xs text-muted-foreground mb-1">
              Tipos de entregável visíveis {selectedTypes.length === 0 && '(todos)'}
            </label>
            <div className="flex flex-wrap gap-1">
              {DELIVERABLE_TYPES.map(type => (
                <button
                  key={type}
                  type="button"
                  onClick={() => toggleType(type)}
                  className={`text-[10px] px-2 py-0.5 border transition-colors ${
                    selectedTypes.includes(type)
                      ? 'bg-secondary border-foreground/30 text-foreground'
                      : 'border-border text-muted-foreground hover:text-foreground'
                  }`}
                >
                  {DELIVERABLE_LABELS[type] ?? type}
                </button>
              ))}
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="btn-primary w-full text-sm disabled:opacity-50"
          >
            {loading ? 'Criando...' : 'Criar link'}
          </button>
        </form>
      )}

      {/* Existing links */}
      {activeLinks.length === 0 ? (
        <p className="text-xs text-muted-foreground">Nenhum link ativo.</p>
      ) : (
        <div className="space-y-2">
          {activeLinks.map(link => (
            <div key={link.id} className="flex items-center justify-between p-2 bg-background border border-border">
              <div className="flex-1 min-w-0 mr-2">
                <p className="text-xs text-foreground font-mono truncate">
                  /share/{link.token.slice(0, 12)}...
                </p>
                <div className="flex items-center gap-2 text-[10px] text-muted-foreground mt-0.5">
                  <span>Expira: {new Date(link.expiresAt).toLocaleDateString('pt-BR')}</span>
                  <span>·</span>
                  <span>{link.chatEnabled ? 'Chat ✓' : 'Chat ✗'}</span>
                  <span>·</span>
                  <span>{link.accessCount} acesso{link.accessCount !== 1 ? 's' : ''}</span>
                </div>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  onClick={() => handleCopy(link.token, link.id)}
                  className="text-[10px] px-2 py-1 bg-secondary text-secondary-foreground hover:bg-accent transition-colors"
                >
                  {copiedId === link.id ? '✓' : 'Copiar'}
                </button>
                <button
                  onClick={() => handleRevoke(link.id)}
                  className="text-[10px] px-2 py-1 bg-destructive/10 text-destructive hover:bg-destructive/20 transition-colors"
                >
                  Revogar
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
