import crypto from 'node:crypto';
import type { PrismaClient } from '@prisma/client';
import type {
  AssignmentDTO,
  AssignmentSubmissionDTO,
  CreateAssignmentInput,
  CreateQuizInput,
  QuizAttemptDTO,
  QuizDTO,
  RubricEvaluationDTO,
} from '@edusphere/shared';
import type { MemoryDb } from '../../lib/memoryDb.js';
import type { AuthStore } from '../auth/auth.store.js';

export interface QuizWithKey extends QuizDTO {
  answerKey: Array<{ questionId: string; correctIndex: number; explanation: string }>;
}

export interface AssessmentStore {
  listQuizzesByCourse(courseId: string): Promise<QuizDTO[]>;
  findQuizWithKey(quizId: string): Promise<QuizWithKey | null>;
  createQuiz(courseId: string, input: CreateQuizInput): Promise<QuizDTO>;
  listQuizAttempts(quizId: string, userId: string): Promise<QuizAttemptDTO[]>;
  createQuizAttempt(input: {
    quizId: string;
    userId: string;
    attemptNumber: number;
    scorePercent: number;
    passed: boolean;
    answers: number[];
  }): Promise<QuizAttemptDTO>;
  hasPassedCourseQuizzes(userId: string, courseId: string): Promise<boolean>;

  listAssignmentsByCourse(courseId: string): Promise<AssignmentDTO[]>;
  findAssignmentById(assignmentId: string): Promise<AssignmentDTO | null>;
  createAssignment(courseId: string, input: CreateAssignmentInput): Promise<AssignmentDTO>;
  listSubmissionsByUser(assignmentId: string, userId: string): Promise<AssignmentSubmissionDTO[]>;
  findSubmissionById(submissionId: string): Promise<AssignmentSubmissionDTO | null>;
  createSubmission(input: {
    assignmentId: string;
    userId: string;
    version: number;
    contentText: string;
    attachmentUrl: string | null;
    status: 'DRAFT' | 'SUBMITTED';
  }): Promise<AssignmentSubmissionDTO>;
  listGradingQueue(page: number, limit: number): Promise<{
    items: AssignmentSubmissionDTO[];
    total: number;
  }>;
  upsertEvaluation(input: {
    submissionId: string;
    graderId: string;
    totalScore: number;
    maxScore: number;
    feedback: string;
    criterionScores: Array<{ criterionId: string; score: number; comment?: string }>;
    isDraft: boolean;
    releasedAt: Date | null;
  }): Promise<RubricEvaluationDTO>;
}

export class PrismaAssessmentStore implements AssessmentStore {
  constructor(private readonly prisma: PrismaClient) {}

  async listQuizzesByCourse(courseId: string): Promise<QuizDTO[]> {
    const quizzes = await this.prisma.quiz.findMany({
      where: { courseId, isPublished: true },
      include: { questions: { orderBy: { orderIndex: 'asc' } } },
    });
    return quizzes.map((q) => ({
      id: q.id,
      courseId: q.courseId,
      title: q.title,
      description: q.description,
      passingScore: q.passingScore,
      maxAttempts: q.maxAttempts,
      cooldownMinutes: q.cooldownMinutes,
      timeLimitMinutes: q.timeLimitMinutes,
      questions: q.questions.map((qq) => ({
        id: qq.id,
        prompt: qq.prompt,
        options: qq.optionsJson as string[],
        orderIndex: qq.orderIndex,
      })),
    }));
  }

  async findQuizWithKey(quizId: string): Promise<QuizWithKey | null> {
    const q = await this.prisma.quiz.findUnique({
      where: { id: quizId },
      include: { questions: { orderBy: { orderIndex: 'asc' } } },
    });
    if (!q) return null;
    return {
      id: q.id,
      courseId: q.courseId,
      title: q.title,
      description: q.description,
      passingScore: q.passingScore,
      maxAttempts: q.maxAttempts,
      cooldownMinutes: q.cooldownMinutes,
      timeLimitMinutes: q.timeLimitMinutes,
      questions: q.questions.map((qq) => ({
        id: qq.id,
        prompt: qq.prompt,
        options: qq.optionsJson as string[],
        orderIndex: qq.orderIndex,
      })),
      answerKey: q.questions.map((qq) => ({
        questionId: qq.id,
        correctIndex: qq.correctIndex,
        explanation: qq.explanation,
      })),
    };
  }

