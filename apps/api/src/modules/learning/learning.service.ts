import {
  ApiErrorCode,
  CourseStatus,
  type AddPrerequisiteInput,
  type CourseLearningStateDTO,
  type EnrollmentDTO,
  type TopicLearningNode,
  type UpdateLessonProgressInput,
} from '@edusphere/shared';
import { AppError } from '../../lib/errors.js';
import type { CourseStore } from '../courses/course.store.js';
import type { LearningStore } from './learning.store.js';

export class LearningService {
  constructor(
    private readonly learningStore: LearningStore,
    private readonly courseStore: CourseStore,
  ) {}

  async enroll(userId: string, courseId: string): Promise<EnrollmentDTO> {
    const course = await this.courseStore.findCourseById(courseId);
    if (!course || course.status !== CourseStatus.PUBLISHED) {
      throw new AppError(404, ApiErrorCode.NOT_FOUND, 'Published course not found');
    }

    const existing = await this.learningStore.getEnrollment(userId, courseId);
    if (existing) {
      return existing;
    }

    const coursePrereqs = await this.learningStore.getCoursePrerequisites(courseId);
    const unmet: string[] = [];
    for (const reqCourse of coursePrereqs) {
      const done = await this.learningStore.hasCompletedCourse(userId, reqCourse.id);
      if (!done) {
        unmet.push(reqCourse.title);
      }
    }
    if (unmet.length > 0) {
      throw new AppError(
        403,
        ApiErrorCode.PREREQUISITE_NOT_MET,
        `Complete prerequisite course(s) first: ${unmet.join(', ')}`,
        { unmetPrerequisites: unmet },
      );
    }

    return this.learningStore.createEnrollment(userId, courseId);
  }

  async listMyEnrollments(userId: string) {
    return this.learningStore.listEnrollmentsByUser(userId);
  }

  async getCourseLearningState(userId: string, courseId: string): Promise<CourseLearningStateDTO> {
    const course = await this.courseStore.findCourseById(courseId);
    if (!course) {
      throw new AppError(404, ApiErrorCode.NOT_FOUND, 'Course not found');
    }

    const enrollment = await this.learningStore.getEnrollment(userId, courseId);
    if (!enrollment) {
      throw new AppError(403, ApiErrorCode.FORBIDDEN, 'You must enroll in this course first');
    }

    const [progressMap, topicPrereqs, lessonPrereqs] = await Promise.all([
      this.learningStore.getLessonProgressMap(enrollment.id),
      this.learningStore.getTopicPrerequisites(courseId),
      this.learningStore.getLessonPrerequisites(courseId),
    ]);

    const rawTopics = course.topics ?? [];
    const topicCompletedMap = new Map<string, boolean>();
    for (const topic of rawTopics) {
      const allLessonsDone =
        topic.lessons.length > 0 &&
        topic.lessons.every((l) => progressMap.get(l.id)?.completed === true);
      topicCompletedMap.set(topic.id, allLessonsDone);
    }

    const topics: TopicLearningNode[] = rawTopics.map((topic) => {
      const reqTopics = topicPrereqs.get(topic.id) ?? [];
      const topicBlockedBy = reqTopics
        .filter((req) => !topicCompletedMap.get(req.id))
        .map((req) => req.title);
      const topicUnlocked = topicBlockedBy.length === 0;

      const lessons = topic.lessons.map((lesson) => {
        const reqLessons = lessonPrereqs.get(lesson.id) ?? [];
        const lessonBlockedBy = reqLessons
          .filter((req) => progressMap.get(req.id)?.completed !== true)
          .map((req) => req.title);

        const combinedBlockers = [...topicBlockedBy, ...lessonBlockedBy];
        const state = progressMap.get(lesson.id);

        return {
          ...lesson,
          unlocked: topicUnlocked && lessonBlockedBy.length === 0,
          completed: state?.completed ?? false,
          lastPositionSeconds: state?.lastPositionSeconds ?? 0,
          blockedBy: combinedBlockers,
        };
      });

      return {
        id: topic.id,
        courseId: topic.courseId,
        title: topic.title,
        description: topic.description,
        orderIndex: topic.orderIndex,
        unlocked: topicUnlocked,
        blockedBy: topicBlockedBy,
        lessons,
      };
    });

    return {
      course,
      enrollment,
      topics,
    };
  }

  async updateLessonProgress(
    userId: string,
    courseId: string,
    lessonId: string,
    input: UpdateLessonProgressInput,
  ) {
    const state = await this.getCourseLearningState(userId, courseId);
    const targetLesson = state.topics.flatMap((t) => t.lessons).find((l) => l.id === lessonId);
    if (!targetLesson) {
      throw new AppError(404, ApiErrorCode.NOT_FOUND, 'Lesson not found in this course');
    }
    if (!targetLesson.unlocked) {
      throw new AppError(
        403,
        ApiErrorCode.PREREQUISITE_NOT_MET,
        `Lesson is locked. Complete prerequisites first: ${targetLesson.blockedBy.join(', ')}`,
        { blockedBy: targetLesson.blockedBy },
      );
    }

    return this.learningStore.upsertLessonProgressAndRollup({
      enrollmentId: state.enrollment.id,
      courseId,
      lessonId,
      completed: input.completed,
      lastPositionSeconds: input.lastPositionSeconds,
    });
  }

  async addPrerequisite(input: AddPrerequisiteInput): Promise<void> {
    if (input.targetId === input.requiredId) {
      throw new AppError(
        400,
        ApiErrorCode.VALIDATION_ERROR,
        'An item cannot depend on itself as a prerequisite',
      );
    }
    await this.learningStore.addPrerequisite(input.targetType, input.targetId, input.requiredId);
  }

  async getCoursePrerequisites(courseId: string) {
    return this.learningStore.getCoursePrerequisites(courseId);
  }
}
