const API_URL = process.env.NEXT_PUBLIC_API_URL || 'https://cdi.cdiacademia.com/wp-json/cdi/v1'

export interface CMSNewsItem {
  id: string
  title: string
  content: string
  summary: string  // Backend devuelve 'summary' desde formatNewsForLegacyResponse
  excerpt?: string  // Mantener por compatibilidad
  author: string
  category: string
  categoryColor?: string  // Color de categoría calculado en backend
  image: string | null
  videoUrl?: string
  videoYoutube?: string
  youtubeId?: string
  slug: string
  tags: string[]
  featured?: boolean
  date?: string  // Fecha formateada YYYY-MM-DD
  publishedAt?: string  // Fecha ISO completa
  createdAt?: string
  updatedAt?: string
  readTime?: string  // "X min"
  metadata?: {
    readTime?: number
    wordCount?: number
    views?: number
  }
  fechaCreacion?: string
  fechaActualizacion?: string
  relatedNews?: string[]
}

export class ApiClient {
  private baseURL: string

  constructor() {
    this.baseURL = API_URL
  }

  async fetchNews(useCache: boolean = true, featured?: boolean): Promise<CMSNewsItem[]> {
    try {
      const cacheConfig = useCache
        ? { next: { revalidate: 180 } } // 3 minutos de cache
        : { next: { revalidate: 0 } }  // Sin cache

      // WordPress endpoint: /wp-json/cdi/v1/news
      const url = `${this.baseURL}/news`

      const response = await fetch(url, {
        ...cacheConfig,
        headers: {
          'Content-Type': 'application/json',
        },
      })

      if (!response.ok) {
        console.warn(`WordPress API fetch failed: ${response.status}`)
        return []
      }

      const data = await response.json()

      // Si se solicitan solo featured, filtrar en el cliente
      const filteredData = featured !== undefined
        ? data.filter((item: CMSNewsItem) => item.featured === featured)
        : data

      console.log(`📡 WordPress fetch completado: ${filteredData.length} noticias${featured ? ' destacadas' : ''}`)
      return filteredData
    } catch (error) {
      console.error('Error fetching news from WordPress:', error)
      return []
    }
  }

  async fetchFeaturedNews(useCache: boolean = true): Promise<CMSNewsItem[]> {
    return this.fetchNews(useCache, true)
  }
}

export const apiClient = new ApiClient()