  async createQuiz(courseId: string, input: CreateQuizInput): Promise<QuizDTO> {
    const q = await this.prisma.quiz.create({
      data: {
        courseId,
        title: input.title,
        description: input.description,
        passingScore: input.passingScore,
        maxAttempts: input.maxAttempts,
        cooldownMinutes: input.cooldownMinutes,
        timeLimitMinutes: input.timeLimitMinutes ?? null,
        questions: {
          create: input.questions.map((qq, idx) => ({
            prompt: qq.prompt,
            optionsJson: qq.options,
            correctIndex: qq.correctIndex,
            explanation: qq.explanation,
            orderIndex: idx + 1,
          })),
        },
      },
      include: { questions: { orderBy: { orderIndex: 'asc' } } },
    });
    return {
      id: q.id,
      courseId: q.courseId,
      title: q.title,
      description: q.description,
      passingScore: q.passingScore,
      maxAttempts: q.maxAttempts,
      cooldownMinutes: q.cooldownMinutes,
      timeLimitMinutes: q.timeLimitMinutes,
      questions: q.questions.map((qq) => ({
        id: qq.id,
        prompt: qq.prompt,
        options: qq.optionsJson as string[],
        orderIndex: qq.orderIndex,
      })),
    };
  }

  async listQuizAttempts(quizId: string, userId: string): Promise<QuizAttemptDTO[]> {
    const rows = await this.prisma.quizAttempt.findMany({
      where: { quizId, userId },
      orderBy: { attemptNumber: 'desc' },
    });
    return rows.map((r) => ({
      id: r.id,
      quizId: r.quizId,
      userId: r.userId,
      attemptNumber: r.attemptNumber,
      scorePercent: r.scorePercent,
      passed: r.passed,
      submittedAt: r.submittedAt.toISOString(),
    }));
  }

  async createQuizAttempt(input: {
    quizId: string;
    userId: string;
    attemptNumber: number;
    scorePercent: number;
    passed: boolean;
    answers: number[];
  }): Promise<QuizAttemptDTO> {
    const a = await this.prisma.quizAttempt.create({
      data: {
        quizId: input.quizId,
        userId: input.userId,
        attemptNumber: input.attemptNumber,
        scorePercent: input.scorePercent,
        passed: input.passed,
        answersJson: input.answers,
      },
    });
    return {
      id: a.id,
      quizId: a.quizId,
      userId: a.userId,
      attemptNumber: a.attemptNumber,
      scorePercent: a.scorePercent,
      passed: a.passed,
      submittedAt: a.submittedAt.toISOString(),
    };
  }

  async hasPassedCourseQuizzes(userId: string, courseId: string): Promise<boolean> {
    const quizzes = await this.prisma.quiz.findMany({
      where: { courseId, isPublished: true },
      select: { id: true },
    });
    if (quizzes.length === 0) return true;
    for (const q of quizzes) {
      const passed = await this.prisma.quizAttempt.findFirst({
        where: { quizId: q.id, userId, passed: true },
      });
      if (!passed) return false;
    }
    return true;
  }

  async listAssignmentsByCourse(courseId: string): Promise<AssignmentDTO[]> {
    const rows = await this.prisma.assignment.findMany({
      where: { courseId },
      include: {
        rubric: { include: { criteria: { orderBy: { orderIndex: 'asc' } } } },
      },
      orderBy: { createdAt: 'asc' },
    });
    return rows.map((a) => ({
      id: a.id,
      courseId: a.courseId,
      title: a.title,
      instructions: a.instructions,
      maxScore: a.maxScore,
      dueAt: a.dueAt ? a.dueAt.toISOString() : null,
      rubric: a.rubric
        ? {
            id: a.rubric.id,
            title: a.rubric.title,
            criteria: a.rubric.criteria,
          }
        : null,
    }));
  }

