import { lazy, Suspense } from 'react';
import { Navigate, type RouteObject } from 'react-router-dom';
import { AppShell } from '@/app/layouts/AppShell';
import { AuthLayout } from '@/app/layouts/AuthLayout';
import { FocusLayout } from '@/app/layouts/FocusLayout';
import { RouteError } from '@/app/router/RouteError';
import { RequireAuth, RequireRole } from '@/lib/auth';
import { NotFoundPage } from '@/pages/NotFoundPage';
import { CompanyPublicPage } from '@/pages/company/CompanyPublicPage';
import { CandidateProfilePage } from '@/pages/candidates/CandidateProfilePage';
import { NotificationsPage } from '@/pages/notifications/NotificationsPage';
import { SavedJobsPage } from '@/pages/saved/SavedJobsPage';

// Route-level code splitting: heavy role-specific surfaces load on demand,
// keeping the candidate initial bundle smaller (P5 performance work).
const AdminPage = lazy(() => import('@/pages/admin/AdminPage').then((m) => ({ default: m.AdminPage })));
const CompanyPage = lazy(() => import('@/pages/company/CompanyPage').then((m) => ({ default: m.CompanyPage })));
const RecruiterDashboardPage = lazy(() => import('@/pages/recruiter/RecruiterDashboardPage').then((m) => ({ default: m.RecruiterDashboardPage })));
const RecruiterJobsPage = lazy(() => import('@/pages/recruiter/RecruiterJobsPage').then((m) => ({ default: m.RecruiterJobsPage })));
const RecruiterApplicationsPage = lazy(() => import('@/pages/recruiter/RecruiterApplicationsPage').then((m) => ({ default: m.RecruiterApplicationsPage })));

function lazyEl(Page: typeof AdminPage) {
  return (
    <Suspense fallback={<div className="pt-4 text-sm text-body" role="status">Loading…</div>}>
      <Page />
    </Suspense>
  );
}
import { InviteAcceptPage } from '@/pages/auth/InviteAcceptPage';
import { ResetPasswordPage } from '@/pages/auth/ResetPasswordPage';
import { VerifyEmailPage } from '@/pages/auth/VerifyEmailPage';
import { AnalyticsPage } from '@/pages/analytics/AnalyticsPage';
import { AssessmentsPage } from '@/pages/assessments/AssessmentsPage';
import { LiveAssessmentPage } from '@/pages/assessments/LiveAssessmentPage';
import { DashboardPage } from '@/pages/dashboard/DashboardPage';
import { JobBoardPage } from '@/pages/jobs/JobBoardPage';
import { ProfilePage } from '@/pages/profile/ProfilePage';
import { ResumePage } from '@/pages/resume/ResumePage';
import { AccountPage } from '@/pages/settings/AccountPage';
import { AlertsPage } from '@/pages/settings/AlertsPage';
import { PrivacyPage } from '@/pages/settings/PrivacyPage';
import { SettingsLayout } from '@/pages/settings/SettingsLayout';
import { SkillsPage } from '@/pages/skills/SkillsPage';
import { TrackerPage } from '@/pages/tracker/TrackerPage';
import { WelcomePage } from '@/pages/welcome/WelcomePage';

export const routes: RouteObject[] = [
  {
    path: '/',
    element: <AuthLayout />,
    errorElement: <RouteError />,
    children: [
      { index: true, element: <WelcomePage /> },
      { path: 'verify-email', element: <VerifyEmailPage /> },
      { path: 'reset-password', element: <ResetPasswordPage /> },
      { path: 'invite', element: <InviteAcceptPage /> },
    ],
  },
  {
    // Public marketplace surface: job discovery works signed-out; save/apply
    // prompt sign-in inside the page. Protected actions stay server-checked.
    element: <AppShell />,
    errorElement: <RouteError />,
    children: [
      { path: 'jobs', element: <JobBoardPage /> },
      { path: 'jobs/:jobId', element: <JobBoardPage /> },
      { path: 'companies/:companyId', element: <CompanyPublicPage /> },
    ],
  },
  {
    element: <RequireAuth />,
    errorElement: <RouteError />,
    children: [
      {
        element: <AppShell />,
        children: [
          { path: 'dashboard', element: <DashboardPage /> },
          { path: 'tracker', element: <TrackerPage /> },
          { path: 'saved', element: <SavedJobsPage /> },
          { path: 'notifications', element: <NotificationsPage /> },
          { path: 'candidates/:userId', element: <CandidateProfilePage /> },
          {
            element: <RequireRole roles={['recruiter', 'admin']} />,
            children: [
              { path: 'recruiter', element: lazyEl(RecruiterDashboardPage) },
              { path: 'recruiter/jobs', element: lazyEl(RecruiterJobsPage) },
              { path: 'recruiter/applications', element: lazyEl(RecruiterApplicationsPage) },
            ],
          },
          { path: 'resume', element: <ResumePage /> },
          { path: 'analytics', element: <AnalyticsPage /> },
          { path: 'profile', element: <ProfilePage /> },
          { path: 'skills', element: <SkillsPage /> },
          { path: 'assessments', element: <AssessmentsPage /> },
          {
            element: <RequireRole roles={['recruiter', 'admin']} />,
            children: [{ path: 'company', element: lazyEl(CompanyPage) }],
          },
          {
            element: <RequireRole roles={['admin']} />,
            children: [{ path: 'admin', element: lazyEl(AdminPage) }],
          },
          {
            path: 'settings',
            element: <SettingsLayout />,
            children: [
              { index: true, element: <Navigate to="/settings/account" replace /> },
              { path: 'account', element: <AccountPage /> },
              { path: 'alerts', element: <AlertsPage /> },
              { path: 'privacy', element: <PrivacyPage /> },
            ],
          },
          { path: '*', element: <NotFoundPage /> },
        ],
      },
    ],
  },
  {
    element: <FocusLayout />,
    errorElement: <RouteError />,
    children: [{ path: 'assessments/:assessmentId/run', element: <LiveAssessmentPage /> }],
  },
];
