import { CourseStatus, LessonType } from '@edusphere/shared';
import { DEMO_ACCOUNTS } from './demoAccounts.js';

const AUTHOR_ID = DEMO_ACCOUNTS[2].id; // author@edusphere.local
const INSTRUCTOR_ID = DEMO_ACCOUNTS[1].id; // instructor@edusphere.local

export const SEED_COURSES = [
  {
    id: 'aaaa1111-1111-4111-8111-111111111111',
    slug: 'enterprise-distributed-systems',
    title: 'Enterprise Distributed Systems',
    description:
      'Master consensus algorithms, event-driven microservices, idempotency patterns, and fault-tolerant data pipelines in production TypeScript and PostgreSQL.',
    category: 'Architecture',
    level: 'Intermediate' as const,
    status: CourseStatus.PUBLISHED,
    authorId: AUTHOR_ID,
    instructorId: INSTRUCTOR_ID,
    publishedAt: new Date('2026-11-01T10:00:00Z'),
  },
  {
    id: 'bbbb2222-2222-4222-8222-222222222222',
    slug: 'applied-langgraph-agentic-rag',
    title: 'Applied LangGraph & Agentic RAG',
    description:
      'Build stateful AI workflows with LangGraph, pgvector hybrid retrieval, MCP-compatible tools, and human-in-the-loop approval gates.',
    category: 'AI Engineering',
    level: 'Advanced' as const,
    status: CourseStatus.PUBLISHED,
    authorId: AUTHOR_ID,
    instructorId: INSTRUCTOR_ID,
    publishedAt: new Date('2026-11-10T10:00:00Z'),
  },
  {
    id: 'cccc3333-3333-4333-8333-333333333333',
    slug: 'cloud-security-foundations-draft',
    title: 'Cloud Security Foundations (Draft)',
    description:
      'Upcoming course covering zero-trust IAM, Argon2id credential hardening, JWT rotation, and audit compliance.',
    category: 'Security',
    level: 'Beginner' as const,
    status: CourseStatus.DRAFT,
    authorId: AUTHOR_ID,
    instructorId: INSTRUCTOR_ID,
    publishedAt: null,
  },
];

export const SEED_TOPICS = [
  {
    id: '10000001-1111-4111-8111-111111111111',
    courseId: SEED_COURSES[0].id,
    title: 'Topic 1: Reliability & Idempotency Foundations',
    description: 'Core distributed systems guarantees, retries, and idempotency keys.',
    orderIndex: 1,
  },
  {
    id: '10000002-2222-4222-8222-222222222222',
    courseId: SEED_COURSES[0].id,
    title: 'Topic 2: Event-Driven Queues with Redis & BullMQ',
    description: 'Asynchronous job processing, dead-letter queues, and backoff strategies.',
    orderIndex: 2,
  },
  {
    id: '10000003-3333-4333-8333-333333333333',
    courseId: SEED_COURSES[1].id,
    title: 'Topic 1: Hybrid RAG with PostgreSQL pgvector',
    description: 'Document chunking, vector cosine similarity, and citation grounding.',
    orderIndex: 1,
  },
];

