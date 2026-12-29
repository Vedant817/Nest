import { scrubUnsubscribeTokenFromUrl, scrubUnsubscribeTokens } from 'utils/sensitiveUrls'

describe('scrubUnsubscribeTokenFromUrl', () => {
  it('redacts the token segment', () => {
    expect(scrubUnsubscribeTokenFromUrl('https://nest.owasp.org/unsubscribe/abc-123')).toBe(
      'https://nest.owasp.org/unsubscribe/[redacted]'
    )
  })

  it('preserves query string and hash', () => {
    expect(scrubUnsubscribeTokenFromUrl('/unsubscribe/abc-123?from=email#top')).toBe(
      '/unsubscribe/[redacted]?from=email#top'
    )
  })

  it('redacts every occurrence', () => {
    expect(scrubUnsubscribeTokenFromUrl('/unsubscribe/a1 and /unsubscribe/b2')).toBe(
      '/unsubscribe/[redacted] and /unsubscribe/[redacted]'
    )
  })

  it('leaves unrelated URLs unchanged', () => {
    expect(scrubUnsubscribeTokenFromUrl('https://nest.owasp.org/projects')).toBe(
      'https://nest.owasp.org/projects'
    )
    expect(scrubUnsubscribeTokenFromUrl('/unsubscribe')).toBe('/unsubscribe')
    expect(scrubUnsubscribeTokenFromUrl('/unsubscribe-other/abc')).toBe('/unsubscribe-other/abc')
  })
})

describe('scrubUnsubscribeTokens', () => {
  it('scrubs nested objects and arrays', () => {
    const event = {
      breadcrumbs: [
        { data: { url: '/unsubscribe/secret-token' }, message: 'open /unsubscribe/t2' },
      ],
      request: { url: 'https://nest.owasp.org/unsubscribe/secret-token?x=1' },
    }

    expect(scrubUnsubscribeTokens(event)).toEqual({
      breadcrumbs: [
        {
          data: { url: '/unsubscribe/[redacted]' },
          message: 'open /unsubscribe/[redacted]',
        },
      ],
      request: { url: 'https://nest.owasp.org/unsubscribe/[redacted]?x=1' },
    })
  })

  it('passes through non-string primitives unchanged', () => {
    expect(scrubUnsubscribeTokens(42)).toBe(42)
    expect(scrubUnsubscribeTokens(null)).toBe(null)
    expect(scrubUnsubscribeTokens(true)).toBe(true)
  })

  it('does not mutate class instances', () => {
    class Custom {
      url = '/unsubscribe/secret-token'
    }
    const instance = new Custom()

    expect(scrubUnsubscribeTokens(instance)).toBe(instance)
  })
})
