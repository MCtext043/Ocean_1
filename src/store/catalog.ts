import raw from '../data/catalog.json'

export type CatalogTitleType = 'movie' | 'series' | 'doc'

export type CatalogTitle = {
  id: string
  title: string
  year: number
  runtimeMin: number
  genres: string[]
  maturity: string
  moodTags: string[]
  posterUrl: string
  synopsis: string
  availability: boolean
  type: CatalogTitleType
}

const CATALOG = raw as CatalogTitle[]

export function getCatalog(): CatalogTitle[] {
  return CATALOG
}

export function getTitleById(id: string): CatalogTitle | undefined {
  return CATALOG.find((t) => t.id === id)
}

