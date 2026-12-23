import { randomUUID } from 'node:crypto';
import { mkdir, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import type { Response } from 'express';
import { env } from '../../config/env';
import { v2 as cloudinary } from 'cloudinary';

const uploadRoot = () => path.resolve(process.cwd(), env.UPLOAD_DIR);
const cloudPattern = /^cloudinary:(image|video|raw):([0-9a-f-]{36})\.(jpg|png|pdf|txt|mp4)$/;

function cloudAsset(storedName: string) {
  const match = cloudPattern.exec(storedName);
  if (!match) {
    if (storedName.startsWith('cloudinary:')) throw new Error('Invalid Cloudinary asset reference');
    return null;
  }
  const [, resourceType, id, extension] = match;
  if (!env.CLOUDINARY_URL) throw new Error('CLOUDINARY_URL is required to access cloud files');
  const publicId = `educonnect/${id}${resourceType === 'raw' ? `.${extension}` : ''}`;
  return { resourceType: resourceType as 'image' | 'video' | 'raw', publicId, extension };
}

export const documentStorage = {
  async save(buffer: Buffer, extension: string) {
    const id = randomUUID();
    if (env.CLOUDINARY_URL) {
      const resourceType =
        extension === 'mp4'
          ? 'video'
          : extension === 'jpg' || extension === 'png'
            ? 'image'
            : 'raw';
      const storedName = `cloudinary:${resourceType}:${id}.${extension}`;
      const asset = cloudAsset(storedName);
      if (!asset) throw new Error('Invalid Cloudinary asset reference');
      await new Promise<void>((resolve, reject) => {
        const stream = cloudinary.uploader.upload_stream(
          {
            public_id: asset.publicId,
            resource_type: asset.resourceType,
            type: 'authenticated',
            overwrite: false,
          },
          (err, result) => {
            if (err) reject(err);
            else if (!result) reject(new Error('Cloudinary returned no upload result'));
            else resolve();
          },
        );
        stream.end(buffer);
      });
      return storedName;
    }
    const storedName = `${id}.${extension}`;
    await mkdir(uploadRoot(), { recursive: true });
    await writeFile(path.join(uploadRoot(), storedName), buffer, { flag: 'wx' });
    return storedName;
  },

  pathOf: (storedName: string) => {
    if (!/^[0-9a-f-]{36}\.(jpg|png|pdf|txt|mp4)$/.test(storedName)) {
      throw new Error('Invalid local file reference');
    }
    return path.join(uploadRoot(), storedName);
  },

  async send(storedName: string, res: Response) {
    const asset = cloudAsset(storedName);
    if (!asset) {
      await new Promise<void>((resolve, reject) => {
        res.sendFile(documentStorage.pathOf(storedName), { dotfiles: 'allow' }, (err) =>
          err ? reject(err) : resolve(),
        );
      });
      return;
    }
    const url = cloudinary.url(asset.publicId, {
      resource_type: asset.resourceType,
      type: 'authenticated',
      sign_url: true,
      secure: true,
      ...(asset.resourceType === 'raw' ? {} : { format: asset.extension }),
    });
    const response = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(120_000) });
    if (!response.ok || !response.body) {
      throw new Error(`Cloudinary file retrieval failed (HTTP ${response.status})`);
    }
    await pipeline(Readable.fromWeb(response.body), res);
  },

  async remove(storedName: string) {
    const asset = cloudAsset(storedName);
    if (asset) {
      const result = await cloudinary.uploader.destroy(asset.publicId, {
        resource_type: asset.resourceType,
        type: 'authenticated',
        invalidate: true,
      });
      if (result.result !== 'ok' && result.result !== 'not found') {
        throw new Error('Cloudinary asset deletion failed');
      }
      return;
    }
    await unlink(documentStorage.pathOf(storedName)).catch((err: NodeJS.ErrnoException) => {
      if (err.code !== 'ENOENT') throw err;
    });
  },
};
