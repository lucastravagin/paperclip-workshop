import { useState, useCallback, useRef } from 'react';
import { api } from '../api/client';
import type { ChatMessageDTO, ChatResponse } from '../../shared/types.js';

export function useChat(clientId: string) {
  const [messages, setMessages] = useState<ChatMessageDTO[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const sessionIdRef = useRef<string | null>(null);

  const loadHistory = useCallback(async () => {
    if (!clientId) return;
    try {
      const history = await api.get<ChatMessageDTO[]>(`/api/chat/${clientId}/history`);
      setMessages(history);
    } catch {
      // History may not exist yet
    }
  }, [clientId]);

  const sendMessage = useCallback(async (message: string) => {
    if (!message.trim() || !clientId) return;

    const userMessage: ChatMessageDTO = {
      id: `temp-${Date.now()}`,
      role: 'user',
      content: message,
      sources: null,
      createdAt: new Date().toISOString(),
    };

    setMessages(prev => [...prev, userMessage]);
    setLoading(true);
    setError(null);

    try {
      const res = await api.post<ChatResponse>(`/api/chat/${clientId}/message`, {
        message,
        sessionId: sessionIdRef.current,
      });

      sessionIdRef.current = res.sessionId;

      const assistantMessage: ChatMessageDTO = {
        id: `msg-${Date.now()}`,
        role: 'assistant',
        content: res.content,
        sources: res.sources,
        createdAt: new Date().toISOString(),
      };

      setMessages(prev => [...prev, assistantMessage]);
      return res;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao enviar mensagem.');
      return null;
    } finally {
      setLoading(false);
    }
  }, [clientId]);

  const clearChat = useCallback(() => {
    setMessages([]);
    sessionIdRef.current = null;
    setError(null);
  }, []);

  return { messages, loading, error, sendMessage, loadHistory, clearChat };
}
