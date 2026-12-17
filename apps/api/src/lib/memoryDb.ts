import type {
  ApprovalStatus,
  CourseStatus,
  LessonType,
  UserRole,
} from '@edusphere/shared';
import {
  SEED_ASSIGNMENT,
  SEED_COURSES,
  SEED_LESSONS,
  SEED_QUIZ,
  SEED_TOPICS,
} from './seedData.js';

export interface MemCourse {
  id: string;
  slug: string;
  title: string;
  description: string;
  category: string;
  level: string;
  status: CourseStatus;
  authorId: string;
  instructorId: string | null;
  publishedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface MemTopic {
  id: string;
  courseId: string;
  title: string;
  description: string;
  orderIndex: number;
  createdAt: Date;
}

export interface MemLesson {
  id: string;
  topicId: string;
  title: string;
  type: LessonType;
  contentMarkdown: string;
  videoUrl: string | null;
  durationSeconds: number;
  orderIndex: number;
  isPublished: boolean;
  createdAt: Date;
}

export interface MemPrerequisiteEdge {
  id: string;
  targetId: string;
  requiredId: string;
}

export interface MemEnrollment {
  id: string;
  userId: string;
  courseId: string;
  status: 'ACTIVE' | 'COMPLETED' | 'DROPPED';
  progressPercent: number;
  enrolledAt: Date;
  completedAt: Date | null;
}

export interface MemLessonProgress {
  id: string;
  enrollmentId: string;
  lessonId: string;
  completed: boolean;
  lastPositionSeconds: number;
  completedAt: Date | null;
  updatedAt: Date;
}

export interface MemQuiz {
  id: string;
  courseId: string;
  title: string;
  description: string;
  passingScore: number;
  maxAttempts: number;
  cooldownMinutes: number;
  timeLimitMinutes: number | null;
  isPublished: boolean;
  createdAt: Date;
}

export interface MemQuizQuestion {
  id: string;
  quizId: string;
  prompt: string;
  options: string[];
  correctIndex: number;
  explanation: string;
  orderIndex: number;
}

export interface MemQuizAttempt {
  id: string;
  quizId: string;
  userId: string;
  attemptNumber: number;
  scorePercent: number;
  passed: boolean;
  answers: number[];
  startedAt: Date;
  submittedAt: Date;
}

export interface MemAssignment {
  id: string;
  courseId: string;
  title: string;
  instructions: string;
  maxScore: number;
  dueAt: Date | null;
  createdAt: Date;
}

export interface MemRubric {
  id: string;
  assignmentId: string;
  title: string;
}

export interface MemRubricCriterion {
  id: string;
  rubricId: string;
  title: string;
  description: string;
  maxPoints: number;
  orderIndex: number;
}

export interface MemSubmission {
  id: string;
  assignmentId: string;
  userId: string;
  version: number;
  contentText: string;
  attachmentUrl: string | null;
  status: 'DRAFT' | 'SUBMITTED' | 'GRADED' | 'RETURNED';
  submittedAt: Date;
  updatedAt: Date;
}

export interface MemRubricEvaluation {
  id: string;
  submissionId: string;
  graderId: string;
  totalScore: number;
  maxScore: number;
  feedback: string;
  criterionScores: Array<{ criterionId: string; score: number; comment?: string }>;
  isDraft: boolean;
  releasedAt: Date | null;
  createdAt: Date;
}

export interface MemCertificate {
  id: string;
  enrollmentId: string;
  userId: string;
  courseId: string;
  verificationCode: string;
  issuedAt: Date;
  revokedAt: Date | null;
  revokeReason: string | null;
}

export interface MemNotification {
  id: string;
  userId: string;
  type: string;
  title: string;
  body: string;
  metadata?: Record<string, unknown>;
  readAt: Date | null;
  createdAt: Date;
}

export interface MemApprovalRequest {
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
}

export interface MemIdempotencyRecord {
  key: string;
  userId: string;
  method: string;
  path: string;
  responseStatus: number;
  responseBody: unknown;
  createdAt: Date;
}

export class MemoryDb {
  public courses = new Map<string, MemCourse>();
  public topics = new Map<string, MemTopic>();
  public lessons = new Map<string, MemLesson>();
  public coursePrerequisites: MemPrerequisiteEdge[] = [];
  public topicPrerequisites: MemPrerequisiteEdge[] = [];
  public lessonPrerequisites: MemPrerequisiteEdge[] = [];
  public enrollments = new Map<string, MemEnrollment>();
  public lessonProgress = new Map<string, MemLessonProgress>();
  public quizzes = new Map<string, MemQuiz>();
  public quizQuestions = new Map<string, MemQuizQuestion>();
  public quizAttempts = new Map<string, MemQuizAttempt>();
  public assignments = new Map<string, MemAssignment>();
  public rubrics = new Map<string, MemRubric>();
  public rubricCriteria = new Map<string, MemRubricCriterion>();
  public submissions = new Map<string, MemSubmission>();
  public evaluations = new Map<string, MemRubricEvaluation>();
  public certificates = new Map<string, MemCertificate>();
  public notifications = new Map<string, MemNotification>();
  public approvals = new Map<string, MemApprovalRequest>();
  public idempotency = new Map<string, MemIdempotencyRecord>();

