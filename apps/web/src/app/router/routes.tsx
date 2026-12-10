import { Navigate, type RouteObject } from 'react-router-dom';
import { AppShell } from '@/app/layouts/AppShell';
import { AuthLayout } from '@/app/layouts/AuthLayout';
import { FocusLayout } from '@/app/layouts/FocusLayout';
import { RouteError } from '@/app/router/RouteError';
import { RequireAuth } from '@/lib/auth';
import { NotFoundPage } from '@/pages/NotFoundPage';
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
    children: [{ index: true, element: <WelcomePage /> }],
  },
  {
    element: <RequireAuth />,
    errorElement: <RouteError />,
    children: [
      {
        element: <AppShell />,
        children: [
          { path: 'dashboard', element: <DashboardPage /> },
          { path: 'jobs', element: <JobBoardPage /> },
          { path: 'jobs/:jobId', element: <JobBoardPage /> },
          { path: 'tracker', element: <TrackerPage /> },
          { path: 'resume', element: <ResumePage /> },
          { path: 'analytics', element: <AnalyticsPage /> },
          { path: 'profile', element: <ProfilePage /> },
          { path: 'skills', element: <SkillsPage /> },
          { path: 'assessments', element: <AssessmentsPage /> },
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
