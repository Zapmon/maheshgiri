import test from 'node:test';
import assert from 'node:assert/strict';
import {
  estimateDataUrlByteSize,
  formatFileSize,
  MAX_RESUME_BYTES,
  validateImageFileMeta,
  validatePdfFileMeta,
} from './assetUpload';

test('formatFileSize formats bytes, KB, and MB cleanly', () => {
  assert.equal(formatFileSize(512), '512 B');
  assert.equal(formatFileSize(4096), '4.0 KB');
  assert.equal(formatFileSize(256_000), '250 KB');
  assert.equal(formatFileSize(1_572_864), '1.50 MB');
});

test('estimateDataUrlByteSize calculates decoded base64 byte length accurately', () => {
  // "hello" in base64 is "aGVsbG8=" (5 bytes)
  assert.equal(estimateDataUrlByteSize('data:text/plain;base64,aGVsbG8='), 5);
  assert.equal(estimateDataUrlByteSize('invalid'), 0);
});

test('validatePdfFileMeta enforces .pdf type and 650 KB cloud cap', () => {
  assert.equal(validatePdfFileMeta('Mahesh_Resume.pdf', 'application/pdf', 180_000), null);
  assert.ok(validatePdfFileMeta('photo.png', 'image/png', 10_000));
  assert.ok(validatePdfFileMeta('huge.pdf', 'application/pdf', MAX_RESUME_BYTES + 1));
  assert.ok(validatePdfFileMeta('empty.pdf', 'application/pdf', 0));
});

test('validateImageFileMeta allows JPG/PNG/WebP and rejects unsupported files', () => {
  assert.equal(validateImageFileMeta('portrait.jpg', 'image/jpeg', 250_000), null);
  assert.equal(validateImageFileMeta('avatar.webp', 'image/webp', 80_000), null);
  assert.ok(validateImageFileMeta('vector.svg', 'image/svg+xml', 5_000));
  assert.ok(validateImageFileMeta('doc.pdf', 'application/pdf', 50_000));
});
