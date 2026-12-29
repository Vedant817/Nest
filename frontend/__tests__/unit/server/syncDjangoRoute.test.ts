import { getToken } from 'next-auth/jwt'
import type { NextRequest } from 'next/server'

import { POST } from 'app/api/auth/sync-django/route'

jest.mock('next-auth/jwt', () => ({
  getToken: jest.fn(),
}))

jest.mock('next/headers', () => ({
  cookies: jest.fn(async () => ({
    get: (name: string) => (name === 'csrftoken' ? { value: 'csrf-from-cookie' } : undefined),
  })),
}))

jest.mock('server/fetchCsrfTokenServer', () => ({
  fetchCsrfTokenServer: jest.fn(async () => 'csrf-from-server'),
}))

// next/server cannot be imported in the Jest jsdom environment (its module
// init references web globals), so provide a minimal NextResponse double.
jest.mock('next/server', () => {
  class FakeHeaders {
    private readonly values = new Map<string, string>()

    append = (name: string, value: string) => {
      const existing = this.values.get(name)
      this.values.set(name, existing ? `${existing}, ${value}` : value)
    }

    get = (name: string) => this.values.get(name) ?? null
  }

  return {
    NextResponse: {
      json: (body: unknown, init?: { status?: number }) => ({
        headers: new FakeHeaders(),
        json: async () => body,
        status: init?.status ?? 200,
      }),
    },
  }
})

const mockGetToken = getToken as jest.Mock
const mockFetch = jest.fn()

const makeRequest = () => ({}) as unknown as NextRequest

const makeBackendResponse = (body: unknown, setCookies: string[] = []) =>
  ({
    headers: { getSetCookie: () => setCookies },
    json: async () => body,
    ok: true,
  }) as unknown as Response

describe('POST /api/auth/sync-django', () => {
  const originalFetch = globalThis.fetch
  const originalGraphqlUrl = process.env.NEXT_SERVER_GRAPHQL_URL

  beforeEach(() => {
    jest.clearAllMocks()
    process.env.NEXT_SERVER_GRAPHQL_URL = 'http://backend:8000/graphql/'
    globalThis.fetch = mockFetch
  })

  afterAll(() => {
    globalThis.fetch = originalFetch
    process.env.NEXT_SERVER_GRAPHQL_URL = originalGraphqlUrl
  })

  it('returns 401 without calling the backend when there is no access token', async () => {
    mockGetToken.mockResolvedValue(null)

    const response = await POST(makeRequest())

    expect(response.status).toBe(401)
    expect(mockFetch).not.toHaveBeenCalled()
  })

  it('syncs via the backend and forwards the Django session cookie', async () => {
    mockGetToken.mockResolvedValue({ accessToken: 'gh-token' })
    mockFetch.mockResolvedValue(
      makeBackendResponse(
        {
          data: {
            githubAuth: { message: 'ok', ok: true, user: { isOwaspStaff: true } },
          },
        },
        ['nest.session-id=abc123; Path=/; HttpOnly']
      )
    )

    const response = await POST(makeRequest())
    const body = (await response.json()) as { isOwaspStaff?: boolean; ok?: boolean }

    expect(response.status).toBe(200)
    expect(body).toMatchObject({ isOwaspStaff: true, ok: true })
    expect(response.headers.get('set-cookie')).toContain('nest.session-id=abc123')

    const [url, init] = mockFetch.mock.calls[0] as [string, RequestInit]
    expect(url).toBe('http://backend:8000/graphql/')
    expect(init.headers).toMatchObject({
      'Content-Type': 'application/json',
      Cookie: 'csrftoken=csrf-from-cookie',
      'X-CSRFToken': 'csrf-from-cookie',
    })
    expect(JSON.parse(init.body as string)).toMatchObject({
      variables: { accessToken: 'gh-token' },
    })
  })

  it('returns 502 when the backend sync fails', async () => {
    mockGetToken.mockResolvedValue({ accessToken: 'gh-token' })
    mockFetch.mockRejectedValue(new Error('connection refused'))

    const response = await POST(makeRequest())

    expect(response.status).toBe(502)
  })
})
