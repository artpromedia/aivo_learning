/**
 * The Scene Author boundary (Session 4 §1): SceneSpec v1 is the ONLY
 * output contract an authoring agent has. Every authored scene is
 * schema-validated here; on failure the boundary asks for ONE auto-repair
 * retry, then falls back to a vetted content-pack seed for that
 * skill + theme and reports the fallback. The session never breaks on a
 * bad authored scene, and nothing unvalidated ever reaches the Stage.
 */
import { findFallbackScene } from "@aivo/content-pack/scenes";
import { validateSceneSpec, type SceneSpec } from "@aivo/content-pack/scene-spec";

export interface SceneAuthorQuery {
  skill: string;
  theme?: string;
  tutor?: string;
  /** Difficulty key used only for cache identity. */
  difficulty?: string;
}

/** Produces a candidate scene (the authoring model call, or a fixture). */
export type SceneAuthorFn = (query: SceneAuthorQuery) => Promise<unknown>;

/** One repair attempt: the candidate plus validation issues go back to the author. */
export type SceneRepairFn = (candidate: unknown, issues: string[], query: SceneAuthorQuery) => Promise<unknown>;

export interface AcceptedScene {
  scene: SceneSpec;
  source: "authored" | "repaired" | "fallback";
  /** Validation issues seen along the way (empty for clean authored scenes). */
  issues: string[];
}

export interface SceneBoundaryOptions {
  author: SceneAuthorFn;
  repair?: SceneRepairFn;
  /** Called whenever the boundary falls back to a seed (observability). */
  onFallback?: (query: SceneAuthorQuery, issues: string[]) => void;
}

/**
 * Validate → one auto-repair retry → vetted seed fallback. Returns null
 * only when even the seed registry has nothing for the query — callers
 * keep the session alive with authored lesson content in that case.
 */
export async function acceptAuthoredScene(
  query: SceneAuthorQuery,
  options: SceneBoundaryOptions,
): Promise<AcceptedScene | null> {
  const issues: string[] = [];

  let candidate: unknown = null;
  try {
    candidate = await options.author(query);
  } catch (error) {
    issues.push(`author call failed: ${error instanceof Error ? error.message : String(error)}`);
  }

  if (candidate != null) {
    const first = validateSceneSpec(candidate);
    if (first.ok && first.scene) return { scene: first.scene, source: "authored", issues };
    issues.push(...first.issues);

    if (options.repair) {
      try {
        const repaired = await options.repair(candidate, first.issues, query);
        const second = validateSceneSpec(repaired);
        if (second.ok && second.scene) return { scene: second.scene, source: "repaired", issues };
        issues.push(...second.issues);
      } catch (error) {
        issues.push(`repair call failed: ${error instanceof Error ? error.message : String(error)}`);
      }
    }
  }

  const seed = findFallbackScene({ skill: query.skill, theme: query.theme, tutor: query.tutor });
  if (seed) {
    options.onFallback?.(query, issues);
    return { scene: seed, source: "fallback", issues };
  }
  return null;
}

function cacheKey(query: SceneAuthorQuery): string {
  return `${query.skill}::${query.difficulty ?? ""}::${query.theme ?? ""}`;
}

/**
 * Authored-scene cache keyed by (skill, difficulty, theme) with
 * pre-generation: `prefetch` starts authoring the next scene while the
 * learner works; `get` serves the cached result or authors on demand.
 */
export class SceneAuthorPipeline {
  private readonly cache = new Map<string, Promise<AcceptedScene | null>>();

  constructor(private readonly options: SceneBoundaryOptions) {}

  get(query: SceneAuthorQuery): Promise<AcceptedScene | null> {
    const key = cacheKey(query);
    let pending = this.cache.get(key);
    if (!pending) {
      pending = acceptAuthoredScene(query, this.options);
      this.cache.set(key, pending);
      // A failed authoring round must not poison the cache.
      void pending.then((result) => {
        if (result == null) this.cache.delete(key);
      });
    }
    return pending;
  }

  /** Fire-and-forget pre-generation while the learner works. */
  prefetch(query: SceneAuthorQuery): void {
    void this.get(query);
  }

  size(): number {
    return this.cache.size;
  }
}
