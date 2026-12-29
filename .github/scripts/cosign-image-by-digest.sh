set -euo pipefail

usage() {
  echo "Usage: $0 sign|verify <account>.dkr.ecr.<region>.amazonaws.com/<repo>:<tag>" >&2
  echo "       $0 sign|verify <account>.dkr.ecr.<region>.amazonaws.com/<repo>@<digest>" >&2
  exit 1
}

[[ $# -eq 2 ]] || usage

command=$1
image=$2

case "$command" in
  sign | verify) ;;
  *) usage ;;
esac

if [[ "$image" == *"@sha256:"* ]]; then
  repo="${image%@*}"
elif [[ "$image" == *":"* ]]; then
  repo="${image%:*}"
else
  echo "::error::Invalid ECR image reference: ${image}" >&2
  exit 1
fi

repo_name="${repo#*.amazonaws.com/}"

if [[ -z "$repo_name" || "$repo_name" == "$repo" ]]; then
  echo "::error::Invalid ECR image reference: ${image}" >&2
  exit 1
fi

digest=$(bash "$(dirname "${BASH_SOURCE[0]}")/ecr-image-digest.sh" "$image")

image_by_digest="${repo}@${digest}"
echo "Using image digest reference: ${image_by_digest}"

case "$command" in
  sign)
    cosign sign --yes "$image_by_digest"
    cosign verify "$image_by_digest"
    ;;
  verify)
    cosign verify "$image_by_digest"
    ;;
esac
