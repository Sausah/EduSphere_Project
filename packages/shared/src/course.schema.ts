import { z } from 'zod';
import { CourseStatus, LessonType } from './roles.js';
import { paginationSchema } from './pagination.schema.js';

export const createCourseSchema = z.object({
  title: z.string().trim().min(3, 'Title must be at least 3 characters').max(160),
  description: z.string().trim().min(10, 'Description must be at least 10 characters').max(4000),
  category: z.string().trim().min(2).max(80).default('Engineering'),
  level: z.enum(['Beginner', 'Intermediate', 'Advanced']).default('Beginner'),
  instructorId: z.string().uuid().optional().nullable(),
});

export const updateCourseSchema = createCourseSchema.partial().extend({
  status: z.nativeEnum(CourseStatus).optional(),
});

export const courseFilterSchema = paginationSchema.extend({
  category: z.string().trim().max(80).optional(),
  level: z.enum(['Beginner', 'Intermediate', 'Advanced']).optional(),
  status: z.nativeEnum(CourseStatus).optional(),
});

export const createTopicSchema = z.object({
  title: z.string().trim().min(2, 'Topic title is required').max(160),
  description: z.string().trim().max(1000).default(''),
  orderIndex: z.coerce.number().int().min(1).optional(),
});

export const createLessonSchema = z.object({
  title: z.string().trim().min(2, 'Lesson title is required').max(160),
  type: z.nativeEnum(LessonType).default(LessonType.DOCUMENT),
  contentMarkdown: z.string().max(50000).default(''),
  videoUrl: z.string().url('Video URL must be a valid URL').optional().nullable().or(z.literal('')),
  durationSeconds: z.coerce.number().int().min(0).default(300),
  orderIndex: z.coerce.number().int().min(1).optional(),
});

export const updateLessonSchema = createLessonSchema.partial().extend({
  isPublished: z.boolean().optional(),
});

export type CreateCourseInput = z.infer<typeof createCourseSchema>;
export type UpdateCourseInput = z.infer<typeof updateCourseSchema>;
export type CourseFilterQuery = z.infer<typeof courseFilterSchema>;
export type CreateTopicInput = z.infer<typeof createTopicSchema>;
export type CreateLessonInput = z.infer<typeof createLessonSchema>;
export type UpdateLessonInput = z.infer<typeof updateLessonSchema>;

export interface LessonDTO {
  id: string;
  topicId: string;
  title: string;
  type: LessonType;
  contentMarkdown: string;
  videoUrl: string | null;
  durationSeconds: number;
  orderIndex: number;
  isPublished: boolean;
}

export interface TopicDTO {
  id: string;
  courseId: string;
  title: string;
  description: string;
  orderIndex: number;
  lessons: LessonDTO[];
}

export interface CourseDTO {
  id: string;
  slug: string;
  title: string;
  description: string;
  category: string;
  level: string;
  status: CourseStatus;
  authorId: string;
  instructorId: string | null;
  publishedAt: string | null;
  createdAt: string;
  topicCount?: number;
  lessonCount?: number;
  topics?: TopicDTO[];
}
