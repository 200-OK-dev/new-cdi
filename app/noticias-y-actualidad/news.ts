import { apiClient, CMSNewsItem } from '@/lib/api-client'
import { cmsCache } from '@/hooks/use-cms-preload'
import { NewsItem } from './types'

// Cache externo para getAllNews - compartido con hooks
const globalNewsCache: {
  data: NewsItem[] | null
  timestamp: number | null
} = {
  data: null,
  timestamp: null
}

const CACHE_DURATION = 3 * 60 * 1000 // 3 minutos

// Noticias estáticas eliminadas - ahora se cargan desde WordPress Headless
export const newsData: NewsItem[] = []

export async function getRelatedNews(newsId: string, limit = 3): Promise<NewsItem[]> {
  const currentNews = await getNewsById(newsId)
  if (!currentNews) return []

  const allNews = await getAllNews()
  
  // If current news has related news specified, use those
  if (currentNews.relatedNews && currentNews.relatedNews.length > 0) {
    return currentNews.relatedNews
      .map((id) => allNews.find(news => news.id === id))
      .filter(Boolean)
      .slice(0, limit) as NewsItem[]
  }
  
  // Otherwise, return news from same category or similar tags
  return allNews
    .filter(news => 
      news.id !== newsId && 
      (news.category === currentNews.category || 
       news.tags.some(tag => currentNews.tags.includes(tag)))
    )
    .slice(0, limit)
}

// Transform CMS news to NewsItem format
function transformCMSNews(cmsNews: CMSNewsItem): NewsItem {
  try {
    // Validate input
    if (!cmsNews || typeof cmsNews !== 'object') {
      console.error('❌ transformCMSNews: Invalid input:', cmsNews)
      throw new Error('Invalid CMS news data')
    }

    // Clean and validate image URL
    let imageUrl = cmsNews.image || '/placeholder.svg'
    if (imageUrl && imageUrl !== '/placeholder.svg') {
      // If it's already a full URL (Cloudinary), use it as is
      // If it's a relative path, make sure it's properly formatted
      if (!imageUrl.startsWith('http') && !imageUrl.startsWith('/')) {
        imageUrl = `/${imageUrl}`
      }
    }

    // Generate slug if missing
    const slug = cmsNews.slug || generateSlug(cmsNews.title || 'sin-titulo')

    const transformedNews: NewsItem = {
      id: cmsNews.id || `cms-${Date.now()}`,
      slug: slug,
      title: cmsNews.title || 'Sin título',
      summary: cmsNews.summary || cmsNews.excerpt || 'Sin resumen',  // Priorizar 'summary' del backend
      content: cmsNews.content || 'Sin contenido',
      image: imageUrl,
      category: cmsNews.category || 'General',
      categoryColor: cmsNews.categoryColor || getCategoryColor(cmsNews.category || 'General'),  // Usar color del backend si existe
      date: cmsNews.date || (cmsNews.publishedAt ? cmsNews.publishedAt.split('T')[0] : new Date().toISOString().split('T')[0]),  // Priorizar 'date' formateado
      author: cmsNews.author || 'Autor desconocido',
      readTime: cmsNews.readTime || (cmsNews.metadata?.readTime ? `${cmsNews.metadata.readTime} min` : calculateReadTime(cmsNews.content || '')),  // Usar readTime del backend
      tags: Array.isArray(cmsNews.tags) ? cmsNews.tags : [],
      relatedNews: [],
      featured: cmsNews.featured || false,
      youtubeId: cmsNews.youtubeId,
      videoYoutube: cmsNews.videoYoutube,
    }

    return transformedNews
  } catch (error) {
    console.error('❌ Error transformando noticia CMS:', error, cmsNews)
    // Return a safe fallback
    return {
      id: `error-${Date.now()}`,
      slug: 'error-noticia',
      title: 'Error en noticia',
      summary: 'Error al cargar noticia',
      content: 'Error al cargar contenido',
      image: '/placeholder.svg',
      category: 'Error',
      categoryColor: 'bg-red-500',
      date: new Date().toISOString().split('T')[0],
      author: 'Sistema',
      readTime: '1 min',
      tags: [],
      relatedNews: [],
      featured: false,
    }
  }
}

// Generate slug from title
function generateSlug(title: string): string {
  return title
    .toLowerCase()
    .replace(/[^\w\s-]/g, '') // Remove special characters
    .replace(/\s+/g, '-') // Replace spaces with hyphens
    .replace(/-+/g, '-') // Replace multiple hyphens with single
    .trim()
}

