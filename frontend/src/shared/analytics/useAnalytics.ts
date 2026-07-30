/**
 * React hook для использования аналитики
 */
import { useEffect, useCallback } from 'react'
import { usePathname } from 'next/navigation'
import { analyticsService } from './analyticsService'
import { useAuthStore } from '@/features/auth/model/useAuthStore'

export function useAnalytics() {
	const pathname = usePathname()
	const { user } = useAuthStore()

	// Отслеживаем просмотры страниц (исключаем dashboard и feed - слишком частые)
	useEffect(() => {
		if (pathname && !pathname.startsWith('/dashboard') && !pathname.startsWith('/feed')) {
			analyticsService.trackPageView(pathname, document.title)
		}
	}, [pathname])

	// Устанавливаем user_id когда пользователь залогинен
	useEffect(() => {
		if (user?.id) {
			analyticsService.setUserId(user.id)
		} else {
			analyticsService.setUserId(null)
		}
	}, [user?.id])

	const trackClick = useCallback(
		(elementId: string, elementText: string, elementType: string, properties?: Record<string, any>) => {
			analyticsService.trackClick(elementId, elementText, elementType, {
				...properties,
				user_id: user?.id || null,
			})
		},
		[user?.id]
	)

	const trackSearch = useCallback(
		(query: string, properties?: Record<string, any>) => {
			analyticsService.trackSearch(query, {
				...properties,
				user_id: user?.id || null,
			})
		},
		[user?.id]
	)

	const trackGeneration = useCallback(
		(generationId: string, action: 'start' | 'complete' | 'fail', properties?: Record<string, any>) => {
			analyticsService.trackGeneration(generationId, action, {
				...properties,
				user_id: user?.id || null,
			})
		},
		[user?.id]
	)

	const trackPublish = useCallback(
		(postId: string, properties?: Record<string, any>) => {
			analyticsService.trackPublish(postId, {
				...properties,
				user_id: user?.id || null,
			})
		},
		[user?.id]
	)

	const trackCustom = useCallback(
		(eventType: string, eventCategory: 'click' | 'view' | 'action' | 'search' | 'generation' | 'publish' | 'engagement', properties?: Record<string, any>) => {
			analyticsService.track({
				event_type: eventType,
				event_category: eventCategory,
				user_id: user?.id || null,
				...properties,
			})
		},
		[user?.id]
	)

	return {
		trackClick,
		trackSearch,
		trackGeneration,
		trackPublish,
		trackCustom,
	}
}

