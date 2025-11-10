# Architecture Overview

## System Context
```mermaid
C4Context
  title Notes Platform Context Diagram
  Enterprise_Boundary(us, "User Environment") {
    Person(end_user, "End User", "Creates and reviews notes")
  }
  Enterprise_Boundary(k8s, "Kubernetes Cluster") {
    System_Boundary(app_ns, "app namespace") {
      System(spa, "Frontend SPA", "React + Vite served via NGINX")
      System(api, "Backend API", "FastAPI service, async SQLAlchemy")
      SystemDb(db, "PostgreSQL", "StatefulSet with persistent volume")
    }
    System_Boundary(ing_ns, "ingress-nginx namespace") {
      System(ingress, "NGINX Ingress Controller", "Routes public traffic into cluster")
    }
  }
  Rel(end_user, ingress, "HTTPS", "notes.example.com")
  Rel(ingress, spa, "Route /")
  Rel(ingress, api, "Route /api")
  Rel(api, db, "postgres://")
```

## Kubernetes Logical Architecture
```mermaid
flowchart LR
  subgraph Ingress
    IC[ingress-nginx-controller]
  end
  subgraph Namespace: app
    FE[Deployment\nfrontend]
    BESvc[Service\nfrontend]
    BE[Deployment\nbackend]
    BESvc2[Service\nbackend]
    DB[StatefulSet\ndatabase]
    DBSvc((Headless Service\ndatabase))
  end

  IC -->|/| BESvc
  IC -->|/api| BESvc2
  BESvc --> FE
  BESvc2 --> BE
  BE -->|DATABASE_URL| DB
  DB -->|PersistentVolumeClaim| PV[(PersistentVolume)]
```

## Deployment Workflow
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
  CI->>Git: helmfile diff (approval)
  CI->>K8s: helmfile apply (backend, frontend, database)
  K8s->>Dev: Deployment status & health checks
```

## Infrastructure Stack (Terraform)
```mermaid
flowchart TB
  subgraph AWS
    VPC[Custom VPC\nterraform-aws-modules/vpc]
    IGW[Internet Gateway]
    NAT[NAT Gateway]
    subgraph Subnets
      Pub1[Public Subnet A]
      Pub2[Public Subnet B]
      Priv1[Private Subnet A]
      Priv2[Private Subnet B]
    end
    EKSCluster[EKS Cluster\nterraform-aws-modules/eks]
    MNG[EKS Managed Node Group]
    OIDC[OIDC Provider]
  end

  VPC --> IGW
  VPC --> NAT
  VPC --> Pub1
  VPC --> Pub2
  VPC --> Priv1
  VPC --> Priv2
  Priv1 & Priv2 --> EKSCluster
  EKSCluster --> MNG
  EKSCluster --> OIDC
```

## Secrets Management Flow
```mermaid
sequenceDiagram
  participant AWSSecrets as AWS Secrets Manager
  participant ESO as External Secrets Operator
  participant K8s as Kubernetes API
  participant Backend as backend Deployment

  AWSSecrets--) ESO: notes/database credentials
  AWSSecrets--) ESO: notes/backend DATABASE_URL
  ESO->>K8s: Create Secret database-auth
  ESO->>K8s: Create Secret backend-env
  Backend->>K8s: Mount env from Secret
```

---

### Key Design Principles
- **Immutable infrastructure** – Containers built once and promoted via tags.
- **Configuration isolation** – Helm values per environment under `environments/`.
- **Security posture** – Database credentials injected via External Secrets on EKS.
- **Portability** – Minikube parity ensures features are validated before cloud promotion.

### Future Enhancements
- Codify CI/CD pipeline (GitHub Actions) mirroring the sequence diagram.
- Add observability stack (Prometheus, Grafana) as optional Helmfile releases.
- Integrate cert-manager for automated TLS issuance.
