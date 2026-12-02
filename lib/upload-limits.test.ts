import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CV_UPLOAD_MAX_BYTES,
  JOB_IMAGE_UPLOAD_MAX_BYTES,
  LOCAL_IMAGE_ARCHIVE_MAX_BYTES,
  NETLIFY_BINARY_UPLOAD_MAX_BYTES,
  OPPORTUNITY_UPLOAD_MAX_BYTES,
} from './upload-limits';

test('binary uploads stay below Netlify buffered function payload headroom', () => {
  assert.equal(NETLIFY_BINARY_UPLOAD_MAX_BYTES, 4 * 1024 * 1024);
  assert.ok(CV_UPLOAD_MAX_BYTES <= NETLIFY_BINARY_UPLOAD_MAX_BYTES);
  assert.ok(OPPORTUNITY_UPLOAD_MAX_BYTES <= NETLIFY_BINARY_UPLOAD_MAX_BYTES);
  assert.ok(JOB_IMAGE_UPLOAD_MAX_BYTES <= NETLIFY_BINARY_UPLOAD_MAX_BYTES);
});

test('local image archive can retain originals independently of serverless OCR size', () => {
  assert.equal(LOCAL_IMAGE_ARCHIVE_MAX_BYTES, 15 * 1024 * 1024);
  assert.ok(LOCAL_IMAGE_ARCHIVE_MAX_BYTES > JOB_IMAGE_UPLOAD_MAX_BYTES);
});
