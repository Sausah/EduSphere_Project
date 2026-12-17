import crypto from 'node:crypto';
import type { LessonProgress, PrismaClient } from '@prisma/client';
import type { EnrollmentDTO } from '@edusphere/shared';
import type { MemoryDb } from '../../lib/memoryDb.js';

export interface PrerequisiteNodeInfo {
  id: string;
  title: string;
}

export interface LearningLessonProgress {
  lessonId: string;
  completed: boolean;
  lastPositionSeconds: number;
}

export interface LearningStore {
  getEnrollment(userId: string, courseId: string): Promise<EnrollmentDTO | null>;
  listEnrollmentsByUser(userId: string): Promise<Array<EnrollmentDTO & { courseTitle: string }>>;
  createEnrollment(userId: string, courseId: string): Promise<EnrollmentDTO>;
  getCoursePrerequisites(courseId: string): Promise<PrerequisiteNodeInfo[]>;
  getTopicPrerequisites(courseId: string): Promise<Map<string, PrerequisiteNodeInfo[]>>;
  getLessonPrerequisites(courseId: string): Promise<Map<string, PrerequisiteNodeInfo[]>>;
  addPrerequisite(
    targetType: 'COURSE' | 'TOPIC' | 'LESSON',
    targetId: string,
    requiredId: string,
  ): Promise<void>;
  hasCompletedCourse(userId: string, courseId: string): Promise<boolean>;
  getLessonProgressMap(enrollmentId: string): Promise<Map<string, LearningLessonProgress>>;
  upsertLessonProgressAndRollup(params: {
    enrollmentId: string;
    courseId: string;
    lessonId: string;
    completed?: boolean;
    lastPositionSeconds?: number;
  }): Promise<{ progress: LearningLessonProgress; enrollment: EnrollmentDTO }>;
}

function mapPrismaEnrollment(e: {
  id: string;
  userId: string;
  courseId: string;
  status: string;
  progressPercent: number;
  enrolledAt: Date;
  completedAt: Date | null;
}): EnrollmentDTO {
  return {
    id: e.id,
    userId: e.userId,
    courseId: e.courseId,
    status: e.status as EnrollmentDTO['status'],
    progressPercent: e.progressPercent,
    enrolledAt: e.enrolledAt.toISOString(),
    completedAt: e.completedAt ? e.completedAt.toISOString() : null,
  };
}

export class PrismaLearningStore implements LearningStore {
  constructor(private readonly prisma: PrismaClient) {}

  async getEnrollment(userId: string, courseId: string): Promise<EnrollmentDTO | null> {
    const e = await this.prisma.enrollment.findUnique({
      where: { userId_courseId: { userId, courseId } },
    });
    return e ? mapPrismaEnrollment(e) : null;
  }

  async listEnrollmentsByUser(
    userId: string,
  ): Promise<Array<EnrollmentDTO & { courseTitle: string }>> {
    const rows = await this.prisma.enrollment.findMany({
      where: { userId },
      include: { course: { select: { title: true } } },
      orderBy: { enrolledAt: 'desc' },
    });
    return rows.map((r) => ({ ...mapPrismaEnrollment(r), courseTitle: r.course.title }));
  }

  async createEnrollment(userId: string, courseId: string): Promise<EnrollmentDTO> {
    const created = await this.prisma.enrollment.create({
      data: { userId, courseId },
    });
    return mapPrismaEnrollment(created);
  }

  async getCoursePrerequisites(courseId: string): Promise<PrerequisiteNodeInfo[]> {
    const rows = await this.prisma.coursePrerequisite.findMany({
      where: { courseId },
      include: { requiredCourse: { select: { id: true, title: true } } },
    });
    return rows.map((r) => r.requiredCourse);
  }

  async getTopicPrerequisites(courseId: string): Promise<Map<string, PrerequisiteNodeInfo[]>> {
    const rows = await this.prisma.topicPrerequisite.findMany({
      where: { topic: { courseId } },
      include: { requiredTopic: { select: { id: true, title: true } } },
    });
    const map = new Map<string, PrerequisiteNodeInfo[]>();
    for (const r of rows) {
      const list = map.get(r.topicId) ?? [];
      list.push(r.requiredTopic);
      map.set(r.topicId, list);
    }
    return map;
  }

