let token = null;
export const setToken = (value) => { token = value; };

async function request(path, options = {}) {
  const { headers: customHeaders = {}, ...rest } = options;
  const headers = {
    Accept: 'application/json',
    ...(rest.body ? { 'Content-Type': 'application/json' } : {}),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...customHeaders,
  };

  let response;
  try {
    response = await fetch(`/api${path}`, {
      ...rest,
      headers,
      signal: rest.signal || AbortSignal.timeout(30_000),
    });
  } catch (error) {
    if (error.name === 'TimeoutError') throw new Error('The request timed out. Please try again.');
    if (error.name === 'AbortError') throw new Error('The request was cancelled.');
    throw new Error('Cannot reach the platform API. Check that the backend is running.');
  }

  const data = await response.json().catch(() => ({}));
  if (response.status === 401 && token && path !== '/login') {
    token = null;
    window.dispatchEvent(new Event('autodeployers:session-expired'));
  }
  if (!response.ok) throw new Error(data.error || `Request failed (${response.status})`);
  return data;
}

export const api = {
  login: (username, password) => request('/login', { method: 'POST', body: JSON.stringify({ username, password }) }),
  me: () => request('/me'),
  health: () => request('/health'),
  templates: () => request('/templates'),
  list: (filters = {}) => request(`/deployments?${new URLSearchParams(filters)}`),
  get: (id) => request(`/deployments/${encodeURIComponent(id)}`),
  actions: (id) => request(`/deployments/${encodeURIComponent(id)}/actions`),
  create: (body) => request('/deployments', { method: 'POST', body: JSON.stringify(body) }),
  advice: (id) => request(`/deployments/${encodeURIComponent(id)}/advice`, { method: 'POST' }),
  explain: (id) => request(`/deployments/${encodeURIComponent(id)}/explain`, { method: 'POST' }),
  apply: (id, action) => request(`/deployments/${encodeURIComponent(id)}/apply`, { method: 'POST', body: JSON.stringify(action) }),
};
