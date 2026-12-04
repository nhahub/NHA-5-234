# User Manual – AutoDeployers

## Sign in

1. Open the dashboard URL provided by the project team.
2. Enter the account username and password.
3. Admin accounts can create deployments. Viewer accounts can inspect deployments and logs only.

## Create a deployment (Admin)

1. Open the **Deploy** tab.
2. Choose a template or leave **Custom** selected.
3. Enter a lowercase project name using letters, numbers and hyphens.
4. Enter a public HTTPS GitHub/GitLab repository URL. The repository must include a Dockerfile at its root.
5. Choose `dev`, `staging` or `prod`.
6. Set the number of replicas (1–5) and the application container port.
7. Select **Deploy**.

The dashboard creates a deployment record and displays the four pipeline stages: provisioning, configuration, image build and Kubernetes deployment.

## Monitor a deployment

1. Select a deployment from the list or open the **History** tab.
2. Review its status, pipeline progress, application URL and logs.
3. If a deployment fails, inspect the last pipeline output and identify the stage that failed.
4. Open the optional AI assistant only if Gemini is configured; AI is not required for the deployment workflow.

## Viewer access

Viewers can browse deployment history, inspect deployment details and read logs. They cannot create deployments or apply privileged scaling actions.

## Sign out

Select **Sign out** in the dashboard header. The current browser-tab session token is removed.

## Common issues

- **Invalid repository:** use a public HTTPS GitHub/GitLab URL and confirm a Dockerfile exists at the repository root.
- **Image push fails:** check the Docker Hub username and access token.
- **AWS provisioning fails:** check AWS credentials, region, IAM permissions, EC2 key pair and `ADMIN_CIDR`.
- **SSH fails:** confirm the private key matches the EC2 key pair and has restrictive file permissions.
- **Kubernetes rollout fails:** inspect pod events, image pull secret, app port and whether the image supports non-root UID/GID 10001.
- **No application URL:** check whether the NodePort is allowed by `APP_INGRESS_CIDR` and the AWS security group.
