'use client';

import type {
  CertificateDTO,
  CertificateVerificationDTO,
  EnrollmentDTO,
} from '@edusphere/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { AppShell } from '@/components/AppShell';
import { apiFetch, ApiClientError } from '@/lib/api-client';

function CertificatesContent() {
  const queryClient = useQueryClient();
  const [verifyCode, setVerifyCode] = useState('');
  const [verifyResult, setVerifyResult] = useState<CertificateVerificationDTO | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const { data: certsData } = useQuery({
    queryKey: ['my-certificates'],
    queryFn: () => apiFetch<{ items: CertificateDTO[] }>('/certificates/my'),
  });

  const { data: enrollmentsData } = useQuery({
    queryKey: ['my-enrollments'],
    queryFn: () => apiFetch<{ items: EnrollmentDTO[] }>('/enrollments/my'),
  });

  const claimMutation = useMutation({
    mutationFn: (courseId: string) =>
      apiFetch<{ certificate: CertificateDTO }>(`/courses/${courseId}/certificate`, {
        method: 'POST',
        idempotencyKey: `cert-${courseId}`,
      }),
    onSuccess: () => {
      setErrorMsg(null);
      void queryClient.invalidateQueries({ queryKey: ['my-certificates'] });
      void queryClient.invalidateQueries({ queryKey: ['notifications'] });
    },
    onError: (err) => setErrorMsg(err instanceof ApiClientError ? err.message : 'Claim failed'),
  });

  const handleVerify = async (e: FormEvent) => {
    e.preventDefault();
    if (!verifyCode.trim()) return;
    setErrorMsg(null);
    try {
      const res = await apiFetch<{ verification: CertificateVerificationDTO }>(
        `/certificates/verify/${encodeURIComponent(verifyCode.trim())}`,
      );
      setVerifyResult(res.verification);
    } catch (err) {
      setVerifyResult(null);
      setErrorMsg(err instanceof ApiClientError ? err.message : 'Verification failed');
    }
  };

  const certs = certsData?.items ?? [];
  const completedCourses = (enrollmentsData?.items ?? []).filter(
    (e) => e.status === 'COMPLETED' && !certs.some((c) => c.courseId === e.courseId),
  );

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Certificates &amp; Verification</h1>
        <p className="mt-1 text-sm text-slate-600">
          Claim verified certificates upon 100% completion and passing course assessments.
        </p>
      </div>

      {errorMsg && (
        <div role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-700">
          {errorMsg}
        </div>
      )}

      {completedCourses.length > 0 && (
        <section className="rounded-xl border border-emerald-200 bg-emerald-50 p-5 space-y-3">
          <h2 className="text-base font-bold text-emerald-900">Ready to Claim</h2>
          {completedCourses.map((e) => (
            <div key={e.id} className="flex items-center justify-between gap-4">
              <span className="text-sm font-medium text-emerald-900">{e.courseTitle}</span>
              <button
                type="button"
                onClick={() => claimMutation.mutate(e.courseId)}
                className="rounded-lg bg-emerald-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500"
              >
                Generate Certificate
              </button>
            </div>
          ))}
        </section>
      )}

      <section className="grid gap-4 md:grid-cols-2">
        {certs.map((c) => (
          <div key={c.id} className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <span className="text-xs font-semibold uppercase tracking-wider text-indigo-600">
              Verified Credential
            </span>
            <h3 className="mt-1 text-lg font-bold text-slate-900">{c.courseTitle}</h3>
            <p className="text-sm text-slate-600">Awarded to: {c.holderName}</p>
            <p className="mt-2 font-mono text-xs text-slate-700">Code: {c.verificationCode}</p>
            <p className="text-xs text-slate-500">
              Issued: {new Date(c.issuedAt).toLocaleDateString()}
            </p>
          </div>
        ))}
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
        <h2 className="text-base font-bold text-slate-900">Verify a Certificate Code</h2>
        <form onSubmit={handleVerify} className="flex flex-wrap gap-3">
          <input
            value={verifyCode}
            onChange={(e) => setVerifyCode(e.target.value)}
            placeholder="e.g. EDU-A1B2C3D4"
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <button
            type="submit"
            className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-500"
          >
            Verify
          </button>
        </form>
        {verifyResult && (
          <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900">
            <p className="font-bold">
              {verifyResult.valid ? 'VALID CERTIFICATE' : 'REVOKED CERTIFICATE'}
            </p>
            <p>
              {verifyResult.holderName} &mdash; {verifyResult.courseTitle} (
              {verifyResult.verificationCode})
            </p>
          </div>
        )}
      </section>
    </div>
  );
}

export default function CertificatesPage() {
  return (
    <AppShell>
      <CertificatesContent />
    </AppShell>
  );
}
