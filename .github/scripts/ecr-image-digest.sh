#!/usr/bin/env bash

set -euo pipefail

usage() {
  echo "Usage: $0 <account>.dkr.ecr.<region>.amazonaws.com/<repo>:<tag>" >&2
  echo "       $0 <account>.dkr.ecr.<region>.amazonaws.com/<repo>@<digest>" >&2
  exit 1
}

[[ $# -eq 1 ]] || usage

image=$1

if [[ ! "$image" =~ ^([0-9]{12})\.dkr\.ecr\.([a-z0-9-]+)\.amazonaws\.com/ ]]; then
  echo "::error::Invalid ECR image reference: ${image}" >&2
  exit 1
fi

registry_id="${BASH_REMATCH[1]}"
region="${BASH_REMATCH[2]}"
registry_prefix="${registry_id}.dkr.ecr.${region}.amazonaws.com/"

if [[ "$image" == *"@sha256:"* ]]; then
  repo="${image%@*}"
  digest_ref="${image##*@}"

  if [[ ! "$digest_ref" =~ ^sha256:[0-9a-f]{64}$ ]]; then
    echo "::error::Invalid ECR digest reference: ${image}" >&2
    exit 1
  fi

  image_id="imageDigest=${digest_ref}"
elif [[ "$image" == *":"* ]]; then
  repo="${image%:*}"
  tag="${image##*:}"

  if [[ -z "$tag" ]]; then
    echo "::error::Invalid ECR image reference: ${image}" >&2
    exit 1
  fi

  image_id="imageTag=${tag}"
else
  echo "::error::Invalid ECR image reference: ${image}" >&2
  exit 1
fi

repo_name="${repo#"$registry_prefix"}"

if [[ -z "$repo_name" || "$repo_name" == "$repo" ]]; then
  echo "::error::Invalid ECR image reference: ${image}" >&2
  exit 1
fi

digest=$(
  aws ecr batch-get-image \
    --registry-id "$registry_id" \
    --region "$region" \
    --repository-name "$repo_name" \
    --image-ids "$image_id" \
    --query 'images[0].imageId.imageDigest' \
    --output text
)

if [[ -z "$digest" || "$digest" == "None" ]]; then
  echo "::error::Image not found in ECR: ${image} (repository: ${repo_name}, image id: ${image_id})" >&2
  exit 1
fi

echo "$digest"
