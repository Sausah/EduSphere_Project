import {
  ApiErrorCode,
  ApprovalStatus,
  UserRole,
  type ApprovalDecisionInput,
  type McpCallInput,
  type ProposeWorkflowInput,
  type RagChunkDTO,
  type RagSearchInput,
  type TutorChatInput,
  type TutorResponseDTO,
} from '@edusphere/shared';
import { env } from '../../config/env.js';
import type { JobDispatcher } from '../../jobs/queues.js';
import { AppError } from '../../lib/errors.js';
import type { AuthStore } from '../auth/auth.store.js';
import type { AiApprovalStore } from './ai.store.js';

export interface AiServiceClient {
  ragSearch(userId: string, role: UserRole, input: RagSearchInput): Promise<{ items: RagChunkDTO[] }>;
  tutorChat(userId: string, role: UserRole, input: TutorChatInput): Promise<TutorResponseDTO>;
  listMcpTools(userId: string, role: UserRole): Promise<{ tools: unknown[] }>;
  callMcpTool(userId: string, role: UserRole, input: McpCallInput): Promise<Record<string, unknown>>;
  runHitlWorkflow(
    userId: string,
    role: UserRole,
    input: ProposeWorkflowInput,
  ): Promise<{ threadId: string; status: string }>;
  resumeHitlWorkflow(
    userId: string,
    role: UserRole,
    threadId: string,
    decision: ApprovalDecisionInput,
  ): Promise<{ threadId: string; status: string; resultMessage?: string }>;
}

export class HttpAiServiceClient implements AiServiceClient {
  private async request<T>(
    path: string,
    userId: string,
    role: UserRole,
    init: RequestInit = {},
  ): Promise<T> {
    let res: Response;
    try {
      res = await fetch(`${env.AI_SERVICE_URL}${path}`, {
        ...init,
        headers: {
          'Content-Type': 'application/json',
          'X-Internal-Secret': env.INTERNAL_SERVICE_SECRET,
          'X-User-Id': userId,
          'X-User-Role': role,
          ...(init.headers ?? {}),
        },
      });
    } catch {
      throw new AppError(503, ApiErrorCode.SERVICE_UNAVAILABLE, 'AI service is unavailable');
    }

    if (!res.ok) {
      const text = await res.text();
      if (res.status === 403) {
        throw new AppError(403, ApiErrorCode.FORBIDDEN, text || 'Forbidden by AI service RBAC');
      }
      throw new AppError(502, ApiErrorCode.SERVICE_UNAVAILABLE, `AI service error: ${text}`);
    }
    return (await res.json()) as T;
  }

  ragSearch(userId: string, role: UserRole, input: RagSearchInput) {
    return this.request<{ items: RagChunkDTO[] }>('/v1/rag/search', userId, role, {
      method: 'POST',
      body: JSON.stringify(input),
    });
  }

  tutorChat(userId: string, role: UserRole, input: TutorChatInput) {
    return this.request<TutorResponseDTO>('/v1/agents/tutor/chat', userId, role, {
      method: 'POST',
      body: JSON.stringify(input),
    });
  }

  listMcpTools(userId: string, role: UserRole) {
    return this.request<{ tools: unknown[] }>('/v1/mcp/tools', userId, role, { method: 'GET' });
  }

  callMcpTool(userId: string, role: UserRole, input: McpCallInput) {
    return this.request<Record<string, unknown>>('/v1/mcp/tools/call', userId, role, {
      method: 'POST',
      body: JSON.stringify(input),
    });
  }

  runHitlWorkflow(userId: string, role: UserRole, input: ProposeWorkflowInput) {
    return this.request<{ threadId: string; status: string }>('/v1/agents/workflow/run', userId, role, {
      method: 'POST',
      body: JSON.stringify(input),
    });
  }

  resumeHitlWorkflow(
    userId: string,
    role: UserRole,
    threadId: string,
    decision: ApprovalDecisionInput,
  ) {
    return this.request<{ threadId: string; status: string; resultMessage?: string }>(
      `/v1/agents/workflow/${encodeURIComponent(threadId)}/resume`,
      userId,
      role,
      {
        method: 'POST',
        body: JSON.stringify(decision),
      },
    );
  }
}

