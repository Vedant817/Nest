import { generateMetadata } from 'app/certificates/[certificateId]/layout'
import { getApolloClient } from 'server/apolloClient'

jest.mock('server/apolloClient', () => ({
  getApolloClient: jest.fn(),
}))

const mockQuery = jest.fn()
;(getApolloClient as jest.Mock).mockResolvedValue({ query: mockQuery })

const params = Promise.resolve({ certificateId: 'F9DD2BJ9ZYXW' })

describe('CertificateVerificationLayout generateMetadata', () => {
  afterEach(() => {
    jest.clearAllMocks()
  })

  it('returns certificate metadata with a canonical URL when the certificate exists', async () => {
    mockQuery.mockResolvedValue({
      data: {
        certificate: { githubUser: { login: 'testuser', name: 'Test User' } },
      },
    })

    const metadata = await generateMetadata({ params })

    expect(metadata.title).toBe("Test User's Certificate Verification – OWASP Nest")
    expect(metadata.alternates?.canonical).toBe('https://nest.owasp.org/certificates/F9DD2BJ9ZYXW')
  })

  it('marks an unknown certificate ID as noindex without a canonical URL', async () => {
    mockQuery.mockResolvedValue({ data: { certificate: null } })

    await expect(generateMetadata({ params })).resolves.toEqual({
      robots: { index: false, follow: false },
    })
  })

  it('returns empty metadata without noindex when the lookup fails', async () => {
    const consoleSpy = jest.spyOn(console, 'error').mockImplementation(() => {})
    mockQuery.mockRejectedValue(new Error('Network error'))

    await expect(generateMetadata({ params })).resolves.toEqual({})
    expect(consoleSpy).toHaveBeenCalled()

    consoleSpy.mockRestore()
  })
})
