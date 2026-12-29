import { type ClassValue, clsx } from 'clsx'
import dayjs from 'dayjs'
import relativeTime from 'dayjs/plugin/relativeTime'
import { FaGlobe } from 'react-icons/fa6'
import { twMerge } from 'tailwind-merge'
import { fetchCsrfToken } from 'server/fetchCsrfToken'

import type { Chapter } from 'types/chapter'
import type { Committee } from 'types/committee'
import type { Icon } from 'types/icon'
import type { Issue } from 'types/issue'
import type { Project } from 'types/project'
import { IconKeys, ICONS, urlMappings } from 'utils/data'

dayjs.extend(relativeTime)

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

type ProjectType = Project | Issue | Committee | Chapter

export const getFilteredIcons = (project: ProjectType, params: string[]): Icon => {
  const filteredIcons = params.reduce((acc: Icon, key) => {
    if (ICONS[key as IconKeys] && project[key as keyof typeof project] !== undefined) {
      acc[key] =
        key === 'createdAt' || key === 'updatedAt'
          ? dayjs(project[key as keyof ProjectType]).fromNow()
          : (project[key as keyof typeof project] as unknown as number)
    }
    return acc
  }, {})

  return filteredIcons
}

const getHostname = (url: string): string | null => {
  try {
    return new URL(url).hostname.toLowerCase()
  } catch {
    return null
  }
}

/**
 * Check whether a URL is safe to render as a link target.
 *
 * Entity URLs come from upstream data (GitHub/OWASP sync); only absolute
 * http(s) URLs are allowed, so values such as `javascript:...` or
 * `data:...` can never become clickable XSS vectors.
 */
export const isSafeHttpUrl = (url: string | null | undefined): boolean => {
  if (!url) return false

  try {
    const { protocol } = new URL(url)
    return protocol === 'http:' || protocol === 'https:'
  } catch {
    return false
  }
}

export const getSafeHref = (url: string | null | undefined): string =>
  isSafeHttpUrl(url) ? (url as string) : '#'

export const handleSocialUrls = (relatedUrls: string[]) => {
  return relatedUrls.filter(isSafeHttpUrl).map((url) => {
    const hostname = getHostname(url)
    const match = hostname
      ? urlMappings.find(({ key }) => hostname === key || hostname.endsWith(`.${key}`))
      : undefined

    return match
      ? { title: match.title, icon: match.icon, url }
      : { title: 'Social Links', icon: FaGlobe, url }
  })
}

export type IndexedObject = {
  [key: string]: unknown
}

export const getCsrfToken = async (): Promise<string> => {
  const csrfToken = document.cookie
    ? document.cookie
        .split(';')
        .map((cookie) => cookie.split('='))
        .find(([key]) => key.trim() === 'csrftoken')?.[1]
        ?.trim()
    : undefined

  if (csrfToken) {
    return csrfToken
  }

  return await fetchCsrfToken()
}
