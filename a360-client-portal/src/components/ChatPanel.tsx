import { useState, useRef, useEffect, type FormEvent } from 'react';
import { useChat } from '../hooks/useChat';
import { ChatMessage } from './ChatMessage';

interface ChatPanelProps {
  clientId: string;
  suggestions?: string[];
  disabled?: boolean;
  disabledMessage?: string;
}

const DEFAULT_SUGGESTIONS = [
  'O que diz o mapeamento de nicho?',
  'Quais são as principais dores identificadas?',
  'Resuma a proposta comercial.',
  'Quais são os diferenciais do cliente?',
];

export function ChatPanel({ clientId, suggestions, disabled, disabledMessage }: ChatPanelProps) {
  const { messages, loading, error, sendMessage } = useChat(clientId);
  const [input, setInput] = useState('');
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!input.trim() || loading || disabled) return;
    const msg = input;
    setInput('');
    await sendMessage(msg);
  };

  const handleSuggestion = async (suggestion: string) => {
    if (loading || disabled) return;
    await sendMessage(suggestion);
  };

  const activeSuggestions = suggestions ?? DEFAULT_SUGGESTIONS;

  if (disabled) {
    return (
      <div className="card">
        <h3 className="text-sm font-semibold text-foreground mb-2">Chat IA</h3>
        <p className="text-xs text-muted-foreground">
          {disabledMessage ?? 'Chat temporariamente indisponível. Tente novamente em alguns minutos.'}
        </p>
      </div>
    );
  }

  return (
    <div className="card flex flex-col h-[500px]">
      <h3 className="text-sm font-semibold text-foreground mb-3">Chat IA</h3>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto mb-3 space-y-1">
        {messages.length === 0 && (
          <div className="text-center py-8">
            <p className="text-xs text-muted-foreground mb-4">
              Pergunte sobre os entregáveis deste cliente.
            </p>
            <div className="flex flex-wrap gap-2 justify-center">
              {activeSuggestions.map((s, i) => (
                <button
                  key={i}
                  onClick={() => handleSuggestion(s)}
                  className="text-xs px-3 py-1.5 bg-background border border-border text-muted-foreground hover:text-foreground hover:bg-accent transition-colors"
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
        )}

        {messages.map(msg => (
          <ChatMessage key={msg.id} message={msg} />
        ))}

        {loading && (
          <div className="flex justify-start mb-3">
            <div className="bg-card border border-border px-4 py-3">
              <div className="flex items-center gap-1">
                <span className="w-2 h-2 bg-foreground animate-bounce" style={{ animationDelay: '0ms' }} />
                <span className="w-2 h-2 bg-foreground animate-bounce" style={{ animationDelay: '150ms' }} />
                <span className="w-2 h-2 bg-foreground animate-bounce" style={{ animationDelay: '300ms' }} />
              </div>
            </div>
          </div>
        )}

        {error && (
          <div className="text-xs text-destructive bg-destructive/10 px-3 py-2">
            {error}
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* Input */}
      <form onSubmit={handleSubmit} className="flex gap-2">
        <input
          type="text"
          value={input}
          onChange={e => setInput(e.target.value)}
          placeholder="Pergunte sobre os entregáveis..."
          className="input-field flex-1"
          disabled={loading}
        />
        <button
          type="submit"
          disabled={loading || !input.trim()}
          className="btn-primary px-4 disabled:opacity-50"
        >
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M6 12L3.269 3.126A59.768 59.768 0 0121.485 12 59.77 59.77 0 013.27 20.876L5.999 12zm0 0h7.5" />
          </svg>
        </button>
      </form>
    </div>
  );
}
