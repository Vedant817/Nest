import type { Session } from 'next-auth'

export type ExtendedProfile = {
  isLeader?: boolean
  isChapterLeader?: boolean
  login: string
}

export type ExtendedSession = Session & {
  // Note: the GitHub access token is deliberately not exposed on the client
  // session; it stays server-side in the JWT (see app/api/auth/sync-django).
  user?: Session['user'] & {
    email?: string
    expires?: string
    image?: string
    isAdmin?: boolean
    isLeader?: boolean
    isChapterLeader?: boolean
    isMentee?: boolean
    isMentor?: boolean
    isOwaspStaff?: boolean
    login?: string
    name?: string
  }
}

export function hasExtendedUser(session: Session | null): session is Session & {
  user: {
    login?: string
    isLeader?: boolean
    isMentor?: boolean
  }
} {
  return !!session && !!session.user
}
