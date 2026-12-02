import { afterEach, describe, expect, it, vi } from 'vitest';
import { store } from '@/app/store';
import { credentialsSet, loggedOut } from '@/features/auth/authSlice';
import { fetchWithReauth } from './fetchWithReauth';

const user = {
  id: 'user',
  email: 'user@example.com',
  fullName: 'Test User',
  phone: null,
  role: 'STUDENT' as const,
  status: 'ACTIVE',
  createdAt: '2026-01-01T00:00:00.000Z',
};

afterEach(() => {
  store.dispatch(loggedOut());
  vi.unstubAllGlobals();
});

describe('fetchWithReauth', () => {
  it('refreshes an expired token and retries the file request', async () => {
    store.dispatch(credentialsSet({ user, accessToken: 'expired' }));
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response(null, { status: 401 }))
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ data: { user, accessToken: 'renewed' } }), { status: 200 }),
      )
      .mockResolvedValueOnce(new Response('file', { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    const response = await fetchWithReauth('/verification/documents/document/file');

    expect(await response.text()).toBe('file');
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(fetchMock.mock.calls[0]?.[1].headers.Authorization).toBe('Bearer expired');
    expect(fetchMock.mock.calls[2]?.[1].headers.Authorization).toBe('Bearer renewed');
    expect(store.getState().auth.accessToken).toBe('renewed');
  });

  it('logs out and does not retry when refresh fails', async () => {
    store.dispatch(credentialsSet({ user, accessToken: 'expired' }));
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response(null, { status: 401 }))
      .mockResolvedValueOnce(new Response(null, { status: 401 }));
    vi.stubGlobal('fetch', fetchMock);

    expect((await fetchWithReauth('/verification/documents/document/file')).status).toBe(401);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(store.getState().auth.status).toBe('unauthenticated');
  });
});
