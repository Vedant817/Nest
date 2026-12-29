import { render } from '@testing-library/react'
import { ProfilePageStructuredData } from 'types/profilePageStructuredData'
import StructuredDataScript from 'components/StructuredDataScript'

describe('<StructuredDataScript />', () => {
  const mockBasicData: ProfilePageStructuredData = {
    '@context': 'https://schema.org',
    '@type': 'ProfilePage',
    mainEntity: {
      '@type': 'Person',
      name: 'John Doe',
      url: 'https://example.com/john-doe',
      description: 'Software Developer',
    },
  }

  it('renders script tag with correct id and type attributes', () => {
    const { container } = render(<StructuredDataScript data={mockBasicData} />)
    const script = container.querySelector('script')

    expect(script).toBeInTheDocument()
    expect(script).toHaveAttribute('id', 'profile-structured-data')
    expect(script).toHaveAttribute('type', 'application/ld+json')
  })

  it('renders indented JSON that parses back to the original data', () => {
    const { container } = render(<StructuredDataScript data={mockBasicData} />)
    const script = container.querySelector('script')

    expect(script?.textContent).toContain('\n')
    expect(script?.textContent).toMatch(/\s{2}"/)
    expect(JSON.parse(script?.textContent ?? '')).toEqual(mockBasicData)
  })

  it('escapes HTML-significant characters instead of corrupting the JSON', () => {
    const dataWithSpecialChars: ProfilePageStructuredData = {
      '@context': 'https://schema.org',
      '@type': 'ProfilePage',
      mainEntity: {
        '@type': 'Person',
        name: "John O'Reilly",
        description: 'Test & Developer "with quotes" <tags>',
      },
    }

    const { container } = render(<StructuredDataScript data={dataWithSpecialChars} />)
    const script = container.querySelector('script')
    const raw = script?.textContent ?? ''

    expect(raw).toContain('\\u0026')
    expect(raw).toContain('\\u003c')
    expect(raw).not.toContain('<tags>')
    expect(JSON.parse(raw)).toEqual(dataWithSpecialChars)
  })

  it('neutralizes script-breakout payloads in values', () => {
    const maliciousData: ProfilePageStructuredData = {
      '@context': 'https://schema.org',
      '@type': 'ProfilePage',
      mainEntity: {
        '@type': 'Person',
        name: 'John</script><script>alert("xss")</script>',
      },
    }

    const { container } = render(<StructuredDataScript data={maliciousData} />)
    const scripts = container.querySelectorAll('script')

    expect(scripts).toHaveLength(1)
    expect(scripts[0].textContent).not.toContain('</script><script>')
    expect(JSON.parse(scripts[0].textContent ?? '')).toEqual(maliciousData)
  })

  it('handles complex data with all optional properties', () => {
    const complexData: ProfilePageStructuredData = {
      '@context': 'https://schema.org',
      '@type': 'ProfilePage',
      dateCreated: '2024-01-01T00:00:00Z',
      dateModified: '2024-12-01T00:00:00Z',
      mainEntity: {
        '@type': 'Person',
        name: 'Jane Doe',
        url: 'https://example.com/jane-doe',
        description: 'Tech Lead',
        image: 'https://example.com/jane.jpg',
        knowsAbout: ['JavaScript', 'React', 'Node.js'],
        sameAs: ['https://linkedin.com/in/jane-doe', 'https://github.com/jane-doe'],
        memberOf: {
          '@type': 'Organization',
          name: 'Tech Company',
          url: 'https://tech-company.com',
        },
        worksFor: {
          '@type': 'Organization',
          name: 'Tech Company',
        },
        interactionStatistic: [
          {
            '@type': 'InteractionCounter',
            interactionType: 'https://schema.org/CommentAction',
            userInteractionCount: 42,
          },
        ],
      },
    }

    const { container } = render(<StructuredDataScript data={complexData} />)
    const script = container.querySelector('script')

    expect(script?.textContent).toContain('Jane Doe')
    expect(script?.textContent).toContain('JavaScript')
    expect(JSON.parse(script?.textContent ?? '')).toEqual(complexData)
  })

  it('updates script content when data prop changes', () => {
    const { rerender, container } = render(<StructuredDataScript data={mockBasicData} />)

    let script = container.querySelector('script')
    expect(script?.textContent).toContain('John Doe')

    const newData: ProfilePageStructuredData = {
      '@context': 'https://schema.org',
      '@type': 'ProfilePage',
      mainEntity: {
        '@type': 'Person',
        name: 'Jane Smith',
      },
    }

    rerender(<StructuredDataScript data={newData} />)

    script = container.querySelector('script')
    expect(script?.textContent).toContain('Jane Smith')
  })

  it('does not modify original data object', () => {
    const originalData = JSON.stringify(mockBasicData)

    render(<StructuredDataScript data={mockBasicData} />)

    expect(JSON.stringify(mockBasicData)).toBe(originalData)
  })

  it('renders a single script element only', () => {
    const { container } = render(<StructuredDataScript data={mockBasicData} />)
    const scripts = container.querySelectorAll('script')

    expect(scripts).toHaveLength(1)
  })
})
