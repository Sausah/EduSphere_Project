import { z } from 'zod';
import type { CourseDTO, LessonDTO, TopicDTO } from './course.schema.js';

export const updateLessonProgressSchema = z.object({
  completed: z.boolean().optional(),
  lastPositionSeconds: z.coerce.number().int().min(0).optional(),
});

export const addPrerequisiteSchema = z.object({
  targetType: z.enum(['COURSE', 'TOPIC', 'LESSON']),
  targetId: z.string().uuid(),
  requiredId: z.string().uuid(),
});

export type UpdateLessonProgressInput = z.infer<typeof updateLessonProgressSchema>;
export type AddPrerequisiteInput = z.infer<typeof addPrerequisiteSchema>;

export interface EnrollmentDTO {
  id: string;
  userId: string;
  courseId: string;
  status: 'ACTIVE' | 'COMPLETED' | 'DROPPED';
  progressPercent: number;
  enrolledAt: string;
  completedAt: string | null;
  courseTitle?: string;
}

export interface LessonLearningNode extends LessonDTO {
  unlocked: boolean;
  completed: boolean;
  lastPositionSeconds: number;
  blockedBy: string[];
}

export interface TopicLearningNode extends Omit<TopicDTO, 'lessons'> {
  unlocked: boolean;
  blockedBy: string[];
  lessons: LessonLearningNode[];
}

export interface CourseLearningStateDTO {
  course: CourseDTO;
  enrollment: EnrollmentDTO;
  topics: TopicLearningNode[];
}