export const SEED_LESSONS = [
  {
    id: '20000001-1111-4111-8111-111111111111',
    topicId: SEED_TOPICS[0].id,
    title: 'Designing Idempotent HTTP APIs',
    type: LessonType.DOCUMENT,
    contentMarkdown:
      '# Designing Idempotent HTTP APIs\n\nIdempotency ensures that retrying a state-changing request with the same `Idempotency-Key` produces the exact same side effects once.\n\n## Key Rules\n- Persist the response status and body keyed by `(idempotencyKey, userId, method, path)` inside the same database transaction.\n- Never execute duplicate enrollments, submissions, or payments on network retries.',
    videoUrl: null,
    durationSeconds: 420,
    orderIndex: 1,
    isPublished: true,
  },
  {
    id: '20000002-2222-4222-8222-222222222222',
    topicId: SEED_TOPICS[0].id,
    title: 'Video Walkthrough: Distributed Transactions',
    type: LessonType.VIDEO,
    contentMarkdown:
      'Transcript summary: In this walkthrough we compare two-phase commit against transactional outbox patterns.',
    videoUrl: 'https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4',
    durationSeconds: 300,
    orderIndex: 2,
    isPublished: true,
  },
  {
    id: '20000003-3333-4333-8333-333333333333',
    topicId: SEED_TOPICS[1].id,
    title: 'BullMQ Worker Patterns & Retry Backoff',
    type: LessonType.DOCUMENT,
    contentMarkdown:
      '# BullMQ Worker Patterns\n\nBackground workers decouple long-running tasks like certificate generation, notification fan-out, and vector indexing from HTTP request latency.',
    videoUrl: null,
    durationSeconds: 480,
    orderIndex: 1,
    isPublished: true,
  },
  {
    id: '20000004-4444-4444-8444-444444444444',
    topicId: SEED_TOPICS[2].id,
    title: 'Chunking, Embeddings & pgvector HNSW Indexes',
    type: LessonType.DOCUMENT,
    contentMarkdown:
      '# pgvector Hybrid Retrieval\n\nSplitting curriculum lessons into overlapping chunks and indexing 384-dimensional embeddings with `vector_cosine_ops` enables fast grounded retrieval with exact lesson citations.',
    videoUrl: null,
    durationSeconds: 540,
    orderIndex: 1,
    isPublished: true,
  },
];

export const SEED_QUIZ = {
  id: '30000001-1111-4111-8111-111111111111',
  courseId: SEED_COURSES[0].id,
  title: 'Distributed Systems Checkpoint Quiz',
  description: 'Verify your understanding of idempotency, transactions, and BullMQ queues.',
  passingScore: 70,
  maxAttempts: 3,
  cooldownMinutes: 0,
  timeLimitMinutes: 15,
  isPublished: true,
  questions: [
    {
      id: '40000001-1111-4111-8111-111111111111',
      prompt: 'What is the primary guarantee of an Idempotency-Key on a POST mutation?',
      options: [
        'It encrypts the request payload in transit',
        'Retrying the same key returns the original outcome without duplicating side effects',
        'It bypasses server-side validation',
        'It disables database transactions',
      ],
      correctIndex: 1,
      explanation:
        'An idempotency key ensures network retries do not create duplicate enrollments, submissions, or charges.',
      orderIndex: 1,
    },
    {
      id: '40000002-2222-4222-8222-222222222222',
      prompt: 'Why should long-running certificate generation run in a BullMQ worker?',
      options: [
        'To keep HTTP API responses fast and resilient with automatic retries',
        'Because PostgreSQL cannot store strings',
        'To avoid authentication checks',
        'Because browsers block JSON responses over 1 KB',
      ],
      correctIndex: 0,
      explanation:
        'Offloading async jobs to BullMQ keeps request latency low and allows retry/backoff handling.',
      orderIndex: 2,
    },
  ],
};

export const SEED_ASSIGNMENT = {
  id: 'a1111111-1111-4111-8111-111111111111',
  courseId: SEED_COURSES[0].id,
  title: 'Design an Idempotent Enrollment & Outbox Flow',
  instructions:
    'Write a concise architectural design explaining how you guarantee exactly-once enrollment side effects and async notification dispatch.',
  maxScore: 100,
  dueAt: new Date('2027-06-01T23:59:59Z'),
  rubric: {
    id: '50000001-1111-4111-8111-111111111111',
    title: 'Architecture & Reliability Rubric',
    criteria: [
      {
        id: '60000001-1111-4111-8111-111111111111',
        title: 'Idempotency & Transaction Boundaries',
        description: 'Clearly explains key storage and atomic DB transaction handling.',
        maxPoints: 50,
        orderIndex: 1,
      },
      {
        id: '60000002-2222-4222-8222-222222222222',
        title: 'Async Worker & Failure Recovery',
        description: 'Addresses Redis/BullMQ retries, dead-lettering, and observability.',
        maxPoints: 50,
        orderIndex: 2,
      },
    ],
  },
};