  async getLessonPrerequisites(courseId: string): Promise<Map<string, PrerequisiteNodeInfo[]>> {
    const rows = await this.prisma.lessonPrerequisite.findMany({
      where: { lesson: { topic: { courseId } } },
      include: { requiredLesson: { select: { id: true, title: true } } },
    });
    const map = new Map<string, PrerequisiteNodeInfo[]>();
    for (const r of rows) {
      const list = map.get(r.lessonId) ?? [];
      list.push(r.requiredLesson);
      map.set(r.lessonId, list);
    }
    return map;
  }

  async addPrerequisite(
    targetType: 'COURSE' | 'TOPIC' | 'LESSON',
    targetId: string,
    requiredId: string,
  ): Promise<void> {
    if (targetType === 'COURSE') {
      await this.prisma.coursePrerequisite.upsert({
        where: { courseId_requiredCourseId: { courseId: targetId, requiredCourseId: requiredId } },
        update: {},
        create: { courseId: targetId, requiredCourseId: requiredId },
      });
    } else if (targetType === 'TOPIC') {
      await this.prisma.topicPrerequisite.upsert({
        where: { topicId_requiredTopicId: { topicId: targetId, requiredTopicId: requiredId } },
        update: {},
        create: { topicId: targetId, requiredTopicId: requiredId },
      });
    } else {
      await this.prisma.lessonPrerequisite.upsert({
        where: { lessonId_requiredLessonId: { lessonId: targetId, requiredLessonId: requiredId } },
        update: {},
        create: { lessonId: targetId, requiredLessonId: requiredId },
      });
    }
  }

  async hasCompletedCourse(userId: string, courseId: string): Promise<boolean> {
    const e = await this.prisma.enrollment.findUnique({
      where: { userId_courseId: { userId, courseId } },
    });
    return e?.status === 'COMPLETED';
  }

  async getLessonProgressMap(enrollmentId: string): Promise<Map<string, LearningLessonProgress>> {
    const rows: LessonProgress[] = await this.prisma.lessonProgress.findMany({
      where: { enrollmentId },
    });
    const map = new Map<string, LearningLessonProgress>();
    for (const r of rows) {
      map.set(r.lessonId, {
        lessonId: r.lessonId,
        completed: r.completed,
        lastPositionSeconds: r.lastPositionSeconds,
      });
    }
    return map;
  }

  async upsertLessonProgressAndRollup(params: {
    enrollmentId: string;
    courseId: string;
    lessonId: string;
    completed?: boolean;
    lastPositionSeconds?: number;
  }): Promise<{ progress: LearningLessonProgress; enrollment: EnrollmentDTO }> {
    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.lessonProgress.findUnique({
        where: {
          enrollmentId_lessonId: { enrollmentId: params.enrollmentId, lessonId: params.lessonId },
        },
      });
      const completed = params.completed ?? existing?.completed ?? false;
      const lastPos = params.lastPositionSeconds ?? existing?.lastPositionSeconds ?? 0;

      const updatedProgress = await tx.lessonProgress.upsert({
        where: {
          enrollmentId_lessonId: { enrollmentId: params.enrollmentId, lessonId: params.lessonId },
        },
        update: {
          completed,
          lastPositionSeconds: lastPos,
          completedAt: completed ? existing?.completedAt ?? new Date() : null,
        },
        create: {
          enrollmentId: params.enrollmentId,
          lessonId: params.lessonId,
          completed,
          lastPositionSeconds: lastPos,
          completedAt: completed ? new Date() : null,
        },
      });

      const totalLessons = await tx.lesson.count({
        where: { topic: { courseId: params.courseId } },
      });
      const completedLessons = await tx.lessonProgress.count({
        where: { enrollmentId: params.enrollmentId, completed: true },
      });

      const progressPercent =
        totalLessons === 0 ? 0 : Math.round((completedLessons / totalLessons) * 100);
      const isComplete = totalLessons > 0 && completedLessons >= totalLessons;

      const enrollment = await tx.enrollment.update({
        where: { id: params.enrollmentId },
        data: {
          progressPercent,
          status: isComplete ? 'COMPLETED' : 'ACTIVE',
          completedAt: isComplete ? new Date() : null,
        },
      });

      return {
        progress: {
          lessonId: updatedProgress.lessonId,
          completed: updatedProgress.completed,
          lastPositionSeconds: updatedProgress.lastPositionSeconds,
        },
        enrollment: mapPrismaEnrollment(enrollment),
      };
    });
  }
}

