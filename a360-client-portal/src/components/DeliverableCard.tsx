import { api } from '../api/client';
import type { DeliverableDTO } from '../../shared/types.js';

interface DeliverableCardProps {
  deliverable: DeliverableDTO;
  onPreview: (d: DeliverableDTO) => void;
}

const TYPE_ICONS: Record<string, string> = {
  pdf: '📄',
  pptx: '📊',
  html: '🌐',
  markdown: '📝',
};

function formatFileSize(bytes: number | null): string {
  if (!bytes) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function DeliverableCard({ deliverable, onPreview }: DeliverableCardProps) {
  const formatDate = (dateStr: string) => {
    return new Date(dateStr).toLocaleDateString('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    });
  };

  const handleDownload = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    try {
      const blob = await api.getBlob(`/api/deliverables/${deliverable.id}/file`);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = deliverable.fileName;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch {
      // Fallback: open in new tab
      window.open(`/api/deliverables/${deliverable.id}/file`, '_blank');
    }
  };

  return (
    <div className="card hover:bg-accent transition-colors group">
      <div className="flex items-start gap-3">
        <span className="text-2xl shrink-0">{TYPE_ICONS[deliverable.type] ?? '📎'}</span>
        <div className="flex-1 min-w-0">
          <h4 className="text-sm font-medium text-foreground truncate">{deliverable.label}</h4>
          <div className="flex items-center gap-2 mt-1 text-xs text-muted-foreground">
            <span className="uppercase font-medium">{deliverable.type}</span>
            <span>·</span>
            <span>{formatFileSize(deliverable.fileSize)}</span>
            <span>·</span>
            <span>{formatDate(deliverable.generatedAt)}</span>
          </div>
        </div>
      </div>

      <div className="flex items-center gap-2 mt-3">
        <button
          onClick={() => onPreview(deliverable)}
          className="flex-1 text-xs px-3 py-1.5 bg-secondary text-secondary-foreground hover:bg-accent transition-colors font-medium"
        >
          {deliverable.type === 'pptx' ? 'Baixar' : 'Visualizar'}
        </button>
        <button
          onClick={handleDownload}
          className="text-xs px-3 py-1.5 bg-background border border-border text-muted-foreground hover:text-foreground transition-colors"
        >
          ↓
        </button>
      </div>
    </div>
  );
}
