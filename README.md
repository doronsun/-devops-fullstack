# DevOps Full-Stack Deployment

> **Executive summary** – Production-grade reference implementation for a full-stack notes application. Includes frontend, backend, and database services packaged into Docker images, deployed with Helm/Helmfile, and provisioned on AWS EKS via Terraform, with first-class local parity on Minikube.

---

## 📦 Deliverables
- **Application code** – React SPA (`apps/frontend`) + FastAPI backend (`apps/backend`) + PostgreSQL database.
- **Containerization** – Dockerfiles per service; reproducible builds for local or remote registries.
- **Kubernetes manifests** – Helm charts for each component under `charts/`.
- **Environment orchestration** – Templated `helmfile.yaml.gotmpl` with overrides in `environments/{minikube,eks}`.
- **Infrastructure-as-Code** – Terraform blueprint for VPC + EKS under `infra/terraform`.
- **Documentation** – Detailed architecture notebook in `docs/architecture.md` with Mermaid diagrams.

---

## 🖼️ Architecture at a Glance
- High-level diagrams, deployment flow, and secrets management lives in [`docs/architecture.md`](docs/architecture.md).
- Excerpt – system context:

```mermaid
C4Context
  title Notes Platform Context Diagram
  Enterprise_Boundary(us, "User Environment") {
    Person(end_user, "End User", "Creates and reviews notes")
  }
  Enterprise_Boundary(k8s, "Kubernetes Cluster") {
    System_Boundary(app_ns, "app namespace") {
      System(spa, "Frontend SPA", "React + Vite served via NGINX")
      System(api, "Backend API", "FastAPI service")
      SystemDb(db, "PostgreSQL", "StatefulSet with persistent volume")
    }
    System_Boundary(ing_ns, "ingress-nginx namespace") {
      System(ingress, "NGINX Ingress Controller", "Routes public traffic")
    }
  }
  Rel(end_user, ingress, "HTTPS", "notes.example.com")
  Rel(ingress, spa, "Route /")
  Rel(ingress, api, "Route /api")
  Rel(api, db, "postgres://")
```

---

## 🗂️ Repository Layout
| Path | Description |
|------|-------------|
| `apps/backend` | FastAPI service with async SQLAlchemy + PostgreSQL |
| `apps/frontend` | React SPA, built with Vite and served via NGINX |
| `charts/*` | Helm charts (backend, frontend, database) with configurable values |
| `environments/` | Environment-specific values for Helmfile (Minikube vs EKS) |
| `helmfile.yaml.gotmpl` | Helmfile coordinating all services + ingress-nginx |
| `infra/terraform` | Terraform modules to provision an EKS cluster and VPC |
| `docs/` | Architecture diagrams and supplemental documentation |

---

## 🚀 Local Development (No Kubernetes)
1. **Backend API**
   ```bash
   cd apps/backend
   python -m venv .venv
   source .venv/bin/activate
   pip install -r requirements.txt
   export DATABASE_URL="sqlite+aiosqlite:///./dev.db"
   uvicorn app.main:app --reload --port 8000
   ```
2. **Frontend SPA**
   ```bash
   cd apps/frontend
   npm install
   npm run dev -- --host 0.0.0.0 --port 5173
   ```
3. Browse to `http://localhost:5173` – configure Vite proxy if you want API calls to hit `localhost:8000`.

---

## 🐳 Building Containers
```bash
# Backend
docker build -t backend:dev ./apps/backend

# Frontend
docker build -t frontend:dev ./apps/frontend
```

> **Tip**: For Minikube, run `minikube image build` to avoid pushing images. For EKS, tag with your ECR registry (see environment overrides).

---

## ☸️ Kubernetes via Helmfile
### 1. Minikube (local parity)
```bash
minikube start --kubernetes-version=v1.29.0
minikube image build -t backend:dev ./apps/backend
minikube image build -t frontend:dev ./apps/frontend

# Update hosts file once
sudo sh -c 'sed -i ''"/notes\.local\.test/d"'' /etc/hosts'
sudo sh -c 'echo "127.0.0.1 notes.local.test" >> /etc/hosts'

# Deploy
helmfile -f helmfile.yaml.gotmpl -e minikube apply
kubectl -n ingress-nginx port-forward svc/ingress-nginx-controller 8080:80 >/tmp/ingpf.log 2>&1 &
open "http://notes.local.test:8080/?v=$(date +%s)"
```
Health checks:
```bash
curl -H "Host: notes.local.test" http://127.0.0.1:8080/api/healthz
curl -H "Host: notes.local.test" http://127.0.0.1:8080/api/notes
```
Destroy:
```bash
helmfile -f helmfile.yaml.gotmpl -e minikube destroy
pkill -f "kubectl.*port-forward.*ingress-nginx-controller" || true
```

