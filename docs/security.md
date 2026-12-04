# Security Controls and Deployment Checklist

## Controls included in this version

- Salted `scrypt` password hashes and HMAC-signed, expiring API tokens.
- Separate `admin` and read-only `viewer` roles.
- Login failure throttling (8 failures per IP per 15-minute window).
- Public-mode startup validation for strong passwords and a unique authentication secret.
- Security response headers, JSON request-size limit, API error-message sanitization and hidden Express version header.
- No secrets committed in `.env`; example configuration is provided separately.
- Deployment logs redact configured registry, AWS and Gemini secret values and are capped in size.
- Bash pipeline variables are sent over standard input rather than embedded in the shell command line.
- AWS SSH and Kubernetes API ingress are restricted by a required administrator CIDR.
- EC2 metadata service requires IMDSv2; root EBS volumes are encrypted.
- K3s kubeconfig is written with restrictive permissions; SSH host keys are pinned for the deployment workspace (trust-on-first-use).
- Kubernetes workloads use a non-root identity, drop all Linux capabilities, disallow privilege escalation and disable automatic service-account token mounting.
- Docker Hub credentials are used to create a Kubernetes pull secret without placing the token in command-line arguments.

## Required operator actions before a public demonstration

1. Create `backend/.env` from `.env.example` and set unique admin/viewer passwords (at least 12 characters) and a random `AUTH_SECRET` (at least 32 characters).
2. Set `PUBLIC=1` for a shared/public demo. The service refuses to start if weak public credentials are detected.
3. Use a dedicated Docker Hub access token with only the permissions required to push and pull the project image.
4. Use a dedicated AWS IAM identity with least-privilege permissions for the EC2, security-group, key-pair and related resources used by this project. Do not use root-account access keys.
5. Set `ADMIN_CIDR` to the public egress IP of the machine that runs Terraform/Ansible (the local controller or hosted control-plane server) with `/32`. Never use `0.0.0.0/0` for SSH or the Kubernetes API.
6. Set `APP_INGRESS_CIDR` to the audience range that should reach deployed applications. The default `0.0.0.0/0` intentionally makes NodePort applications public.
7. Keep `backend/.env`, SSH private keys, AWS credentials, Terraform state, kubeconfig and Docker credentials out of Git and shared archives.
8. Rotate any credential that has been included in an archive or shared outside its intended environment.
9. Only allow administrators to submit repositories that the team trusts: Dockerfile build steps execute code through the Docker daemon. Do not expose the Docker socket or admin dashboard to untrusted users. Docker socket access is effectively host-level administrative access.
10. The current hosted-control-plane endpoint uses HTTP. Keep its security-group ingress restricted to `dashboard_cidr`; configure a trusted HTTPS reverse proxy and domain before a broad public release.
11. User application images must support execution as UID/GID 10001 and listen on the configured application port.
12. Destroy AWS resources after testing and verify that no EC2 instances, EBS volumes or Elastic IPs remain.

## Known limitations

- Login throttling is in-memory and resets when the API restarts; use a shared rate limiter if horizontally scaling the API.
- API tokens are stored in browser `sessionStorage`; this limits persistence but does not protect against a successful same-origin XSS attack. Keep dependencies and rendered content trusted.
- The hosted control plane does not yet terminate HTTPS itself.
- Kubernetes secrets are stored in the cluster; production clusters should enable encryption at rest and restrict secret-read RBAC.
- SSH host-key pinning uses trust-on-first-use. A production environment should verify the host key through a trusted AWS control-plane channel.
