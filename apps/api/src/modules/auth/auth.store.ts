import crypto from 'node:crypto';
import type { PrismaClient, UserRole } from '@prisma/client';
import type { UserRole as SharedUserRole } from '@edusphere/shared';
import { hashPassword } from '../../lib/password.js';
import { DEMO_ACCOUNTS } from '../../lib/demoAccounts.js';

export interface StoredUser {
  id: string;
  email: string;
  passwordHash: string;
  fullName: string;
  role: SharedUserRole;
  isActive: boolean;
  createdAt: Date;
}

export interface StoredRefreshToken {
  id: string;
  userId: string;
  tokenHash: string;
  familyId: string;
  expiresAt: Date;
  revokedAt: Date | null;
  replacedByTokenId: string | null;
  createdAt: Date;
}

export interface ListUsersParams {
  page: number;
  limit: number;
  role?: SharedUserRole;
  search?: string;
}

export interface AuthStore {
  findUserByEmail(email: string): Promise<StoredUser | null>;
  findUserById(id: string): Promise<StoredUser | null>;
  createUser(input: {
    email: string;
    passwordHash: string;
    fullName: string;
    role: SharedUserRole;
  }): Promise<StoredUser>;
  listUsers(params: ListUsersParams): Promise<{ items: StoredUser[]; total: number }>;
  updateUserRole(userId: string, role: SharedUserRole): Promise<StoredUser | null>;
  createRefreshToken(input: {
    userId: string;
    tokenHash: string;
    familyId: string;
    expiresAt: Date;
  }): Promise<StoredRefreshToken>;
  findRefreshTokenByHash(tokenHash: string): Promise<StoredRefreshToken | null>;
  rotateRefreshToken(params: {
    oldTokenId: string;
    newTokenHash: string;
    familyId: string;
    userId: string;
    expiresAt: Date;
  }): Promise<StoredRefreshToken>;
  revokeTokenFamily(familyId: string): Promise<void>;
  recordAuditLog(input: {
    actorId: string | null;
    action: string;
    resourceType: string;
    resourceId: string;
    requestId: string;
    metadata?: Record<string, unknown>;
  }): Promise<void>;
}

export class PrismaAuthStore implements AuthStore {
  constructor(private readonly prisma: PrismaClient) {}

  async findUserByEmail(email: string): Promise<StoredUser | null> {
    const user = await this.prisma.user.findUnique({ where: { email } });
    return user ? { ...user, role: user.role as SharedUserRole } : null;
  }

  async findUserById(id: string): Promise<StoredUser | null> {
    const user = await this.prisma.user.findUnique({ where: { id } });
    return user ? { ...user, role: user.role as SharedUserRole } : null;
  }

  async createUser(input: {
    email: string;
    passwordHash: string;
    fullName: string;
    role: SharedUserRole;
  }): Promise<StoredUser> {
    const user = await this.prisma.user.create({
      data: {
        email: input.email,
        passwordHash: input.passwordHash,
        fullName: input.fullName,
        role: input.role as UserRole,
      },
    });
    return { ...user, role: user.role as SharedUserRole };
  }

  async listUsers(params: ListUsersParams): Promise<{ items: StoredUser[]; total: number }> {
    const where = {
      ...(params.role ? { role: params.role as UserRole } : {}),
      ...(params.search
        ? {
            OR: [
              { email: { contains: params.search, mode: 'insensitive' as const } },
              { fullName: { contains: params.search, mode: 'insensitive' as const } },
            ],
          }
        : {}),
    };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.user.findMany({
        where,
        skip: (params.page - 1) * params.limit,
        take: params.limit,
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.user.count({ where }),
    ]);
    return {
      items: items.map((u) => ({ ...u, role: u.role as SharedUserRole })),
      total,
    };
  }

