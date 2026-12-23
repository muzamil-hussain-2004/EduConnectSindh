import { Writable } from 'node:stream';
import express from 'express';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const cloud = vi.hoisted(() => ({
  upload: vi.fn(),
  destroy: vi.fn(),
  url: vi.fn(),
}));

vi.mock('../../src/config/env', () => ({
  env: { CLOUDINARY_URL: 'cloudinary://key:secret@example', UPLOAD_DIR: 'uploads/.private' },
}));
vi.mock('cloudinary', () => ({
  v2: { uploader: { upload_stream: cloud.upload, destroy: cloud.destroy }, url: cloud.url },
}));

import { documentStorage } from '../../src/modules/verification/document.storage';

beforeEach(() => {
  cloud.upload.mockImplementation((_options, callback) => {
    const stream = new Writable({
      write(_chunk, _encoding, done) {
        done();
      },
    });
    stream.on('finish', () => callback(undefined, { ok: true }));
    return stream;
  });
  cloud.destroy.mockResolvedValue({ result: 'ok' });
  cloud.url.mockReturnValue('https://example.com/signed');
});

afterEach(() => {
  vi.clearAllMocks();
  vi.unstubAllGlobals();
});

describe('Cloudinary file storage', () => {
  it.each([
    ['png', 'image'],
    ['pdf', 'raw'],
    ['mp4', 'video'],
  ])('uploads %s as an authenticated %s and deletes the same asset', async (extension, type) => {
    const stored = await documentStorage.save(Buffer.from('test'), extension);
    const call = cloud.upload.mock.calls[0];
    if (!call) throw new Error('Expected an upload call');
    const options = call[0];
    expect(stored).toMatch(new RegExp(`^cloudinary:${type}:[0-9a-f-]{36}\\.${extension}$`));
    expect(options).toMatchObject({ resource_type: type, type: 'authenticated', overwrite: false });
    expect(options.public_id.endsWith(`.${extension}`)).toBe(type === 'raw');
    await documentStorage.remove(stored);
    expect(cloud.destroy).toHaveBeenCalledWith(
      options.public_id,
      expect.objectContaining({ resource_type: type, type: 'authenticated' }),
    );
  });

  it('fetches signed assets on the server instead of returning the Cloudinary URL', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('test content')));
    const stored = await documentStorage.save(Buffer.from('test'), 'txt');
    const app = express();
    app.get('/file', async (_req, res) => {
      res.type('text/plain');
      await documentStorage.send(stored, res);
    });
    const response = await request(app).get('/file');
    expect(response.status).toBe(200);
    expect(response.text).toBe('test content');
    expect(cloud.url).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({ type: 'authenticated', sign_url: true, resource_type: 'raw' }),
    );
    expect(response.headers.location).toBeUndefined();
  });
});
