import { createBrowserRouter } from 'react-router';
import { AppLayout } from '@/components/layout/AppLayout';
import { DashboardLayout } from '@/components/layout/DashboardLayout';
import { GuestRoute, ProtectedRoute } from '@/components/layout/RouteGuards';
import { LoadingBlock } from '@/components/ui/Feedback';
import { HomePage } from '@/pages/HomePage';
import { NotFoundPage } from '@/pages/NotFoundPage';

export const routes = [
  {
    element: <GuestRoute />,
    hydrateFallbackElement: <LoadingBlock />,
    children: [
      {
        path: '/login',
        lazy: () => import('@/pages/LoginPage').then((m) => ({ Component: m.LoginPage })),
      },
      {
        path: '/register',
        lazy: () => import('@/pages/RegisterPage').then((m) => ({ Component: m.RegisterPage })),
      },
    ],
  },
  {
    element: <AppLayout />,
    hydrateFallbackElement: <LoadingBlock />,
    children: [
      { path: '/', element: <HomePage /> },
      {
        path: '/tutors',
        lazy: () => import('@/pages/TutorsPage').then((m) => ({ Component: m.TutorsPage })),
      },
      {
        path: '/tutors/:id',
        lazy: () =>
          import('@/pages/TutorDetailPage').then((m) => ({ Component: m.TutorDetailPage })),
      },
      {
        path: '/courses',
        lazy: () => import('@/pages/CoursesPage').then((m) => ({ Component: m.CoursesPage })),
      },
      {
        path: '/classes',
        lazy: () => import('@/pages/ClassesPage').then((m) => ({ Component: m.ClassesPage })),
      },
      {
        path: '/courses/:id',
        lazy: () =>
          import('@/pages/CourseDetailPage').then((m) => ({ Component: m.CourseDetailPage })),
      },
      {
        element: <ProtectedRoute />,
        children: [
          {
            path: '/courses/:id/learn/:lessonId',
            lazy: () => import('@/pages/LessonPage').then((m) => ({ Component: m.LessonPage })),
          },
        ],
      },
      {
        element: <ProtectedRoute />,
        children: [
          {
            path: '/dashboard',
            element: <DashboardLayout />,
            children: [
              {
                index: true,
                lazy: () =>
                  import('@/pages/dashboard/OverviewPage').then((m) => ({
                    Component: m.OverviewPage,
                  })),
              },
              {
                path: 'notifications',
                lazy: () =>
                  import('@/pages/dashboard/NotificationsPage').then((m) => ({
                    Component: m.NotificationsPage,
                  })),
              },
              {
                element: <ProtectedRoute roles={['STUDENT', 'PARENT']} />,
                children: [
                  {
                    path: 'requests',
                    lazy: () =>
                      import('@/pages/dashboard/RequestsPages').then((m) => ({
                        Component: m.MyRequestsPage,
                      })),
                  },
                  {
                    path: 'shortlist',
                    lazy: () =>
                      import('@/pages/dashboard/ShortlistPage').then((m) => ({
                        Component: m.ShortlistPage,
                      })),
                  },
                  {
                    path: 'learning',
                    lazy: () =>
                      import('@/pages/dashboard/MyLearningPage').then((m) => ({
                        Component: m.MyLearningPage,
                      })),
                  },
                  {
                    path: 'classes',
                    lazy: () =>
                      import('@/pages/dashboard/MyClassesPage').then((m) => ({
                        Component: m.MyClassesPage,
                      })),
                  },
                ],
              },
              {
                element: <ProtectedRoute roles={['TUTOR']} />,
                children: [
                  {
                    path: 'courses',
                    lazy: () =>
                      import('@/pages/dashboard/MyCoursesPage').then((m) => ({
                        Component: m.MyCoursesPage,
                      })),
                  },
                  {
                    path: 'live',
                    lazy: () =>
                      import('@/pages/dashboard/TutorClassesPage').then((m) => ({
                        Component: m.TutorClassesPage,
                      })),
                  },
                  {
                    path: 'courses/new',
                    lazy: () =>
                      import('@/pages/dashboard/CourseEditorPage').then((m) => ({
                        Component: m.CourseEditorPage,
                      })),
                  },
                  {
                    path: 'courses/:id',
                    lazy: () =>
                      import('@/pages/dashboard/CourseEditorPage').then((m) => ({
                        Component: m.CourseEditorPage,
                      })),
                  },
                  {
                    path: 'incoming',
                    lazy: () =>
                      import('@/pages/dashboard/RequestsPages').then((m) => ({
                        Component: m.IncomingRequestsPage,
                      })),
                  },
                  {
                    path: 'profile',
                    lazy: () =>
                      import('@/pages/dashboard/TutorProfilePage').then((m) => ({
                        Component: m.TutorProfilePage,
                      })),
                  },
                  {
                    path: 'verification',
                    lazy: () =>
                      import('@/pages/dashboard/VerificationPage').then((m) => ({
                        Component: m.VerificationPage,
                      })),
                  },
                ],
              },
              {
                element: <ProtectedRoute roles={['ADMIN']} />,
                children: [
                  {
                    path: 'admin/verification',
                    lazy: () =>
                      import('@/pages/dashboard/AdminVerificationPage').then((m) => ({
                        Component: m.AdminVerificationPage,
                      })),
                  },
                  {
                    path: 'admin/users',
                    lazy: () =>
                      import('@/pages/dashboard/AdminUsersPage').then((m) => ({
                        Component: m.AdminUsersPage,
                      })),
                  },
                  {
                    path: 'admin/reviews',
                    lazy: () =>
                      import('@/pages/dashboard/AdminReviewsPage').then((m) => ({
                        Component: m.AdminReviewsPage,
                      })),
                  },
                ],
              },
            ],
          },
        ],
      },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
];

export const router = createBrowserRouter(routes);
