import { configureStore } from '@reduxjs/toolkit';
import { render, screen } from '@testing-library/react';
import { Provider } from 'react-redux';
import { createMemoryRouter, Outlet, RouterProvider } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import authReducer, { credentialsSet } from '@/features/auth/authSlice';
import { baseApi } from '@/services/api/baseApi';
import { routes } from './router';

vi.mock('@/components/layout/AppLayout', () => ({ AppLayout: () => <Outlet /> }));
vi.mock('@/components/layout/DashboardLayout', () => ({ DashboardLayout: () => <Outlet /> }));
vi.mock('@/pages/dashboard/MyLearningPage', () => ({
  MyLearningPage: () => <h1>Learning page</h1>,
}));
vi.mock('@/pages/dashboard/OverviewPage', () => ({
  OverviewPage: () => <h1>Dashboard overview</h1>,
}));
vi.mock('@/pages/dashboard/AdminUsersPage', () => ({
  AdminUsersPage: () => <h1>Admin users</h1>,
}));

function renderAsStudent(path: string) {
  const store = configureStore({
    reducer: { auth: authReducer, [baseApi.reducerPath]: baseApi.reducer },
    middleware: (getDefaultMiddleware) => getDefaultMiddleware().concat(baseApi.middleware),
  });
  store.dispatch(
    credentialsSet({
      accessToken: 'test-token',
      user: {
        id: 'student',
        email: 'student@example.invalid',
        fullName: 'Test Student',
        phone: null,
        role: 'STUDENT',
        status: 'ACTIVE',
        createdAt: '',
      },
    }),
  );
  render(
    <Provider store={store}>
      <RouterProvider router={createMemoryRouter(routes, { initialEntries: [path] })} />
    </Provider>,
  );
}

describe('lazy routes', () => {
  it('renders a directly opened protected page', async () => {
    renderAsStudent('/dashboard/learning');
    expect(await screen.findByRole('heading', { name: 'Learning page' })).toBeInTheDocument();
  });

  it('still redirects a student away from an admin page', async () => {
    renderAsStudent('/dashboard/admin/users');
    expect(await screen.findByRole('heading', { name: 'Dashboard overview' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Admin users' })).not.toBeInTheDocument();
  });
});
