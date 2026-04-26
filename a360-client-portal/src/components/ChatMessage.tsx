import { useState } from 'react';
import { marked } from 'marked';
import type { ChatMessageDTO } from '../../shared/types.js';

interface ChatMessageProps {
  message: ChatMessageDTO;
}

export function ChatMessage({ message }: ChatMessageProps) {
  const [copied, setCopied] = useState(false);
  const isUser = message.role === 'user';

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(message.content);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard API may not be available
    }
  };

  const renderedHtml = !isUser ? (marked.parse(message.content) as string) : '';

  return (
    <div className={`flex ${isUser ? 'justify-end' : 'justify-start'} mb-3`}>
      <div className={`max-w-[85%] px-4 py-3 ${
        isUser
          ? 'bg-primary text-primary-foreground'
          : 'bg-card border border-border text-foreground'
      }`}>
        {isUser ? (
          <p className="text-sm whitespace-pre-wrap">{message.content}</p>
        ) : (
          <div>
            <div
              className="prose prose-invert prose-sm max-w-none [&_p]:mb-2 [&_ul]:mb-2 [&_ol]:mb-2 [&_h1]:text-base [&_h2]:text-sm [&_h3]:text-sm [&_code]:text-foreground [&_a]:text-foreground [&_a]:underline"
              dangerouslySetInnerHTML={{ __html: renderedHtml }}
            />

            {/* Sources */}
            {message.sources && message.sources.length > 0 && (
              <div className="mt-2 pt-2 border-t border-border">
                <p className="text-[10px] text-muted-foreground uppercase tracking-wider mb-1">Fontes</p>
                <div className="flex flex-wrap gap-1">
                  {message.sources.map((src, i) => (
                    <span key={i} className="text-[10px] px-1.5 py-0.5 bg-background text-muted-foreground">
                      {src.deliverableType}: {src.excerpt.slice(0, 40)}...
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* Copy button */}
            <button
              onClick={handleCopy}
              className="mt-2 text-[10px] text-muted-foreground hover:text-foreground transition-colors"
              title="Copiar conteúdo"
            >
              {copied ? '✓ Copiado' : '📋 Copiar'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
