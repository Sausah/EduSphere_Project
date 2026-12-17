import crypto from 'node:crypto';
import type { CourseStatus as PrismaCourseStatus, LessonType as PrismaLessonType, PrismaClient } from '@prisma/client';
import type {
  CourseDTO,
  CourseFilterQuery,
  CourseStatus,
  CreateCourseInput,
  CreateLessonInput,
  CreateTopicInput,
  LessonDTO,
  LessonType,
  TopicDTO,
  UpdateCourseInput,
  UpdateLessonInput,
} from '@edusphere/shared';
import type { MemoryDb } from '../../lib/memoryDb.js';

export interface CourseStore {
  listCourses(
    query: CourseFilterQuery,
    includeUnpublished: boolean,
  ): Promise<{ items: CourseDTO[]; total: number }>;
  findCourseById(id: string): Promise<CourseDTO | null>;
  createCourse(authorId: string, slug: string, input: CreateCourseInput): Promise<CourseDTO>;
  updateCourse(id: string, input: UpdateCourseInput): Promise<CourseDTO | null>;
  createTopic(courseId: string, input: CreateTopicInput): Promise<TopicDTO | null>;
  findTopicById(topicId: string): Promise<{ id: string; courseId: string; authorId: string } | null>;
  createLesson(topicId: string, input: CreateLessonInput): Promise<LessonDTO | null>;
  findLessonById(
    lessonId: string,
  ): Promise<(LessonDTO & { courseId: string; authorId: string; courseStatus: CourseStatus }) | null>;
  updateLesson(lessonId: string, input: UpdateLessonInput): Promise<LessonDTO | null>;
}

export class PrismaCourseStore implements CourseStore {
  constructor(private readonly prisma: PrismaClient) {}

  async listCourses(
    query: CourseFilterQuery,
    includeUnpublished: boolean,
  ): Promise<{ items: CourseDTO[]; total: number }> {
    const statusFilter = includeUnpublished
      ? query.status
        ? (query.status as PrismaCourseStatus)
        : undefined
      : ('PUBLISHED' as PrismaCourseStatus);

    const where = {
      ...(statusFilter ? { status: statusFilter } : {}),
      ...(query.category ? { category: query.category } : {}),
      ...(query.level ? { level: query.level } : {}),
      ...(query.search
        ? {
            OR: [
              { title: { contains: query.search, mode: 'insensitive' as const } },
              { description: { contains: query.search, mode: 'insensitive' as const } },
            ],
          }
        : {}),
    };

    const [courses, total] = await this.prisma.$transaction([
      this.prisma.course.findMany({
        where,
        skip: (query.page - 1) * query.limit,
        take: query.limit,
        orderBy: { createdAt: query.sortOrder },
        include: {
          topics: {
            include: { _count: { select: { lessons: true } } },
          },
        },
      }),
      this.prisma.course.count({ where }),
    ]);

    return {
      items: courses.map((c) => ({
        id: c.id,
        slug: c.slug,
        title: c.title,
        description: c.description,
        category: c.category,
        level: c.level,
        status: c.status as CourseStatus,
        authorId: c.authorId,
        instructorId: c.instructorId,
        publishedAt: c.publishedAt ? c.publishedAt.toISOString() : null,
        createdAt: c.createdAt.toISOString(),
        topicCount: c.topics.length,
        lessonCount: c.topics.reduce((acc, t) => acc + t._count.lessons, 0),
      })),
      total,
    };
  }

  async findCourseById(id: string): Promise<CourseDTO | null> {
    const c = await this.prisma.course.findUnique({
      where: { id },
      include: {
        topics: {
          orderBy: { orderIndex: 'asc' },
          include: {
            lessons: { orderBy: { orderIndex: 'asc' } },
          },
        },
      },
    });
    if (!c) return null;
    return {
      id: c.id,
      slug: c.slug,
      title: c.title,
      description: c.description,
      category: c.category,
      level: c.level,
      status: c.status as CourseStatus,
      authorId: c.authorId,
      instructorId: c.instructorId,
      publishedAt: c.publishedAt ? c.publishedAt.toISOString() : null,
      createdAt: c.createdAt.toISOString(),
      topicCount: c.topics.length,
      lessonCount: c.topics.reduce((acc, t) => acc + t.lessons.length, 0),
      topics: c.topics.map((t) => ({
        id: t.id,
        courseId: t.courseId,
        title: t.title,
        description: t.description,
        orderIndex: t.orderIndex,
        lessons: t.lessons.map((l) => ({
          id: l.id,
          topicId: l.topicId,
          title: l.title,
          type: l.type as LessonType,
          contentMarkdown: l.contentMarkdown,
          videoUrl: l.videoUrl,
          durationSeconds: l.durationSeconds,
          orderIndex: l.orderIndex,
          isPublished: l.isPublished,
        })),
      })),
    };
  }

