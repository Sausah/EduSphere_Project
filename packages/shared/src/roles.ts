export const UserRole = {
  LEARNER: 'LEARNER',
  INSTRUCTOR: 'INSTRUCTOR',
  COURSE_AUTHOR: 'COURSE_AUTHOR',
  ASSESSOR: 'ASSESSOR',
  ADMIN: 'ADMIN',
} as const;

export type UserRole = (typeof UserRole)[keyof typeof UserRole];

export const ALL_ROLES: readonly UserRole[] = [
  UserRole.LEARNER,
  UserRole.INSTRUCTOR,
  UserRole.COURSE_AUTHOR,
  UserRole.ASSESSOR,
  UserRole.ADMIN,
] as const;

export const CourseStatus = {
  DRAFT: 'DRAFT',
  REVIEW: 'REVIEW',
  PUBLISHED: 'PUBLISHED',
  ARCHIVED: 'ARCHIVED',
} as const;

export type CourseStatus = (typeof CourseStatus)[keyof typeof CourseStatus];

export const LessonType = {
  VIDEO: 'VIDEO',
  DOCUMENT: 'DOCUMENT',
  MIXED: 'MIXED',
} as const;

export type LessonType = (typeof LessonType)[keyof typeof LessonType];

export const ApprovalStatus = {
  PENDING: 'PENDING',
  APPROVED: 'APPROVED',
  REJECTED: 'REJECTED',
} as const;

export type ApprovalStatus = (typeof ApprovalStatus)[keyof typeof ApprovalStatus];
