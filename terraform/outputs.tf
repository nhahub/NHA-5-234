output "public_ip" {
  description = "Public IPv4 address of the Kubernetes worker."
  value       = aws_instance.this.public_ip
}
