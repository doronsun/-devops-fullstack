# DevOps Full-Stack Deployment

## Overview
This repository contains a complete reference implementation for the DevOps Full-Stack assignment. The project delivers a notes application with a React frontend, FastAPI backend, and PostgreSQL database, packaged as Docker images and deployed to Kubernetes via Helm charts orchestrated by Helmfile. Terraform modules provision an Amazon EKS environment, while Minikube remains fully supported for local development.

```
                       +-----------------------+
                       |    notes.local.test   |
                       |   (NGINX Ingress)     |
                       +-----------+-----------+
                                   |
                     +-------------+-------------+
                     |                           |
                     v                           v
          +--------------------+      +---------------------+
          | frontend Service   |      | backend Service     |
          | (ClusterIP)        |      | (ClusterIP)         |
          +---------+----------+      +----------+----------+
                    |                            |
                    v                            v
           +-----------------+        +----------------------+
           | React + Nginx   |        | FastAPI + Uvicorn    |
           +--------+--------+        +----------+-----------+
                                    uses async SQLAlchemy
                                              |
                                              v
                                   +-----------------------+
                                   | PostgreSQL StatefulSet |
                                   | Persistent Volume      |
                                   +-----------------------+
```

## Repository Structure
- `apps/backend` – FastAPI application with async SQLAlchemy and PostgreSQL.
- `apps/frontend` – React single-page app built with Vite.
- `charts/` – Helm charts for `backend`, `frontend`, and `database`.
- `helmfile.yaml.gotmpl` – Helmfile orchestrating all charts for Minikube or EKS.
- `environments/` – Environment-specific overrides for Helmfile releases.
- `infra/terraform` – Terraform configuration to provision VPC + EKS on AWS.

## Prerequisites
- Docker 24+
- Node.js 20+
- Python 3.12+
- Helm 3.15+
- Helmfile 0.158+
- kubectl 1.29+
- Minikube (for local Kubernetes)
- AWS CLI + credentials (for EKS)
- Terraform 1.6+

## 1. Run Locally (without Kubernetes)
1. **Backend**
   ```bash
   cd apps/backend
   python -m venv .venv
   source .venv/bin/activate
   pip install -r requirements.txt
   export DATABASE_URL="sqlite+aiosqlite:///./dev.db"
   uvicorn app.main:app --reload --port 8000
   ```
2. **Frontend**
   ```bash
   cd apps/frontend
   npm install
   npm run dev -- --host 0.0.0.0 --port 5173
   ```
3. Visit `http://localhost:5173` and the frontend will proxy API calls to `localhost:8000` (configure Vite proxy in `vite.config.js` if needed).

## 2. Build Docker Images
```bash
# From repo root
minikube start --kubernetes-version=v1.29.0
minikube image build -t backend:dev ./apps/backend
minikube image build -t frontend:dev ./apps/frontend
```

For EKS or remote registries, build with Docker and push to ECR/GHCR:
```bash
docker build -t 123456789012.dkr.ecr.us-east-1.amazonaws.com/notes-backend:main ./apps/backend
docker build -t 123456789012.dkr.ecr.us-east-1.amazonaws.com/notes-frontend:main ./apps/frontend
# docker push ... (after aws ecr get-login-password)
```

## 3. Minikube Deployment via Helmfile
1. Ensure the Minikube images exist (`backend:dev`, `frontend:dev`).
2. Update `/etc/hosts` once:
   ```bash
   sudo sh -c 'sed -i ''"/notes\.local\.test/d"'' /etc/hosts'
   sudo sh -c 'echo "127.0.0.1 notes.local.test" >> /etc/hosts'
   ```
3. Deploy everything:
   ```bash
   cd /Users/doronsun/devops-fullstack
   helmfile -f helmfile.yaml.gotmpl -e minikube apply
   ```
4. Expose the ingress controller locally:
   ```bash
   kubectl -n ingress-nginx port-forward svc/ingress-nginx-controller 8080:80 >/tmp/ingpf.log 2>&1 &
   open "http://notes.local.test:8080/?v=$(date +%s)"
   ```
5. Smoke tests:
   ```bash
   curl -H "Host: notes.local.test" http://127.0.0.1:8080/api/healthz
   curl -H "Host: notes.local.test" http://127.0.0.1:8080/api/notes
   ```
