import { expect, test } from '@playwright/test';

test.describe('EduSphere Full-Stack E2E Journeys', () => {
  test('authenticates via Argon2id login, restores httpOnly cookie session on reload, and logs out', async ({
    page,
  }) => {
    await page.goto('/login');

    // Invalid password shows consistent error
    await page.fill('#email', 'learner@edusphere.local');
    await page.fill('#password', 'WrongPass123!');
    await page.click('button[type="submit"]');
    await expect(page.getByText(/Invalid email or password/i)).toBeVisible();

    // Valid demo quick-fill + real login
    await page.getByRole('button', { name: 'Learner' }).click();
    await page.click('button[type="submit"]');
    await expect(page).toHaveURL(/\/dashboard/);
    await expect(page.getByRole('heading', { name: /LEARNER Workspace/i })).toBeVisible();

    // Reload browser -> silent refresh restores session via httpOnly cookie
    await page.reload();
    await expect(page).toHaveURL(/\/dashboard/);
    await expect(page.getByText('Avery Learner', { exact: true })).toBeVisible();

    // Learner cannot view Admin Analytics
    await page.goto('/analytics');
    await expect(page.getByRole('heading', { name: /Access Restricted/i })).toBeVisible();

    // Logout clears session
    await page.goto('/dashboard');
    await page.getByRole('button', { name: 'Sign Out' }).click();
    await expect(page).toHaveURL(/\/login/);
  });

  test('completes full Learner journey: Catalog -> Enroll -> Prerequisite Unlock -> Quiz -> Certificate', async ({
    page,
  }) => {
    await page.goto('/login');
    await page.getByRole('button', { name: 'Learner' }).click();
    await page.click('button[type="submit"]');
    await expect(page).toHaveURL(/\/dashboard/);

    // Catalog -> Enroll in Enterprise Distributed Systems
    await page.goto('/catalog');
    await expect(page.getByText('Enterprise Distributed Systems')).toBeVisible();
    const firstCard = page.locator('article', { hasText: 'Enterprise Distributed Systems' });
    await firstCard.getByRole('button', { name: 'Enroll Now' }).click();
    await expect(firstCard.getByRole('link', { name: 'Continue Learning' })).toBeVisible();

    // Learning Player -> Topic 2 starts locked
    await firstCard.getByRole('link', { name: 'Continue Learning' }).click();
    await expect(page).toHaveURL(/\/learn\//);
    await expect(page.getByText('Locked').first()).toBeVisible();

    // Complete Lesson 1 and Lesson 2 (Topic 1) -> unlocks Topic 2
    await page.getByRole('button', { name: 'Mark Lesson Complete' }).click();
    await expect(page.getByRole('button', { name: 'Completed' })).toBeVisible();

    await page.getByRole('button', { name: /Video Walkthrough: Distributed Transactions/i }).click();
    await page.getByRole('button', { name: 'Mark Lesson Complete' }).click();
    await expect(page.getByText(/67% complete/i)).toBeVisible();

    // Now Topic 2 lesson is unlocked -> complete it -> 100%
    const lesson3Btn = page.getByRole('button', { name: /BullMQ Worker Patterns/i });
    await expect(lesson3Btn).toBeEnabled();
    await lesson3Btn.click();
    await page.getByRole('button', { name: 'Mark Lesson Complete' }).click();
    await expect(page.getByText(/100% complete \(COMPLETED\)/i)).toBeVisible();

    // Take MCQ quiz & pass (answers: index 1, index 0)
    await page.getByRole('link', { name: /Quizzes & Assignments/i }).click();
    await expect(page).toHaveURL(/\/assessments/);
    await page
      .getByLabel(
        'Retrying the same key returns the original outcome without duplicating side effects',
      )
      .check();
    await page
      .getByLabel('To keep HTTP API responses fast and resilient with automatic retries')
      .check();
    await page.getByRole('button', { name: 'Submit Quiz Attempt' }).click();
    await expect(page.getByText(/100% \(PASSED\)/i)).toBeVisible();

    // Claim certificate & verify code
    await page.goto('/certificates');
    await page.getByRole('button', { name: 'Generate Certificate' }).click();
    await expect(page.getByText(/Verified Credential/i)).toBeVisible();
  });

  test('runs live Python AI RAG search, LangGraph Tutor, and HITL Approval Inbox across roles', async ({
    page,
  }) => {
    await page.goto('/login');
    await page.getByRole('button', { name: 'Learner' }).click();
    await page.click('button[type="submit"]');
    await expect(page).toHaveURL(/\/dashboard/);

    await page.goto('/ai-assistant');

    // Live RAG search against Python FastAPI
    await page.getByLabel('Semantic course search').fill('idempotency');
    await page.getByRole('button', { name: 'Search' }).click();
    await expect(page.getByText('Designing Idempotent HTTP APIs').first()).toBeVisible();

    // Live LangGraph Tutor chat
    await page.getByLabel('Ask AI Tutor').fill('What does BullMQ handle?');
    await page.getByRole('button', { name: 'Ask' }).click();
    await expect(page.getByText(/\[EduSphere AI Tutor\]/i)).toBeVisible();

    // Propose HITL action -> pauses at LangGraph interrupt
    await page
      .getByLabel('Proposal summary')
      .fill('Add Topic 3: Saga Orchestration Lab');
    await page.getByRole('button', { name: 'Submit for Human Approval' }).click();
    await expect(page.getByText(/Proposal queued \(PENDING\)/i)).toBeVisible();

    // Sign out and sign in as Course Author to approve the proposal
    await page.getByRole('button', { name: 'Sign Out' }).click();
    await page.getByRole('button', { name: 'Course Author' }).click();
    await page.click('button[type="submit"]');
    await expect(page).toHaveURL(/\/dashboard/);

    await page.goto('/approvals');
    await expect(page.getByText('Add Topic 3: Saga Orchestration Lab')).toBeVisible();
    await page.getByRole('button', { name: /Approve & Resume/i }).first().click();
    await expect(page.getByText('APPROVED').first()).toBeVisible();
  });
});
