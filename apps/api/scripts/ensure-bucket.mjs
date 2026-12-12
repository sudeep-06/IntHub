/**
 * Ensure the configured S3 bucket exists (MinIO local staging / AWS).
 * Env: S3_BUCKET (required), S3_ENDPOINT (optional), S3_REGION,
 * AWS_ACCESS_KEY_ID / AWS_SECRET_ACCESS_KEY (standard SDK chain).
 * Exit 0 when bucket exists or was created; 1 on failure. No secrets logged.
 */
import { CreateBucketCommand, HeadBucketCommand, S3Client } from '@aws-sdk/client-s3';

const bucket = process.env.S3_BUCKET;
if (!bucket) {
  console.error('S3_BUCKET is required');
  process.exit(1);
}
const client = new S3Client({
  region: process.env.S3_REGION ?? 'us-east-1',
  ...(process.env.S3_ENDPOINT ? { endpoint: process.env.S3_ENDPOINT, forcePathStyle: true } : {}),
});

try {
  await client.send(new HeadBucketCommand({ Bucket: bucket }));
  console.log(`bucket exists: ${bucket}`);
} catch (err) {
  const code = err?.Code ?? err?.name ?? '';
  if (code === 'NotFound' || code === 'NoSuchBucket' || err?.$metadata?.httpStatusCode === 404) {
    await client.send(new CreateBucketCommand({ Bucket: bucket }));
    console.log(`bucket created: ${bucket}`);
  } else {
    console.error(`bucket check failed (${code || 'unknown'})`);
    process.exit(1);
  }
}
