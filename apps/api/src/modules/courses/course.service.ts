import crypto from 'node:crypto';
import {
  ApiErrorCode,
  CourseStatus,
  UserRole,
  type CourseDTO,
  type CourseFilterQuery,
  type CreateCourseInput,
  type CreateLessonInput,
  type CreateTopicInput,
  type LessonDTO,
  type TopicDTO,
  type UpdateCourseInput,
  type UpdateLessonInput,
} from '@edusphere/shared';
import { AppError } from '../../lib/errors.js';
import type { CourseStore } from './course.store.js';

const ALLOWED_TRANSITIONS: Record<CourseStatus, readonly CourseStatus[]> = {
  DRAFT: ['REVIEW', 'PUBLISHED', 'ARCHIVED'],
  REVIEW: ['DRAFT', 'PUBLISHED', 'ARCHIVED'],
  PUBLISHED: ['ARCHIVED', 'REVIEW'],
  ARCHIVED: ['DRAFT'],
};

function makeSlug(title: string): string {
  const base = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
  const suffix = crypto.randomBytes(3).toString('hex');
  return `${base || 'course'}-${suffix}`;
}

export class CourseService {
  constructor(private readonly store: CourseStore) {}

  private canViewUnpublished(role?: UserRole): boolean {
    return (
      role === UserRole.ADMIN ||
      role === UserRole.COURSE_AUTHOR ||
      role === UserRole.INSTRUCTOR ||
      role === UserRole.ASSESSOR
    );
  }

  private assertAuthorOrAdmin(authorId: string, actorId: string, actorRole: UserRole): void {
    if (actorRole === UserRole.ADMIN) return;
    if (actorRole === UserRole.COURSE_AUTHOR && authorId === actorId) return;
    throw new AppError(403, ApiErrorCode.FORBIDDEN, 'Only the course author or an admin may edit this course');
  }

  async listCourses(query: CourseFilterQuery, actorRole?: UserRole) {
    const { items, total } = await this.store.listCourses(query, this.canViewUnpublished(actorRole));
    return {
      items,
      meta: {
        page: query.page,
        limit: query.limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / query.limit)),
      },
    };
  }

  async getCourse(id: string, actorRole?: UserRole): Promise<CourseDTO> {
    const course = await this.store.findCourseById(id);
    if (!course) {
      throw new AppError(404, ApiErrorCode.NOT_FOUND, 'Course not found');
    }
    if (course.status !== CourseStatus.PUBLISHED && !this.canViewUnpublished(actorRole)) {
      throw new AppError(404, ApiErrorCode.NOT_FOUND, 'Course not found');
    }
    return course;
  }

  async createCourse(actorId: string, input: CreateCourseInput): Promise<CourseDTO> {
    return this.store.createCourse(actorId, makeSlug(input.title), input);
  }

  async updateCourse(
    courseId: string,
    actorId: string,
    actorRole: UserRole,
    input: UpdateCourseInput,
  ): Promise<CourseDTO> {
    const existing = await this.store.findCourseById(courseId);
    if (!existing) {
      throw new AppError(404, ApiErrorCode.NOT_FOUND, 'Course not found');
    }
    this.assertAuthorOrAdmin(existing.authorId, actorId, actorRole);

    if (input.status && input.status !== existing.status) {
      if (!ALLOWED_TRANSITIONS[existing.status].includes(input.status)) {
        throw new AppError(
          400,
          ApiErrorCode.VALIDATION_ERROR,
          `Cannot transition course from ${existing.status} to ${input.status}`,
        );
      }
      if (input.status === CourseStatus.PUBLISHED && (existing.lessonCount ?? 0) === 0) {
        throw new AppError(
          400,
          ApiErrorCode.VALIDATION_ERROR,
          'Course must have at least one lesson before publishing',
        );
      }
    }

    const updated = await this.store.updateCourse(courseId, input);
    return updated!;
  }

  async addTopic(
    courseId: string,
    actorId: string,
    actorRole: UserRole,
    input: CreateTopicInput,
  ): Promise<TopicDTO> {
    const course = await this.store.findCourseById(courseId);
    if (!course) {
      throw new AppError(404, ApiErrorCode.NOT_FOUND, 'Course not found');
    }
    this.assertAuthorOrAdmin(course.authorId, actorId, actorRole);
    const topic = await this.store.createTopic(courseId, input);
    return topic!;
  }

  async addLesson(
    topicId: string,
    actorId: string,
    actorRole: UserRole,
    input: CreateLessonInput,
  ): Promise<LessonDTO> {
    const topic = await this.store.findTopicById(topicId);
    if (!topic) {
      throw new AppError(404, ApiErrorCode.NOT_FOUND, 'Topic not found');
    }
    this.assertAuthorOrAdmin(topic.authorId, actorId, actorRole);
    const lesson = await this.store.createLesson(topicId, input);
    return lesson!;
  }

  async getLesson(lessonId: string, actorRole?: UserRole): Promise<LessonDTO & { courseId: string }> {
    const lesson = await this.store.findLessonById(lessonId);
    if (!lesson) {
      throw new AppError(404, ApiErrorCode.NOT_FOUND, 'Lesson not found');
    }
    if (lesson.courseStatus !== CourseStatus.PUBLISHED && !this.canViewUnpublished(actorRole)) {
      throw new AppError(404, ApiErrorCode.NOT_FOUND, 'Lesson not found');
    }
    return lesson;
  }

  async updateLesson(
    lessonId: string,
    actorId: string,
    actorRole: UserRole,
    input: UpdateLessonInput,
  ): Promise<LessonDTO> {
    const existing = await this.store.findLessonById(lessonId);
    if (!existing) {
      throw new AppError(404, ApiErrorCode.NOT_FOUND, 'Lesson not found');
    }
    this.assertAuthorOrAdmin(existing.authorId, actorId, actorRole);
    return (await this.store.updateLesson(lessonId, input))!;
  }
}