  async createCourse(authorId: string, slug: string, input: CreateCourseInput): Promise<CourseDTO> {
    const c = await this.prisma.course.create({
      data: {
        slug,
        title: input.title,
        description: input.description,
        category: input.category,
        level: input.level,
        authorId,
        instructorId: input.instructorId ?? null,
      },
    });
    return {
      id: c.id,
      slug: c.slug,
      title: c.title,
      description: c.description,
      category: c.category,
      level: c.level,
      status: c.status as CourseStatus,
      authorId: c.authorId,
      instructorId: c.instructorId,
      publishedAt: null,
      createdAt: c.createdAt.toISOString(),
      topicCount: 0,
      lessonCount: 0,
      topics: [],
    };
  }

  async updateCourse(id: string, input: UpdateCourseInput): Promise<CourseDTO | null> {
    const existing = await this.prisma.course.findUnique({ where: { id } });
    if (!existing) return null;
    await this.prisma.course.update({
      where: { id },
      data: {
        ...(input.title !== undefined ? { title: input.title } : {}),
        ...(input.description !== undefined ? { description: input.description } : {}),
        ...(input.category !== undefined ? { category: input.category } : {}),
        ...(input.level !== undefined ? { level: input.level } : {}),
        ...(input.instructorId !== undefined ? { instructorId: input.instructorId } : {}),
        ...(input.status !== undefined
          ? {
              status: input.status as PrismaCourseStatus,
              publishedAt:
                input.status === 'PUBLISHED' && !existing.publishedAt
                  ? new Date()
                  : existing.publishedAt,
            }
          : {}),
      },
    });
    return this.findCourseById(id);
  }

  async createTopic(courseId: string, input: CreateTopicInput): Promise<TopicDTO | null> {
    const course = await this.prisma.course.findUnique({
      where: { id: courseId },
      include: { topics: { select: { orderIndex: true } } },
    });
    if (!course) return null;
    const nextOrder =
      input.orderIndex ??
      course.topics.reduce((max, t) => Math.max(max, t.orderIndex), 0) + 1;

    const topic = await this.prisma.topic.create({
      data: {
        courseId,
        title: input.title,
        description: input.description,
        orderIndex: nextOrder,
      },
    });
    return {
      id: topic.id,
      courseId: topic.courseId,
      title: topic.title,
      description: topic.description,
      orderIndex: topic.orderIndex,
      lessons: [],
    };
  }

  async findTopicById(
    topicId: string,
  ): Promise<{ id: string; courseId: string; authorId: string } | null> {
    const topic = await this.prisma.topic.findUnique({
      where: { id: topicId },
      include: { course: { select: { authorId: true } } },
    });
    if (!topic) return null;
    return { id: topic.id, courseId: topic.courseId, authorId: topic.course.authorId };
  }

  async createLesson(topicId: string, input: CreateLessonInput): Promise<LessonDTO | null> {
    const topic = await this.prisma.topic.findUnique({
      where: { id: topicId },
      include: { lessons: { select: { orderIndex: true } } },
    });
    if (!topic) return null;
    const nextOrder =
      input.orderIndex ??
      topic.lessons.reduce((max, l) => Math.max(max, l.orderIndex), 0) + 1;

    const l = await this.prisma.lesson.create({
      data: {
        topicId,
        title: input.title,
        type: input.type as PrismaLessonType,
        contentMarkdown: input.contentMarkdown,
        videoUrl: input.videoUrl ? input.videoUrl : null,
        durationSeconds: input.durationSeconds,
        orderIndex: nextOrder,
      },
    });
    return {
      id: l.id,
      topicId: l.topicId,
      title: l.title,
      type: l.type as LessonType,
      contentMarkdown: l.contentMarkdown,
      videoUrl: l.videoUrl,
      durationSeconds: l.durationSeconds,
      orderIndex: l.orderIndex,
      isPublished: l.isPublished,
    };
  }

  async findLessonById(lessonId: string) {
    const l = await this.prisma.lesson.findUnique({
      where: { id: lessonId },
      include: { topic: { include: { course: true } } },
    });
    if (!l) return null;
    return {
      id: l.id,
      topicId: l.topicId,
      title: l.title,
      type: l.type as LessonType,
      contentMarkdown: l.contentMarkdown,
      videoUrl: l.videoUrl,
      durationSeconds: l.durationSeconds,
      orderIndex: l.orderIndex,
      isPublished: l.isPublished,
      courseId: l.topic.courseId,
      authorId: l.topic.course.authorId,
      courseStatus: l.topic.course.status as CourseStatus,
    };
  }

