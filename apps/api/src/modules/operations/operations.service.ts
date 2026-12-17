import crypto from 'node:crypto';
import { ApiErrorCode } from '@edusphere/shared';
import type { JobDispatcher } from '../../jobs/queues.js';
import { AppError } from '../../lib/errors.js';
import type { AssessmentStore } from '../assessments/assessment.store.js';
import type { CourseStore } from '../courses/course.store.js';
import type { LearningStore } from '../learning/learning.store.js';
import type { OperationsStore } from './operations.store.js';

export class OperationsService {
  constructor(
    private readonly opsStore: OperationsStore,
    private readonly learningStore: LearningStore,
    private readonly assessmentStore: AssessmentStore,
    private readonly courseStore: CourseStore,
    private readonly jobs: JobDispatcher,
  ) {}

  async issueCertificate(userId: string, courseId: string) {
    const course = await this.courseStore.findCourseById(courseId);
    if (!course) {
      throw new AppError(404, ApiErrorCode.NOT_FOUND, 'Course not found');
    }

    const enrollment = await this.learningStore.getEnrollment(userId, courseId);
    if (!enrollment) {
      throw new AppError(403, ApiErrorCode.FORBIDDEN, 'Must be enrolled in course');
    }

    const existing = await this.opsStore.findCertificateByEnrollment(enrollment.id);
    if (existing) {
      return existing;
    }

    if (enrollment.progressPercent < 100 || enrollment.status !== 'COMPLETED') {
      throw new AppError(
        400,
        ApiErrorCode.VALIDATION_ERROR,
        'Complete 100% of course lessons before claiming a certificate',
      );
    }

    const quizzesPassed = await this.assessmentStore.hasPassedCourseQuizzes(userId, courseId);
    if (!quizzesPassed) {
      throw new AppError(
        400,
        ApiErrorCode.VALIDATION_ERROR,
        'Pass all published course quizzes before claiming a certificate',
      );
    }

    const code = `EDU-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
    const cert = await this.opsStore.createCertificate({
      enrollmentId: enrollment.id,
      userId,
      courseId,
      verificationCode: code,
    });

    await this.jobs.enqueueNotification({
      userId,
      type: 'CERTIFICATE_ISSUED',
      title: 'Certificate Issued',
      body: `Your verified certificate for "${course.title}" (${code}) is ready.`,
      metadata: { courseId, verificationCode: code },
    });

    return cert;
  }

  async listMyCertificates(userId: string) {
    return this.opsStore.listCertificatesByUser(userId);
  }

  async verifyCertificate(code: string) {
    const verification = await this.opsStore.verifyCertificateByCode(code.trim().toUpperCase());
    if (!verification) {
      throw new AppError(404, ApiErrorCode.NOT_FOUND, 'Certificate verification code not found');
    }
    return verification;
  }

  async listNotifications(userId: string, page: number, limit: number) {
    const { items, total, unreadCount } = await this.opsStore.listNotifications(
      userId,
      page,
      limit,
    );
    return {
      items,
      unreadCount,
      meta: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    };
  }

  async markNotificationRead(userId: string, id: string) {
    const updated = await this.opsStore.markNotificationRead(userId, id);
    if (!updated) {
      throw new AppError(404, ApiErrorCode.NOT_FOUND, 'Notification not found');
    }
    return updated;
  }

  async markAllNotificationsRead(userId: string) {
    await this.opsStore.markAllNotificationsRead(userId);
  }

  async getAnalyticsOverview() {
    return this.opsStore.getAnalyticsOverview();
  }

  async exportAdminCsvReport(): Promise<string> {
    const overview = await this.opsStore.getAnalyticsOverview();
    const header =
      'courseId,courseTitle,enrollments,completions,completionRatePercent,avgProgressPercent,quizAttempts,quizPassRatePercent,certificatesIssued';
    const lines = overview.courses.map((row) =>
      [
        row.courseId,
        `"${row.courseTitle.replace(/"/g, '""')}"`,
        row.enrollments,
        row.completions,
        row.completionRatePercent,
        row.avgProgressPercent,
        row.quizAttempts,
        row.quizPassRatePercent,
        row.certificatesIssued,
      ].join(','),
    );
    return [header, ...lines].join('\n');
  }

  async listAuditLogs(page: number, limit: number) {
    const { items, total } = await this.opsStore.listAuditLogs(page, limit);
    return {
      items,
      meta: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    };
  }
}