  async findAssignmentById(assignmentId: string): Promise<AssignmentDTO | null> {
    const a = await this.prisma.assignment.findUnique({
      where: { id: assignmentId },
      include: {
        rubric: { include: { criteria: { orderBy: { orderIndex: 'asc' } } } },
      },
    });
    if (!a) return null;
    return {
      id: a.id,
      courseId: a.courseId,
      title: a.title,
      instructions: a.instructions,
      maxScore: a.maxScore,
      dueAt: a.dueAt ? a.dueAt.toISOString() : null,
      rubric: a.rubric
        ? {
            id: a.rubric.id,
            title: a.rubric.title,
            criteria: a.rubric.criteria,
          }
        : null,
    };
  }

  async createAssignment(courseId: string, input: CreateAssignmentInput): Promise<AssignmentDTO> {
    const a = await this.prisma.assignment.create({
      data: {
        courseId,
        title: input.title,
        instructions: input.instructions,
        maxScore: input.maxScore,
        dueAt: input.dueAt ? new Date(input.dueAt) : null,
        rubric: {
          create: {
            title: input.rubricTitle,
            criteria: {
              create: input.criteria.map((c, idx) => ({
                title: c.title,
                description: c.description,
                maxPoints: c.maxPoints,
                orderIndex: idx + 1,
              })),
            },
          },
        },
      },
      include: {
        rubric: { include: { criteria: { orderBy: { orderIndex: 'asc' } } } },
      },
    });
    return {
      id: a.id,
      courseId: a.courseId,
      title: a.title,
      instructions: a.instructions,
      maxScore: a.maxScore,
      dueAt: a.dueAt ? a.dueAt.toISOString() : null,
      rubric: a.rubric
        ? {
            id: a.rubric.id,
            title: a.rubric.title,
            criteria: a.rubric.criteria,
          }
        : null,
    };
  }

  private mapSubmission(s: {
    id: string;
    assignmentId: string;
    userId: string;
    version: number;
    contentText: string;
    attachmentUrl: string | null;
    status: string;
    submittedAt: Date;
    assignment?: { title: string };
    user?: { fullName: string };
    evaluation?: {
      id: string;
      submissionId: string;
      graderId: string;
      totalScore: number;
      maxScore: number;
      feedback: string;
      criterionScoresJson: unknown;
      isDraft: boolean;
      releasedAt: Date | null;
    } | null;
  }): AssignmentSubmissionDTO {
    return {
      id: s.id,
      assignmentId: s.assignmentId,
      assignmentTitle: s.assignment?.title,
      userId: s.userId,
      learnerName: s.user?.fullName,
      version: s.version,
      contentText: s.contentText,
      attachmentUrl: s.attachmentUrl,
      status: s.status as AssignmentSubmissionDTO['status'],
      submittedAt: s.submittedAt.toISOString(),
      evaluation: s.evaluation
        ? {
            id: s.evaluation.id,
            submissionId: s.evaluation.submissionId,
            graderId: s.evaluation.graderId,
            totalScore: s.evaluation.totalScore,
            maxScore: s.evaluation.maxScore,
            feedback: s.evaluation.feedback,
            criterionScores: s.evaluation.criterionScoresJson as Array<{
              criterionId: string;
              score: number;
              comment?: string;
            }>,
            isDraft: s.evaluation.isDraft,
            releasedAt: s.evaluation.releasedAt ? s.evaluation.releasedAt.toISOString() : null,
          }
        : null,
    };
  }

