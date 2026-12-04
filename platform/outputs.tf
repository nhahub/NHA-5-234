output "dashboard_url" {
  description = "HTTP dashboard URL; access is restricted by dashboard_cidr."
  value       = "http://${aws_eip.control.public_ip}"
}

output "ssh_command" {
  description = "SSH command for the control-plane instance."
  value       = "ssh -i ~/.ssh/${var.key_name}.pem ubuntu@${aws_eip.control.public_ip}"
}
