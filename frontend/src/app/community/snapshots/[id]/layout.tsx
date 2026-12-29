import { Metadata } from 'next'
import React from 'react'
import { getApolloClient } from 'server/apolloClient'
import { GetSnapshotDetailsMetadataDocument } from 'types/__generated__/snapshotQueries.generated'
import { generateSeoMetadata } from 'utils/metaconfig'

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>
}): Promise<Metadata> {
  const { id: snapshotKey } = await params
  const { data } = await (await getApolloClient()).query({
    query: GetSnapshotDetailsMetadataDocument,
    variables: { key: snapshotKey },
  })
  const snapshot = data?.snapshot

  return snapshot
    ? generateSeoMetadata({
        canonicalPath: `/community/snapshots/${snapshotKey}`,
        description: `${snapshot?.title} details.`,
        keywords: ['owasp', 'snapshot', snapshotKey, snapshot?.title],
        title: snapshot?.title,
      })
    : {}
}
export default function SnapshotDetailsLayout({ children }: { children: React.ReactNode }) {
  return children
}