  async listSubmissionsByUser(
    assignmentId: string,
    userId: string,
  ): Promise<AssignmentSubmissionDTO[]> {
    const rows = await this.prisma.assignmentSubmission.findMany({
      where: { assignmentId, userId },
      include: { evaluation: true, assignment: { select: { title: true } } },
      orderBy: { version: 'desc' },
    });
    return rows.map((r) => this.mapSubmission(r));
  }

  async findSubmissionById(submissionId: string): Promise<AssignmentSubmissionDTO | null> {
    const s = await this.prisma.assignmentSubmission.findUnique({
      where: { id: submissionId },
      include: {
        evaluation: true,
        assignment: { select: { title: true } },
        user: { select: { fullName: true } },
      },
    });
    return s ? this.mapSubmission(s) : null;
  }

  async createSubmission(input: {
    assignmentId: string;
    userId: string;
    version: number;
    contentText: string;
    attachmentUrl: string | null;
    status: 'DRAFT' | 'SUBMITTED';
  }): Promise<AssignmentSubmissionDTO> {
    const s = await this.prisma.assignmentSubmission.create({
      data: {
        assignmentId: input.assignmentId,
        userId: input.userId,
        version: input.version,
        contentText: input.contentText,
        attachmentUrl: input.attachmentUrl,
        status: input.status,
      },
      include: { evaluation: true, assignment: { select: { title: true } } },
    });
    return this.mapSubmission(s);
  }

  async listGradingQueue(page: number, limit: number) {
    const where = { status: { in: ['SUBMITTED', 'GRADED'] as Array<'SUBMITTED' | 'GRADED'> } };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.assignmentSubmission.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { submittedAt: 'desc' },
        include: {
          evaluation: true,
          assignment: { select: { title: true } },
          user: { select: { fullName: true } },
        },
      }),
      this.prisma.assignmentSubmission.count({ where }),
    ]);
    return { items: rows.map((r) => this.mapSubmission(r)), total };
  }

  async upsertEvaluation(input: {
    submissionId: string;
    graderId: string;
    totalScore: number;
    maxScore: number;
    feedback: string;
    criterionScores: Array<{ criterionId: string; score: number; comment?: string }>;
    isDraft: boolean;
    releasedAt: Date | null;
  }): Promise<RubricEvaluationDTO> {
    return this.prisma.$transaction(async (tx) => {
      const ev = await tx.rubricEvaluation.upsert({
        where: { submissionId: input.submissionId },
        update: {
          graderId: input.graderId,
          totalScore: input.totalScore,
          maxScore: input.maxScore,
          feedback: input.feedback,
          criterionScoresJson: input.criterionScores as unknown as object,
          isDraft: input.isDraft,
          releasedAt: input.releasedAt,
        },
        create: {
          submissionId: input.submissionId,
          graderId: input.graderId,
          totalScore: input.totalScore,
          maxScore: input.maxScore,
          feedback: input.feedback,
          criterionScoresJson: input.criterionScores as unknown as object,
          isDraft: input.isDraft,
          releasedAt: input.releasedAt,
        },
      });
      if (!input.isDraft) {
        await tx.assignmentSubmission.update({
          where: { id: input.submissionId },
          data: { status: 'GRADED' },
        });
      }
      return {
        id: ev.id,
        submissionId: ev.submissionId,
        graderId: ev.graderId,
        totalScore: ev.totalScore,
        maxScore: ev.maxScore,
        feedback: ev.feedback,
        criterionScores: input.criterionScores,
        isDraft: ev.isDraft,
        releasedAt: ev.releasedAt ? ev.releasedAt.toISOString() : null,
      };
    });
  }
}

export class MemoryAssessmentStore implements AssessmentStore {
  constructor(
    private readonly db: MemoryDb,
    private readonly authStore: AuthStore,
  ) {}

