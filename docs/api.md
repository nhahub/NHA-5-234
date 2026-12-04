# REST API Reference

Base path: `/api`. Requests and responses use JSON unless noted. All routes except `/login`, `/health` and `/templates` require a Bearer token where indicated.

| Method | Endpoint | Authentication | Purpose |
|---|---|---|---|
| GET | `/health` | Public | API/database health check |
| POST | `/login` | Public | Authenticate and return a signed expiring token |
| GET | `/me` | Bearer | Return the authenticated user claims |
| GET | `/templates` | Public | Return deployment form templates |
| POST | `/deployments` | Admin | Validate and queue a deployment |
| GET | `/deployments` | Bearer | List deployments; supports `status`, `environment` and `q` filters |
| GET | `/deployments/:id` | Bearer | Read deployment detail and logs |
| GET | `/deployments/:id/actions` | Bearer | Read scaling action history |
| POST | `/deployments/:id/advice` | Bearer | Request optional AI scaling advice |
| POST | `/deployments/:id/explain` | Bearer | Request optional AI failure explanation |
| POST | `/deployments/:id/apply` | Admin | Apply a validated replica scaling action |

## Login example

```http
POST /api/login
Content-Type: application/json

{"username":"admin","password":"<configured password>"}
```

The response includes `token`, `username` and `role`. Send subsequent protected requests with:

```http
Authorization: Bearer <token>
```

## Create deployment example

```http
POST /api/deployments
Authorization: Bearer <admin-token>
Content-Type: application/json

{
  "name": "sample-api",
  "repoUrl": "https://github.com/example/sample-api",
  "environment": "dev",
  "replicas": 2,
  "appPort": 3000,
  "template": "node-api"
}
```

The API accepts public HTTPS repositories on GitHub or GitLab only. The repository must contain a Dockerfile at its root. Valid environments are `dev`, `staging` and `prod`; replica count is 1–5; application port is 1–65535.

## Error responses

- `400`: invalid JSON or invalid deployment input.
- `401`: missing, invalid or expired token.
- `403`: authenticated user lacks the required role.
- `404`: deployment or API route not found.
- `409`: no free NodePort remains in the configured range.
- `413`: JSON request body exceeds the configured limit.
- `429`: login rate limit reached.
- `502`: an AI/action operation failed; detailed deployment diagnostics remain in the logs.
