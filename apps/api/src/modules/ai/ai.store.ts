import crypto from 'node:crypto';
import type { ApprovalStatus as PrismaApprovalStatus, PrismaClient, UserRole as PrismaUserRole } from '@prisma/client';
import type { ApprovalRequestDTO, ApprovalStatus, UserRole } from '@edusphere/shared';
import type { MemoryDb } from '../../lib/memoryDb.js';

export interface AiApprovalStore {
  createApproval(input: {
    threadId: string;
    requestedById: string;
    requiredRole: UserRole;
    actionType: string;
    summary: string;
    payload: Record<string, unknown>;
  }): Promise<ApprovalRequestDTO>;
  findApprovalById(id: string): Promise<ApprovalRequestDTO | null>;
  listApprovals(role: UserRole): Promise<ApprovalRequestDTO[]>;
  decideApproval(input: {
    id: string;
    status: ApprovalStatus;
    reviewedById: string;
    reviewNote: string;
  }): Promise<ApprovalRequestDTO | null>;
}

export class PrismaAiApprovalStore implements AiApprovalStore {
  constructor(private readonly prisma: PrismaClient) {}

  private map(a: {
    id: string;
    threadId: string;
    requestedById: string;
    requiredRole: string;
    actionType: string;
    summary: string;
    payloadJson: unknown;
    status: string;
    reviewedById: string | null;
    reviewNote: string | null;
    reviewedAt: Date | null;
    createdAt: Date;
  }): ApprovalRequestDTO {
    return {
      id: a.id,
      threadId: a.threadId,
      requestedById: a.requestedById,
      requiredRole: a.requiredRole as UserRole,
      actionType: a.actionType,
      summary: a.summary,
      payload: (a.payloadJson ?? {}) as Record<string, unknown>,
      status: a.status as ApprovalStatus,
      reviewedById: a.reviewedById,
      reviewNote: a.reviewNote,
      reviewedAt: a.reviewedAt ? a.reviewedAt.toISOString() : null,
      createdAt: a.createdAt.toISOString(),
    };
  }

  async createApproval(input: {
    threadId: string;
    requestedById: string;
    requiredRole: UserRole;
    actionType: string;
    summary: string;
    payload: Record<string, unknown>;
  }): Promise<ApprovalRequestDTO> {
    const created = await this.prisma.agentApprovalRequest.create({
      data: {
        threadId: input.threadId,
        requestedById: input.requestedById,
        requiredRole: input.requiredRole as PrismaUserRole,
        actionType: input.actionType,
        summary: input.summary,
        payloadJson: input.payload as object,
      },
    });
    return this.map(created);
  }

  async findApprovalById(id: string): Promise<ApprovalRequestDTO | null> {
    const a = await this.prisma.agentApprovalRequest.findUnique({ where: { id } });
    return a ? this.map(a) : null;
  }

  async listApprovals(role: UserRole): Promise<ApprovalRequestDTO[]> {
    const where = role === 'ADMIN' ? {} : { requiredRole: role as PrismaUserRole };
    const rows = await this.prisma.agentApprovalRequest.findMany({
      where,
      orderBy: { createdAt: 'desc' },
    });
    return rows.map((r) => this.map(r));
  }

  async decideApproval(input: {
    id: string;
    status: ApprovalStatus;
    reviewedById: string;
    reviewNote: string;
  }): Promise<ApprovalRequestDTO | null> {
    const updated = await this.prisma.agentApprovalRequest.update({
      where: { id: input.id },
      data: {
        status: input.status as PrismaApprovalStatus,
        reviewedById: input.reviewedById,
        reviewNote: input.reviewNote,
        reviewedAt: new Date(),
      },
    });
    return this.map(updated);
  }
}

export class MemoryAiApprovalStore implements AiApprovalStore {
  constructor(private readonly db: MemoryDb) {}

  private map(a: {
    id: string;
    threadId: string;
    requestedById: string;
    requiredRole: UserRole;
    actionType: string;
    summary: string;
    payload: Record<string, unknown>;
    status: ApprovalStatus;
    reviewedById: string | null;
    reviewNote: string | null;
    reviewedAt: Date | null;
    createdAt: Date;
  }): ApprovalRequestDTO {
    return {
      ...a,
      reviewedAt: a.reviewedAt ? a.reviewedAt.toISOString() : null,
      createdAt: a.createdAt.toISOString(),
    };
  }

  async createApproval(input: {
    threadId: string;
    requestedById: string;
    requiredRole: UserRole;
    actionType: string;
    summary: string;
    payload: Record<string, unknown>;
  }): Promise<ApprovalRequestDTO> {
    const rec = {
      id: crypto.randomUUID(),
      threadId: input.threadId,
      requestedById: input.requestedById,
      requiredRole: input.requiredRole,
      actionType: input.actionType,
      summary: input.summary,
      payload: input.payload,
      status: 'PENDING' as ApprovalStatus,
      reviewedById: null,
      reviewNote: null,
      reviewedAt: null,
      createdAt: new Date(),
    };
    this.db.approvals.set(rec.id, rec);
    return this.map(rec);
  }

  async findApprovalById(id: string): Promise<ApprovalRequestDTO | null> {
    const a = this.db.approvals.get(id);
    return a ? this.map(a) : null;
  }

  async listApprovals(role: UserRole): Promise<ApprovalRequestDTO[]> {
    return Array.from(this.db.approvals.values())
      .filter((a) => role === 'ADMIN' || a.requiredRole === role)
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
      .map((a) => this.map(a));
  }

  async decideApproval(input: {
    id: string;
    status: ApprovalStatus;
    reviewedById: string;
    reviewNote: string;
  }): Promise<ApprovalRequestDTO | null> {
    const existing = this.db.approvals.get(input.id);
    if (!existing) return null;
    const updated = {
      ...existing,
      status: input.status,
      reviewedById: input.reviewedById,
      reviewNote: input.reviewNote,
      reviewedAt: new Date(),
    };
    this.db.approvals.set(input.id, updated);
    return this.map(updated);
  }
}