6. Tear down:
   ```bash
   helmfile -f helmfile.yaml.gotmpl -e minikube destroy
   pkill -f "kubectl.*port-forward.*ingress-nginx-controller" || true
   ```

## 4. AWS EKS Deployment
### 4.1 Provision Infrastructure
```bash
cd infra/terraform
terraform init
terraform apply -var "cluster_name=notes-prod" -var "region=us-east-1"
```
Outputs include the kubeconfig and cluster metadata. Export them:
```bash
terraform output -raw kubeconfig > ~/.kube/config-notes
export KUBECONFIG=~/.kube/config-notes
```

### 4.2 Install Cluster Add-ons
1. **NGINX Ingress Controller** – will be installed by Helmfile (service type LoadBalancer via environment overrides).
2. **External Secrets Operator**
   ```bash
   helm repo add external-secrets https://charts.external-secrets.io
   helm install external-secrets external-secrets/external-secrets -n external-secrets --create-namespace
   ```
3. Create AWS Secrets Manager entries (`notes/database`, `notes/backend`).
4. Define `ExternalSecret` resources (examples under `environments/eks` section in README) to sync into Kubernetes secrets: `database-auth` and `backend-env`.

### 4.3 Deploy Application Stack
1. Update Helmfile overrides with your container registry URLs (see `environments/eks/backend.yaml` and `frontend.yaml`).
2. Apply releases:
   ```bash
   cd /Users/doronsun/devops-fullstack
   helmfile -f helmfile.yaml.gotmpl -e eks apply
   ```
3. Obtain the ingress address:
   ```bash
   kubectl -n ingress-nginx get svc ingress-nginx-controller -o wide
   ```
4. Configure DNS (`notes.example.com`) to point at the load balancer.
5. (Optional) Add TLS by creating a certificate and referencing it in `environments/eks/frontend.yaml` and `backend.yaml` (`tls` sections already present).

### 4.4 Clean Up
```bash
helmfile -f helmfile.yaml.gotmpl -e eks destroy
cd infra/terraform
terraform destroy
```

## 5. External Secrets Templates
Example `ExternalSecret` for the database password (EKS):
```yaml
apiVersion: external-secrets.io/v1beta1
kind: ExternalSecret
metadata:
  name: database-auth
  namespace: app
spec:
  refreshInterval: 1h
  secretStoreRef:
    name: aws-secrets-manager
    kind: ClusterSecretStore
  target:
    name: database-auth
  data:
    - secretKey: POSTGRES_USER
      remoteRef:
        key: notes/database
        property: username
    - secretKey: POSTGRES_PASSWORD
      remoteRef:
        key: notes/database
        property: password
    - secretKey: POSTGRES_DB
      remoteRef:
        key: notes/database
        property: database
```
A corresponding secret `backend-env` should expose `DATABASE_URL` for the backend chart (see `environments/eks/backend.yaml`).

## 6. Testing
- **Backend unit tests** (add more as needed):
  ```bash
  cd apps/backend
  pytest
  ```
- **API smoke tests** (after deployment):
  ```bash
  kubectl -n app run tmp --rm -it --image=curlimages/curl --restart=Never -- curl backend-backend:8000/api/healthz
  ```
- **Frontend**: run `npm test` once tests are added.

## 7. CI/CD (Stretch Goal)
- Suggested workflow: GitHub Actions pipeline with two jobs
  1. Build & push Docker images (`apps/backend`, `apps/frontend`).
  2. Deploy to EKS using `helmfile` with environment-specific values.
- Consider enabling `helmfile diff` + manual approval for production.

## 8. Troubleshooting
- `kubectl get events -n app --sort-by=.lastTimestamp`
- `kubectl logs -n ingress-nginx deploy/ingress-nginx-controller`
- `helmfile --log-level debug sync`
- Ensure `/etc/hosts` entries for local development remain in place.

## 9. Next Steps & Enhancements
- Add automated tests for the frontend (Cypress or Playwright).
- Extend Terraform to provision RDS instead of an in-cluster database.
- Add cert-manager + Let’s Encrypt for automatic TLS certificates.
- Wire up GitHub Actions for continuous delivery.

Enjoy building and shipping! 🎉
