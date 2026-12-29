import { print } from 'graphql'
import { getToken } from 'next-auth/jwt'
import { cookies } from 'next/headers'
import { NextResponse, type NextRequest } from 'next/server'
import { fetchCsrfTokenServer } from 'server/fetchCsrfTokenServer'
import { SyncDjangoSessionDocument } from 'types/__generated__/authQueries.generated'

/**
 * Sync the NextAuth (GitHub) session into a Django session, server-side.
 *
 * The GitHub access token lives only in the server-side JWT and is read here
 * via `getToken()`; it is never exposed to client JavaScript. The Django
 * `githubAuth` mutation sets the backend session cookie on its response,
 * which is forwarded verbatim to the browser.
 */
export async function POST(request: NextRequest) {
  const token = await getToken({ req: request, secret: process.env.NEXTAUTH_SECRET })
  const accessToken = token?.accessToken as string | undefined

  if (!accessToken) {
    return NextResponse.json({ message: 'Not authenticated', ok: false }, { status: 401 })
  }

  const graphqlUrl = process.env.NEXT_SERVER_GRAPHQL_URL
  if (!graphqlUrl) {
    return NextResponse.json(
      { message: 'GraphQL URL is not configured', ok: false },
      { status: 500 }
    )
  }

  const csrfToken =
    (await cookies()).get('csrftoken')?.value ?? (await fetchCsrfTokenServer().catch(() => ''))

  let backendResponse: Response
  try {
    backendResponse = await fetch(graphqlUrl, {
      body: JSON.stringify({
        query: print(SyncDjangoSessionDocument),
        variables: { accessToken },
      }),
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        Cookie: csrfToken ? `csrftoken=${csrfToken}` : '',
        'X-CSRFToken': csrfToken,
      },
      method: 'POST',
    })
  } catch {
    return NextResponse.json({ message: 'Django session sync failed', ok: false }, { status: 502 })
  }

  const payload = (await backendResponse.json().catch(() => null)) as {
    data?: {
      githubAuth?: { message?: string; ok?: boolean; user?: { isOwaspStaff?: boolean } | null }
    }
  } | null
  const githubAuth = payload?.data?.githubAuth

  if (!backendResponse.ok || !githubAuth) {
    return NextResponse.json({ message: 'Django session sync failed', ok: false }, { status: 502 })
  }

  const response = NextResponse.json({
    isOwaspStaff: githubAuth.user?.isOwaspStaff ?? false,
    message: githubAuth.message,
    ok: githubAuth.ok ?? false,
  })

  for (const cookie of backendResponse.headers.getSetCookie()) {
    response.headers.append('set-cookie', cookie)
  }

  return response
}
