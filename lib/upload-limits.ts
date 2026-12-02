/**
 * Netlify buffered Functions have a 6 MB request payload ceiling. Binary
 * multipart payloads are base64-expanded by the platform, so keep uploaded
 * binaries at or below 4 MiB to leave overhead headroom.
 */
export const NETLIFY_BINARY_UPLOAD_MAX_BYTES = 4 * 1024 * 1024;
export const CV_UPLOAD_MAX_BYTES = NETLIFY_BINARY_UPLOAD_MAX_BYTES;
export const OPPORTUNITY_UPLOAD_MAX_BYTES = NETLIFY_BINARY_UPLOAD_MAX_BYTES;
export const JOB_IMAGE_UPLOAD_MAX_BYTES = NETLIFY_BINARY_UPLOAD_MAX_BYTES;
export const LOCAL_IMAGE_ARCHIVE_MAX_BYTES = 15 * 1024 * 1024;
