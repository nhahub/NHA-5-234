variable "region"        { default = "us-east-1" }
variable "key_name"      { default = "autodeployers-key" }                          # the EC2 key pair you already created
variable "repo_url"      { default = "https://github.com/nhahub/NHA-5-234.git" }    # public repo the server clones
variable "instance_type" { default = "t3.small" }                                   # free-plan eligible, 2 GB RAM
variable "ssh_cidr"      { default = "0.0.0.0/0" }                                  # tighten to "YOUR.IP/32" if you can
