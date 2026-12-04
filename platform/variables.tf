variable "region" {
  description = "AWS region for the control-plane server."
  type        = string
  default     = "us-east-1"
}

variable "key_name" {
  description = "Existing EC2 key pair name used to access the control-plane server."
  type        = string
  default     = "autodeployers-key"
}

variable "repo_url" {
  description = "Public Git repository cloned during first boot."
  type        = string
  default     = "https://github.com/nhahub/NHA-5-234.git"
}

variable "instance_type" {
  description = "EC2 instance type for the control-plane server."
  type        = string
  default     = "t3.small"
}

variable "ssh_cidr" {
  description = "Trusted administrator IPv4 CIDR allowed to SSH to the control-plane server. Use your public IP with /32."
  type        = string
  validation {
    condition     = can(regex("^[0-9.]+/[0-9]+$", var.ssh_cidr)) && can(cidrhost(var.ssh_cidr, 0)) && var.ssh_cidr != "0.0.0.0/0"
    error_message = "ssh_cidr must be a valid, restricted CIDR and must not be 0.0.0.0/0."
  }
}

variable "dashboard_cidr" {
  description = "IPv4 CIDR allowed to access the HTTP dashboard. Restrict this to your trusted IP until HTTPS is configured."
  type        = string
  validation {
    condition     = can(regex("^[0-9.]+/[0-9]+$", var.dashboard_cidr)) && can(cidrhost(var.dashboard_cidr, 0)) && var.dashboard_cidr != "0.0.0.0/0"
    error_message = "dashboard_cidr must be a valid, restricted CIDR and must not be 0.0.0.0/0."
  }
}
