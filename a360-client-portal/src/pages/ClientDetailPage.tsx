import { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { api } from '../api/client';
import { PipelineProgress } from '../components/PipelineProgress';
import { DeliverableGallery } from '../components/DeliverableGallery';
import { ChatPanel } from '../components/ChatPanel';
import { ShareLinkManager } from '../components/ShareLinkManager';
import { GenerationProgress } from '../components/GenerationProgress';
import { DeployButton } from '../components/DeployButton';
import type {
  ClientRecordDTO,
  PipelineStageDTO,
  DeliverableDTO,
  GenerationStatusDTO,
} from '../../shared/types.js';
import { DELIVERABLE_LABELS } from '../../shared/constants.js';

const GENERABLE_TYPES = Object.keys(DELIVERABLE_LABELS);

export function ClientDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const [client, setClient] = useState<ClientRecordDTO | null>(null);
  const [stages, setStages] = useState<PipelineStageDTO[]>([]);
  const [deliverables, setDeliverables] = useState<DeliverableDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Generation state
  const [showGenForm, setShowGenForm] = useState(false);
  const [genTypes, setGenTypes] = useState<string[]>([]);
  const [generating, setGenerating] = useState(false);
  const [genStatus, setGenStatus] = useState<GenerationStatusDTO | null>(null);
  const [activeJobId, setActiveJobId] = useState<string | null>(null);

  useEffect(() => {
    if (!id) return;
    const fetchData = async () => {
      setLoading(true);
      try {
        const [clientData, pipelineData, delivData] = await Promise.all([
          api.get<ClientRecordDTO>(`/api/clients/${id}`),
          api.get<PipelineStageDTO[]>(`/api/clients/${id}/pipeline`),
          api.get<DeliverableDTO[]>(`/api/clients/${id}/deliverables`),
        ]);
        setClient(clientData);
        setStages(pipelineData);
        setDeliverables(delivData);
        setError(null);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Erro ao carregar dados do cliente.');
      } finally {
        setLoading(false);
      }
    };
    fetchData();
  }, [id]);

  const handleGenerate = async () => {
    if (!id || genTypes.length === 0) return;
    setGenerating(true);
    setGenStatus(null);
    setActiveJobId(null);
    try {
      const result = await api.post<GenerationStatusDTO>(`/api/generate/${id}`, {
        deliverableTypes: genTypes,
      });
      setGenStatus(result);
      setActiveJobId(result.jobId);
    } catch {
      setGenerating(false);
    }
  };

  const handleGenerationComplete = useCallback(async () => {
    setGenerating(false);
    // Refresh deliverables after generation completes
    if (id) {
      try {
        const delivData = await api.get<DeliverableDTO[]>(`/api/clients/${id}/deliverables`);
        setDeliverables(delivData);
      } catch {
        // Ignore refresh errors
      }
    }
  }, [id]);

  const toggleGenType = (type: string) => {
    setGenTypes(prev =>
      prev.includes(type) ? prev.filter(t => t !== type) : [...prev, type]
    );
  };

  if (loading) {
    return (
      <div className="p-6 text-center text-muted-foreground">Carregando...</div>
    );
  }

  if (error || !client) {
    return (
      <div className="p-6">
        <button onClick={() => navigate('/dashboard')} className="text-sm text-foreground hover:underline mb-4">
          ← Voltar ao dashboard
        </button>
        <div className="text-center py-12 text-destructive">{error ?? 'Cliente não encontrado.'}</div>
      </div>
    );
  }

  return (
    <div className="p-6 max-w-6xl mx-auto">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div>
          <button onClick={() => navigate('/dashboard')} className="text-xs text-muted-foreground hover:text-foreground hover:underline mb-1 block transition-colors">
            ← Voltar ao dashboard
          </button>
          <h1 className="text-2xl font-bold text-foreground">{client.name}</h1>
          {client.sector && <p className="text-sm text-muted-foreground">{client.sector}</p>}
        </div>

        <div className="flex items-center gap-2">
          <DeployButton
            clientId={id!}
            hasLandingPage={deliverables.some(
              (d) => d.type === 'landing-page' && (d.mimeType === 'text/html' || d.fileName.endsWith('.html')),
            )}
          />
          <button
            onClick={() => setShowGenForm(!showGenForm)}
            className="btn-primary text-sm"
          >
            {showGenForm ? 'Cancelar' : 'Gerar Entregável'}
          </button>
        </div>
      </div>

      {/* Generation form */}
      {showGenForm && (
        <div className="card mb-6">
          <h3 className="text-sm font-semibold text-foreground mb-3">Gerar Entregável</h3>
          <div className="flex flex-wrap gap-2 mb-3">
            {GENERABLE_TYPES.map(type => (
              <button
                key={type}
                onClick={() => toggleGenType(type)}
                className={`text-xs px-3 py-1.5 border transition-colors ${
                  genTypes.includes(type)
                    ? 'bg-secondary border-foreground/30 text-foreground'
                    : 'border-border text-muted-foreground hover:text-foreground'
                }`}
              >
                {DELIVERABLE_LABELS[type] ?? type}
              </button>
            ))}
          </div>
          <button
            onClick={handleGenerate}
            disabled={genTypes.length === 0 || generating}
            className="btn-primary text-sm disabled:opacity-50"
          >
            {generating ? 'Gerando...' : `Gerar ${genTypes.length} entregável(is)`}
          </button>

          {/* Real-time generation progress via SSE */}
          {activeJobId && (
            <div className="mt-3">
              <GenerationProgress
                jobId={activeJobId}
                onComplete={handleGenerationComplete}
              />
            </div>
          )}

          {/* Fallback status for non-SSE cases */}
          {genStatus && !activeJobId && (
            <div className={`mt-3 text-xs px-3 py-2 ${
              genStatus.state === 'completed'
                ? 'bg-foreground/10 text-foreground'
                : genStatus.state === 'failed'
                  ? 'bg-destructive/10 text-destructive'
                  : 'bg-secondary text-secondary-foreground'
            }`}>
              {genStatus.state === 'completed' && 'Geração concluída com sucesso!'}
              {genStatus.state === 'failed' && `Erro na geração: ${genStatus.errors?.join(', ') ?? 'Erro desconhecido'}`}
              {genStatus.state === 'running' && (genStatus.progress ?? 'Gerando entregáveis...')}
              {genStatus.state === 'pending' && 'Aguardando início da geração...'}
            </div>
          )}
        </div>
      )}

      {/* Main content grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left column: Pipeline + Deliverables */}
        <div className="lg:col-span-2 space-y-6">
          <PipelineProgress
            stages={stages}
            pipelineSlug={client.activePipeline}
          />
          <DeliverableGallery deliverables={deliverables} />
        </div>

        {/* Right column: Chat + Share */}
        <div className="space-y-6">
          <ChatPanel clientId={id!} />
          <ShareLinkManager clientId={id!} />
        </div>
      </div>
    </div>
  );
}
