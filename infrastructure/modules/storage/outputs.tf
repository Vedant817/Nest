output "fixtures_read_only_policy_arn" {
  description = "The ARN of the fixtures read-only IAM policy."
  value       = aws_iam_policy.fixtures_read_only.arn
}

output "fixtures_s3_bucket_arn" {
  description = "The ARN of the S3 bucket for fixtures."
  value       = module.fixtures_bucket.arn
}

output "fixtures_s3_bucket_name" {
  description = "The name of the S3 bucket for fixtures."
  value       = module.fixtures_bucket.bucket.id
}

output "shared_data_bucket_name" {
  description = "The name of the global shared public data S3 bucket (e.g. nest.dump)."
  value       = one(module.shared_data_bucket[*].bucket_id)
}

output "static_read_only_policy_arn" {
  description = "The ARN of the static files read-only IAM policy."
  value       = aws_iam_policy.static_read_only.arn
}

output "static_collectstatic_policy_arn" {
  description = "The ARN of the static files collectstatic (write without delete) IAM policy."
  value       = aws_iam_policy.static_collectstatic.arn
}

output "static_s3_bucket_name" {
  description = "The name of the S3 bucket for static files."
  value       = module.static_bucket.bucket.id
}
