export const MAX_BODY_BYTES = 64 * 1024; // 64 KB cap

const STELLAR_ADDRESS_RE = /^G[A-Z2-7]{55}$/;
const XSS_PATTERN_RE = /<\s*script\b|javascript:|on\w+\s*=|<\s*iframe\b|<\s*object\b/i;

export function isValidHttpsUrl(value) {
  if (typeof value !== 'string' || value.trim().length === 0 || value.length > 2048) return false;
  try {
    const parsed = new URL(value.trim());
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function isValidStellarAddress(value) {
  return typeof value === 'string' && STELLAR_ADDRESS_RE.test(value.trim());
}

export function containsXssPayload(value) {
  return typeof value === 'string' && XSS_PATTERN_RE.test(value);
}

export function sanitizeText(value) {
  if (typeof value !== 'string') return '';
  return value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim();
}

function checkUnknownFields(body, allowedKeys) {
  const unknown = Object.keys(body).filter((k) => !allowedKeys.has(k));
  return unknown.length > 0 ? [`Unknown field(s): ${unknown.join(', ')}`] : [];
}

export function validateProjectPayload(body) {
  const errors = [];
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { valid: false, errors: ['Request body must be a JSON object'] };
  }

  const allowed = new Set([
    'id', 'hackathonId', 'name', 'tagline', 'description', 'longDescription',
    'repoUrl', 'demoUrl', 'videoUrl', 'contractAddress', 'teamName',
    'teamAvatar', 'submittedBy', 'coverImage', 'tags', 'submittedAt', 'publicVotesCount'
  ]);
  errors.push(...checkUnknownFields(body, allowed));

  for (const field of ['name', 'tagline', 'description', 'submittedBy']) {
    if (typeof body[field] !== 'string' || body[field].trim().length === 0) {
      errors.push(`Field '${field}' is required and must be a non-empty string`);
    }
  }

  if (typeof body.name === 'string' && body.name.trim().length > 120) {
    errors.push("Field 'name' must be <= 120 characters");
  }
  if (typeof body.tagline === 'string' && body.tagline.trim().length > 240) {
    errors.push("Field 'tagline' must be <= 240 characters");
  }
  if (typeof body.description === 'string' && body.description.trim().length > 5000) {
    errors.push("Field 'description' must be <= 5000 characters");
  }

  for (const field of ['name', 'tagline', 'description', 'longDescription', 'teamName']) {
    if (body[field] !== undefined && containsXssPayload(body[field])) {
      errors.push(`Field '${field}' contains disallowed HTML/script content`);
    }
  }

  if (body.submittedBy && !isValidStellarAddress(body.submittedBy)) {
    errors.push("Field 'submittedBy' must be a valid Stellar G-address");
  }

  for (const urlField of ['repoUrl', 'demoUrl', 'coverImage', 'videoUrl', 'teamAvatar']) {
    if (body[urlField] !== undefined && body[urlField] !== null && body[urlField] !== '') {
      if (!isValidHttpsUrl(body[urlField])) {
        errors.push(`Field '${urlField}' must be a valid https:// URL`);
      }
    }
  }

  if (body.tags !== undefined) {
    if (!Array.isArray(body.tags) || body.tags.length > 10 || body.tags.some((t) => typeof t !== 'string' || t.length > 40 || containsXssPayload(t))) {
      errors.push("Field 'tags' must be an array of up to 10 safe strings (<= 40 chars each)");
    }
  }

  if (errors.length > 0) return { valid: false, errors };

  return {
    valid: true,
    errors: [],
    data: {
      ...body,
      name: sanitizeText(body.name),
      tagline: sanitizeText(body.tagline),
      description: sanitizeText(body.description),
      longDescription: body.longDescription ? sanitizeText(body.longDescription) : undefined,
      teamName: body.teamName ? sanitizeText(body.teamName) : 'Builder Team',
      submittedBy: body.submittedBy.trim()
    }
  };
}

export function validateVotePayload(body) {
  const errors = [];
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { valid: false, errors: ['Request body must be a JSON object'] };
  }

  const allowed = new Set([
    'id', 'projectId', 'projectName', 'voterWallet', 'voterName', 'voterAvatar',
    'voterProvider', 'score', 'signedMessage', 'signature', 'scheme', 'txHash'
  ]);
  errors.push(...checkUnknownFields(body, allowed));

  if (typeof body.projectId !== 'string' || body.projectId.trim().length === 0 || body.projectId.length > 100) {
    errors.push("Field 'projectId' is required (1-100 chars)");
  }
  if (!isValidStellarAddress(body.voterWallet)) {
    errors.push("Field 'voterWallet' must be a valid Stellar G-address");
  }
  if (typeof body.signature !== 'string' || body.signature.trim().length < 32 || body.signature.length > 512) {
    errors.push("Field 'signature' must be a valid cryptographic signature (32-512 chars)");
  }
  if (body.voterName !== undefined && (typeof body.voterName !== 'string' || body.voterName.length > 100 || containsXssPayload(body.voterName))) {
    errors.push("Field 'voterName' must be a safe string (<= 100 chars)");
  }
  if (body.signedMessage !== undefined && (typeof body.signedMessage !== 'string' || body.signedMessage.length > 2000 || containsXssPayload(body.signedMessage))) {
    errors.push("Field 'signedMessage' must be a safe string (<= 2000 chars)");
  }
  if (body.voterAvatar !== undefined && body.voterAvatar !== null && body.voterAvatar !== '' && !isValidHttpsUrl(body.voterAvatar)) {
    errors.push("Field 'voterAvatar' must be a valid https:// URL");
  }

  if (errors.length > 0) return { valid: false, errors };
  return {
    valid: true,
    errors: [],
    data: {
      ...body,
      projectId: sanitizeText(body.projectId),
      voterWallet: body.voterWallet.trim(),
      voterName: body.voterName ? sanitizeText(body.voterName) : undefined,
      signature: body.signature.trim()
    }
  };
}
