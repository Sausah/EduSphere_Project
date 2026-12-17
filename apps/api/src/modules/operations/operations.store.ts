import crypto from 'node:crypto';
import type { PrismaClient } from '@prisma/client';
import type {
  AnalyticsOverviewDTO,
  CertificateDTO,
  CertificateVerificationDTO,
  CourseAnalyticsRow,
  NotificationDTO,
} from '@edusphere/shared';
import type { MemoryDb } from '../../lib/memoryDb.js';
import type { AuthStore } from '../auth/auth.store.js';

export interface AuditLogEntry {
  id: string;
  actorId: string | null;
  action: string;
  resourceType: string;
  resourceId: string;
  requestId: string;
  createdAt: string;
}

export interface OperationsStore {
  findCertificateByEnrollment(enrollmentId: string): Promise<CertificateDTO | null>;
  createCertificate(input: {
    enrollmentId: string;
    userId: string;
    courseId: string;
    verificationCode: string;
  }): Promise<CertificateDTO>;
  listCertificatesByUser(userId: string): Promise<CertificateDTO[]>;
  verifyCertificateByCode(code: string): Promise<CertificateVerificationDTO | null>;
  revokeCertificate(certificateId: string, reason: string): Promise<CertificateDTO | null>;

  createNotification(input: {
    userId: string;
    type: string;
    title: string;
    body: string;
    metadata?: Record<string, unknown>;
  }): Promise<NotificationDTO>;
  listNotifications(
    userId: string,
    page: number,
    limit: number,
  ): Promise<{ items: NotificationDTO[]; total: number; unreadCount: number }>;
  markNotificationRead(userId: string, notificationId: string): Promise<NotificationDTO | null>;
  markAllNotificationsRead(userId: string): Promise<void>;

  getAnalyticsOverview(): Promise<AnalyticsOverviewDTO>;
  listAuditLogs(page: number, limit: number): Promise<{ items: AuditLogEntry[]; total: number }>;
}

export class PrismaOperationsStore implements OperationsStore {
  constructor(private readonly prisma: PrismaClient) {}

  private mapCert(c: {
    id: string;
    enrollmentId: string;
    userId: string;
    courseId: string;
    verificationCode: string;
    issuedAt: Date;
    revokedAt: Date | null;
    revokeReason: string | null;
    course?: { title: string };
    user?: { fullName: string };
  }): CertificateDTO {
    return {
      id: c.id,
      enrollmentId: c.enrollmentId,
      userId: c.userId,
      courseId: c.courseId,
      courseTitle: c.course?.title,
      holderName: c.user?.fullName,
      verificationCode: c.verificationCode,
      issuedAt: c.issuedAt.toISOString(),
      revokedAt: c.revokedAt ? c.revokedAt.toISOString() : null,
      revokeReason: c.revokeReason,
    };
  }

  async findCertificateByEnrollment(enrollmentId: string): Promise<CertificateDTO | null> {
    const c = await this.prisma.certificate.findUnique({
      where: { enrollmentId },
      include: { course: { select: { title: true } }, user: { select: { fullName: true } } },
    });
    return c ? this.mapCert(c) : null;
  }

  async createCertificate(input: {
    enrollmentId: string;
    userId: string;
    courseId: string;
    verificationCode: string;
  }): Promise<CertificateDTO> {
    const c = await this.prisma.certificate.create({
      data: input,
      include: { course: { select: { title: true } }, user: { select: { fullName: true } } },
    });
    return this.mapCert(c);
  }

  async listCertificatesByUser(userId: string): Promise<CertificateDTO[]> {
    const rows = await this.prisma.certificate.findMany({
      where: { userId },
      include: { course: { select: { title: true } }, user: { select: { fullName: true } } },
      orderBy: { issuedAt: 'desc' },
    });
    return rows.map((r) => this.mapCert(r));
  }

  async verifyCertificateByCode(code: string): Promise<CertificateVerificationDTO | null> {
    const c = await this.prisma.certificate.findUnique({
      where: { verificationCode: code },
      include: { course: { select: { title: true } }, user: { select: { fullName: true } } },
    });
    if (!c) return null;
    return {
      valid: c.revokedAt === null,
      verificationCode: c.verificationCode,
      holderName: c.user.fullName,
      courseTitle: c.course.title,
      issuedAt: c.issuedAt.toISOString(),
      revokedAt: c.revokedAt ? c.revokedAt.toISOString() : null,
      revokeReason: c.revokeReason,
    };
  }

