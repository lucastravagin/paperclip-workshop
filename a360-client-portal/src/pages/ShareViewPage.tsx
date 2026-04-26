import { useState, useEffect } from 'react';
import { useParams } from 'react-router-dom';
import { BrandHeader } from '../components/BrandHeader';
import { PipelineProgress } from '../components/PipelineProgress';
import { DeliverableGallery } from '../components/DeliverableGallery';
import { ChatPanel } from '../components/ChatPanel';
import type {
  ClientRecordDTO,
  PipelineStageDTO,
  DeliverableDTO,
} from '../../shared/types.js';

interface ShareViewData {
  client: ClientRecordDTO;
  pipeline: PipelineStageDTO[];
  deliverables: DeliverableDTO[];
  chatEnabled: boolean;
}

export function ShareViewPage() {
  const { token } = useParams<{ token: string }>();
  const [data, setData] = useState<ShareViewData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!token) return;
    const fetchData = async () => {
      setLoading(true);
      try {
        const res = await fetch(`/api/share/${token}`);
        if (!res.ok) {
          const body = await res.json().catch(() => null);
          throw new Error(
            body?.error?.message ?? 'Este link não é mais válido. Entre em contato com o operador.'
          );
        }
        const shareData = await res.json();

        // Fetch client details, pipeline, and deliverables using the share token
        const [clientRes, pipelineRes, delivRes] = await Promise.all([
          fetch(`/api/clients/${shareData.clientRecordId}?token=${token}`),
          fetch(`/api/clients/${shareData.clientRecordId}/pipeline?token=${token}`),
          fetch(`/api/clients/${shareData.clientRecordId}/deliverables?token=${token}`),
        ]);

        const client = clientRes.ok ? await clientRes.json() : null;
        const pipeline = pipelineRes.ok ? await pipelineRes.json() : [];
        const deliverables = delivRes.ok ? await delivRes.json() : [];

        if (!client) {
          throw new Error('Não foi possível carregar os dados do cliente.');
        }

        setData({
          client,
          pipeline,
          deliverables,
          chatEnabled: shareData.chatEnabled ?? false,
        });
        setError(null);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Erro ao acessar link compartilhado.');
      } finally {
        setLoading(false);
      }
    };
    fetchData();
  }, [token]);

  if (loading) {
    return (
      <div className="min-h-screen bg-background">
        <BrandHeader />
        <div className="text-center py-16 text-muted-foreground">Carregando...</div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="min-h-screen bg-background">
        <BrandHeader />
        <div className="max-w-md mx-auto mt-16 text-center">
          <div className="card">
            <svg className="w-16 h-16 mx-auto mb-4 text-destructive" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126zM12 15.75h.007v.008H12v-.008z" />
            </svg>
            <h2 className="text-lg font-bold text-foreground mb-2">Link inválido</h2>
            <p className="text-sm text-muted-foreground">
              {error ?? 'Este link não é mais válido. Entre em contato com o operador.'}
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <BrandHeader clientName={data.client.name} />

      <div className="max-w-6xl mx-auto p-6">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Left column: Pipeline + Deliverables */}
          <div className="lg:col-span-2 space-y-6">
            <PipelineProgress
              stages={data.pipeline}
              pipelineSlug={data.client.activePipeline}
              readOnly
            />
            <DeliverableGallery deliverables={data.deliverables} />
          </div>

          {/* Right column: Chat (if enabled) */}
          <div className="space-y-6">
            {data.chatEnabled ? (
              <ChatPanel clientId={data.client.id} />
            ) : (
              <div className="card">
                <h3 className="text-sm font-semibold text-foreground mb-2">Chat IA</h3>
                <p className="text-xs text-muted-foreground">
                  O chat não está habilitado para este link.
                </p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
