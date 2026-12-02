import { store } from '@/app/store';
import { env } from '@/config/env';
import { credentialsSet, loggedOut } from '@/features/auth/authSlice';
import { refreshSession } from './baseApi';

export async function fetchWithReauth(path: string): Promise<Response> {
  const fetchFile = () => {
    const token = store.getState().auth.accessToken;
    return fetch(`${env.apiUrl}${path}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      credentials: 'include',
    });
  };

  const response = await fetchFile();
  if (response.status !== 401) return response;

  const session = await refreshSession();
  if (!session) {
    store.dispatch(loggedOut());
    return response;
  }
  store.dispatch(credentialsSet(session));
  return fetchFile();
}
