import { describe, expect, it } from 'vitest';
import { loadEnv } from '../src/config/env';
import { createStorageFromEnv, S3Storage, type S3ClientLike } from '../src/infra/storage';

class FakeS3Client implements S3ClientLike {
  objects = new Map<string, { body: Buffer; contentType?: string }>();
  calls: string[] = [];

  async send(command: unknown): Promise<unknown> {
    const name = (command as { constructor: { name: string } }).constructor.name;
    const input = (command as { input: Record<string, unknown> }).input;
    this.calls.push(name);
    const key = String(input.Key ?? '');
    switch (name) {
      case 'PutObjectCommand':
        this.objects.set(key, { body: Buffer.from(input.Body as Uint8Array), contentType: input.ContentType as string });
        return {};
      case 'GetObjectCommand': {
        const found = this.objects.get(key);
        if (!found) throw new Error('NoSuchKey');
        return {
          Body: {
            transformToByteArray: async () => new Uint8Array(found.body),
          },
        };
      }
      case 'HeadObjectCommand': {
        const found = this.objects.get(key);
        if (!found) throw new Error('NotFound');
        return { ContentLength: found.body.length };
      }
      case 'DeleteObjectCommand':
        this.objects.delete(key);
        return {};
      default:
        throw new Error(`Unexpected command ${name}`);
    }
  }
}

describe('S3Storage (fake client — transport mocked)', () => {
  it('round-trips put/get/head/delete and presigns', async () => {
    const fake = new FakeS3Client();
    const storage = new S3Storage(fake, 'test-bucket', undefined, async (key, ttl) =>
      `https://s3.example.test/test-bucket/${key}?sig=1&ttl=${ttl}`);
    expect(storage.kind).toBe('s3');

    await storage.put('resumes/u1/cv.pdf', Buffer.from('pdf-bytes'), 'application/pdf');
    const got = await storage.get('resumes/u1/cv.pdf');
    expect(got.toString()).toBe('pdf-bytes');
    expect(await storage.head('resumes/u1/cv.pdf')).toEqual({ size: 9 });
    expect(await storage.head('missing')).toBeUndefined();

    const url = await storage.presignedGetUrl('resumes/u1/cv.pdf', 300);
    expect(url).toContain('resumes/u1/cv.pdf');
    expect(url).toContain('ttl=300');

    await storage.delete('resumes/u1/cv.pdf');
    expect(await storage.head('resumes/u1/cv.pdf')).toBeUndefined();
    expect(fake.calls).toContain('PutObjectCommand');
  });

  it('factory selects local storage without a bucket and S3 with one', () => {
    const local = createStorageFromEnv(loadEnv({ s3Bucket: undefined }));
    expect(local.kind).toBe('local');
    const s3 = createStorageFromEnv(loadEnv({ s3Bucket: 'my-bucket', s3Region: 'eu-west-1' }));
    expect(s3.kind).toBe('s3');
  });
});

// Live S3-compatible test — runs only with S3_TEST_* env present (e.g. a
// local MinIO). Clearly labeled: without credentials this is UNVERIFIED.
const liveSuite = process.env.S3_TEST_BUCKET ? describe : describe.skip;
liveSuite('LIVE S3-compatible storage (requires S3_TEST_*)', () => {
  it('put/get/head/presign/delete against the real endpoint', async () => {
    const { S3Client, CreateBucketCommand } = await import('@aws-sdk/client-s3');
    const client = new S3Client({
      region: process.env.S3_TEST_REGION ?? 'us-east-1',
      endpoint: process.env.S3_TEST_ENDPOINT,
      forcePathStyle: true,
      credentials: {
        accessKeyId: process.env.S3_TEST_ACCESS_KEY_ID ?? '',
        secretAccessKey: process.env.S3_TEST_SECRET_ACCESS_KEY ?? '',
      },
    });
    const bucket = process.env.S3_TEST_BUCKET!;
    await client.send(new CreateBucketCommand({ Bucket: bucket })).catch(() => undefined); // exists-ok
    const storage = new S3Storage(client, bucket);
    const key = `p4-test/${Date.now()}.txt`;
    await storage.put(key, Buffer.from('hello-s3'), 'text/plain');
    expect((await storage.get(key)).toString()).toBe('hello-s3');
    expect(await storage.head(key)).toEqual({ size: 8 });
    const url = await storage.presignedGetUrl(key, 120);
    expect(url).toBeTruthy();
    const fetched = await fetch(url!);
    expect(fetched.ok).toBe(true);
    expect(await fetched.text()).toBe('hello-s3');
    await storage.delete(key);
    expect(await storage.head(key)).toBeUndefined();
  });
});
