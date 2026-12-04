variable "region" {
  description = "AWS region for the application worker node."
  type        = string
  default     = "us-east-1"
}

variable "project_name" {
  description = "Name used for the worker instance and related resources."
  type        = string
}

variable "environment" {
  description = "Environment tag for the worker instance."
  type        = string
}

variable "instance_type" {
  description = "EC2 instance type for the lightweight Kubernetes worker."
  type        = string
  default     = "t3.micro"
}

variable "public_key_path" {
  description = "Path to the public SSH key used by the worker instance."
  type        = string
}

variable "allowed_cidr" {
  description = "Trusted administrator IPv4 CIDR allowed to SSH and access the Kubernetes API. Use your public IP with /32."
  type        = string
  validation {
    condition     = can(regex("^[0-9.]+/[0-9]+$", var.allowed_cidr)) && can(cidrhost(var.allowed_cidr, 0)) && var.allowed_cidr != "0.0.0.0/0"
    error_message = "allowed_cidr must be a valid, restricted CIDR and must not be 0.0.0.0/0."
  }
}

variable "app_ingress_cidr" {
  description = "CIDR allowed to access application NodePorts. 0.0.0.0/0 makes deployed apps publicly reachable."
  type        = string
  default     = "0.0.0.0/0"
  validation {
    condition     = can(regex("^[0-9.]+/[0-9]+$", var.app_ingress_cidr)) && can(cidrhost(var.app_ingress_cidr, 0))
    error_message = "app_ingress_cidr must be a valid IPv4 CIDR."
  }
}
