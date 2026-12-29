import React from 'react'
import { ProfilePageStructuredData } from 'types/profilePageStructuredData'
import { stringifyJsonLd } from 'utils/structuredData'

interface StructuredDataScriptProps {
  data: ProfilePageStructuredData
}

const StructuredDataScript: React.FC<StructuredDataScriptProps> = ({ data }) => {
  const cleanData = stringifyJsonLd(data)
  return (
    <script
      id="profile-structured-data"
      type="application/ld+json"
      dangerouslySetInnerHTML={{
        __html: cleanData,
      }}
    />
  )
}

export default StructuredDataScript