  constructor(seed = true) {
    if (seed) {
      this.seedAll();
    }
  }

  private seedAll(): void {
    const now = new Date('2026-11-01T10:00:00Z');
    for (const c of SEED_COURSES) {
      this.courses.set(c.id, { ...c, createdAt: now, updatedAt: now });
    }
    for (const t of SEED_TOPICS) {
      this.topics.set(t.id, { ...t, createdAt: now });
    }
    for (const l of SEED_LESSONS) {
      this.lessons.set(l.id, { ...l, createdAt: now });
    }
    // Sequential prerequisite: Topic 2 of Course 1 requires Topic 1 of Course 1
    this.topicPrerequisites.push({
      id: 'tp-seed-1',
      targetId: SEED_TOPICS[1].id,
      requiredId: SEED_TOPICS[0].id,
    });
    // Course 2 requires Course 1
    this.coursePrerequisites.push({
      id: 'cp-seed-1',
      targetId: SEED_COURSES[1].id,
      requiredId: SEED_COURSES[0].id,
    });

    this.quizzes.set(SEED_QUIZ.id, {
      id: SEED_QUIZ.id,
      courseId: SEED_QUIZ.courseId,
      title: SEED_QUIZ.title,
      description: SEED_QUIZ.description,
      passingScore: SEED_QUIZ.passingScore,
      maxAttempts: SEED_QUIZ.maxAttempts,
      cooldownMinutes: SEED_QUIZ.cooldownMinutes,
      timeLimitMinutes: SEED_QUIZ.timeLimitMinutes,
      isPublished: SEED_QUIZ.isPublished,
      createdAt: now,
    });
    for (const q of SEED_QUIZ.questions) {
      this.quizQuestions.set(q.id, {
        id: q.id,
        quizId: SEED_QUIZ.id,
        prompt: q.prompt,
        options: [...q.options],
        correctIndex: q.correctIndex,
        explanation: q.explanation,
        orderIndex: q.orderIndex,
      });
    }

    this.assignments.set(SEED_ASSIGNMENT.id, {
      id: SEED_ASSIGNMENT.id,
      courseId: SEED_ASSIGNMENT.courseId,
      title: SEED_ASSIGNMENT.title,
      instructions: SEED_ASSIGNMENT.instructions,
      maxScore: SEED_ASSIGNMENT.maxScore,
      dueAt: SEED_ASSIGNMENT.dueAt,
      createdAt: now,
    });
    this.rubrics.set(SEED_ASSIGNMENT.rubric.id, {
      id: SEED_ASSIGNMENT.rubric.id,
      assignmentId: SEED_ASSIGNMENT.id,
      title: SEED_ASSIGNMENT.rubric.title,
    });
    for (const c of SEED_ASSIGNMENT.rubric.criteria) {
      this.rubricCriteria.set(c.id, {
        id: c.id,
        rubricId: SEED_ASSIGNMENT.rubric.id,
        title: c.title,
        description: c.description,
        maxPoints: c.maxPoints,
        orderIndex: c.orderIndex,
      });
    }
  }
}
