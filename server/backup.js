import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export const BACKUP_SCHEMA_VERSION = '1.0.0';

function sha256Hex(content) {
  return crypto.createHash('sha256').update(content).digest('hex');
}

/**
 * Builds a deterministic, verifiable point-in-time archive of users, projects, and signed votes.
 */
export function createVoteBackupArchive({ users = [], projects = [], votes = [] }, options = {}) {
  const now = options.now instanceof Date ? options.now : new Date();
  const createdAt = now.toISOString();
  const data = {
    users: [...users],
    projects: [...projects],
    votes: [...votes],
  };

  const payloadJson = JSON.stringify(data);
  const sha256 = sha256Hex(payloadJson);

  return {
    schemaVersion: BACKUP_SCHEMA_VERSION,
    createdAt,
    source: options.source || 'sqlite',
    counts: {
      users: data.users.length,
      projects: data.projects.length,
      votes: data.votes.length,
    },
    integrity: {
      algorithm: 'sha256',
      sha256,
    },
    data,
  };
}

/**
 * Verifies archive schema, record counts, and SHA-256 payload checksum.
 */
export function verifyBackupArchive(archive) {
  const errors = [];
  if (!archive || typeof archive !== 'object') {
    return { valid: false, errors: ['Archive must be an object'] };
  }
  if (!archive.data || typeof archive.data !== 'object') {
    return { valid: false, errors: ['Archive is missing data payload'] };
  }

  const { users, projects, votes } = archive.data;
  if (!Array.isArray(users) || !Array.isArray(projects) || !Array.isArray(votes)) {
    errors.push('Archive data must contain arrays for users, projects, and votes');
  } else {
    if (archive.counts?.users !== users.length) {
      errors.push(`User count mismatch: header=${archive.counts?.users}, actual=${users.length}`);
    }
    if (archive.counts?.projects !== projects.length) {
      errors.push(`Project count mismatch: header=${archive.counts?.projects}, actual=${projects.length}`);
    }
    if (archive.counts?.votes !== votes.length) {
      errors.push(`Vote count mismatch: header=${archive.counts?.votes}, actual=${votes.length}`);
    }

    const expectedSha = sha256Hex(JSON.stringify({ users, projects, votes }));
    if (archive.integrity?.sha256 !== expectedSha) {
      errors.push('Archive SHA-256 checksum mismatch (possible corruption or tampering)');
    }
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}

/**
 * Writes a backup archive atomically (temp file + rename) into the target directory.
 */
export function writeBackupArchive(archive, outputDir = path.join(process.cwd(), 'backups')) {
  fs.mkdirSync(outputDir, { recursive: true });
  const safeTs = archive.createdAt.replace(/[:.]/g, '-');
  const fileName = `dart-backup-${safeTs}.json`;
  const finalPath = path.join(outputDir, fileName);
  const tmpPath = `${finalPath}.tmp`;

  fs.writeFileSync(tmpPath, `${JSON.stringify(archive, null, 2)}\n`, 'utf8');
  fs.renameSync(tmpPath, finalPath);

  return {
    filePath: finalPath,
    fileName,
    bytes: fs.statSync(finalPath).size,
  };
}

/**
 * Loads, verifies, and restores a backup archive via caller-supplied storage handlers.
 */
export async function restoreBackupArchive(filePath, handlers) {
  const raw = fs.readFileSync(filePath, 'utf8');
  const archive = JSON.parse(raw);
  const verification = verifyBackupArchive(archive);

  if (!verification.valid) {
    throw new Error(`Backup verification failed: ${verification.errors.join('; ')}`);
  }

  let restoredUsers = 0;
  let restoredProjects = 0;
  let restoredVotes = 0;

  if (handlers.saveUser) {
    for (const user of archive.data.users) {
      await handlers.saveUser(user);
      restoredUsers += 1;
    }
  }
  if (handlers.saveProject) {
    for (const project of archive.data.projects) {
      await handlers.saveProject(project);
      restoredProjects += 1;
    }
  }
  if (handlers.saveVote) {
    for (const vote of archive.data.votes) {
      await handlers.saveVote(vote);
      restoredVotes += 1;
    }
  }

  return {
    restoredUsers,
    restoredProjects,
    restoredVotes,
    sha256: archive.integrity.sha256,
  };
}
