import { render, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { fetchWithReauth } from '@/services/api/fetchWithReauth';
import { LessonMaterials } from './LessonMaterials';

vi.mock('@/services/api/fetchWithReauth', () => ({ fetchWithReauth: vi.fn() }));

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it('fetches a protected MP4 and renders video controls', async () => {
  const createObjectURL = vi.fn(() => 'blob:test-video');
  const revokeObjectURL = vi.fn();
  vi.stubGlobal('URL', Object.assign(class extends URL {}, { createObjectURL, revokeObjectURL }));
  vi.mocked(fetchWithReauth).mockResolvedValue(new Response('synthetic video'));

  const { container, unmount } = render(
    <LessonMaterials
      courseId="course"
      lessonId="lesson"
      materials={[
        { id: 'video', originalName: 'lesson.mp4', mimeType: 'video/mp4', sizeBytes: 10 },
      ]}
    />,
  );
  await waitFor(() =>
    expect(container.querySelector('video')).toHaveAttribute('src', 'blob:test-video'),
  );
  expect(container.querySelector('video')).toHaveAttribute('controls');
  expect(fetchWithReauth).toHaveBeenCalledWith(
    '/courses/course/lessons/lesson/materials/video/file',
  );
  unmount();
  expect(revokeObjectURL).toHaveBeenCalledWith('blob:test-video');
});