### 2. Amazon EKS (production-grade)
1. **Provision infrastructure** (see next section).
2. Tag images & push to registry referenced in `environments/eks/*.yaml`.
3. Configure AWS Secrets Manager entries (`notes/database`, `notes/backend`).
4. Install External Secrets Operator.
5. Deploy:
   ```bash
   helmfile -f helmfile.yaml.gotmpl -e eks apply
   ```
6. Point DNS (`notes.example.com`) to the load balancer (`kubectl -n ingress-nginx get svc ingress-nginx-controller`).

---

## 🌐 Terraform – Infrastructure Blueprint
```bash
cd infra/terraform
terraform init
terraform apply -var "cluster_name=notes-prod" -var "region=us-east-1"
```
Outputs include kubeconfig, cluster endpoint, VPC ID, and the OIDC provider ARN. Review the accompanying diagrams in [`docs/architecture.md`](docs/architecture.md#infrastructure-stack-terraform).

Cleanup:
```bash
terraform destroy
```

---

## 🔐 Secrets & Config Management
| Environment | Mechanism |
|-------------|-----------|
| Minikube | Static secrets rendered from Helm values (never for production) |
| EKS | External Secrets Operator pulls credentials from AWS Secrets Manager into Kubernetes secrets (`database-auth`, `backend-env`) |

Example external secret (database credentials):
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
      remoteRef: { key: notes/database, property: username }
    - secretKey: POSTGRES_PASSWORD
      remoteRef: { key: notes/database, property: password }
    - secretKey: POSTGRES_DB
      remoteRef: { key: notes/database, property: database }
```

---

## 🔁 CI/CD Blueprint (Stretch Goal)
```mermaid
sequenceDiagram
  actor Dev as Developer
  participant Git as GitHub
  participant CI as CI/CD Pipeline
  participant ECR as Container Registry
  participant K8s as Kubernetes

  Dev->>Git: git push main
  Git->>CI: Trigger workflow
  CI->>ECR: Build & push backend:tag
  CI->>ECR: Build & push frontend:tag
  CI->>Git: helmfile diff (manual approval)
  CI->>K8s: helmfile apply
  K8s->>Dev: Deployment status
```
Suggested GitHub Actions workflow steps:
1. `lint` – run `helmfile lint`, `pytest`, frontend tests.
2. `build` – build & push Docker images to ECR/GHCR.
3. `deploy` – use `helmfile diff` for preview, require approval, then `helmfile apply`.

---

## ✅ Testing Matrix
| Layer | Command |
|-------|---------|
| Backend unit tests | `cd apps/backend && pytest` |
| API smoke from cluster | `kubectl -n app run tmp --rm -it --image=curlimages/curl --restart=Never -- curl backend-backend:8000/api/healthz` |
| Frontend (add tests) | `npm test` |
| Helm charts | `helm lint charts/<name>` |
| Helmfile | `helmfile -f helmfile.yaml.gotmpl -e <env> lint` |

---

## ⚠️ Troubleshooting
- `kubectl get events -n app --sort-by=.lastTimestamp`
- `kubectl logs -n ingress-nginx deploy/ingress-nginx-controller`
- `helmfile --log-level debug diff`
- Verify `/etc/hosts` on local workstation for `notes.local.test`
- Ensure AWS IAM permissions allow EKS/Terraform actions

---

## 🛣️ Roadmap & Enhancements
- Add observability stack (Prometheus/Grafana) as optional Helmfile releases.
- Bake automated TLS (cert-manager + Let’s Encrypt) into EKS environment overrides.
- Introduce database migrations & backup strategy.
- Expand CI/CD pipeline template (GitHub Actions) into repo.
- Integrate automated frontend testing (Playwright/Cypress). 

---

## 📚 References
- [`docs/architecture.md`](docs/architecture.md)
- `infra/terraform` module documentation comments
- Helm charts under `charts/` with inline guidance

Enjoy building and shipping! 🎉