  async listQuizzesByCourse(courseId: string): Promise<QuizDTO[]> {
    return Array.from(this.db.quizzes.values())
      .filter((q) => q.courseId === courseId && q.isPublished)
      .map((q) => ({
        id: q.id,
        courseId: q.courseId,
        title: q.title,
        description: q.description,
        passingScore: q.passingScore,
        maxAttempts: q.maxAttempts,
        cooldownMinutes: q.cooldownMinutes,
        timeLimitMinutes: q.timeLimitMinutes,
        questions: Array.from(this.db.quizQuestions.values())
          .filter((qq) => qq.quizId === q.id)
          .sort((a, b) => a.orderIndex - b.orderIndex)
          .map((qq) => ({
            id: qq.id,
            prompt: qq.prompt,
            options: qq.options,
            orderIndex: qq.orderIndex,
          })),
      }));
  }

  async findQuizWithKey(quizId: string): Promise<QuizWithKey | null> {
    const q = this.db.quizzes.get(quizId);
    if (!q) return null;
    const qs = Array.from(this.db.quizQuestions.values())
      .filter((qq) => qq.quizId === q.id)
      .sort((a, b) => a.orderIndex - b.orderIndex);
    return {
      id: q.id,
      courseId: q.courseId,
      title: q.title,
      description: q.description,
      passingScore: q.passingScore,
      maxAttempts: q.maxAttempts,
      cooldownMinutes: q.cooldownMinutes,
      timeLimitMinutes: q.timeLimitMinutes,
      questions: qs.map((qq) => ({
        id: qq.id,
        prompt: qq.prompt,
        options: qq.options,
        orderIndex: qq.orderIndex,
      })),
      answerKey: qs.map((qq) => ({
        questionId: qq.id,
        correctIndex: qq.correctIndex,
        explanation: qq.explanation,
      })),
    };
  }

  async createQuiz(courseId: string, input: CreateQuizInput): Promise<QuizDTO> {
    const quizId = crypto.randomUUID();
    this.db.quizzes.set(quizId, {
      id: quizId,
      courseId,
      title: input.title,
      description: input.description,
      passingScore: input.passingScore,
      maxAttempts: input.maxAttempts,
      cooldownMinutes: input.cooldownMinutes,
      timeLimitMinutes: input.timeLimitMinutes ?? null,
      isPublished: true,
      createdAt: new Date(),
    });
    const questions = input.questions.map((qq, idx) => {
      const id = crypto.randomUUID();
      this.db.quizQuestions.set(id, {
        id,
        quizId,
        prompt: qq.prompt,
        options: [...qq.options],
        correctIndex: qq.correctIndex,
        explanation: qq.explanation,
        orderIndex: idx + 1,
      });
      return { id, prompt: qq.prompt, options: [...qq.options], orderIndex: idx + 1 };
    });
    return {
      id: quizId,
      courseId,
      title: input.title,
      description: input.description,
      passingScore: input.passingScore,
      maxAttempts: input.maxAttempts,
      cooldownMinutes: input.cooldownMinutes,
      timeLimitMinutes: input.timeLimitMinutes ?? null,
      questions,
    };
  }

  async listQuizAttempts(quizId: string, userId: string): Promise<QuizAttemptDTO[]> {
    return Array.from(this.db.quizAttempts.values())
      .filter((a) => a.quizId === quizId && a.userId === userId)
      .sort((a, b) => b.attemptNumber - a.attemptNumber)
      .map((a) => ({
        id: a.id,
        quizId: a.quizId,
        userId: a.userId,
        attemptNumber: a.attemptNumber,
        scorePercent: a.scorePercent,
        passed: a.passed,
        submittedAt: a.submittedAt.toISOString(),
      }));
  }

  async createQuizAttempt(input: {
    quizId: string;
    userId: string;
    attemptNumber: number;
    scorePercent: number;
    passed: boolean;
    answers: number[];
  }): Promise<QuizAttemptDTO> {
    const now = new Date();
    const rec = {
      id: crypto.randomUUID(),
      quizId: input.quizId,
      userId: input.userId,
      attemptNumber: input.attemptNumber,
      scorePercent: input.scorePercent,
      passed: input.passed,
      answers: input.answers,
      startedAt: now,
      submittedAt: now,
    };
    this.db.quizAttempts.set(rec.id, rec);
    return {
      id: rec.id,
      quizId: rec.quizId,
      userId: rec.userId,
      attemptNumber: rec.attemptNumber,
      scorePercent: rec.scorePercent,
      passed: rec.passed,
      submittedAt: rec.submittedAt.toISOString(),
    };
  }