// Get category color based on category name
function getCategoryColor(category: string): string {
  const colors: { [key: string]: string } = {
    'Emprendimiento': 'bg-cyan-500',
    'Financiamiento': 'bg-green-500',
    'Educación': 'bg-blue-500',
    'Tecnología': 'bg-purple-500',
    'Comunidad': 'bg-orange-500',
    'Eventos': 'bg-orange-500',
    'Alianzas': 'bg-pink-500',
    'Noticias': 'bg-blue-500',
    'General': 'bg-gray-500',
  }
  return colors[category] || 'bg-gray-500'
}

// Calculate reading time based on content length
function calculateReadTime(content: string): string {
  const wordsPerMinute = 200
  const wordCount = content.split(' ').length
  const minutes = Math.ceil(wordCount / wordsPerMinute)
  return `${minutes} min`
}

// Get static news immediately
export function getStaticNews(): NewsItem[] {
  return newsData.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
}

// Fetch dynamic news only
export async function getDynamicNews(): Promise<NewsItem[]> {
  try {
    const cmsNews = await apiClient.fetchNews()
    return cmsNews.map(transformCMSNews)
  } catch (error) {
    console.error('Error fetching dynamic news:', error)
    return []
  }
}

// Fetch all news from WordPress Headless with smart caching
export async function getAllNews(useCache: boolean = true): Promise<NewsItem[]> {
  try {
    const now = Date.now()

    // First check if we have pre-loaded CMS data from the hook
    const preloadCacheValid = cmsCache.data &&
      cmsCache.timestamp &&
      (now - cmsCache.timestamp) < CACHE_DURATION

    if (preloadCacheValid && useCache) {
      console.log('⚡ Usando datos pre-cargados del hook')
      try {
        // Transform CMS data from WordPress
        const transformedCMSNews = cmsCache.data!.map(transformCMSNews)
        const sortedNews = transformedCMSNews.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())

        // Update local cache too
        globalNewsCache.data = sortedNews
        globalNewsCache.timestamp = now

        return sortedNews
      } catch (error) {
        console.error('❌ Error procesando cache pre-cargado:', error)
        return []
      }
    }

    // Check local cache
    const localCacheValid = useCache &&
      globalNewsCache.data &&
      globalNewsCache.timestamp &&
      (now - globalNewsCache.timestamp) < CACHE_DURATION

    if (localCacheValid) {
      console.log('⚡ Usando cache local de noticias')
      return globalNewsCache.data!
    }

    console.log('🔄 Fetching news from WordPress Headless...')

    // Fetch news from WordPress
    const cmsNews = await apiClient.fetchNews(useCache)
    const transformedCMSNews = cmsNews.map(transformCMSNews)

    // Sort by date (newest first)
    const sortedNews = transformedCMSNews.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())

    // Update cache
    if (useCache) {
      globalNewsCache.data = sortedNews
      globalNewsCache.timestamp = now
      console.log(`✅ Cache actualizado: ${sortedNews.length} noticias desde WordPress`)
    }

    return sortedNews
  } catch (error) {
    console.error('Error fetching news from WordPress:', error)

    // If WordPress fails, try to return cached data
    if (globalNewsCache.data) {
      console.log('⚠️ Error WordPress - usando cache local')
      return globalNewsCache.data
    }

    if (cmsCache.data) {
      console.log('⚠️ Error WordPress - usando cache pre-carga')
      const transformedCMSNews = cmsCache.data.map(transformCMSNews)
      return transformedCMSNews.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
    }

    // Last resort: empty array
    console.log('⚠️ Error WordPress total - sin noticias disponibles')
    return []
  }
}

// Función para limpiar cache manualmente
export function clearNewsCache(): void {
  globalNewsCache.data = null
  globalNewsCache.timestamp = null
  console.log('🗑️ Cache de noticias limpiado')
}

export async function getPaginatedNews(page = 1, limit = 12) {
  const allNews = await getAllNews()
  
  const startIndex = (page - 1) * limit
  const endIndex = startIndex + limit
  const paginatedData = allNews.slice(startIndex, endIndex)

  return {
    news: paginatedData,
    totalPages: Math.ceil(allNews.length / limit),
    currentPage: page,
    hasNextPage: endIndex < allNews.length,
    hasPrevPage: page > 1,
  }
}

export async function getNewsById(id: string): Promise<NewsItem | undefined> {
  const allNews = await getAllNews()
  return allNews.find((news) => news.id === id)
}

export async function getNewsBySlug(slug: string): Promise<NewsItem | undefined> {
  // Force fresh data for individual news pages to avoid stale cache
  const allNews = await getAllNews(false) // useCache = false
  return allNews.find((news) => news.slug === slug)
}

export async function getFeaturedNews(): Promise<NewsItem[]> {
  try {
    const cmsNews = await apiClient.fetchFeaturedNews()
    return cmsNews.map(transformCMSNews)
  } catch (error) {
    console.error('Error fetching featured news:', error)
    return []
  }
}
