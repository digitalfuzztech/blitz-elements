export const publicEnvironmentKeys: readonly string[];
export function loadEnvironment(options?: {
  target?: Record<string, string | undefined>;
  root?: string;
}): Record<string, string | undefined>;