  async hasPassedCourseQuizzes(userId: string, courseId: string): Promise<boolean> {
    const quizzes = Array.from(this.db.quizzes.values()).filter(
      (q) => q.courseId === courseId && q.isPublished,
    );
    if (quizzes.length === 0) return true;
    return quizzes.every((q) =>
      Array.from(this.db.quizAttempts.values()).some(
        (a) => a.quizId === q.id && a.userId === userId && a.passed,
      ),
    );
  }

  private buildAssignmentDTO(a: {
    id: string;
    courseId: string;
    title: string;
    instructions: string;
    maxScore: number;
    dueAt: Date | null;
  }): AssignmentDTO {
    const rubric = Array.from(this.db.rubrics.values()).find((r) => r.assignmentId === a.id);
    const criteria = rubric
      ? Array.from(this.db.rubricCriteria.values())
          .filter((c) => c.rubricId === rubric.id)
          .sort((x, y) => x.orderIndex - y.orderIndex)
      : [];
    return {
      id: a.id,
      courseId: a.courseId,
      title: a.title,
      instructions: a.instructions,
      maxScore: a.maxScore,
      dueAt: a.dueAt ? a.dueAt.toISOString() : null,
      rubric: rubric ? { id: rubric.id, title: rubric.title, criteria } : null,
    };
  }

  async listAssignmentsByCourse(courseId: string): Promise<AssignmentDTO[]> {
    return Array.from(this.db.assignments.values())
      .filter((a) => a.courseId === courseId)
      .map((a) => this.buildAssignmentDTO(a));
  }

  async findAssignmentById(assignmentId: string): Promise<AssignmentDTO | null> {
    const a = this.db.assignments.get(assignmentId);
    return a ? this.buildAssignmentDTO(a) : null;
  }

  async createAssignment(courseId: string, input: CreateAssignmentInput): Promise<AssignmentDTO> {
    const assignmentId = crypto.randomUUID();
    const rubricId = crypto.randomUUID();
    const a = {
      id: assignmentId,
      courseId,
      title: input.title,
      instructions: input.instructions,
      maxScore: input.maxScore,
      dueAt: input.dueAt ? new Date(input.dueAt) : null,
      createdAt: new Date(),
    };
    this.db.assignments.set(assignmentId, a);
    this.db.rubrics.set(rubricId, { id: rubricId, assignmentId, title: input.rubricTitle });
    input.criteria.forEach((c, idx) => {
      const cid = crypto.randomUUID();
      this.db.rubricCriteria.set(cid, {
        id: cid,
        rubricId,
        title: c.title,
        description: c.description,
        maxPoints: c.maxPoints,
        orderIndex: idx + 1,
      });
    });
    return this.buildAssignmentDTO(a);
  }

  private async toSubmissionDTO(s: {
    id: string;
    assignmentId: string;
    userId: string;
    version: number;
    contentText: string;
    attachmentUrl: string | null;
    status: 'DRAFT' | 'SUBMITTED' | 'GRADED' | 'RETURNED';
    submittedAt: Date;
  }): Promise<AssignmentSubmissionDTO> {
    const ev = Array.from(this.db.evaluations.values()).find((e) => e.submissionId === s.id) ?? null;
    const assignment = this.db.assignments.get(s.assignmentId);
    const learner = await this.authStore.findUserById(s.userId);
    return {
      id: s.id,
      assignmentId: s.assignmentId,
      assignmentTitle: assignment?.title,
      userId: s.userId,
      learnerName: learner?.fullName,
      version: s.version,
      contentText: s.contentText,
      attachmentUrl: s.attachmentUrl,
      status: s.status,
      submittedAt: s.submittedAt.toISOString(),
      evaluation: ev
        ? {
            id: ev.id,
            submissionId: ev.submissionId,
            graderId: ev.graderId,
            totalScore: ev.totalScore,
            maxScore: ev.maxScore,
            feedback: ev.feedback,
            criterionScores: ev.criterionScores,
            isDraft: ev.isDraft,
            releasedAt: ev.releasedAt ? ev.releasedAt.toISOString() : null,
          }
        : null,
    };
  }

