import { useState } from 'react';
import type { PipelineStageDTO } from '../../shared/types.js';
import { PIPELINES } from '../../shared/constants.js';

interface PipelineProgressProps {
  stages: PipelineStageDTO[];
  pipelineSlug?: string | null;
  readOnly?: boolean;
}

export function PipelineProgress({ stages, pipelineSlug, readOnly = false }: PipelineProgressProps) {
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);

  // Find pipeline definition
  const pipelineDef = PIPELINES.find(p => p.slug === pipelineSlug);
  const pipelineName = pipelineDef?.name ?? pipelineSlug ?? 'Pipeline';

  // Sort stages by index
  const sortedStages = [...stages].sort((a, b) => a.stageIndex - b.stageIndex);

  const allCompleted = sortedStages.length > 0 && sortedStages.every(s => s.status === 'completed');
  const lastCompletedDate = sortedStages
    .filter(s => s.completedAt)
    .sort((a, b) => new Date(b.completedAt!).getTime() - new Date(a.completedAt!).getTime())[0]?.completedAt;

  if (sortedStages.length === 0) {
    return (
      <div className="card">
        <h3 className="text-sm font-semibold text-muted-foreground mb-2">Pipeline</h3>
        <p className="text-xs text-muted-foreground">Nenhuma etapa registrada.</p>
      </div>
    );
  }

  return (
    <div className="card">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-sm font-semibold text-foreground">{pipelineName}</h3>
        {allCompleted && (
          <span className="text-xs px-2 py-0.5 bg-foreground/10 text-foreground font-medium">
            Concluído {lastCompletedDate ? `em ${new Date(lastCompletedDate).toLocaleDateString('pt-BR')}` : ''}
          </span>
        )}
      </div>

      <div className="flex items-center gap-2">
        {sortedStages.map((stage, idx) => {
          const def = pipelineDef?.stages[stage.stageIndex];
          const label = def?.label ?? stage.skillSlug;
          const agent = def?.agentSlug ?? stage.agentSlug ?? '';

          return (
            <div key={stage.id} className="flex items-center flex-1 min-w-0">
              {/* Step indicator */}
              <div
                className="relative flex flex-col items-center"
                onMouseEnter={() => setHoveredIndex(idx)}
                onMouseLeave={() => setHoveredIndex(null)}
              >
                {/* Status icon */}
                <div className={`w-8 h-8 flex items-center justify-center text-sm font-bold shrink-0 ${
                  stage.status === 'completed'
                    ? 'bg-foreground/15 text-foreground'
                    : stage.status === 'in_progress'
                      ? 'bg-secondary text-foreground'
                      : 'bg-muted text-muted-foreground'
                }`}>
                  {stage.status === 'completed' ? '✓' : stage.status === 'in_progress' ? '●' : '○'}
                </div>

                {/* Label below */}
                <span className={`text-[10px] mt-1 text-center leading-tight max-w-[80px] truncate ${
                  stage.status === 'completed'
                    ? 'text-foreground'
                    : stage.status === 'in_progress'
                      ? 'text-foreground'
                      : 'text-muted-foreground'
                }`}>
                  {label}
                </span>

                {/* Tooltip */}
                {hoveredIndex === idx && (
                  <div className="absolute bottom-full mb-2 left-1/2 -translate-x-1/2 bg-background border border-border px-3 py-2 text-xs whitespace-nowrap z-10">
                    <p className="font-semibold text-foreground">{label}</p>
                    <p className="text-muted-foreground">Skill: {stage.skillSlug}</p>
                    {agent && <p className="text-muted-foreground">Agente: {agent}</p>}
                    <p className="text-muted-foreground">
                      Status: {stage.status === 'completed' ? 'Concluído' : stage.status === 'in_progress' ? 'Em andamento' : 'Pendente'}
                    </p>
                    {stage.completedAt && (
                      <p className="text-muted-foreground">
                        Concluído em: {new Date(stage.completedAt).toLocaleDateString('pt-BR')}
                      </p>
                    )}
                  </div>
                )}
              </div>

              {/* Connector line */}
              {idx < sortedStages.length - 1 && (
                <div className={`flex-1 h-0.5 mx-1 ${
                  stage.status === 'completed' ? 'bg-foreground/30' : 'bg-border'
                }`} />
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