  async updateLesson(lessonId: string, input: UpdateLessonInput): Promise<LessonDTO | null> {
    const existing = await this.prisma.lesson.findUnique({ where: { id: lessonId } });
    if (!existing) return null;
    const l = await this.prisma.lesson.update({
      where: { id: lessonId },
      data: {
        ...(input.title !== undefined ? { title: input.title } : {}),
        ...(input.type !== undefined ? { type: input.type as PrismaLessonType } : {}),
        ...(input.contentMarkdown !== undefined ? { contentMarkdown: input.contentMarkdown } : {}),
        ...(input.videoUrl !== undefined ? { videoUrl: input.videoUrl || null } : {}),
        ...(input.durationSeconds !== undefined ? { durationSeconds: input.durationSeconds } : {}),
        ...(input.isPublished !== undefined ? { isPublished: input.isPublished } : {}),
      },
    });
    return {
      id: l.id,
      topicId: l.topicId,
      title: l.title,
      type: l.type as LessonType,
      contentMarkdown: l.contentMarkdown,
      videoUrl: l.videoUrl,
      durationSeconds: l.durationSeconds,
      orderIndex: l.orderIndex,
      isPublished: l.isPublished,
    };
  }
}

export class MemoryCourseStore implements CourseStore {
  constructor(private readonly db: MemoryDb) {}

  async listCourses(
    query: CourseFilterQuery,
    includeUnpublished: boolean,
  ): Promise<{ items: CourseDTO[]; total: number }> {
    let list = Array.from(this.db.courses.values());
    if (!includeUnpublished) {
      list = list.filter((c) => c.status === 'PUBLISHED');
    } else if (query.status) {
      list = list.filter((c) => c.status === query.status);
    }
    if (query.category) {
      list = list.filter((c) => c.category.toLowerCase() === query.category!.toLowerCase());
    }
    if (query.level) {
      list = list.filter((c) => c.level === query.level);
    }
    if (query.search) {
      const q = query.search.toLowerCase();
      list = list.filter(
        (c) => c.title.toLowerCase().includes(q) || c.description.toLowerCase().includes(q),
      );
    }
    list.sort((a, b) =>
      query.sortOrder === 'asc'
        ? a.createdAt.getTime() - b.createdAt.getTime()
        : b.createdAt.getTime() - a.createdAt.getTime(),
    );

    const start = (query.page - 1) * query.limit;
    const paged = list.slice(start, start + query.limit).map((c) => {
      const topics = Array.from(this.db.topics.values()).filter((t) => t.courseId === c.id);
      const lessonCount = Array.from(this.db.lessons.values()).filter((l) =>
        topics.some((t) => t.id === l.topicId),
      ).length;
      return {
        id: c.id,
        slug: c.slug,
        title: c.title,
        description: c.description,
        category: c.category,
        level: c.level,
        status: c.status,
        authorId: c.authorId,
        instructorId: c.instructorId,
        publishedAt: c.publishedAt ? c.publishedAt.toISOString() : null,
        createdAt: c.createdAt.toISOString(),
        topicCount: topics.length,
        lessonCount,
      };
    });

    return { items: paged, total: list.length };
  }

  async findCourseById(id: string): Promise<CourseDTO | null> {
    const c = this.db.courses.get(id);
    if (!c) return null;
    const topics = Array.from(this.db.topics.values())
      .filter((t) => t.courseId === c.id)
      .sort((a, b) => a.orderIndex - b.orderIndex)
      .map((t) => {
        const lessons = Array.from(this.db.lessons.values())
          .filter((l) => l.topicId === t.id)
          .sort((a, b) => a.orderIndex - b.orderIndex)
          .map((l) => ({
            id: l.id,
            topicId: l.topicId,
            title: l.title,
            type: l.type,
            contentMarkdown: l.contentMarkdown,
            videoUrl: l.videoUrl,
            durationSeconds: l.durationSeconds,
            orderIndex: l.orderIndex,
            isPublished: l.isPublished,
          }));
        return {
          id: t.id,
          courseId: t.courseId,
          title: t.title,
          description: t.description,
          orderIndex: t.orderIndex,
          lessons,
        };
      });

    return {
      id: c.id,
      slug: c.slug,
      title: c.title,
      description: c.description,
      category: c.category,
      level: c.level,
      status: c.status,
      authorId: c.authorId,
      instructorId: c.instructorId,
      publishedAt: c.publishedAt ? c.publishedAt.toISOString() : null,
      createdAt: c.createdAt.toISOString(),
      topicCount: topics.length,
      lessonCount: topics.reduce((acc, t) => acc + t.lessons.length, 0),
      topics,
    };
  }

  async createCourse(authorId: string, slug: string, input: CreateCourseInput): Promise<CourseDTO> {
    const now = new Date();
    const course = {
      id: crypto.randomUUID(),
      slug,
      title: input.title,
      description: input.description,
      category: input.category,
      level: input.level,
      status: 'DRAFT' as CourseStatus,
      authorId,
      instructorId: input.instructorId ?? null,
      publishedAt: null,
      createdAt: now,
      updatedAt: now,
    };
    this.db.courses.set(course.id, course);
    return (await this.findCourseById(course.id))!;
  }