  async revokeCertificate(certificateId: string, reason: string): Promise<CertificateDTO | null> {
    const existing = await this.prisma.certificate.findUnique({ where: { id: certificateId } });
    if (!existing) return null;
    const c = await this.prisma.certificate.update({
      where: { id: certificateId },
      data: { revokedAt: new Date(), revokeReason: reason },
      include: { course: { select: { title: true } }, user: { select: { fullName: true } } },
    });
    return this.mapCert(c);
  }

  async createNotification(input: {
    userId: string;
    type: string;
    title: string;
    body: string;
    metadata?: Record<string, unknown>;
  }): Promise<NotificationDTO> {
    const n = await this.prisma.notification.create({
      data: {
        userId: input.userId,
        type: input.type,
        title: input.title,
        body: input.body,
        metadataJson: (input.metadata ?? {}) as object,
      },
    });
    return {
      id: n.id,
      userId: n.userId,
      type: n.type,
      title: n.title,
      body: n.body,
      metadata: (n.metadataJson ?? undefined) as Record<string, unknown> | undefined,
      readAt: n.readAt ? n.readAt.toISOString() : null,
      createdAt: n.createdAt.toISOString(),
    };
  }

  async listNotifications(userId: string, page: number, limit: number) {
    const [rows, total, unreadCount] = await this.prisma.$transaction([
      this.prisma.notification.findMany({
        where: { userId },
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.notification.count({ where: { userId } }),
      this.prisma.notification.count({ where: { userId, readAt: null } }),
    ]);
    return {
      items: rows.map((n) => ({
        id: n.id,
        userId: n.userId,
        type: n.type,
        title: n.title,
        body: n.body,
        metadata: (n.metadataJson ?? undefined) as Record<string, unknown> | undefined,
        readAt: n.readAt ? n.readAt.toISOString() : null,
        createdAt: n.createdAt.toISOString(),
      })),
      total,
      unreadCount,
    };
  }

  async markNotificationRead(userId: string, notificationId: string): Promise<NotificationDTO | null> {
    const existing = await this.prisma.notification.findFirst({
      where: { id: notificationId, userId },
    });
    if (!existing) return null;
    const n = await this.prisma.notification.update({
      where: { id: notificationId },
      data: { readAt: existing.readAt ?? new Date() },
    });
    return {
      id: n.id,
      userId: n.userId,
      type: n.type,
      title: n.title,
      body: n.body,
      readAt: n.readAt ? n.readAt.toISOString() : null,
      createdAt: n.createdAt.toISOString(),
    };
  }

  async markAllNotificationsRead(userId: string): Promise<void> {
    await this.prisma.notification.updateMany({
      where: { userId, readAt: null },
      data: { readAt: new Date() },
    });
  }

  async getAnalyticsOverview(): Promise<AnalyticsOverviewDTO> {
    const [courses, enrollments, quizAttempts, submissionsCount, certificates] =
      await Promise.all([
        this.prisma.course.findMany({ select: { id: true, title: true } }),
        this.prisma.enrollment.findMany(),
        this.prisma.quizAttempt.findMany({ include: { quiz: { select: { courseId: true } } } }),
        this.prisma.assignmentSubmission.count(),
        this.prisma.certificate.findMany({ where: { revokedAt: null } }),
      ]);

    const rows: CourseAnalyticsRow[] = courses.map((c) => {
      const cEnr = enrollments.filter((e) => e.courseId === c.id);
      const completed = cEnr.filter((e) => e.status === 'COMPLETED').length;
      const avgProgress =
        cEnr.length === 0
          ? 0
          : Math.round(cEnr.reduce((s, e) => s + e.progressPercent, 0) / cEnr.length);
      const cAttempts = quizAttempts.filter((a) => a.quiz.courseId === c.id);
      const passedAttempts = cAttempts.filter((a) => a.passed).length;
      const cCerts = certificates.filter((cert) => cert.courseId === c.id).length;
      return {
        courseId: c.id,
        courseTitle: c.title,
        enrollments: cEnr.length,
        completions: completed,
        completionRatePercent: cEnr.length === 0 ? 0 : Math.round((completed / cEnr.length) * 100),
        avgProgressPercent: avgProgress,
        quizAttempts: cAttempts.length,
        quizPassRatePercent:
          cAttempts.length === 0 ? 0 : Math.round((passedAttempts / cAttempts.length) * 100),
        certificatesIssued: cCerts,
      };
    });

    return {
      totals: {
        totalEnrollments: enrollments.length,
        completedEnrollments: enrollments.filter((e) => e.status === 'COMPLETED').length,
        totalQuizAttempts: quizAttempts.length,
        totalSubmissions: submissionsCount,
        totalCertificates: certificates.length,
      },
      courses: rows,
    };
  }

  async listAuditLogs(page: number, limit: number) {
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.auditLog.findMany({
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.auditLog.count(),
    ]);
    return {
      items: rows.map((r) => ({
        id: r.id,
        actorId: r.actorId,
        action: r.action,
        resourceType: r.resourceType,
        resourceId: r.resourceId,
        requestId: r.requestId,
        createdAt: r.createdAt.toISOString(),
      })),
      total,
    };
  }
}

export class MemoryOperationsStore implements OperationsStore {
  constructor(
    private readonly db: MemoryDb,
    private readonly authStore: AuthStore & { auditLogs?: Array<Record<string, unknown>> },
  ) {}

  private async hydrateCert(c: {
    id: string;
    enrollmentId: string;
    userId: string;
    courseId: string;
    verificationCode: string;
    issuedAt: Date;
    revokedAt: Date | null;
    revokeReason: string | null;
  }): Promise<CertificateDTO> {
    const user = await this.authStore.findUserById(c.userId);
    const course = this.db.courses.get(c.courseId);
    return {
      id: c.id,
      enrollmentId: c.enrollmentId,
      userId: c.userId,
      courseId: c.courseId,
      courseTitle: course?.title,
      holderName: user?.fullName,
      verificationCode: c.verificationCode,
      issuedAt: c.issuedAt.toISOString(),
      revokedAt: c.revokedAt ? c.revokedAt.toISOString() : null,
      revokeReason: c.revokeReason,
    };
  }

  async findCertificateByEnrollment(enrollmentId: string): Promise<CertificateDTO | null> {
    for (const c of this.db.certificates.values()) {
      if (c.enrollmentId === enrollmentId) {
        return this.hydrateCert(c);
      }
    }
    return null;
  }

  async createCertificate(input: {
    enrollmentId: string;
    userId: string;
    courseId: string;
    verificationCode: string;
  }): Promise<CertificateDTO> {
    const rec = {
      id: crypto.randomUUID(),
      enrollmentId: input.enrollmentId,
      userId: input.userId,
      courseId: input.courseId,
      verificationCode: input.verificationCode,
      issuedAt: new Date(),
      revokedAt: null,
      revokeReason: null,
    };
    this.db.certificates.set(rec.id, rec);
    return this.hydrateCert(rec);
  }

  async listCertificatesByUser(userId: string): Promise<CertificateDTO[]> {
    const list = Array.from(this.db.certificates.values())
      .filter((c) => c.userId === userId)
      .sort((a, b) => b.issuedAt.getTime() - a.issuedAt.getTime());
    return Promise.all(list.map((c) => this.hydrateCert(c)));
  }

  async verifyCertificateByCode(code: string): Promise<CertificateVerificationDTO | null> {
    for (const c of this.db.certificates.values()) {
      if (c.verificationCode === code) {
        const hydrated = await this.hydrateCert(c);
        return {
          valid: c.revokedAt === null,
          verificationCode: c.verificationCode,
          holderName: hydrated.holderName ?? 'Learner',
          courseTitle: hydrated.courseTitle ?? 'Course',
          issuedAt: hydrated.issuedAt,
          revokedAt: hydrated.revokedAt,
          revokeReason: hydrated.revokeReason,
        };
      }
    }
    return null;
  }

  async revokeCertificate(certificateId: string, reason: string): Promise<CertificateDTO | null> {
    const c = this.db.certificates.get(certificateId);
    if (!c) return null;
    const updated = { ...c, revokedAt: new Date(), revokeReason: reason };
    this.db.certificates.set(certificateId, updated);
    return this.hydrateCert(updated);
  }

  async createNotification(input: {
    userId: string;
    type: string;
    title: string;
    body: string;
    metadata?: Record<string, unknown>;
  }): Promise<NotificationDTO> {
    const rec = {
      id: crypto.randomUUID(),
      userId: input.userId,
      type: input.type,
      title: input.title,
      body: input.body,
      metadata: input.metadata,
      readAt: null,
      createdAt: new Date(),
    };
    this.db.notifications.set(rec.id, rec);
    return {
      ...rec,
      readAt: null,
      createdAt: rec.createdAt.toISOString(),
    };
  }

  async listNotifications(userId: string, page: number, limit: number) {
    const all = Array.from(this.db.notifications.values())
      .filter((n) => n.userId === userId)
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
    const unreadCount = all.filter((n) => n.readAt === null).length;
    const start = (page - 1) * limit;
    return {
      items: all.slice(start, start + limit).map((n) => ({
        ...n,
        readAt: n.readAt ? n.readAt.toISOString() : null,
        createdAt: n.createdAt.toISOString(),
      })),
      total: all.length,
      unreadCount,
    };
  }

  async markNotificationRead(userId: string, notificationId: string): Promise<NotificationDTO | null> {
    const n = this.db.notifications.get(notificationId);
    if (!n || n.userId !== userId) return null;
    const updated = { ...n, readAt: n.readAt ?? new Date() };
    this.db.notifications.set(notificationId, updated);
    return {
      ...updated,
      readAt: updated.readAt.toISOString(),
      createdAt: updated.createdAt.toISOString(),
    };
  }

  async markAllNotificationsRead(userId: string): Promise<void> {
    const now = new Date();
    for (const [id, n] of this.db.notifications.entries()) {
      if (n.userId === userId && n.readAt === null) {
        this.db.notifications.set(id, { ...n, readAt: now });
      }
    }
  }

  async getAnalyticsOverview(): Promise<AnalyticsOverviewDTO> {
    const courses = Array.from(this.db.courses.values());
    const enrollments = Array.from(this.db.enrollments.values());
    const attempts = Array.from(this.db.quizAttempts.values());
    const certs = Array.from(this.db.certificates.values()).filter((c) => c.revokedAt === null);

    const rows: CourseAnalyticsRow[] = courses.map((c) => {
      const cEnr = enrollments.filter((e) => e.courseId === c.id);
      const completed = cEnr.filter((e) => e.status === 'COMPLETED').length;
      const avgProgress =
        cEnr.length === 0
          ? 0
          : Math.round(cEnr.reduce((s, e) => s + e.progressPercent, 0) / cEnr.length);
      const courseQuizIds = new Set(
        Array.from(this.db.quizzes.values())
          .filter((q) => q.courseId === c.id)
          .map((q) => q.id),
      );
      const cAttempts = attempts.filter((a) => courseQuizIds.has(a.quizId));
      const passed = cAttempts.filter((a) => a.passed).length;
      const cCerts = certs.filter((cert) => cert.courseId === c.id).length;

      return {
        courseId: c.id,
        courseTitle: c.title,
        enrollments: cEnr.length,
        completions: completed,
        completionRatePercent: cEnr.length === 0 ? 0 : Math.round((completed / cEnr.length) * 100),
        avgProgressPercent: avgProgress,
        quizAttempts: cAttempts.length,
        quizPassRatePercent:
          cAttempts.length === 0 ? 0 : Math.round((passed / cAttempts.length) * 100),
        certificatesIssued: cCerts,
      };
    });

    return {
      totals: {
        totalEnrollments: enrollments.length,
        completedEnrollments: enrollments.filter((e) => e.status === 'COMPLETED').length,
        totalQuizAttempts: attempts.length,
        totalSubmissions: this.db.submissions.size,
        totalCertificates: certs.length,
      },
      courses: rows,
    };
  }

  async listAuditLogs(page: number, limit: number) {
    const raw = (this.authStore.auditLogs ?? []).slice().reverse();
    const start = (page - 1) * limit;
    return {
      items: raw.slice(start, start + limit).map((r, idx) => ({
        id: String(start + idx + 1),
        actorId: (r.actorId as string | null) ?? null,
        action: String(r.action),
        resourceType: String(r.resourceType),
        resourceId: String(r.resourceId),
        requestId: String(r.requestId),
        createdAt:
          r.createdAt instanceof Date ? r.createdAt.toISOString() : new Date().toISOString(),
      })),
      total: raw.length,
    };
  }
}
