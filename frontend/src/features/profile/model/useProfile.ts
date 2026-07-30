import { Post } from '@/entities/post';
import { usersService } from '@/entities/user';
import { useAuthStore } from '@/features/auth';
import { usePointsStore } from '@/features/points';
import { useMyPostsStore } from '@/features/posts';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { postService } from '@/entities/post/postService';

export function useProfile() {
	const router = useRouter();
	const searchParams = useSearchParams();
	const transactionOpenedRef = useRef(false);

	const {
		isAuthenticated,
		user,
		loading: authLoading,
		logout,
	} = useAuthStore();

	const { posts } = useMyPostsStore();
	const {
		balance,
		transactions,
		loading,
		loadingMore,
		hasMore,
		loadBalance,
		loadTransactions,
		loadMoreTransactions,
	} = usePointsStore();

	const [activeTab, setActiveTab] = useState<'posts' | 'drafts' | 'products' | 'p2pStats'>('posts');
	const [drafts, setDrafts] = useState<Post[]>([]);
	const [followersCount, setFollowersCount] = useState(0);
	const [followingCount, setFollowingCount] = useState(0);
	const [showFollowersModal, setShowFollowersModal] = useState(false);
	const [showFollowingModal, setShowFollowingModal] = useState(false);

	useEffect(() => {
		// Ждем, пока загрузится пользователь
		if (authLoading) {
			return;
		}

		if (!isAuthenticated || !user) {
			router.push('/login');
			return;
		}

		// Загружаем данные при монтировании (посты профиля грузит страница профиля через getProfilePosts)
		loadBalance();
		loadTransactions();

		// Загружаем данные о подписках
		if (user?.username) {
			loadRelationshipData(user.username);
		}
	}, [
		isAuthenticated,
		user,
		authLoading,
		router,
		loadBalance,
		loadTransactions,
	]);

	const loadRelationshipData = async (username: string) => {
		try {
			const profile = await usersService.getProfile(username, 1);
			if (profile.success && profile.relationships) {
				setFollowersCount(profile.relationships.followersCount);
				setFollowingCount(profile.relationships.followingCount);
			}
		} catch (error) {
			console.error('Failed to load relationship data:', error);
		}
	};

	const handleUnfollow = async (username: string) => {
		// Обновляем счетчик подписок после отписки
		setFollowingCount((prev: number) => Math.max(0, prev - 1));
	};

	const handleRefresh = () => {
		loadBalance();
		loadTransactions();
	};

	const handlePostClick = (post: Post) => {
		if (!user?.username || !user?.id) return;

		// Переходим на страницу поста через feed с флагом fromProfile
		router.push(`/feed/${post.id}?fromProfile=true&userId=${user.id}`);
	};

	// Открываем транзакцию если есть query параметр
	useEffect(() => {
		const transactionId =
			searchParams.get('transaction') ||
			sessionStorage.getItem('returnToTransaction');
		if (transactionId && !transactionOpenedRef.current) {
			const transaction = transactions.find(tx => tx.id === transactionId);
			if (transaction && transactions.length > 0) {
				// Редиректим на страницу Points для просмотра транзакции
				transactionOpenedRef.current = true;
				router.push(`/points?transaction=${transactionId}`);
				sessionStorage.removeItem('returnToTransaction');
			} else if (
				transactionId &&
				transactions.length > 0 &&
				!loading &&
				!loadingMore
			) {
				// Если транзакция не найдена в текущем списке, очищаем
				sessionStorage.removeItem('returnToTransaction');
				router.replace('/profile', { scroll: false });
			}
		}
	}, [transactions, searchParams, router, loading, loadingMore]);

	// Сбрасываем ref при закрытии диалога транзакции
	useEffect(() => {
		const handleTransactionDialogClosed = () => {
			// Сбрасываем ref только если диалог был закрыт пользователем
			transactionOpenedRef.current = false;
		};
		window.addEventListener(
			'transactionDialogClosed',
			handleTransactionDialogClosed
		);
		return () => {
			window.removeEventListener(
				'transactionDialogClosed',
				handleTransactionDialogClosed
			);
		};
	}, []);

	return {
		activeTab,
		setActiveTab,
		followersCount,
		followingCount,
		showFollowersModal,
		setShowFollowersModal,
		showFollowingModal,
		setShowFollowingModal,
		posts,
		drafts,
		balance,
		transactions,
		handleUnfollow,
		handleRefresh,
		handlePostClick,
		isAuthenticated,
		user,
		authLoading,
		loading,
		loadingMore,
		hasMore,
		loadMoreTransactions,
		logout,
	};
}
