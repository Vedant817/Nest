import * as Sentry from '@sentry/nextjs'
import { SENTRY_DSN, ENVIRONMENT, RELEASE_VERSION } from 'utils/env.client'
import { scrubUnsubscribeTokens } from 'utils/sensitiveUrls'

Sentry.init({
  beforeSend: (event) => scrubUnsubscribeTokens(event),
  dsn: SENTRY_DSN || '',
  enabled: !!SENTRY_DSN,
  environment: (ENVIRONMENT ?? 'local').toLowerCase(),
  release: RELEASE_VERSION,
  replaysOnErrorSampleRate: 0.5,
  replaysSessionSampleRate: 0.5,
  tracesSampleRate: 0.5,
})