function requiredRoleForWorkflow(workflowType: ProposeWorkflowInput['workflowType']): UserRole {
  if (workflowType === 'COURSE_OUTLINE_DRAFT') return UserRole.COURSE_AUTHOR;
  if (workflowType === 'GRADE_FEEDBACK_DRAFT') return UserRole.INSTRUCTOR;
  return UserRole.ADMIN;
}

export class AiGatewayService {
  constructor(
    private readonly aiClient: AiServiceClient,
    private readonly approvalStore: AiApprovalStore,
    private readonly authStore: AuthStore,
    private readonly jobs: JobDispatcher,
  ) {}

  ragSearch(userId: string, role: UserRole, input: RagSearchInput) {
    return this.aiClient.ragSearch(userId, role, input);
  }

  tutorChat(userId: string, role: UserRole, input: TutorChatInput) {
    return this.aiClient.tutorChat(userId, role, input);
  }

  listMcpTools(userId: string, role: UserRole) {
    return this.aiClient.listMcpTools(userId, role);
  }

  callMcpTool(userId: string, role: UserRole, input: McpCallInput) {
    return this.aiClient.callMcpTool(userId, role, input);
  }

  async proposeWorkflow(userId: string, role: UserRole, input: ProposeWorkflowInput) {
    const run = await this.aiClient.runHitlWorkflow(userId, role, input);
    const requiredRole = requiredRoleForWorkflow(input.workflowType);

    return this.approvalStore.createApproval({
      threadId: run.threadId,
      requestedById: userId,
      requiredRole,
      actionType: input.workflowType,
      summary: input.summary,
      payload: {
        targetId: input.targetId,
        ...input.proposedPayload,
      },
    });
  }

  listApprovals(role: UserRole) {
    return this.approvalStore.listApprovals(role);
  }

  async decideApproval(
    approvalId: string,
    actorId: string,
    actorRole: UserRole,
    input: ApprovalDecisionInput,
    requestId: string,
  ) {
    const existing = await this.approvalStore.findApprovalById(approvalId);
    if (!existing) {
      throw new AppError(404, ApiErrorCode.NOT_FOUND, 'Approval request not found');
    }

    const canReview =
      actorRole === UserRole.ADMIN ||
      actorRole === existing.requiredRole ||
      (existing.requiredRole === UserRole.INSTRUCTOR && actorRole === UserRole.ASSESSOR);

    if (!canReview) {
      throw new AppError(
        403,
        ApiErrorCode.FORBIDDEN,
        `Role ${actorRole} cannot decide ${existing.requiredRole} approvals`,
      );
    }

    if (existing.status !== ApprovalStatus.PENDING) {
      throw new AppError(409, ApiErrorCode.CONFLICT, 'Approval request has already been decided');
    }

    const resumeResult = await this.aiClient.resumeHitlWorkflow(
      actorId,
      actorRole,
      existing.threadId,
      input,
    );

    const nextStatus = input.approved ? ApprovalStatus.APPROVED : ApprovalStatus.REJECTED;
    const updated = await this.approvalStore.decideApproval({
      id: approvalId,
      status: nextStatus,
      reviewedById: actorId,
      reviewNote: input.note,
    });

    await this.authStore.recordAuditLog({
      actorId,
      action: input.approved ? 'AI_APPROVAL_GRANTED' : 'AI_APPROVAL_REJECTED',
      resourceType: 'AgentApprovalRequest',
      resourceId: approvalId,
      requestId,
      metadata: { actionType: existing.actionType, threadId: existing.threadId },
    });

    await this.jobs.enqueueNotification({
      userId: existing.requestedById,
      type: 'AI_APPROVAL_DECIDED',
      title: `AI Proposal ${nextStatus}`,
      body: `Your ${existing.actionType} proposal ("${existing.summary}") was ${nextStatus.toLowerCase()}.`,
    });

    return { approval: updated, workflow: resumeResult };
  }
}
