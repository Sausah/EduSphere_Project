export interface CertificateDTO {
  id: string;
  enrollmentId: string;
  userId: string;
  courseId: string;
  courseTitle?: string;
  holderName?: string;
  verificationCode: string;
  issuedAt: string;
  revokedAt: string | null;
  revokeReason: string | null;
}

export interface CertificateVerificationDTO {
  valid: boolean;
  verificationCode: string;
  holderName: string;
  courseTitle: string;
  issuedAt: string;
  revokedAt: string | null;
  revokeReason: string | null;
}

export interface NotificationDTO {
  id: string;
  userId: string;
  type: string;
  title: string;
  body: string;
  metadata?: Record<string, unknown>;
  readAt: string | null;
  createdAt: string;
}

export interface CourseAnalyticsRow {
  courseId: string;
  courseTitle: string;
  enrollments: number;
  completions: number;
  completionRatePercent: number;
  avgProgressPercent: number;
  quizAttempts: number;
  quizPassRatePercent: number;
  certificatesIssued: number;
}

export interface AnalyticsOverviewDTO {
  totals: {
    totalEnrollments: number;
    completedEnrollments: number;
    totalQuizAttempts: number;
    totalSubmissions: number;
    totalCertificates: number;
  };
  courses: CourseAnalyticsRow[];
}
