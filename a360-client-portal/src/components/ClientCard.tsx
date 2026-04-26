import { useNavigate } from 'react-router-dom';
import type { ClientRecordDTO } from '../../shared/types.js';

interface ClientCardProps {
  client: ClientRecordDTO;
}

const STATUS_LABELS: Record<string, string> = {
  pending: 'Pendente',
  in_progress: 'Em andamento',
  completed: 'Concluído',
};

const STATUS_COLORS: Record<string, string> = {
  pending: 'bg-muted text-muted-foreground',
  in_progress: 'bg-secondary text-foreground',
  completed: 'bg-foreground/10 text-foreground',
};

export function ClientCard({ client }: ClientCardProps) {
  const navigate = useNavigate();

  const formatDate = (dateStr: string) => {
    return new Date(dateStr).toLocaleDateString('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    });
  };

  return (
    <button
      onClick={() => navigate(`/clients/${client.id}`)}
      className="card text-left w-full hover:bg-accent transition-colors cursor-pointer group"
    >
      <div className="flex items-start justify-between mb-3">
        <div className="flex-1 min-w-0">
          <h3 className="text-base font-semibold text-foreground truncate group-hover:text-foreground transition-colors">
            {client.name}
          </h3>
          {client.sector && (
            <p className="text-xs text-muted-foreground mt-0.5">{client.sector}</p>
          )}
        </div>
        <span className={`text-xs px-2 py-0.5 font-medium shrink-0 ml-2 ${STATUS_COLORS[client.pipelineStatus] ?? STATUS_COLORS.pending}`}>
          {STATUS_LABELS[client.pipelineStatus] ?? client.pipelineStatus}
        </span>
      </div>

      <div className="flex items-center justify-between text-xs text-muted-foreground">
        <div className="flex items-center gap-3">
          <span className="flex items-center gap-1">
            <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 14.25v-2.625a3.375 3.375 0 00-3.375-3.375h-1.5A1.125 1.125 0 0113.5 7.125v-1.5a3.375 3.375 0 00-3.375-3.375H8.25m2.25 0H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 00-9-9z" />
            </svg>
            {client.deliverableCount} entregáveis
          </span>
          {client.activePipeline && (
            <span className="truncate max-w-[120px]">{client.activePipeline}</span>
          )}
        </div>
        <span>{formatDate(client.updatedAt)}</span>
      </div>
    </button>
  );
}
