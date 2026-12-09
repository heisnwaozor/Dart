export const DEFAULT_DATA_MODE = 'demo';

/**
 * Normalizes a raw VITE_DATA_MODE value into a valid DataMode ('api' | 'demo').
 * Falls back safely to DEFAULT_DATA_MODE ('demo') for unset or unrecognized values.
 */
export function resolveDataMode(raw) {
  if (!raw || typeof raw !== 'string') {
    return DEFAULT_DATA_MODE;
  }
  const normalized = raw.trim().toLowerCase();
  if (normalized === 'api') return 'api';
  if (normalized === 'demo') return 'demo';
  return DEFAULT_DATA_MODE;
}

/**
 * Reads the active frontend data mode from an explicit env map or Vite's import.meta.env.
 */
export function getDataMode(env) {
  if (env && Object.prototype.hasOwnProperty.call(env, 'VITE_DATA_MODE')) {
    return resolveDataMode(env.VITE_DATA_MODE);
  }
  try {
    const metaEnv = import.meta && import.meta.env;
    if (metaEnv && typeof metaEnv.VITE_DATA_MODE === 'string') {
      return resolveDataMode(metaEnv.VITE_DATA_MODE);
    }
  } catch {
    // Non-Vite runtime fallback
  }
  return DEFAULT_DATA_MODE;
}

export function isApiMode(env) {
  return getDataMode(env) === 'api';
}

export function isDemoMode(env) {
  return getDataMode(env) === 'demo';
}

/**
 * Creates a unified DataProvider routed either to local demo storage ('demo')
 * or to the backend REST API ('api') without duplicating UI components.
 */
export function createDataProvider(mode, deps) {
  const resolved = resolveDataMode(mode);
  if (resolved === 'api') {
    return {
      mode: 'api',
      async getProjects() {
        return deps.api.getProjects();
      },
      async createProject(project) {
        const saved = await deps.api.createProject(project);
        return saved ?? project;
      },
      async getVotes() {
        return deps.api.getVotes();
      },
      async submitVote(vote) {
        const saved = await deps.api.submitVote(vote);
        return saved ?? vote;
      },
      async registerUser(user) {
        return deps.api.registerUser(user);
      },
      async reset() {
        await deps.api.resetDatabase();
      },
    };
  }

  return {
    mode: 'demo',
    async getProjects() {
      return deps.demo.getProjects();
    },
    async createProject(project) {
      const current = deps.demo.getProjects();
      deps.demo.saveProjects([project, ...current]);
      return project;
    },
    async getVotes() {
      return deps.demo.getVotes();
    },
    async submitVote(vote) {
      const votes = deps.demo.getVotes();
      const idx = votes.findIndex(
        v => (v.voterWallet || '').trim().toLowerCase() === (vote.voterWallet || '').trim().toLowerCase()
      );
      if (idx >= 0) {
        votes[idx] = vote;
      } else {
        votes.unshift(vote);
      }
      deps.demo.saveVotes(votes);
      return vote;
    },
    async registerUser(user) {
      return user;
    },
    async reset() {
      deps.demo.resetDefaults();
    },
  };
}
