# The control server hosts the dashboard/API and runs the deployment toolchain.
terraform {
  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 5.0"
    }
  }
}

provider "aws" {
  region = var.region
}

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
  description = "Restricted SSH and dashboard access"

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
    cidr_blocks = [var.dashboard_cidr]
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

  metadata_options {
    http_endpoint = "enabled"
    http_tokens   = "required"
  }

  root_block_device {
    encrypted   = true
    volume_size = 25
    volume_type = "gp3"
  }

  tags = {
    Name      = "autodeployers-control"
    ManagedBy = "autodeployers"
  }
}

# Fixed address, so the dashboard link stays stable after a stop/start.
resource "aws_eip" "control" {
  instance = aws_instance.control.id
  domain   = "vpc"
}
