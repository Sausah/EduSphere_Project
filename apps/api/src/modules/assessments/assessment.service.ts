import {
  ApiErrorCode,
  type CreateAssignmentInput,
  type CreateQuizInput,
  type EvaluateSubmissionInput,
  type SubmitAssignmentInput,
  type SubmitQuizInput,
} from '@edusphere/shared';
import { AppError } from '../../lib/errors.js';
import type { CourseStore } from '../courses/course.store.js';
import type { LearningStore } from '../learning/learning.store.js';
import type { AssessmentStore } from './assessment.store.js';

export class AssessmentService {
  constructor(
    private readonly assessmentStore: AssessmentStore,
    private readonly learningStore: LearningStore,
    private readonly courseStore: CourseStore,
  ) {}

  async listQuizzes(courseId: string) {
    return this.assessmentStore.listQuizzesByCourse(courseId);
  }

  async createQuiz(courseId: string, input: CreateQuizInput) {
    const course = await this.courseStore.findCourseById(courseId);
    if (!course) {
      throw new AppError(404, ApiErrorCode.NOT_FOUND, 'Course not found');
    }
    for (const q of input.questions) {
      if (q.correctIndex >= q.options.length) {
        throw new AppError(
          400,
          ApiErrorCode.VALIDATION_ERROR,
          'correctIndex exceeds available question options',
        );
      }
    }
    return this.assessmentStore.createQuiz(courseId, input);
  }

  async submitQuizAttempt(userId: string, quizId: string, input: SubmitQuizInput) {
    const quiz = await this.assessmentStore.findQuizWithKey(quizId);
    if (!quiz) {
      throw new AppError(404, ApiErrorCode.NOT_FOUND, 'Quiz not found');
    }
    const enrollment = await this.learningStore.getEnrollment(userId, quiz.courseId);
    if (!enrollment) {
      throw new AppError(403, ApiErrorCode.FORBIDDEN, 'Must be enrolled in course to take quiz');
    }

    const priorAttempts = await this.assessmentStore.listQuizAttempts(quizId, userId);
    if (priorAttempts.length >= quiz.maxAttempts) {
      throw new AppError(
        403,
        ApiErrorCode.ATTEMPT_LIMIT_REACHED,
        `Maximum attempts (${quiz.maxAttempts}) reached for this quiz`,
      );
    }

    if (quiz.cooldownMinutes > 0 && priorAttempts.length > 0) {
      const lastAttemptAt = new Date(priorAttempts[0].submittedAt).getTime();
      const cooldownMs = quiz.cooldownMinutes * 60 * 1000;
      if (Date.now() - lastAttemptAt < cooldownMs) {
        throw new AppError(
          429,
          ApiErrorCode.COOLDOWN_ACTIVE,
          `Please wait ${quiz.cooldownMinutes} minute(s) before retrying`,
        );
      }
    }

    if (input.answers.length !== quiz.answerKey.length) {
      throw new AppError(
        400,
        ApiErrorCode.VALIDATION_ERROR,
        `Expected ${quiz.answerKey.length} answers`,
      );
    }

    let correctCount = 0;
    quiz.answerKey.forEach((key, idx) => {
      if (input.answers[idx] === key.correctIndex) {
        correctCount += 1;
      }
    });

    const scorePercent = Math.round((correctCount / quiz.answerKey.length) * 100);
    const passed = scorePercent >= quiz.passingScore;
    const attempt = await this.assessmentStore.createQuizAttempt({
      quizId,
      userId,
      attemptNumber: priorAttempts.length + 1,
      scorePercent,
      passed,
      answers: input.answers,
    });

    return {
      ...attempt,
      explanations: quiz.answerKey,
    };
  }

  async listMyAttempts(userId: string, quizId: string) {
    return this.assessmentStore.listQuizAttempts(quizId, userId);
  }

  async listAssignments(courseId: string) {
    return this.assessmentStore.listAssignmentsByCourse(courseId);
  }

  async createAssignment(courseId: string, input: CreateAssignmentInput) {
    const course = await this.courseStore.findCourseById(courseId);
    if (!course) {
      throw new AppError(404, ApiErrorCode.NOT_FOUND, 'Course not found');
    }
    return this.assessmentStore.createAssignment(courseId, input);
  }

  async submitAssignment(userId: string, assignmentId: string, input: SubmitAssignmentInput) {
    const assignment = await this.assessmentStore.findAssignmentById(assignmentId);
    if (!assignment) {
      throw new AppError(404, ApiErrorCode.NOT_FOUND, 'Assignment not found');
    }
    const enrollment = await this.learningStore.getEnrollment(userId, assignment.courseId);
    if (!enrollment) {
      throw new AppError(403, ApiErrorCode.FORBIDDEN, 'Must be enrolled in course to submit');
    }
    if (assignment.dueAt && new Date(assignment.dueAt).getTime() < Date.now()) {
      throw new AppError(400, ApiErrorCode.VALIDATION_ERROR, 'Assignment submission deadline passed');
    }

    const existing = await this.assessmentStore.listSubmissionsByUser(assignmentId, userId);
    const nextVersion = existing.reduce((max, s) => Math.max(max, s.version), 0) + 1;

    return this.assessmentStore.createSubmission({
      assignmentId,
      userId,
      version: nextVersion,
      contentText: input.contentText,
      attachmentUrl: input.attachmentUrl || null,
      status: input.isDraft ? 'DRAFT' : 'SUBMITTED',
    });
  }

  async listMySubmissions(userId: string, assignmentId: string) {
    const list = await this.assessmentStore.listSubmissionsByUser(assignmentId, userId);
    return list.map((s) => ({
      ...s,
      // Hide draft grading evaluations from learners until released
      evaluation: s.evaluation && !s.evaluation.isDraft ? s.evaluation : null,
    }));
  }

  async listGradingQueue(page: number, limit: number) {
    const { items, total } = await this.assessmentStore.listGradingQueue(page, limit);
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

  async evaluateSubmission(
    graderId: string,
    submissionId: string,
    input: EvaluateSubmissionInput,
  ) {
    const submission = await this.assessmentStore.findSubmissionById(submissionId);
    if (!submission) {
      throw new AppError(404, ApiErrorCode.NOT_FOUND, 'Submission not found');
    }
    const assignment = await this.assessmentStore.findAssignmentById(submission.assignmentId);
    if (!assignment || !assignment.rubric) {
      throw new AppError(400, ApiErrorCode.VALIDATION_ERROR, 'Assignment rubric not found');
    }

    const criteriaMap = new Map(assignment.rubric.criteria.map((c) => [c.id, c]));
    let totalScore = 0;
    for (const cs of input.criterionScores) {
      const criterion = criteriaMap.get(cs.criterionId);
      if (!criterion) {
        throw new AppError(
          400,
          ApiErrorCode.VALIDATION_ERROR,
          `Unknown rubric criterion ${cs.criterionId}`,
        );
      }
      if (cs.score > criterion.maxPoints) {
        throw new AppError(
          400,
          ApiErrorCode.VALIDATION_ERROR,
          `Score ${cs.score} exceeds maxPoints (${criterion.maxPoints}) for "${criterion.title}"`,
        );
      }
      totalScore += cs.score;
    }

    const maxScore = assignment.rubric.criteria.reduce((sum, c) => sum + c.maxPoints, 0);
    return this.assessmentStore.upsertEvaluation({
      submissionId,
      graderId,
      totalScore,
      maxScore,
      feedback: input.feedback,
      criterionScores: input.criterionScores,
      isDraft: !input.release,
      releasedAt: input.release ? new Date() : null,
    });
  }
}
