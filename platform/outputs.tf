output "dashboard_url" { value = "http://${aws_eip.control.public_ip}" }
output "ssh_command"   { value = "ssh -i ~/.ssh/${var.key_name}.pem ubuntu@${aws_eip.control.public_ip}" }
