// Unsubscribe links carry a bearer token in the URL path
// (/unsubscribe/<token>). That token must never be sent to analytics or
// error-reporting vendors, where anyone with project access could replay it
// to unsubscribe arbitrary users.

const UNSUBSCRIBE_TOKEN_PATTERN = /\/unsubscribe\/[^/?#\s]+/g

export const scrubUnsubscribeTokenFromUrl = (url: string): string =>
  url.replace(UNSUBSCRIBE_TOKEN_PATTERN, '/unsubscribe/[redacted]')

export const scrubUnsubscribeTokens = <T>(value: T): T => {
  if (typeof value === 'string') {
    return scrubUnsubscribeTokenFromUrl(value) as T
  }

  if (Array.isArray(value)) {
    return value.map((item) => scrubUnsubscribeTokens(item)) as T
  }

  if (value !== null && typeof value === 'object') {
    const prototype = Object.getPrototypeOf(value) as unknown
    if (prototype !== Object.prototype && prototype !== null) {
      return value
    }

    return Object.fromEntries(
      Object.entries(value).map(([key, entry]) => [key, scrubUnsubscribeTokens(entry)])
    ) as T
  }

  return value
}
