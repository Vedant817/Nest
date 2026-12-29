import * as Sentry from '@sentry/nextjs'
import posthog from 'posthog-js'
import {
  ENVIRONMENT,
  POSTHOG_HOST,
  POSTHOG_KEY,
  RELEASE_VERSION,
  SENTRY_DSN,
} from 'utils/env.client'
import { scrubUnsubscribeTokens } from 'utils/sensitiveUrls'

Sentry.init({
  beforeSend: (event) => scrubUnsubscribeTokens(event),
  debug: false,
  dsn: SENTRY_DSN,
  environment: (ENVIRONMENT ?? 'local').toLowerCase(),
  integrations: [
    Sentry.browserTracingIntegration,
    Sentry.replayIntegration({
      beforeAddRecordingEvent: (event) => scrubUnsubscribeTokens(event),
    }),
  ],
  release: RELEASE_VERSION,
  replaysOnErrorSampleRate: 0.5,
  replaysSessionSampleRate: 0.5,
})

if (POSTHOG_KEY) {
  posthog.init(POSTHOG_KEY, {
    /* eslint-disable @typescript-eslint/naming-convention */
    api_host: POSTHOG_HOST ?? 'https://us.i.posthog.com',
    before_send: (event) => {
      if (!event) return null
      event.properties = scrubUnsubscribeTokens(event.properties)
      return event
    },
    capture_pageview: 'history_change',
    defaults: '2025-11-30',
    person_profiles: 'identified_only',
    /* eslint-enable @typescript-eslint/naming-convention */
  })
}

export const onRouterTransitionStart = Sentry.captureRouterTransitionStart