export class MemoryLearningStore implements LearningStore {
  constructor(private readonly db: MemoryDb) {}

  private toDTO(e: {
    id: string;
    userId: string;
    courseId: string;
    status: 'ACTIVE' | 'COMPLETED' | 'DROPPED';
    progressPercent: number;
    enrolledAt: Date;
    completedAt: Date | null;
  }): EnrollmentDTO {
    return {
      id: e.id,
      userId: e.userId,
      courseId: e.courseId,
      status: e.status,
      progressPercent: e.progressPercent,
      enrolledAt: e.enrolledAt.toISOString(),
      completedAt: e.completedAt ? e.completedAt.toISOString() : null,
    };
  }

  async getEnrollment(userId: string, courseId: string): Promise<EnrollmentDTO | null> {
    for (const e of this.db.enrollments.values()) {
      if (e.userId === userId && e.courseId === courseId) {
        return this.toDTO(e);
      }
    }
    return null;
  }

  async listEnrollmentsByUser(
    userId: string,
  ): Promise<Array<EnrollmentDTO & { courseTitle: string }>> {
    return Array.from(this.db.enrollments.values())
      .filter((e) => e.userId === userId)
      .map((e) => ({
        ...this.toDTO(e),
        courseTitle: this.db.courses.get(e.courseId)?.title ?? 'Unknown Course',
      }));
  }

  async createEnrollment(userId: string, courseId: string): Promise<EnrollmentDTO> {
    const rec = {
      id: crypto.randomUUID(),
      userId,
      courseId,
      status: 'ACTIVE' as const,
      progressPercent: 0,
      enrolledAt: new Date(),
      completedAt: null,
    };
    this.db.enrollments.set(rec.id, rec);
    return this.toDTO(rec);
  }

  async getCoursePrerequisites(courseId: string): Promise<PrerequisiteNodeInfo[]> {
    return this.db.coursePrerequisites
      .filter((p) => p.targetId === courseId)
      .map((p) => ({
        id: p.requiredId,
        title: this.db.courses.get(p.requiredId)?.title ?? p.requiredId,
      }));
  }

  async getTopicPrerequisites(courseId: string): Promise<Map<string, PrerequisiteNodeInfo[]>> {
    const topicIds = new Set(
      Array.from(this.db.topics.values())
        .filter((t) => t.courseId === courseId)
        .map((t) => t.id),
    );
    const map = new Map<string, PrerequisiteNodeInfo[]>();
    for (const edge of this.db.topicPrerequisites) {
      if (topicIds.has(edge.targetId)) {
        const list = map.get(edge.targetId) ?? [];
        list.push({
          id: edge.requiredId,
          title: this.db.topics.get(edge.requiredId)?.title ?? edge.requiredId,
        });
        map.set(edge.targetId, list);
      }
    }
    return map;
  }

  async getLessonPrerequisites(courseId: string): Promise<Map<string, PrerequisiteNodeInfo[]>> {
    const topicIds = new Set(
      Array.from(this.db.topics.values())
        .filter((t) => t.courseId === courseId)
        .map((t) => t.id),
    );
    const lessonIds = new Set(
      Array.from(this.db.lessons.values())
        .filter((l) => topicIds.has(l.topicId))
        .map((l) => l.id),
    );
    const map = new Map<string, PrerequisiteNodeInfo[]>();
    for (const edge of this.db.lessonPrerequisites) {
      if (lessonIds.has(edge.targetId)) {
        const list = map.get(edge.targetId) ?? [];
        list.push({
          id: edge.requiredId,
          title: this.db.lessons.get(edge.requiredId)?.title ?? edge.requiredId,
        });
        map.set(edge.targetId, list);
      }
    }
    return map;
  }

