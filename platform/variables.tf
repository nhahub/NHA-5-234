variable "region"        { default = "eu-north-1" }                                 # us-east-1 is blocked by an AWS Organizations SCP on this account
variable "key_name"      { default = "autodeployers-key-eu" }                       # EC2 key pair in eu-north-1 (saved as ~/.ssh/autodeployers-key-eu.pem)
variable "repo_url"      { default = "https://github.com/mohamed24gaber/AutoDeployers.git" }    # public repo the server clones
variable "instance_type" { default = "t3.small" }                                   # free-plan eligible, 2 GB RAM
variable "ssh_cidr"      { default = "0.0.0.0/0" }                                  # tighten to "YOUR.IP/32" if you can
