import { z } from 'zod';
import { ApprovalStatus, UserRole } from './roles.js';

export const ragSearchSchema = z.object({
  query: z.string().trim().min(1, 'Search query is required').max(500),
  courseId: z.string().uuid().optional().nullable(),
  limit: z.coerce.number().int().min(1).max(20).default(5),
});

export const tutorChatSchema = z.object({
  query: z.string().trim().min(1, 'Question is required').max(1000),
  courseId: z.string().uuid().optional().nullable(),
  threadId: z.string().max(120).optional().nullable(),
});

export const proposeWorkflowSchema = z.object({
  workflowType: z.enum([
    'GRADE_FEEDBACK_DRAFT',
    'COURSE_OUTLINE_DRAFT',
    'CERTIFICATE_OVERRIDE',
  ]),
  targetId: z.string().min(1).max(160),
  summary: z.string().trim().min(5).max(500),
  proposedPayload: z.record(z.unknown()).default({}),
});

export const approvalDecisionSchema = z.object({
  approved: z.boolean(),
  note: z.string().trim().max(1000).default(''),
});

export const mcpCallSchema = z.object({
  name: z.string().trim().min(1).max(120),
  arguments: z.record(z.unknown()).default({}),
});

export type RagSearchInput = z.infer<typeof ragSearchSchema>;
export type TutorChatInput = z.infer<typeof tutorChatSchema>;
export type ProposeWorkflowInput = z.infer<typeof proposeWorkflowSchema>;
export type ApprovalDecisionInput = z.infer<typeof approvalDecisionSchema>;
export type McpCallInput = z.infer<typeof mcpCallSchema>;

export interface RagChunkDTO {
  chunk_id: string;
  course_id: string;
  topic_id: string | null;
  lesson_id: string | null;
  lesson_title: string;
  content: string;
  score: number;
}

export interface TutorCitationDTO {
  courseId: string;
  lessonId: string | null;
  lessonTitle: string;
  score: number;
}

export interface TutorResponseDTO {
  threadId: string;
  answer: string;
  citations: TutorCitationDTO[];
  provider: string;
  model: string;
}

export interface ApprovalRequestDTO {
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
  reviewedAt: string | null;
  createdAt: string;
}
