# Infographic Content – Intelligent Infrastructure Automation Platform

**DEPI Track:** Software Development - DevOps Engineer

**Team:** AutoDeployers

## One-sentence summary

A web-based platform that automates application delivery from infrastructure provisioning to Kubernetes deployment through one guided dashboard.

## Business problem

- Multiple DevOps tools must be coordinated manually.
- Deployment steps are time-consuming and error-prone.
- Teams need specialist knowledge to provision and configure environments.

## Proposed solution

- One React dashboard for deployment requests and monitoring.
- A backend-controlled pipeline coordinates infrastructure, configuration, image build and release.
- One workflow returns deployment status, logs and the application URL.

## Target users

- Developers
- DevOps engineers
- Small and medium development teams
- Students and organizations that need a simplified deployment portal

## Core workflow

1. Submit repository, environment, replicas and application port.
2. Terraform provisions an AWS EC2 worker.
3. Ansible installs and configures K3s.
4. Docker builds and pushes the application image to Docker Hub.
5. Kubernetes deploys the image through a Deployment and NodePort Service.
6. Dashboard displays rollout status, logs and application URL.

## Actual architecture

React Dashboard → Node.js / Express API + RBAC → SQLite → Backend Deployment Scripts → Terraform / AWS EC2 → Ansible / K3s → Docker / Docker Hub → Kubernetes → Deployed Application.

GitHub Actions runs CI checks on pushes and pull requests (frontend build, backend tests, infrastructure validation and pipeline dry-run). Jenkins has been removed.

## Technology stack

React, Vite, Node.js, Express, SQLite, GitHub Actions, Terraform, Ansible, Docker, Docker Hub, Kubernetes, K3s, MicroK8s, AWS EC2.

## AI note

Gemini-based failure explanation and replica-scaling advice are optional enhancements. They are not prerequisites for the deployment pipeline and should appear only as a secondary capability.

## Development stages

Planning → Requirements → Analysis & Design → Implementation → Testing & QA → Final Presentation.

## Project outcomes

- Web deployment dashboard
- Automated infrastructure and deployment pipeline
- Container image and Kubernetes workload
- Deployment status and logs
- Source code and technical documentation
