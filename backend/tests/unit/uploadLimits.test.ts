import express from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { MAX_VIDEO_BYTES, uploadMaterialFile } from '../../src/middlewares/upload.middleware';

describe('material upload size limit', () => {
  it('accepts 50 MB and rejects one byte more', async () => {
    const app = express();
    app.post('/file', uploadMaterialFile, (_req, res) => res.sendStatus(204));
    app.use(
      (
        err: { code?: string },
        _req: express.Request,
        res: express.Response,
        _next: express.NextFunction,
      ) => {
        res.sendStatus(err.code === 'LIMIT_FILE_SIZE' ? 413 : 500);
      },
    );
    expect(
      (await request(app).post('/file').attach('file', Buffer.alloc(MAX_VIDEO_BYTES), 'test.mp4'))
        .status,
    ).toBe(204);
    expect(
      (
        await request(app)
          .post('/file')
          .attach('file', Buffer.alloc(MAX_VIDEO_BYTES + 1), 'test.mp4')
      ).status,
    ).toBe(413);
  });
});
