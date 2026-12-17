import { UserRole } from '@edusphere/shared';

export interface DemoAccountSeed {
  id: string;
  email: string;
  password: string;
  fullName: string;
  role: UserRole;
}

/**
 * Synthetic development-only demo accounts for all 5 EduSphere roles.
 * Never used to bypass password verification: every account is stored with an
 * Argon2id hash and authenticated through the standard login endpoint.
 */
export const DEMO_ACCOUNTS: readonly DemoAccountSeed[] = [
  {
    id: '11111111-1111-4111-8111-111111111111',
    email: 'learner@edusphere.local',
    password: 'Learner@123!',
    fullName: 'Avery Learner',
    role: UserRole.LEARNER,
  },
  {
    id: '22222222-2222-4222-8222-222222222222',
    email: 'instructor@edusphere.local',
    password: 'Instructor@123!',
    fullName: 'Jordan Instructor',
    role: UserRole.INSTRUCTOR,
  },
  {
    id: '33333333-3333-4333-8333-333333333333',
    email: 'author@edusphere.local',
    password: 'Author@123!',
    fullName: 'Morgan CourseAuthor',
    role: UserRole.COURSE_AUTHOR,
  },
  {
    id: '44444444-4444-4444-8444-444444444444',
    email: 'assessor@edusphere.local',
    password: 'Assessor@123!',
    fullName: 'Riley Assessor',
    role: UserRole.ASSESSOR,
  },
  {
    id: '55555555-5555-4555-8555-555555555555',
    email: 'admin@edusphere.local',
    password: 'Admin@123!',
    fullName: 'Taylor Administrator',
    role: UserRole.ADMIN,
  },
] as const;
