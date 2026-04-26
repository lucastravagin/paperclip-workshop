// ── API Response Types ───────────────────────────────────────────────────────

export interface ClientRecordDTO {
  id: string;
  name: string;
  sector: string | null;
  activePipeline: string | null;
  pipelineStatus: string;
  deliverableCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface DeliverableDTO {
  id: string;
  type: string;
  label: string;
  fileName: string;
  fileSize: number | null;
  mimeType: string;
  source: string;
  generatedAt: string;
}

export interface PipelineStageDTO {
  id: string;
  pipelineSlug: string;
  stageIndex: number;
  skillSlug: string;
  agentSlug: string | null;
  status: string;
  completedAt: string | null;
}

export interface ShareLinkDTO {
  id: string;
  clientRecordId: string;
  token: string;
  allowedTypes: string[] | null;
  chatEnabled: boolean;
  expiresAt: string;
  revokedAt: string | null;
  createdAt: string;
  accessCount: number;
}

export interface ChatMessageDTO {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  sources: ChatSource[] | null;
  createdAt: string;
}

export interface ChatSource {
  deliverableId: string;
  deliverableType: string;
  excerpt: string;
}

export interface SyncStatusDTO {
  lastSyncAt: string | null;
  isRunning: boolean;
  lastSyncSuccess: boolean | null;
  nextSyncAt: string | null;
}

export interface ErrorResponse {
  error: {
    code: string;
    message: string;
    details?: string;
  };
}

// ── Auth Types ───────────────────────────────────────────────────────────────

export interface AuthContext {
  type: 'operator' | 'client';
  operatorId?: string;
  shareToken?: string;
  clientRecordId?: string;
  permissions: {
    canViewAllClients: boolean;
    canGenerateDeliverables: boolean;
    canManageShareLinks: boolean;
    canChat: boolean;
    chatClientScope?: string;
  };
}

export interface LoginRequest {
  username: string;
  password: string;
}

export interface LoginResponse {
  token: string;
  operator: {
    id: string;
    username: string;
    displayName: string;
  };
}

// ── Pipeline Types ───────────────────────────────────────────────────────────

export interface PipelineDefinition {
  slug: string;
  name: string;
  stages: PipelineStageDefinition[];
}

export interface PipelineStageDefinition {
  skillSlug: string;
  agentSlug: string;
  label: string;
}

// ── Generation Types ─────────────────────────────────────────────────────────

export interface GenerationRequest {
  deliverableTypes: string[];
}

export interface GenerationStatusDTO {
  jobId: string;
  state: 'pending' | 'running' | 'completed' | 'failed';
  progress?: string;
  deliverables?: { type: string; path: string; size: number }[];
  errors?: string[];
}

// ── Chat Types ───────────────────────────────────────────────────────────────

export interface ChatRequest {
  message: string;
  sessionId?: string;
}

export interface ChatResponse {
  role: 'assistant';
  content: string;
  sources: ChatSource[];
  generationTriggered?: boolean;
  sessionId: string;
}

// ── Share Link Types ─────────────────────────────────────────────────────────

export interface CreateShareLinkRequest {
  clientRecordId: string;
  expiresInDays?: number;
  allowedDeliverableTypes?: string[];
  chatEnabled?: boolean;
}
