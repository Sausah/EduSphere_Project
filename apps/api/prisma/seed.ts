import { CourseStatus, LessonType, PrismaClient, UserRole } from '@prisma/client';
import { DEMO_ACCOUNTS } from '../src/lib/demoAccounts.js';
import { hashPassword } from '../src/lib/password.js';
import {
  SEED_ASSIGNMENT,
  SEED_COURSES,
  SEED_LESSONS,
  SEED_QUIZ,
  SEED_TOPICS,
} from '../src/lib/seedData.js';

const prisma = new PrismaClient();

async function main() {
  for (const demo of DEMO_ACCOUNTS) {
    const passwordHash = await hashPassword(demo.password);
    await prisma.user.upsert({
      where: { email: demo.email },
      update: {
        fullName: demo.fullName,
        role: demo.role as UserRole,
        passwordHash,
        isActive: true,
      },
      create: {
        id: demo.id,
        email: demo.email,
        passwordHash,
        fullName: demo.fullName,
        role: demo.role as UserRole,
        isActive: true,
      },
    });
  }

  for (const c of SEED_COURSES) {
    await prisma.course.upsert({
      where: { id: c.id },
      update: {
        title: c.title,
        description: c.description,
        category: c.category,
        level: c.level,
        status: c.status as CourseStatus,
      },
      create: {
        id: c.id,
        slug: c.slug,
        title: c.title,
        description: c.description,
        category: c.category,
        level: c.level,
        status: c.status as CourseStatus,
        authorId: c.authorId,
        instructorId: c.instructorId,
        publishedAt: c.publishedAt,
      },
    });
  }

  for (const t of SEED_TOPICS) {
    await prisma.topic.upsert({
      where: { id: t.id },
      update: { title: t.title, description: t.description },
      create: t,
    });
  }

  for (const l of SEED_LESSONS) {
    await prisma.lesson.upsert({
      where: { id: l.id },
      update: {
        title: l.title,
        type: l.type as LessonType,
        contentMarkdown: l.contentMarkdown,
        videoUrl: l.videoUrl,
        durationSeconds: l.durationSeconds,
      },
      create: {
        ...l,
        type: l.type as LessonType,
      },
    });
  }

  await prisma.quiz.upsert({
    where: { id: SEED_QUIZ.id },
    update: { title: SEED_QUIZ.title },
    create: {
      id: SEED_QUIZ.id,
      courseId: SEED_QUIZ.courseId,
      title: SEED_QUIZ.title,
      description: SEED_QUIZ.description,
      passingScore: SEED_QUIZ.passingScore,
      maxAttempts: SEED_QUIZ.maxAttempts,
      cooldownMinutes: SEED_QUIZ.cooldownMinutes,
      timeLimitMinutes: SEED_QUIZ.timeLimitMinutes,
      isPublished: SEED_QUIZ.isPublished,
    },
  });

  for (const q of SEED_QUIZ.questions) {
    await prisma.quizQuestion.upsert({
      where: { id: q.id },
      update: { prompt: q.prompt },
      create: {
        id: q.id,
        quizId: SEED_QUIZ.id,
        prompt: q.prompt,
        optionsJson: q.options,
        correctIndex: q.correctIndex,
        explanation: q.explanation,
        orderIndex: q.orderIndex,
      },
    });
  }

  await prisma.assignment.upsert({
    where: { id: SEED_ASSIGNMENT.id },
    update: { title: SEED_ASSIGNMENT.title },
    create: {
      id: SEED_ASSIGNMENT.id,
      courseId: SEED_ASSIGNMENT.courseId,
      title: SEED_ASSIGNMENT.title,
      instructions: SEED_ASSIGNMENT.instructions,
      maxScore: SEED_ASSIGNMENT.maxScore,
      dueAt: SEED_ASSIGNMENT.dueAt,
    },
  });

  await prisma.rubric.upsert({
    where: { id: SEED_ASSIGNMENT.rubric.id },
    update: { title: SEED_ASSIGNMENT.rubric.title },
    create: {
      id: SEED_ASSIGNMENT.rubric.id,
      assignmentId: SEED_ASSIGNMENT.id,
      title: SEED_ASSIGNMENT.rubric.title,
    },
  });

  for (const rc of SEED_ASSIGNMENT.rubric.criteria) {
    await prisma.rubricCriterion.upsert({
      where: { id: rc.id },
      update: { title: rc.title, maxPoints: rc.maxPoints },
      create: {
        id: rc.id,
        rubricId: SEED_ASSIGNMENT.rubric.id,
        title: rc.title,
        description: rc.description,
        maxPoints: rc.maxPoints,
        orderIndex: rc.orderIndex,
      },
    });
  }

  console.log('Seeded EduSphere demo accounts, courses, topics, lessons, quiz, and assignment.');
}

main()
  .catch((err) => {
    console.error('Seed failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
