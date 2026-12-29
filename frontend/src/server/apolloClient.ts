import { ApolloClient, InMemoryCache, HttpLink } from '@apollo/client'
import { setContext } from '@apollo/client/link/context'
import { cookies } from 'next/headers'
import { cache } from 'react'
import { fetchCsrfTokenServer } from 'server/fetchCsrfTokenServer'

async function createApolloClient() {
  const authLink = setContext(async (_, { headers }) => {
    const cookieValue = await getCsrfTokenOnServer()
    const csrfToken = cookieValue
    return {
      headers: {
        ...headers,
        'X-CSRFToken': csrfToken ?? '',
        Cookie: csrfToken ? `csrftoken=${csrfToken}` : '',
      },
    }
  })
  const httpLink = new HttpLink({
    credentials: 'same-origin',
    uri: process.env.NEXT_SERVER_GRAPHQL_URL,
  })

  return new ApolloClient({
    cache: new InMemoryCache(),
    link: authLink.concat(httpLink),
    ssrMode: true,
  })
}

// This is a no-op Apollo client for end-to-end tests.
const noopApolloClient = {
  mutate: async () => ({ data: null }),
  query: async () => ({ data: null }),
}

/**
 * Get the Apollo client for the current server request.
 *
 * React `cache()` memoizes the client within a single request only, so every
 * request gets a fresh cache: responses never leak across requests or users,
 * and cached data can never go stale for the lifetime of the process (as it
 * did with the previous module-level singleton client).
 */
export const getApolloClient = cache(async () => {
  return process.env.NEXT_SERVER_DISABLE_SSR === 'true'
    ? noopApolloClient
    : await createApolloClient()
})

export const getCsrfTokenOnServer = async () => {
  const cookieStore = await cookies()
  const csrfCookie = cookieStore.get('csrftoken')

  return csrfCookie ? csrfCookie.value : await fetchCsrfTokenServer()
}
