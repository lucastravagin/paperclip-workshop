import { useState, useEffect } from 'react';
import { api } from '../api/client';

interface DeployButtonProps {
  clientId: string;
  hasLandingPage: boolean;
}

interface DeployResponse {
  url: string;
  projectId?: string;
  deploymentId?: string;
}

interface DeployStatusResponse {
  deployed: boolean;
  url?: string;
  deployedAt?: string;
}

interface AvailableResponse {
  available: boolean;
}

export function DeployButton({ clientId, hasLandingPage }: DeployButtonProps) {
  const [available, setAvailable] = useState(false);
  const [deploying, setDeploying] = useState(false);
  const [deployedUrl, setDeployedUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  // Check if Vercel is configured
  useEffect(() => {
    api
      .get<AvailableResponse>('/api/deploy/available')
      .then((data) => setAvailable(data.available))
      .catch(() => setAvailable(false));
  }, []);

  // Check existing deploy status
  useEffect(() => {
    if (!available) return;
    api
      .get<DeployStatusResponse>(`/api/deploy/${clientId}/status`)
      .then((data) => {
        if (data.deployed && data.url) {
          setDeployedUrl(data.url);
        }
      })
      .catch(() => {
        // Ignore — no previous deploy
      });
  }, [clientId, available]);

  const handleDeploy = async () => {
    setDeploying(true);
    setError(null);
    try {
      const result = await api.post<DeployResponse>(`/api/deploy/${clientId}/lp`);
      setDeployedUrl(result.url);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao publicar landing page.');
    } finally {
      setDeploying(false);
    }
  };

  const handleCopy = async () => {
    if (!deployedUrl) return;
    try {
      await navigator.clipboard.writeText(deployedUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard API may not be available
    }
  };

  // Hide entirely if Vercel is not configured
  if (!available) return null;

  return (
    <div className="flex items-center gap-2">
      {/* Deploy button */}
      <button
        onClick={handleDeploy}
        disabled={!hasLandingPage || deploying}
        className="btn-secondary text-sm disabled:opacity-40 disabled:cursor-not-allowed"
        title={!hasLandingPage ? 'Gere a Landing Page primeiro' : 'Publicar LP na Vercel'}
      >
        {deploying ? (
          <span className="flex items-center gap-1.5">
            <span className="inline-block w-3 h-3 border border-foreground/40 border-t-foreground animate-spin" />
            Publicando...
          </span>
        ) : (
          '▲ Publicar LP'
        )}
      </button>

      {/* Success: show URL */}
      {deployedUrl && !error && (
        <div className="flex items-center gap-1.5">
          <a
            href={deployedUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="text-xs text-foreground/80 hover:text-foreground underline underline-offset-2 transition-colors max-w-[200px] truncate"
            title={deployedUrl}
          >
            Abrir
          </a>
          <button
            onClick={handleCopy}
            className="text-[10px] px-2 py-0.5 bg-secondary text-secondary-foreground hover:bg-accent transition-colors"
          >
            {copied ? '✓' : 'Copiar'}
          </button>
        </div>
      )}

      {/* Error message */}
      {error && (
        <span className="text-xs text-destructive max-w-[260px] truncate" title={error}>
          {error}
        </span>
      )}
    </div>
  );
}
