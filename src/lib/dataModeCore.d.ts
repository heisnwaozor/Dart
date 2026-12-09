import type { PollarUser, Project, PublicVote } from '../types';

export type DataMode = 'api' | 'demo';

export declare const DEFAULT_DATA_MODE: DataMode;

export interface DataProvider {
  readonly mode: DataMode;
  getProjects(): Promise<Project[]>;
  createProject(project: Project): Promise<Project>;
  getVotes(): Promise<PublicVote[]>;
  submitVote(vote: PublicVote): Promise<PublicVote>;
  registerUser(user: PollarUser): Promise<PollarUser | null>;
  reset(): Promise<void>;
}

export interface DemoStoreAdapter {
  getProjects(): Project[];
  saveProjects(projects: Project[]): void;
  getVotes(): PublicVote[];
  saveVotes(votes: PublicVote[]): void;
  resetDefaults(): void;
}

export interface ApiClientAdapter {
  getProjects(): Promise<Project[]>;
  createProject(project: Partial<Project>): Promise<Project | null>;
  getVotes(): Promise<PublicVote[]>;
  submitVote(vote: Partial<PublicVote>): Promise<PublicVote | null>;
  registerUser(user: Partial<PollarUser>): Promise<PollarUser | null>;
  resetDatabase(): Promise<unknown>;
}

export declare function resolveDataMode(raw?: string | null): DataMode;
export declare function getDataMode(env?: Record<string, string | undefined>): DataMode;
export declare function isApiMode(env?: Record<string, string | undefined>): boolean;
export declare function isDemoMode(env?: Record<string, string | undefined>): boolean;
export declare function createDataProvider(
  mode: DataMode,
  deps: { demo: DemoStoreAdapter; api: ApiClientAdapter }
): DataProvider;
