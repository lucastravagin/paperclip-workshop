import { useState, useMemo } from 'react';
import type { DeliverableDTO } from '../../shared/types.js';
import { DELIVERABLE_LABELS } from '../../shared/constants.js';
import { DeliverableCard } from './DeliverableCard';
import { InlinePreview } from './InlinePreview';

interface DeliverableGalleryProps {
  deliverables: DeliverableDTO[];
}

export function DeliverableGallery({ deliverables }: DeliverableGalleryProps) {
  const [previewTarget, setPreviewTarget] = useState<DeliverableDTO | null>(null);

  // Group deliverables by label/type
  const grouped = useMemo(() => {
    const groups: Record<string, DeliverableDTO[]> = {};
    for (const d of deliverables) {
      const key = d.label || DELIVERABLE_LABELS[d.type] || d.type;
      if (!groups[key]) groups[key] = [];
      groups[key].push(d);
    }
    // Sort each group by date descending
    for (const key of Object.keys(groups)) {
      groups[key].sort((a, b) => new Date(b.generatedAt).getTime() - new Date(a.generatedAt).getTime());
    }
    return groups;
  }, [deliverables]);

  const groupKeys = Object.keys(grouped).sort();

  if (deliverables.length === 0) {
    return (
      <div className="card">
        <h3 className="text-sm font-semibold text-foreground mb-2">Entregáveis</h3>
        <p className="text-xs text-muted-foreground">Nenhum entregável disponível.</p>
      </div>
    );
  }

  return (
    <div>
      <h3 className="text-sm font-semibold text-foreground mb-3">
        Entregáveis ({deliverables.length})
      </h3>

      {groupKeys.map(groupLabel => (
        <div key={groupLabel} className="mb-4">
          <h4 className="text-xs font-medium text-muted-foreground uppercase tracking-wider mb-2">
            {groupLabel}
          </h4>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {grouped[groupLabel].map(d => (
              <DeliverableCard
                key={d.id}
                deliverable={d}
                onPreview={setPreviewTarget}
              />
            ))}
          </div>
        </div>
      ))}

      {previewTarget && (
        <InlinePreview
          deliverable={previewTarget}
          onClose={() => setPreviewTarget(null)}
        />
      )}
    </div>
  );
}
