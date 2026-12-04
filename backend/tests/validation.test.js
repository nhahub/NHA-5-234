import test from 'node:test';
import assert from 'node:assert/strict';
import { validateDeploymentInput } from '../validation.js';

const valid = {
  name: 'sample-api',
  repoUrl: 'https://github.com/example/sample-api.git',
  environment: 'dev',
  replicas: 2,
  appPort: 3000,
};

test('accepts a valid deployment request', () => {
  assert.equal(validateDeploymentInput(valid), null);
});

test('rejects unsafe project names and unsupported repository hosts', () => {
  assert.match(validateDeploymentInput({ ...valid, name: 'Bad Name' }), /Name must/);
  assert.match(validateDeploymentInput({ ...valid, repoUrl: 'https://example.com/user/repo' }), /GitHub or GitLab/);
  assert.match(validateDeploymentInput({ ...valid, repoUrl: 'http://github.com/user/repo' }), /HTTPS/);
  assert.match(validateDeploymentInput({ ...valid, repoUrl: 'https://user:pass@github.com/user/repo' }), /GitHub or GitLab/);
  assert.match(validateDeploymentInput({ ...valid, repoUrl: 'https://127.0.0.1/user/repo' }), /GitHub or GitLab/);
});

test('rejects invalid environments, replica counts and ports', () => {
  assert.match(validateDeploymentInput({ ...valid, environment: 'production' }), /Environment/);
  assert.match(validateDeploymentInput({ ...valid, replicas: 6 }), /Replicas/);
  assert.match(validateDeploymentInput({ ...valid, appPort: 70000 }), /Port/);
});
