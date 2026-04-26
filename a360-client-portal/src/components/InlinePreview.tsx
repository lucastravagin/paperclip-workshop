import { useState, useEffect } from 'react';
import { marked } from 'marked';
import type { DeliverableDTO } from '../../shared/types.js';

interface InlinePreviewProps {
  deliverable: DeliverableDTO;
  onClose: () => void;
}

export function InlinePreview({ deliverable, onClose }: InlinePreviewProps) {
  const [markdownHtml, setMarkdownHtml] = useState<string>('');
  const previewUrl = `/api/deliverables/${deliverable.id}/preview`;

  useEffect(() => {
    if (deliverable.type === 'markdown') {
      fetch(previewUrl, {
        headers: {
          Authorization: `Bearer ${localStorage.getItem('a360_jwt') ?? ''}`,
        },
      })
        .then(res => res.text())
        .then(text => {
          const html = marked.parse(text) as string;
          setMarkdownHtml(html);
        })
        .catch(() => setMarkdownHtml('<p>Erro ao carregar preview.</p>'));
    }
  }, [deliverable, previewUrl]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
      <div className="bg-card border border-border w-full max-w-4xl max-h-[90vh] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-border">
          <div>
            <h3 className="text-sm font-semibold text-foreground">{deliverable.label}</h3>
            <p className="text-xs text-muted-foreground">{deliverable.fileName}</p>
          </div>
          <div className="flex items-center gap-2">
            <a
              href={`/api/deliverables/${deliverable.id}/file`}
              download
              className="text-xs px-3 py-1.5 bg-background border border-border text-muted-foreground hover:text-foreground transition-colors"
            >
              Download
            </a>
            <button
              onClick={onClose}
              className="text-muted-foreground hover:text-foreground transition-colors p-1"
              aria-label="Fechar preview"
            >
              <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-auto">
          {deliverable.type === 'pdf' && (
            <object
              data={previewUrl}
              type="application/pdf"
              className="w-full h-full min-h-[600px]"
            >
              <p className="p-4 text-muted-foreground text-sm">
                Não foi possível exibir o PDF. <a href={`/api/deliverables/${deliverable.id}/file`} download className="text-foreground underline">Baixar arquivo</a>
              </p>
            </object>
          )}

          {deliverable.type === 'html' && (
            <iframe
              src={previewUrl}
              className="w-full h-full min-h-[600px] bg-white"
              title={deliverable.label}
              sandbox="allow-same-origin"
            />
          )}

          {deliverable.type === 'markdown' && (
            <div
              className="prose prose-invert max-w-none p-6"
              dangerouslySetInnerHTML={{ __html: markdownHtml }}
            />
          )}

          {deliverable.type === 'pptx' && (
            <div className="flex flex-col items-center justify-center py-16 text-muted-foreground">
              <svg className="w-16 h-16 mb-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5M16.5 12L12 16.5m0 0L7.5 12m4.5 4.5V3" />
              </svg>
              <p className="text-sm mb-3">Preview não disponível para PPTX.</p>
              <a
                href={`/api/deliverables/${deliverable.id}/file`}
                download
                className="btn-primary text-sm"
              >
                Baixar Apresentação
              </a>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