  async listSubmissionsByUser(
    assignmentId: string,
    userId: string,
  ): Promise<AssignmentSubmissionDTO[]> {
    const list = Array.from(this.db.submissions.values())
      .filter((s) => s.assignmentId === assignmentId && s.userId === userId)
      .sort((a, b) => b.version - a.version);
    return Promise.all(list.map((s) => this.toSubmissionDTO(s)));
  }

  async findSubmissionById(submissionId: string): Promise<AssignmentSubmissionDTO | null> {
    const s = this.db.submissions.get(submissionId);
    return s ? this.toSubmissionDTO(s) : null;
  }

  async createSubmission(input: {
    assignmentId: string;
    userId: string;
    version: number;
    contentText: string;
    attachmentUrl: string | null;
    status: 'DRAFT' | 'SUBMITTED';
  }): Promise<AssignmentSubmissionDTO> {
    const now = new Date();
    const rec = {
      id: crypto.randomUUID(),
      assignmentId: input.assignmentId,
      userId: input.userId,
      version: input.version,
      contentText: input.contentText,
      attachmentUrl: input.attachmentUrl,
      status: input.status,
      submittedAt: now,
      updatedAt: now,
    };
    this.db.submissions.set(rec.id, rec);
    return this.toSubmissionDTO(rec);
  }

  async listGradingQueue(page: number, limit: number) {
    const list = Array.from(this.db.submissions.values())
      .filter((s) => s.status === 'SUBMITTED' || s.status === 'GRADED')
      .sort((a, b) => b.submittedAt.getTime() - a.submittedAt.getTime());
    const start = (page - 1) * limit;
    const paged = await Promise.all(
      list.slice(start, start + limit).map((s) => this.toSubmissionDTO(s)),
    );
    return { items: paged, total: list.length };
  }

  async upsertEvaluation(input: {
    submissionId: string;
    graderId: string;
    totalScore: number;
    maxScore: number;
    feedback: string;
    criterionScores: Array<{ criterionId: string; score: number; comment?: string }>;
    isDraft: boolean;
    releasedAt: Date | null;
  }): Promise<RubricEvaluationDTO> {
    const existing = Array.from(this.db.evaluations.values()).find(
      (e) => e.submissionId === input.submissionId,
    );
    const id = existing?.id ?? crypto.randomUUID();
    this.db.evaluations.set(id, {
      id,
      submissionId: input.submissionId,
      graderId: input.graderId,
      totalScore: input.totalScore,
      maxScore: input.maxScore,
      feedback: input.feedback,
      criterionScores: input.criterionScores,
      isDraft: input.isDraft,
      releasedAt: input.releasedAt,
      createdAt: existing?.createdAt ?? new Date(),
    });
    if (!input.isDraft) {
      const sub = this.db.submissions.get(input.submissionId);
      if (sub) {
        this.db.submissions.set(sub.id, { ...sub, status: 'GRADED', updatedAt: new Date() });
      }
    }
    return {
      id,
      submissionId: input.submissionId,
      graderId: input.graderId,
      totalScore: input.totalScore,
      maxScore: input.maxScore,
      feedback: input.feedback,
      criterionScores: input.criterionScores,
      isDraft: input.isDraft,
      releasedAt: input.releasedAt ? input.releasedAt.toISOString() : null,
    };
  }
}
