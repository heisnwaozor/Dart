export const ERROR_CODES = Object.freeze({
  EXPIRED_VOTING_WINDOW: 'EXPIRED_VOTING_WINDOW',
  INVALID_SIGNATURE: 'INVALID_SIGNATURE',
  ALREADY_VOTED: 'ALREADY_VOTED',
  RATE_LIMITED: 'RATE_LIMITED',
  VALIDATION_ERROR: 'VALIDATION_ERROR',
  NOT_FOUND: 'NOT_FOUND',
  AUTH_FAILED: 'AUTH_FAILED',
  INTERNAL_ERROR: 'INTERNAL_ERROR',
});

export function buildErrorEnvelope(code, error, details) {
  const payload = {
    ok: false,
    code: code || ERROR_CODES.INTERNAL_ERROR,
    error: error || 'Unexpected server error',
  };
  if (details !== undefined && details !== null) {
    payload.details = details;
  }
  return payload;
}

export function sendError(res, statusCode, code, error, details) {
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS, PUT, DELETE');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  res.end(JSON.stringify(buildErrorEnvelope(code, error, details)));
}