  async updateUserRole(userId: string, role: SharedUserRole): Promise<StoredUser | null> {
    const existing = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!existing) return null;
    const updated = await this.prisma.user.update({
      where: { id: userId },
      data: { role: role as UserRole },
    });
    return { ...updated, role: updated.role as SharedUserRole };
  }

  async createRefreshToken(input: {
    userId: string;
    tokenHash: string;
    familyId: string;
    expiresAt: Date;
  }): Promise<StoredRefreshToken> {
    return this.prisma.refreshToken.create({ data: input });
  }

  async findRefreshTokenByHash(tokenHash: string): Promise<StoredRefreshToken | null> {
    return this.prisma.refreshToken.findUnique({ where: { tokenHash } });
  }

  async rotateRefreshToken(params: {
    oldTokenId: string;
    newTokenHash: string;
    familyId: string;
    userId: string;
    expiresAt: Date;
  }): Promise<StoredRefreshToken> {
    return this.prisma.$transaction(async (tx) => {
      const nextToken = await tx.refreshToken.create({
        data: {
          userId: params.userId,
          tokenHash: params.newTokenHash,
          familyId: params.familyId,
          expiresAt: params.expiresAt,
        },
      });
      await tx.refreshToken.update({
        where: { id: params.oldTokenId },
        data: {
          revokedAt: new Date(),
          replacedByTokenId: nextToken.id,
        },
      });
      return nextToken;
    });
  }

  async revokeTokenFamily(familyId: string): Promise<void> {
    await this.prisma.refreshToken.updateMany({
      where: { familyId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  async recordAuditLog(input: {
    actorId: string | null;
    action: string;
    resourceType: string;
    resourceId: string;
    requestId: string;
    metadata?: Record<string, unknown>;
  }): Promise<void> {
    await this.prisma.auditLog.create({
      data: {
        actorId: input.actorId,
        action: input.action,
        resourceType: input.resourceType,
        resourceId: input.resourceId,
        requestId: input.requestId,
        metadataJson: (input.metadata ?? {}) as object,
      },
    });
  }
}

export class MemoryAuthStore implements AuthStore {
  private users = new Map<string, StoredUser>();
  private tokens = new Map<string, StoredRefreshToken>();
  public readonly auditLogs: Array<Record<string, unknown>> = [];
  private seededPromise: Promise<void> | null = null;

  constructor(seedDemoAccounts = true) {
    if (seedDemoAccounts) {
      this.seededPromise = this.seedDemos();
    }
  }

  private async ensureSeeded(): Promise<void> {
    if (this.seededPromise) {
      await this.seededPromise;
    }
  }

  private async seedDemos(): Promise<void> {
    for (const demo of DEMO_ACCOUNTS) {
      const passwordHash = await hashPassword(demo.password);
      this.users.set(demo.id, {
        id: demo.id,
        email: demo.email,
        passwordHash,
        fullName: demo.fullName,
        role: demo.role,
        isActive: true,
        createdAt: new Date(),
      });
    }
  }

  async findUserByEmail(email: string): Promise<StoredUser | null> {
    await this.ensureSeeded();
    for (const user of this.users.values()) {
      if (user.email === email) return user;
    }
    return null;
  }

  async findUserById(id: string): Promise<StoredUser | null> {
    await this.ensureSeeded();
    return this.users.get(id) ?? null;
  }

  async createUser(input: {
    email: string;
    passwordHash: string;
    fullName: string;
    role: SharedUserRole;
  }): Promise<StoredUser> {
    await this.ensureSeeded();
    const user: StoredUser = {
      id: crypto.randomUUID(),
      email: input.email,
      passwordHash: input.passwordHash,
      fullName: input.fullName,
      role: input.role,
      isActive: true,
      createdAt: new Date(),
    };
    this.users.set(user.id, user);
    return user;
  }

  async listUsers(params: ListUsersParams): Promise<{ items: StoredUser[]; total: number }> {
    await this.ensureSeeded();
    let list = Array.from(this.users.values());
    if (params.role) {
      list = list.filter((u) => u.role === params.role);
    }
    if (params.search) {
      const q = params.search.toLowerCase();
      list = list.filter(
        (u) => u.email.toLowerCase().includes(q) || u.fullName.toLowerCase().includes(q),
      );
    }
    list.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
    const start = (params.page - 1) * params.limit;
    return {
      items: list.slice(start, start + params.limit),
      total: list.length,
    };
  }

  async updateUserRole(userId: string, role: SharedUserRole): Promise<StoredUser | null> {
    await this.ensureSeeded();
    const user = this.users.get(userId);
    if (!user) return null;
    const updated = { ...user, role };
    this.users.set(userId, updated);
    return updated;
  }

  async createRefreshToken(input: {
    userId: string;
    tokenHash: string;
    familyId: string;
    expiresAt: Date;
  }): Promise<StoredRefreshToken> {
    const token: StoredRefreshToken = {
      id: crypto.randomUUID(),
      userId: input.userId,
      tokenHash: input.tokenHash,
      familyId: input.familyId,
      expiresAt: input.expiresAt,
      revokedAt: null,
      replacedByTokenId: null,
      createdAt: new Date(),
    };
    this.tokens.set(token.id, token);
    return token;
  }

  async findRefreshTokenByHash(tokenHash: string): Promise<StoredRefreshToken | null> {
    for (const token of this.tokens.values()) {
      if (token.tokenHash === tokenHash) return token;
    }
    return null;
  }

  async rotateRefreshToken(params: {
    oldTokenId: string;
    newTokenHash: string;
    familyId: string;
    userId: string;
    expiresAt: Date;
  }): Promise<StoredRefreshToken> {
    const old = this.tokens.get(params.oldTokenId);
    const next = await this.createRefreshToken({
      userId: params.userId,
      tokenHash: params.newTokenHash,
      familyId: params.familyId,
      expiresAt: params.expiresAt,
    });
    if (old) {
      this.tokens.set(old.id, {
        ...old,
        revokedAt: new Date(),
        replacedByTokenId: next.id,
      });
    }
    return next;
  }

  async revokeTokenFamily(familyId: string): Promise<void> {
    for (const [id, token] of this.tokens.entries()) {
      if (token.familyId === familyId && token.revokedAt === null) {
        this.tokens.set(id, { ...token, revokedAt: new Date() });
      }
    }
  }

  async recordAuditLog(input: {
    actorId: string | null;
    action: string;
    resourceType: string;
    resourceId: string;
    requestId: string;
    metadata?: Record<string, unknown>;
  }): Promise<void> {
    this.auditLogs.push({ ...input, createdAt: new Date() });
  }
}