  async updateCourse(id: string, input: UpdateCourseInput): Promise<CourseDTO | null> {
    const c = this.db.courses.get(id);
    if (!c) return null;
    const nextStatus = input.status ?? c.status;
    this.db.courses.set(id, {
      ...c,
      title: input.title ?? c.title,
      description: input.description ?? c.description,
      category: input.category ?? c.category,
      level: input.level ?? c.level,
      instructorId: input.instructorId !== undefined ? input.instructorId : c.instructorId,
      status: nextStatus,
      publishedAt: nextStatus === 'PUBLISHED' && !c.publishedAt ? new Date() : c.publishedAt,
      updatedAt: new Date(),
    });
    return this.findCourseById(id);
  }

  async createTopic(courseId: string, input: CreateTopicInput): Promise<TopicDTO | null> {
    if (!this.db.courses.has(courseId)) return null;
    const existing = Array.from(this.db.topics.values()).filter((t) => t.courseId === courseId);
    const nextOrder =
      input.orderIndex ?? existing.reduce((max, t) => Math.max(max, t.orderIndex), 0) + 1;
    const topic = {
      id: crypto.randomUUID(),
      courseId,
      title: input.title,
      description: input.description,
      orderIndex: nextOrder,
      createdAt: new Date(),
    };
    this.db.topics.set(topic.id, topic);
    return { ...topic, lessons: [] };
  }

  async findTopicById(
    topicId: string,
  ): Promise<{ id: string; courseId: string; authorId: string } | null> {
    const t = this.db.topics.get(topicId);
    if (!t) return null;
    const c = this.db.courses.get(t.courseId);
    if (!c) return null;
    return { id: t.id, courseId: t.courseId, authorId: c.authorId };
  }

  async createLesson(topicId: string, input: CreateLessonInput): Promise<LessonDTO | null> {
    if (!this.db.topics.has(topicId)) return null;
    const existing = Array.from(this.db.lessons.values()).filter((l) => l.topicId === topicId);
    const nextOrder =
      input.orderIndex ?? existing.reduce((max, l) => Math.max(max, l.orderIndex), 0) + 1;
    const lesson = {
      id: crypto.randomUUID(),
      topicId,
      title: input.title,
      type: input.type,
      contentMarkdown: input.contentMarkdown,
      videoUrl: input.videoUrl ? input.videoUrl : null,
      durationSeconds: input.durationSeconds,
      orderIndex: nextOrder,
      isPublished: true,
      createdAt: new Date(),
    };
    this.db.lessons.set(lesson.id, lesson);
    return {
      id: lesson.id,
      topicId: lesson.topicId,
      title: lesson.title,
      type: lesson.type,
      contentMarkdown: lesson.contentMarkdown,
      videoUrl: lesson.videoUrl,
      durationSeconds: lesson.durationSeconds,
      orderIndex: lesson.orderIndex,
      isPublished: lesson.isPublished,
    };
  }

  async findLessonById(lessonId: string) {
    const l = this.db.lessons.get(lessonId);
    if (!l) return null;
    const t = this.db.topics.get(l.topicId);
    const c = t ? this.db.courses.get(t.courseId) : undefined;
    if (!t || !c) return null;
    return {
      id: l.id,
      topicId: l.topicId,
      title: l.title,
      type: l.type,
      contentMarkdown: l.contentMarkdown,
      videoUrl: l.videoUrl,
      durationSeconds: l.durationSeconds,
      orderIndex: l.orderIndex,
      isPublished: l.isPublished,
      courseId: c.id,
      authorId: c.authorId,
      courseStatus: c.status,
    };
  }

  async updateLesson(lessonId: string, input: UpdateLessonInput): Promise<LessonDTO | null> {
    const l = this.db.lessons.get(lessonId);
    if (!l) return null;
    const updated = {
      ...l,
      title: input.title ?? l.title,
      type: input.type ?? l.type,
      contentMarkdown: input.contentMarkdown ?? l.contentMarkdown,
      videoUrl: input.videoUrl !== undefined ? input.videoUrl || null : l.videoUrl,
      durationSeconds: input.durationSeconds ?? l.durationSeconds,
      isPublished: input.isPublished ?? l.isPublished,
    };
    this.db.lessons.set(lessonId, updated);
    return {
      id: updated.id,
      topicId: updated.topicId,
      title: updated.title,
      type: updated.type,
      contentMarkdown: updated.contentMarkdown,
      videoUrl: updated.videoUrl,
      durationSeconds: updated.durationSeconds,
      orderIndex: updated.orderIndex,
      isPublished: updated.isPublished,
    };
  }
}
