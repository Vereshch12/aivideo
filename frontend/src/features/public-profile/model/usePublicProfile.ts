import { UserProfilePayload, usersService } from '@/entities/user';
import { Post } from '@/entities/post';
import { useAuthStore } from '@/features/auth';
import { usePointsStore } from '@/features/points';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { useAnalytics } from '@/shared/analytics';

export function usePublicProfile() {
	const params = useParams<{ username: string }>();
	const router = useRouter();
	const searchParams = useSearchParams();
	const username = typeof params.username === 'string' ? params.username : '';

	const { user: currentUser } = useAuthStore();
	const { transferPoints, balance, loadBalance } = usePointsStore();
	const { trackClick, trackCustom } = useAnalytics();

	const [profile, setProfile] = useState<UserProfilePayload | null>(null);
	const [loading, setLoading] = useState(true);
	const [error, setError] = useState<string | null>(null);
	const [isSendOpen, setIsSendOpen] = useState(false);
	const [amount, setAmount] = useState('');
	const [isTransferring, setIsTransferring] = useState(false);
	const [showConfirmation, setShowConfirmation] = useState(false);
	const [isFollowing, setIsFollowing] = useState(false);
	const [isFollowLoading, setIsFollowLoading] = useState(false);
	const [followersCount, setFollowersCount] = useState(0);
	const [followingCount, setFollowingCount] = useState(0);
	const [showFollowersModal, setShowFollowersModal] = useState(false);
	const [showFollowingModal, setShowFollowingModal] = useState(false);
	const [confirmingUnfollow, setConfirmingUnfollow] = useState(false);

	useEffect(() => {
		let isMounted = true;

		const loadProfile = async () => {
			if (!username) return;
			setLoading(true);
			// Сбрасываем состояние подтверждения при загрузке нового профиля
			setConfirmingUnfollow(false);
			const response = await usersService.getProfile(username, 8); // Загружаем по 8 постов
			if (!isMounted) return;

			if (
				response.success &&
				response.user &&
				response.stats &&
				response.posts
			) {
				setProfile({
					user: response.user,
					stats: response.stats,
					posts: response.posts,
					relationships: response.relationships || {
						followersCount: 0,
						followingCount: 0,
						isViewerFollowing: false,
						isViewerFollowed: false,
					},
				});
				// Обновляем состояние подписки из ответа
				if (response.relationships) {
					setIsFollowing(response.relationships.isViewerFollowing);
					setFollowersCount(response.relationships.followersCount);
					setFollowingCount(response.relationships.followingCount);
				}
				setError(null);
			} else {
				setProfile(null);
				setError(response.error || 'User not found');
			}
			setLoading(false);
		};

		loadProfile();
		// Загружаем баланс текущего пользователя для отправки points
		if (currentUser) {
			loadBalance();
		}

		return () => {
			isMounted = false;
		};
	}, [username, searchParams, router, currentUser, loadBalance]);

	const handlePostClick = (post: Post) => {
		if (!profile) return;

		// Переходим на страницу поста через feed с флагом fromProfile
		const userId = post.user?.id || profile.user.id;
		router.push(`/feed/${post.id}?fromProfile=true&userId=${userId}`);
	};

	const joinedDate =
		profile?.user.joinedAt &&
		new Date(profile.user.joinedAt).toLocaleDateString();

	const isOwnProfile =
		!!currentUser &&
		!!profile &&
		currentUser.username === profile.user.username;

	const handleSendClick = () => {
		setIsSendOpen(!isSendOpen);
		if (isSendOpen) {
			setAmount('');
		}
	};

	const handleAmountChange = (e: React.ChangeEvent<HTMLInputElement>) => {
		const value = e.target.value;
		// Разрешаем только положительные числа
		if (value === '' || /^\d*\.?\d*$/.test(value)) {
			setAmount(value);
		}
	};

	const handleShowConfirmation = () => {
		const numericAmount = Number(amount);
		if (!numericAmount || numericAmount <= 0) {
			toast.error('Amount must be greater than 0');
			return;
		}
		if (numericAmount > balance) {
			toast.error('Insufficient balance');
			return;
		}
		setShowConfirmation(true);
	};

	const handleConfirmTransfer = async () => {
		if (!profile) return;

		const numericAmount = Number(amount);
		if (!numericAmount || numericAmount <= 0) {
			toast.error('Amount must be greater than 0');
			setShowConfirmation(false);
			return;
		}

		try {
			setIsTransferring(true);
			const success = await transferPoints(profile.user.id, numericAmount);

			if (success) {
				toast.success(
					`Sent ${numericAmount} points to ${profile.user.username}`
				);
				setAmount('');
				setIsSendOpen(false);
				setShowConfirmation(false);
			} else {
				toast.error('Failed to send points');
			}
		} catch (error: any) {
			const rawMsg: string | undefined =
				error?.response?.data?.error || error?.message;
			let msg = 'Failed to send points';

			if (rawMsg) {
				if (/insufficient balance/i.test(rawMsg)) {
					msg = 'Insufficient balance';
				} else if (/invalid transfer amount/i.test(rawMsg)) {
					msg = 'Amount must be greater than 0';
				} else if (/recipient not found/i.test(rawMsg)) {
					msg = 'User not found';
				} else {
					msg = rawMsg;
				}
			}

			toast.error(msg);
		} finally {
			setIsTransferring(false);
			setShowConfirmation(false);
		}
	};

	const handleFollow = async () => {
		if (!profile || !currentUser || isFollowLoading) return;

		// Трекинг клика на follow
		trackClick(`follow_button_${profile.user.username}`, 'Follow User', 'button', {
			profile_username: profile.user.username,
			profile_id: profile.user.id,
		});

		try {
			setIsFollowLoading(true);
			const response = await usersService.follow(profile.user.username);

			if (response.success) {
				setIsFollowing(true);
				if (response.followersCount !== undefined) {
					setFollowersCount(response.followersCount);
				}
				
				// Трекинг успешного follow
				trackCustom('user_follow', 'engagement', {
					profile_username: profile.user.username,
					profile_id: profile.user.id,
					followers_count: response.followersCount,
				});
			} else {
				const errorMsg = response.error || 'Failed to follow';
				if (response.code === 'SELF_FOLLOW_FORBIDDEN') {
					toast.error('You cannot follow yourself');
				} else {
					toast.error(errorMsg);
				}
			}
		} catch (error: any) {
			const rawMsg: string | undefined =
				error?.response?.data?.error || error?.message;
			if (
				rawMsg?.includes('SELF_FOLLOW_FORBIDDEN') ||
				rawMsg?.includes('на себя') ||
				rawMsg?.includes('yourself')
			) {
				toast.error('You cannot follow yourself');
			} else {
				toast.error(rawMsg || 'Failed to follow');
			}
		} finally {
			setIsFollowLoading(false);
		}
	};

	// Обработчик первого клика - показываем подтверждение, а не сразу отписываем
	const handleUnfollowClick = () => {
		if (!profile || !currentUser || isFollowLoading) return;
		setConfirmingUnfollow(true);
	};

	// Отмена подтверждения - просто скрываем кнопки подтверждения
	const handleCancelUnfollow = () => {
		setConfirmingUnfollow(false);
	};

	// Подтверждение отписки - вот тут уже реально отписываемся
	const handleConfirmUnfollow = async () => {
		if (!profile || !currentUser || isFollowLoading) return;

		// Трекинг клика на unfollow
		trackClick(`unfollow_button_${profile.user.username}`, 'Unfollow User', 'button', {
			profile_username: profile.user.username,
			profile_id: profile.user.id,
		});

		try {
			setIsFollowLoading(true);
			setConfirmingUnfollow(false);
			const response = await usersService.unfollow(profile.user.username);

			if (response.success) {
				setIsFollowing(false);
				if (response.followersCount !== undefined) {
					setFollowersCount(response.followersCount);
				}
				
				// Трекинг успешного unfollow
				trackCustom('user_unfollow', 'engagement', {
					profile_username: profile.user.username,
					profile_id: profile.user.id,
					followers_count: response.followersCount,
				});
			} else {
				toast.error(response.error || 'Failed to unfollow');
			}
		} catch (error: any) {
			const rawMsg: string | undefined =
				error?.response?.data?.error || error?.message;
			toast.error(rawMsg || 'Failed to unfollow');
		} finally {
			setIsFollowLoading(false);
		}
	};

	return {
		// Данные
		profile,
		loading,
		error,
		currentUser,

		// Подписка
		isFollowing,
		isFollowLoading,
		followersCount,
		followingCount,
		confirmingUnfollow,

		// Отправка поинтов
		isSendOpen,
		amount,
		showConfirmation,
		isTransferring,
		balance,

		// Модальные окна
		showFollowersModal,
		showFollowingModal,

		// Флаги
		isOwnProfile,
		joinedDate,

		// Обработчики
		handlePostClick,
		handleSendClick,
		handleAmountChange,
		handleShowConfirmation,
		handleConfirmTransfer,
		handleFollow,
		handleUnfollowClick,
		handleCancelUnfollow,
		handleConfirmUnfollow,
		setShowFollowersModal,
		setShowFollowingModal,
		setShowConfirmation,
	};
}
