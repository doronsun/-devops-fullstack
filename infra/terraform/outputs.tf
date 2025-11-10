output "cluster_name" {
  description = "EKS cluster name"
  value       = module.eks.cluster_name
}

output "cluster_endpoint" {
  description = "API server endpoint"
  value       = module.eks.cluster_endpoint
}

output "cluster_oidc_provider_arn" {
  description = "ARN of the cluster OIDC provider"
  value       = module.eks.oidc_provider_arn
}

output "kubeconfig" {
  description = "Rendered kubeconfig for kubectl access"
  value       = module.eks.kubeconfig
  sensitive   = true
}

output "vpc_id" {
  description = "ID of the provisioned VPC"
  value       = module.vpc.vpc_id
}