  async addPrerequisite(
    targetType: 'COURSE' | 'TOPIC' | 'LESSON',
    targetId: string,
    requiredId: string,
  ): Promise<void> {
    const bucket =
      targetType === 'COURSE'
        ? this.db.coursePrerequisites
        : targetType === 'TOPIC'
          ? this.db.topicPrerequisites
          : this.db.lessonPrerequisites;
    if (!bucket.some((e) => e.targetId === targetId && e.requiredId === requiredId)) {
      bucket.push({ id: crypto.randomUUID(), targetId, requiredId });
    }
  }

  async hasCompletedCourse(userId: string, courseId: string): Promise<boolean> {
    for (const e of this.db.enrollments.values()) {
      if (e.userId === userId && e.courseId === courseId && e.status === 'COMPLETED') {
        return true;
      }
    }
    return false;
  }

  async getLessonProgressMap(enrollmentId: string): Promise<Map<string, LearningLessonProgress>> {
    const map = new Map<string, LearningLessonProgress>();
    for (const p of this.db.lessonProgress.values()) {
      if (p.enrollmentId === enrollmentId) {
        map.set(p.lessonId, {
          lessonId: p.lessonId,
          completed: p.completed,
          lastPositionSeconds: p.lastPositionSeconds,
        });
      }
    }
    return map;
  }

  async upsertLessonProgressAndRollup(params: {
    enrollmentId: string;
    courseId: string;
    lessonId: string;
    completed?: boolean;
    lastPositionSeconds?: number;
  }): Promise<{ progress: LearningLessonProgress; enrollment: EnrollmentDTO }> {
    const key = `${params.enrollmentId}:${params.lessonId}`;
    const existing = this.db.lessonProgress.get(key);
    const completed = params.completed ?? existing?.completed ?? false;
    const lastPos = params.lastPositionSeconds ?? existing?.lastPositionSeconds ?? 0;

    const updated = {
      id: existing?.id ?? crypto.randomUUID(),
      enrollmentId: params.enrollmentId,
      lessonId: params.lessonId,
      completed,
      lastPositionSeconds: lastPos,
      completedAt: completed ? existing?.completedAt ?? new Date() : null,
      updatedAt: new Date(),
    };
    this.db.lessonProgress.set(key, updated);

    const topicIds = new Set(
      Array.from(this.db.topics.values())
        .filter((t) => t.courseId === params.courseId)
        .map((t) => t.id),
    );
    const courseLessonIds = Array.from(this.db.lessons.values())
      .filter((l) => topicIds.has(l.topicId))
      .map((l) => l.id);

    const completedCount = courseLessonIds.filter(
      (lid) => this.db.lessonProgress.get(`${params.enrollmentId}:${lid}`)?.completed,
    ).length;

    const progressPercent =
      courseLessonIds.length === 0
        ? 0
        : Math.round((completedCount / courseLessonIds.length) * 100);
    const isComplete = courseLessonIds.length > 0 && completedCount >= courseLessonIds.length;

    const enr = this.db.enrollments.get(params.enrollmentId)!;
    const updatedEnr = {
      ...enr,
      progressPercent,
      status: isComplete ? ('COMPLETED' as const) : ('ACTIVE' as const),
      completedAt: isComplete ? enr.completedAt ?? new Date() : null,
    };
    this.db.enrollments.set(enr.id, updatedEnr);

    return {
      progress: {
        lessonId: updated.lessonId,
        completed: updated.completed,
        lastPositionSeconds: updated.lastPositionSeconds,
      },
      enrollment: this.toDTO(updatedEnr),
    };
  }
}
