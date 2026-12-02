import { fetchWithReauth } from '@/services/api/fetchWithReauth';

/** The file endpoint needs the Bearer token, so a plain link would fail: fetch a blob and open it. */
export async function openDocument(id: string) {
  const win = window.open('', '_blank');
  try {
    const res = await fetchWithReauth(`/verification/documents/${id}/file`);
    if (!res.ok) throw new Error('Could not load document');
    const url = URL.createObjectURL(await res.blob());
    if (win) win.location.href = url;
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  } catch (e) {
    win?.close();
    throw e;
  }
}
