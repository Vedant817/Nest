import { addToast } from '@heroui/toast'
import { useSession, signOut } from 'next-auth/react'
import { useEffect, useState } from 'react'
import { ExtendedSession } from 'types/auth'

const SYNC_STATUS_KEY = 'django_session_synced'

export const useDjangoSession: () => {
  isSyncing: boolean
  session?: ExtendedSession
  status: string
} = () => {
  const { data: session, status, update } = useSession()
  const [isSyncing, setIsSyncing] = useState(false)

  useEffect(() => {
    if (status === 'unauthenticated') {
      sessionStorage.removeItem(SYNC_STATUS_KEY)
      return
    }

    const shouldSync = status === 'authenticated' && !sessionStorage.getItem(SYNC_STATUS_KEY)

    if (shouldSync) {
      setIsSyncing(true)

      // The GitHub access token never reaches client JavaScript: the sync runs
      // in a server route handler that reads it from the NextAuth JWT and
      // forwards the Django session cookie set by the backend response.
      fetch('/api/auth/sync-django', { credentials: 'same-origin', method: 'POST' })
        .then(async (response) => {
          const data = (await response.json().catch(() => null)) as {
            isOwaspStaff?: boolean
            message?: string
            ok?: boolean
          } | null

          if (response.ok && data?.ok) {
            sessionStorage.setItem(SYNC_STATUS_KEY, 'true')
            update({
              user: {
                ...session.user,
                isOwaspStaff: data.isOwaspStaff,
              },
            }).then(() => {})
          } else {
            signOut() // Invalidate Next.js session if not ok.
            addToast({
              color: 'danger',
              description: data?.message,
              shouldShowTimeoutProgress: true,
              timeout: 4000,
              title: 'Authentication Failed',
              variant: 'bordered',
            })
          }
        })
        .catch(() => {
          addToast({
            color: 'danger',
            description: 'Failed to sign in with GitHub',
            shouldShowTimeoutProgress: true,
            timeout: 4000,
            title: 'Authentication Failed',
            variant: 'bordered',
          })
        })
        .finally(() => {
          setIsSyncing(false)
        })
    }
  }, [status, session, update])

  return {
    isSyncing: isSyncing || status === 'loading',
    session: session as ExtendedSession,
    status: status,
  }
}
