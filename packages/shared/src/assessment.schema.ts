import { z } from 'zod';

export const createQuizSchema = z.object({
  title: z.string().trim().min(3).max(160),
  description: z.string().trim().max(1000).default(''),
  passingScore: z.coerce.number().int().min(1).max(100).default(70),
  maxAttempts: z.coerce.number().int().min(1).max(20).default(3),
  cooldownMinutes: z.coerce.number().int().min(0).max(10080).default(0),
  timeLimitMinutes: z.coerce.number().int().min(1).max(240).optional().nullable(),
  questions: z
    .array(
      z.object({
        prompt: z.string().trim().min(3).max(1000),
        options: z.array(z.string().trim().min(1)).min(2).max(6),
        correctIndex: z.coerce.number().int().min(0),
        explanation: z.string().trim().max(1000).default(''),
      }),
    )
    .min(1),
});

export const submitQuizSchema = z.object({
  answers: z.array(z.coerce.number().int().min(0)).min(1),
});

export const createAssignmentSchema = z.object({
  title: z.string().trim().min(3).max(160),
  instructions: z.string().trim().min(5).max(5000),
  maxScore: z.coerce.number().int().min(1).max(1000).default(100),
  dueAt: z.string().datetime().optional().nullable(),
  rubricTitle: z.string().trim().min(3).max(160).default('Evaluation Rubric'),
  criteria: z
    .array(
      z.object({
        title: z.string().trim().min(2).max(160),
        description: z.string().trim().max(500).default(''),
        maxPoints: z.coerce.number().int().min(1).max(500),
      }),
    )
    .min(1),
});

export const submitAssignmentSchema = z.object({
  contentText: z.string().trim().min(10, 'Submission content must be at least 10 characters').max(50000),
  attachmentUrl: z.string().url().optional().nullable().or(z.literal('')),
  isDraft: z.boolean().default(false),
});

export const evaluateSubmissionSchema = z.object({
  criterionScores: z
    .array(
      z.object({
        criterionId: z.string().uuid(),
        score: z.coerce.number().int().min(0),
        comment: z.string().trim().max(500).optional(),
      }),
    )
    .min(1),
  feedback: z.string().trim().min(3, 'Feedback is required').max(4000),
  release: z.boolean().default(true),
});

export type CreateQuizInput = z.infer<typeof createQuizSchema>;
export type SubmitQuizInput = z.infer<typeof submitQuizSchema>;
export type CreateAssignmentInput = z.infer<typeof createAssignmentSchema>;
export type SubmitAssignmentInput = z.infer<typeof submitAssignmentSchema>;
export type EvaluateSubmissionInput = z.infer<typeof evaluateSubmissionSchema>;

export interface QuizQuestionPublicDTO {
  id: string;
  prompt: string;
  options: string[];
  orderIndex: number;
}

export interface QuizDTO {
  id: string;
  courseId: string;
  title: string;
  description: string;
  passingScore: number;
  maxAttempts: number;
  cooldownMinutes: number;
  timeLimitMinutes: number | null;
  questions: QuizQuestionPublicDTO[];
}

export interface QuizAttemptDTO {
  id: string;
  quizId: string;
  userId: string;
  attemptNumber: number;
  scorePercent: number;
  passed: boolean;
  submittedAt: string;
  explanations?: Array<{ questionId: string; correctIndex: number; explanation: string }>;
}

export interface RubricCriterionDTO {
  id: string;
  title: string;
  description: string;
  maxPoints: number;
  orderIndex: number;
}

export interface AssignmentDTO {
  id: string;
  courseId: string;
  title: string;
  instructions: string;
  maxScore: number;
  dueAt: string | null;
  rubric: {
    id: string;
    title: string;
    criteria: RubricCriterionDTO[];
  } | null;
}

export interface RubricEvaluationDTO {
  id: string;
  submissionId: string;
  graderId: string;
  totalScore: number;
  maxScore: number;
  feedback: string;
  criterionScores: Array<{ criterionId: string; score: number; comment?: string }>;
  isDraft: boolean;
  releasedAt: string | null;
}

export interface AssignmentSubmissionDTO {
  id: string;
  assignmentId: string;
  assignmentTitle?: string;
  userId: string;
  learnerName?: string;
  version: number;
  contentText: string;
  attachmentUrl: string | null;
  status: 'DRAFT' | 'SUBMITTED' | 'GRADED' | 'RETURNED';
  submittedAt: string;
  evaluation: RubricEvaluationDTO | null;
}
