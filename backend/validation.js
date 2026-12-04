const ENVIRONMENTS = new Set(['dev', 'staging', 'prod']);
const NAME_PATTERN = /^[a-z0-9]([a-z0-9-]{1,28}[a-z0-9])$/;

export function validateDeploymentInput(body = {}) {
  const name = typeof body.name === 'string' ? body.name.trim() : '';
  const repoUrl = typeof body.repoUrl === 'string' ? body.repoUrl.trim() : '';
  const replicas = Number(body.replicas);
  const appPort = Number(body.appPort ?? 3000);

  if (!NAME_PATTERN.test(name)) return 'Name must be 3-30 characters: lowercase letters, numbers and hyphens.';
  try {
    const parsed = new URL(repoUrl);
    const allowedHost = ['github.com', 'gitlab.com'].includes(parsed.hostname.toLowerCase());
    const validPath = /^\/[\w.-]+\/[\w.-]+(?:\.git)?\/?$/.test(parsed.pathname);
    if (parsed.protocol !== 'https:' || !allowedHost || !validPath || parsed.username || parsed.password || parsed.search || parsed.hash) {
      return 'Repository URL must be a public HTTPS GitHub or GitLab repository URL.';
    }
  } catch {
    return 'Repository URL must be a public HTTPS GitHub or GitLab repository URL.';
  }
  if (!ENVIRONMENTS.has(body.environment)) return 'Environment must be dev, staging or prod.';
  if (!Number.isInteger(replicas) || replicas < 1 || replicas > 5) return 'Replicas must be a whole number from 1 to 5.';
  if (!Number.isInteger(appPort) || appPort < 1 || appPort > 65535) return 'Port must be between 1 and 65535.';
  return null;
}
