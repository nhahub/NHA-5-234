# The "control server": runs the dashboard + backend + Terraform/Ansible/Docker/kubectl on AWS,
# so nothing has to run on your laptop. It then creates a second server (k3s) for the apps it deploys.
terraform {
  required_providers {
    aws = { source = "hashicorp/aws", version = "~> 5.0" }
  }
}

provider "aws" { region = var.region }

data "aws_ami" "ubuntu" {
  most_recent = true
  owners      = ["099720109477"] # Canonical
  filter {
    name   = "name"
    values = ["ubuntu/images/hvm-ssd-gp3/ubuntu-noble-24.04-amd64-server-*"]
  }
}

resource "aws_security_group" "control" {
  name        = "autodeployers-control-sg"
  description = "SSH + dashboard"

  ingress {
    from_port   = 22
    to_port     = 22
    protocol    = "tcp"
    cidr_blocks = [var.ssh_cidr]
  }
  ingress {
    from_port   = 80
    to_port     = 80
    protocol    = "tcp"
    cidr_blocks = ["0.0.0.0/0"]
  }
  egress {
    from_port   = 0
    to_port     = 0
    protocol    = "-1"
    cidr_blocks = ["0.0.0.0/0"]
  }
}

resource "aws_instance" "control" {
  ami                    = data.aws_ami.ubuntu.id
  instance_type          = var.instance_type
  key_name               = var.key_name
  vpc_security_group_ids = [aws_security_group.control.id]
  user_data              = replace(file("${path.module}/userdata.sh"), "__REPO_URL__", var.repo_url)

  root_block_device {
    volume_size = 25
    volume_type = "gp3"
  }

  tags = { Name = "autodeployers-control", ManagedBy = "autodeployers" }
}

# Fixed address, so the link stays the same after a stop/start.
resource "aws_eip" "control" {
  instance = aws_instance.control.id
  domain   = "vpc"
}
