import { useRef, useState, useEffect, useCallback } from 'react';
import { PostMedia } from '@/entities/post';
import { mediaCache } from '@/shared/utils/mediaCache';
import { 
	detectDevicePerformance, 
	getMinBufferForPlay, 
	getMaxInitialBuffer 
} from '@/shared/utils/devicePerformance';
import { getNetworkSpeedInfo, subscribeToNetworkChanges } from '@/shared/utils/networkMonitor';
import { getPreloadStrategy } from './useVideoPlayer/preloadStrategy';
import { handleMediaError } from './useVideoPlayer/errorHandling';
import { isIOS } from '@/shared/utils/mobile-utils';

interface UseVideoPlayerOptions {
	media: PostMedia;
	muted?: boolean;
	autoPlay?: boolean;
	isDragging?: boolean;
	onPlay?: () => void;
	onPause?: () => void;
	onEnd?: () => void;
}


export function useVideoPlayer({
	media,
	muted = true,
	autoPlay = true,
	isDragging = false,
	onPlay,
	onPause,
	onEnd,
}: UseVideoPlayerOptions) {
	const mediaRef = useRef<HTMLVideoElement>(null);
	const [isMuted, setIsMuted] = useState(muted);
	const [isPlaying, setIsPlaying] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const [userPaused, setUserPaused] = useState(false);
	const [hasLoadedData, setHasLoadedData] = useState(false);
	const [isPlayButtonBlocked, setIsPlayButtonBlocked] = useState(false);
	const isMountedRef = useRef(true);
	const autoplayAttemptedRef = useRef(false);
	const retryTimeoutRef = useRef<number | null>(null);
	const isPlayingRef = useRef(false);
	const userPausedRef = useRef(false);
	const playButtonBlockTimeoutRef = useRef<number | null>(null);
	const wasDraggingRef = useRef(false);
	const devicePerformanceRef = useRef<'low' | 'medium' | 'high'>(detectDevicePerformance());
	const bufferCheckIntervalRef = useRef<number | null>(null);
	const preloadStrategyRef = useRef<'none' | 'metadata' | 'auto'>('metadata');
	const [isLoading, setIsLoading] = useState(true);
	const [networkSpeed, setNetworkSpeed] = useState<number | undefined>(undefined);
	const bufferMonitorCleanupRef = useRef<(() => void) | null>(null);
	const isLoadingRef = useRef(false);
	const currentMediaUrlRef = useRef<string | null>(null);

	// Сохраняем предыдущее значение muted для проверки изменений
	const prevMutedRef = useRef(muted);
	
	useEffect(() => {
		// Обновляем только если muted действительно изменился
		if (prevMutedRef.current === muted) {
			return;
		}
		
		prevMutedRef.current = muted;
		setIsMuted(muted);
		
		if (mediaRef.current) {
			// Сохраняем текущее состояние воспроизведения и позицию
			const wasPlaying = !mediaRef.current.paused;
			const currentTime = mediaRef.current.currentTime;
			
			// Просто меняем muted без перезапуска и без изменения currentTime
			mediaRef.current.muted = muted;
			
			// ВАЖНО: не меняем currentTime и не вызываем load() или play()
			// Просто меняем атрибут muted - видео продолжает играть с текущей позиции
		}
	}, [muted]);

	// Мониторинг сети
	useEffect(() => {
		const networkInfo = getNetworkSpeedInfo();
		setNetworkSpeed(networkInfo.downlink);

		const unsubscribe = subscribeToNetworkChanges((info) => {
			if (isMountedRef.current) {
				setNetworkSpeed(info.downlink);
			}
		});

		return () => {
			unsubscribe();
		};
	}, []);

	useEffect(() => {
		isMountedRef.current = true;
		isPlayingRef.current = false;
		userPausedRef.current = false;
		setIsLoading(true);
		return () => {
			isMountedRef.current = false;
			if (playButtonBlockTimeoutRef.current) {
				clearTimeout(playButtonBlockTimeoutRef.current);
			}
			if (bufferMonitorCleanupRef.current) {
				bufferMonitorCleanupRef.current();
			}
		};
	}, []);

	// Отслеживаем изменение autoPlay и ставим видео на паузу, если autoPlay становится false
	const prevAutoPlayRef = useRef(autoPlay);
	useEffect(() => {
		if (prevAutoPlayRef.current !== autoPlay) {
			prevAutoPlayRef.current = autoPlay;
			const mediaElement = mediaRef.current;
			
			if (mediaElement && !autoPlay) {
				// Если autoPlay стал false, ставим видео на паузу и muted
				mediaElement.pause();
				mediaElement.muted = true;
				if (isMountedRef.current) {
					isPlayingRef.current = false;
					setIsPlaying(false);
				}
			}
		}
	}, [autoPlay]);

	useEffect(() => {
		if (isDragging) {
			wasDraggingRef.current = true;
			setIsPlayButtonBlocked(true);
			if (playButtonBlockTimeoutRef.current) {
				clearTimeout(playButtonBlockTimeoutRef.current);
			}
		} else if (wasDraggingRef.current) {
			wasDraggingRef.current = false;
			setIsPlayButtonBlocked(true);
			if (playButtonBlockTimeoutRef.current) {
				clearTimeout(playButtonBlockTimeoutRef.current);
			}
			playButtonBlockTimeoutRef.current = window.setTimeout(() => {
				if (isMountedRef.current) {
					setIsPlayButtonBlocked(false);
				}
				playButtonBlockTimeoutRef.current = null;
			}, 1500);
		}
	}, [isDragging]);

	useEffect(() => {
		isPlayingRef.current = isPlaying;
	}, [isPlaying]);

	useEffect(() => {
		userPausedRef.current = userPaused;
	}, [userPaused]);

	// Определяем стратегию preload в зависимости от автоплея, производительности и сети
	useEffect(() => {
		const performance = devicePerformanceRef.current;
		const strategy = getPreloadStrategy(autoPlay, isDragging, performance);
		preloadStrategyRef.current = strategy;
		
		const mediaElement = mediaRef.current;
		if (mediaElement) {
			mediaElement.preload = strategy;
		}
	}, [autoPlay, isDragging]);

	useEffect(() => {
		const mediaElement = mediaRef.current;
		if (!mediaElement || !media.url) return;

		// ВСЕГДА разрешаем загрузку медиа в карусели (они рендерятся только если нужны)
		// Блокируем загрузку ТОЛЬКО для неактивных постов вне карусели
		const isInCarousel = mediaElement.closest('.post-media-carousel') !== null;
		
		// Если это медиа в карусели - ВСЕГДА загружаем (даже если autoPlay = false)
		if (isInCarousel) {
			// Медиа в карусели должны загружаться для предпросмотра
			// Не выходим из эффекта, продолжаем нормальную загрузку
		} else if (!autoPlay) {
			// Если это НЕ медиа в карусели И autoPlay = false - не загружаем (неактивный пост)
			mediaElement.preload = 'none';
			currentMediaUrlRef.current = media.url;
			isLoadingRef.current = false;
			return;
		}

		// Проверяем кэш ПЕРЕД любыми действиями - если видео уже загружено, не делаем ничего
		if (mediaCache.isLoaded(media.url) && mediaElement.readyState > 0) {
			// Видео уже в кэше и готово - только обновляем preload стратегию если нужно
			if (mediaElement.preload !== preloadStrategyRef.current) {
				mediaElement.preload = preloadStrategyRef.current;
			}
			currentMediaUrlRef.current = media.url;
			isLoadingRef.current = false;
			return;
		}

		const sourceElement = mediaElement.querySelector('source');
		const currentSrc = sourceElement?.getAttribute('src');
		
		// Проверяем, не пытаемся ли загрузить то же самое видео
		if (currentSrc === media.url && currentMediaUrlRef.current === media.url) {
			// URL не изменился, но можем обновить preload стратегию
			if (mediaElement.preload !== preloadStrategyRef.current) {
				mediaElement.preload = preloadStrategyRef.current;
			}
			// Если видео уже загружено (readyState > 0), не вызываем load() снова
			if (mediaElement.readyState > 0 && !isLoadingRef.current) {
				return;
			}
		}

		// Предотвращаем множественные загрузки - если уже загружается, не делаем ничего
		if (isLoadingRef.current && currentMediaUrlRef.current === media.url) {
			return;
		}

		const wasPlaying = !mediaElement.paused && !mediaElement.ended;
		
		if (!isDragging) {
			setIsPlayButtonBlocked(false);
			wasDraggingRef.current = false;
			if (playButtonBlockTimeoutRef.current) {
				clearTimeout(playButtonBlockTimeoutRef.current);
				playButtonBlockTimeoutRef.current = null;
			}
		}
		
		// Устанавливаем флаг загрузки
		isLoadingRef.current = true;
		currentMediaUrlRef.current = media.url;
		
		// Сбрасываем состояние загрузки
		setHasLoadedData(false);
		setIsLoading(true);
		
		// Устанавливаем preload стратегию перед загрузкой
		// Для iOS Safari используем 'auto' для активных видео, чтобы обойти ограничения
		const isIOSDevice = isIOS();
		if (isIOSDevice && autoPlay) {
			mediaElement.preload = 'auto';
		} else {
			mediaElement.preload = preloadStrategyRef.current;
		}
		
		// Убеждаемся что playsInline и muted установлены для iOS
		if (isIOSDevice) {
			mediaElement.playsInline = true;
			// Применяем состояние звука, но для автоплея iOS может требовать muted
			// После user gesture звук можно включить через useEffect для muted
			mediaElement.muted = isMuted;
		}
		
		// Обработчик для сброса флага загрузки
		const handleLoadStart = () => {
			isLoadingRef.current = true;
		};
		
		const handleLoadEnd = () => {
			isLoadingRef.current = false;
		};
		
		mediaElement.addEventListener('loadstart', handleLoadStart);
		mediaElement.addEventListener('loadeddata', handleLoadEnd, { once: true });
		mediaElement.addEventListener('canplay', handleLoadEnd, { once: true });
		mediaElement.addEventListener('error', handleLoadEnd, { once: true });
		
		if (sourceElement) {
			sourceElement.src = media.url;
			sourceElement.setAttribute('src', media.url);
			
			// Для iOS Safari принудительно вызываем load() с небольшой задержкой
			// Это помогает обойти ограничения браузера
			// Но только если видео еще не загружается
			if (mediaElement.readyState === 0 || currentSrc !== media.url) {
				if (isIOSDevice) {
					// Сначала устанавливаем src, затем вызываем load()
					setTimeout(() => {
						if (mediaElement && mediaElement.src && isLoadingRef.current) {
							mediaElement.load();
						}
					}, 50);
				} else {
					mediaElement.load();
				}
			}
		} else {
			const newSource = document.createElement('source');
			newSource.src = media.url;
			newSource.type = 'video/mp4';
			mediaElement.appendChild(newSource);
			
			// Для iOS Safari принудительно вызываем load() с задержкой
			if (isIOSDevice) {
				setTimeout(() => {
					if (mediaElement && mediaElement.src && isLoadingRef.current) {
						mediaElement.load();
					}
				}, 50);
			} else {
				mediaElement.load();
			}
		}
		
		return () => {
			mediaElement.removeEventListener('loadstart', handleLoadStart);
			mediaElement.removeEventListener('loadeddata', handleLoadEnd);
			mediaElement.removeEventListener('canplay', handleLoadEnd);
			mediaElement.removeEventListener('error', handleLoadEnd);
		};
	}, [media.url, media.id, isDragging, autoPlay]);

	useEffect(() => {
		const mediaElement = mediaRef.current;
		if (!mediaElement) return;

		let playPromise: Promise<void> | undefined;
		const isIOSDevice = isIOS();
		let intersectionObserver: IntersectionObserver | null = null;

		// Проверяет видимость элемента на iOS Safari
		const isElementVisible = (): boolean => {
			if (!isIOSDevice) return true; // Для не-iOS всегда считаем видимым
			
			const rect = mediaElement.getBoundingClientRect();
			const viewportHeight = window.innerHeight || document.documentElement.clientHeight;
			const viewportWidth = window.innerWidth || document.documentElement.clientWidth;
			
			// Проверяем, находится ли элемент в видимой области viewport
			const isInViewport = (
				rect.top < viewportHeight &&
				rect.bottom > 0 &&
				rect.left < viewportWidth &&
				rect.right > 0
			);
			
			// Проверяем, что элемент имеет размер
			const hasSize = rect.width > 0 && rect.height > 0;
			
			// Проверяем, что элемент видим (не скрыт через visibility или opacity)
			const computedStyle = window.getComputedStyle(mediaElement);
			const isVisible = computedStyle.visibility !== 'hidden' && computedStyle.opacity !== '0';
			
			return isInViewport && hasSize && isVisible;
		};

		// Проверяет, достаточно ли буфера для воспроизведения (адаптивно)
		const performance = devicePerformanceRef.current;
		const minBuffer = getMinBufferForPlay(performance);
		const maxBuffer = getMaxInitialBuffer(performance);
		
		const hasEnoughBuffer = (): boolean => {
			const buffered = mediaElement.buffered;
			if (buffered.length === 0) return false;
			
			const currentTime = mediaElement.currentTime;
			const endTime = buffered.end(buffered.length - 1);
			const bufferedAhead = endTime - currentTime;
			
			return bufferedAhead >= minBuffer || mediaElement.readyState >= 3;
		};

		// Создает невидимый клик для получения user activation на iOS
		const createInvisibleClick = (): void => {
			if (!isIOSDevice) return;
			
			try {
				// Создаем невидимую кнопку и кликаем по ней для получения user activation
				const button = document.createElement('button');
				button.style.position = 'absolute';
				button.style.opacity = '0';
				button.style.width = '1px';
				button.style.height = '1px';
				button.style.pointerEvents = 'none';
				button.style.top = '-9999px';
				button.setAttribute('aria-hidden', 'true');
				button.setAttribute('tabindex', '-1');
				document.body.appendChild(button);
				
				// Кликаем программно для получения user activation
				button.click();
				
				// Удаляем кнопку после короткой задержки
				setTimeout(() => {
					if (button.parentNode) {
						button.parentNode.removeChild(button);
					}
				}, 100);
			} catch (e) {
				// Игнорируем ошибки
			}
		};

		const attemptAutoplay = async (retryCount = 0): Promise<void> => {
			// ВСЕГДА пытаемся запустить автоплей если autoPlay включен
			// userPaused блокирует только если пользователь явно нажал паузу
			if (!isMountedRef.current || !autoPlay || !mediaElement) return;
			
			// Для iOS Safari проверяем видимость элемента перед попыткой автоплея
			if (isIOSDevice && !isElementVisible()) {
				// Если элемент не видим, пробуем еще раз через небольшую задержку
				if (retryCount < 30) {
					retryTimeoutRef.current = window.setTimeout(() => {
						attemptAutoplay(retryCount + 1);
					}, 100) as unknown as number;
				}
				return;
			}
			
			// Если пользователь явно поставил на паузу - не перезапускаем автоматически
			// Но если видео просто не запустилось - продолжаем попытки
			if (userPausedRef.current && isPlayingRef.current) {
				// Пользователь нажал паузу, ничего не делаем
				return;
			}
			
			// Если уже играет - ничего не делаем
			if (isPlayingRef.current && !mediaElement.paused && !mediaElement.ended) {
				return;
			}
			
			// Для iOS Safari критически важно дождаться готовности видео
			// readyState >= 3 (HAVE_FUTURE_DATA) означает что есть достаточно данных для воспроизведения
			// Для других браузеров можем быть менее строгими
			const isReadyForPlay = isIOSDevice 
				? mediaElement.readyState >= 3 || (mediaElement.readyState >= 2 && hasEnoughBuffer())
				: mediaElement.readyState >= 2;
			
			// Если видео еще не готово к воспроизведению - ждем
			if (!isReadyForPlay && retryCount < 25) {
				retryTimeoutRef.current = window.setTimeout(() => {
					attemptAutoplay(retryCount + 1);
				}, isIOSDevice ? 150 : 200) as unknown as number;
				return;
			}
			
			// Проверяем что src установлен и видео действительно загружается
			if (!mediaElement.src && !mediaElement.querySelector('source')?.getAttribute('src')) {
				if (retryCount < 10) {
					retryTimeoutRef.current = window.setTimeout(() => {
						attemptAutoplay(retryCount + 1);
					}, 100) as unknown as number;
				}
				return;
			}
			
			const maxRetries = 20;
			const retryDelays = [0, 100, 200, 300, 400, 500, 600, 700, 800, 900, 1000, 1200, 1500, 1800, 2000, 2500, 3000, 3500, 4000, 5000];
			
			try {
				// Применяем состояние звука
				mediaElement.muted = isMuted;
				mediaElement.playsInline = true;
				
				// Для iOS Safari: убеждаемся что видео действительно готово
				// Дополнительная проверка перед play()
				if (isIOSDevice) {
					// Если readyState < 3 и нет достаточного буфера - ждем еще
					if (mediaElement.readyState < 3 && !hasEnoughBuffer()) {
						if (retryCount < 25) {
							retryTimeoutRef.current = window.setTimeout(() => {
								attemptAutoplay(retryCount + 1);
							}, 200) as unknown as number;
						}
						return;
					}
					
					// Для iOS создаем невидимый клик перед попыткой play() для получения user activation
					// Это помогает обойти ограничения Safari на автоплей
					if (retryCount === 0) {
						createInvisibleClick();
					}
				}
				
				// Небольшая задержка для iOS после невидимого клика
				if (isIOSDevice && retryCount === 0) {
					await new Promise(resolve => setTimeout(resolve, 50));
				}
				
				const playPromise = mediaElement.play();
				
				// Если есть promise - ждем его
				if (playPromise !== undefined) {
					await playPromise;
				}
				
				// Дополнительная проверка для iOS Safari - убеждаемся что видео действительно играет
				if (isIOSDevice) {
					await new Promise(resolve => setTimeout(resolve, 100));
					if (mediaElement.paused && !mediaElement.ended) {
						// Видео на паузе - пробуем еще раз с невидимым кликом
						if (retryCount < 5) {
							createInvisibleClick();
							await new Promise(resolve => setTimeout(resolve, 100));
							const retryPlayPromise = mediaElement.play();
							if (retryPlayPromise !== undefined) {
								await retryPlayPromise;
							}
						} else {
							throw new Error('Video paused after play() on iOS');
						}
					}
				}
				
				if (isMountedRef.current) {
					isPlayingRef.current = true;
					// Сбрасываем userPaused только если автоплей успешен
					if (!userPausedRef.current) {
						setUserPaused(false);
					}
					setIsPlaying(true);
					onPlay?.();
				}
			} catch (playError: any) {
				// Агрессивные повторные попытки - автоплей ДОЛЖЕН работать!
				if (retryCount < maxRetries && isMountedRef.current) {
					const delay = retryDelays[retryCount] || 2000;
					retryTimeoutRef.current = window.setTimeout(() => {
						attemptAutoplay(retryCount + 1);
					}, delay) as unknown as number;
				} else {
					// После всех попыток - продолжаем попытки через события медиа
					console.warn('Autoplay failed, will retry on media events', playError);
				}
			}
		};

		const handleCanPlayForAutoplay = () => {
			// АГРЕССИВНО запускаем автоплей при любых событиях готовности
			if (!isMountedRef.current || !autoPlay) return;
			// Не проверяем userPaused здесь - пусть attemptAutoplay сам решает
			// Не проверяем isPlaying - может быть ложное состояние
			attemptAutoplay(0);
		};
		
		const handleLoadedDataForAutoplay = () => {
			if (!isMountedRef.current || !autoPlay) return;
			attemptAutoplay(0);
		};
		
		const handleLoadedMetadataForAutoplay = () => {
			if (!isMountedRef.current || !autoPlay) return;
			// После загрузки метаданных переключаем на более агрессивную загрузку для активного видео
			if (preloadStrategyRef.current === 'metadata' && autoPlay) {
				mediaElement.preload = 'auto';
			}
			attemptAutoplay(0);
		};
		
		// Дополнительное событие для гарантированного запуска
		const handleProgressForAutoplay = () => {
			if (!isMountedRef.current || !autoPlay) return;
			if (mediaElement.paused && !userPausedRef.current && mediaElement.readyState >= 2) {
				attemptAutoplay(0);
			}
		};
		
		const handleTimeUpdateForAutoplay = () => {
			// Если видео остановилось, но должно играть - перезапускаем
			if (!isMountedRef.current || !autoPlay) return;
			if (mediaElement.paused && !userPausedRef.current && !mediaElement.ended) {
				attemptAutoplay(0);
			}
		};

		// Мониторинг буфера для контроля загрузки
		const startBufferMonitoring = () => {
			if (bufferCheckIntervalRef.current) return;
			
			bufferCheckIntervalRef.current = window.setInterval(() => {
				if (!mediaElement || !isMountedRef.current || !autoPlay || isPlayingRef.current) {
					if (bufferCheckIntervalRef.current) {
						clearInterval(bufferCheckIntervalRef.current);
						bufferCheckIntervalRef.current = null;
					}
					return;
				}
				
				const buffered = mediaElement.buffered;
				if (buffered.length > 0) {
					const currentTime = mediaElement.currentTime;
					const endTime = buffered.end(buffered.length - 1);
					const bufferedAhead = endTime - currentTime;
					const minBuffer = getMinBufferForPlay(devicePerformanceRef.current);
					const maxBuffer = getMaxInitialBuffer(devicePerformanceRef.current);
					
					// Если буфер больше максимума и видео не играет, замедляем загрузку
					if (bufferedAhead > maxBuffer && !isPlayingRef.current && mediaElement.readyState >= 3) {
						mediaElement.preload = 'metadata';
					} else if (bufferedAhead < minBuffer && !isPlayingRef.current) {
						// Если буфера мало, ускоряем загрузку (но только если устройство не слишком слабое)
						if (devicePerformanceRef.current !== 'low') {
							mediaElement.preload = 'auto';
						}
					}
					
					// АГРЕССИВНО запускаем автоплей если видео остановилось
					if (autoPlay) {
						const isActuallyPlaying = !mediaElement.paused && !mediaElement.ended;
						if (!isActuallyPlaying && !userPausedRef.current) {
							// Видео должно играть, но не играет - запускаем!
							attemptAutoplay(0);
						}
					}
				}
			}, 200) as unknown as number;
		};

		if (autoPlay) {
			autoplayAttemptedRef.current = true;
			// Применяем состояние звука - для автоплея браузеры могут требовать muted,
			// но если пользователь включил звук, он будет применен после user gesture
			mediaElement.muted = isMuted;
			mediaElement.playsInline = true;
			mediaElement.loop = true; // Гарантируем loop
			// Не сбрасываем currentTime если видео уже играет - это предотвращает сброс при изменении muted
			// currentTime = 0 устанавливаем только при первой загрузке (readyState === 0)
			if (mediaElement.readyState === 0) {
				mediaElement.currentTime = 0;
			}
			
			// Для iOS Safari устанавливаем preload='auto' чтобы обойти ограничения
			if (isIOSDevice) {
				mediaElement.preload = 'auto';
			}
			
			// Для iOS Safari: используем Intersection Observer для отслеживания видимости
			if (isIOSDevice && typeof IntersectionObserver !== 'undefined') {
				intersectionObserver = new IntersectionObserver(
					(entries) => {
						entries.forEach((entry) => {
							if (entry.isIntersecting && entry.intersectionRatio > 0) {
								// Элемент стал видимым - принудительно запускаем загрузку и воспроизведение
								if (mediaElement && !isPlayingRef.current && !userPausedRef.current) {
									// Принудительно вызываем load() если видео еще не загружено
									if (mediaElement.readyState < 2) {
										mediaElement.load();
									}
									// Пытаемся запустить автоплей
									attemptAutoplay(0);
								}
							}
						});
					},
					{
						root: null,
						rootMargin: '0px',
						threshold: [0, 0.1, 0.5, 1.0],
					}
				);
				intersectionObserver.observe(mediaElement);
			}
			
			// Запускаем мониторинг буфера
			startBufferMonitoring();
			
			// Агрессивно пытаемся запустить сразу
			attemptAutoplay(0);
			
			// Подписываемся на ВСЕ события, которые могут помочь запустить автоплей
			mediaElement.addEventListener('canplay', handleCanPlayForAutoplay);
			mediaElement.addEventListener('canplaythrough', handleCanPlayForAutoplay);
			mediaElement.addEventListener('loadeddata', handleLoadedDataForAutoplay);
			mediaElement.addEventListener('loadedmetadata', handleLoadedMetadataForAutoplay);
			mediaElement.addEventListener('progress', handleProgressForAutoplay);
			mediaElement.addEventListener('timeupdate', handleTimeUpdateForAutoplay);
			mediaElement.addEventListener('playing', () => {
				if (isMountedRef.current) {
					isPlayingRef.current = true;
					setIsPlaying(true);
				}
			});
			mediaElement.addEventListener('pause', () => {
				// Если пауза не от пользователя - пытаемся снова запустить
				if (isMountedRef.current && autoPlay && !userPausedRef.current) {
					setTimeout(() => {
						if (mediaElement && isMountedRef.current && autoPlay && !userPausedRef.current) {
							attemptAutoplay(0);
						}
					}, 100);
				}
			});
		} else {
			mediaElement.pause();
			if (isMountedRef.current) {
				setIsPlaying(false);
				setUserPaused(false);
			}
		}

		const handleEnded = () => {
			if (isMountedRef.current) {
				// Видео закончилось - сразу перезапускаем (loop)
				const mediaElement = mediaRef.current;
				if (mediaElement && autoPlay) {
					// Сбрасываем время и запускаем снова
					mediaElement.currentTime = 0;
					setTimeout(() => {
						if (mediaElement && isMountedRef.current && autoPlay) {
							mediaElement.play().catch(() => {
								// Если не удалось, попробуем еще раз через небольшое время
								setTimeout(() => {
									if (mediaElement && isMountedRef.current && autoPlay) {
										mediaElement.play().catch(() => {});
									}
								}, 100);
							});
						}
					}, 50);
				}
				setIsPlaying(false);
				setUserPaused(false);
				onEnd?.();
			}
		};

		const handleCanPlay = () => {
			if (isMountedRef.current) {
				setError(null);
			}
		};

		const handleLoadedData = () => {
			if (isMountedRef.current) {
				setError(null);
				setHasLoadedData(true);
			}
		};

		const handlePlay = () => {
			if (isMountedRef.current) {
				isPlayingRef.current = true;
				setIsPlaying(true);
			}
		};

		const handlePause = () => {
			if (isMountedRef.current) {
				isPlayingRef.current = false;
				setIsPlaying(false);
			}
		};

		mediaElement.addEventListener('ended', handleEnded);
		mediaElement.addEventListener('canplay', handleCanPlay);
		mediaElement.addEventListener('loadeddata', handleLoadedData);
		mediaElement.addEventListener('play', handlePlay);
		mediaElement.addEventListener('pause', handlePause);

		return () => {
			mediaElement.removeEventListener('ended', handleEnded);
			mediaElement.removeEventListener('canplay', handleCanPlay);
			mediaElement.removeEventListener('loadeddata', handleLoadedData);
			mediaElement.removeEventListener('play', handlePlay);
			mediaElement.removeEventListener('pause', handlePause);
			
			if (autoPlay) {
				mediaElement.removeEventListener('canplay', handleCanPlayForAutoplay);
				mediaElement.removeEventListener('canplaythrough', handleCanPlayForAutoplay);
				mediaElement.removeEventListener('loadeddata', handleLoadedDataForAutoplay);
				mediaElement.removeEventListener('loadedmetadata', handleLoadedMetadataForAutoplay);
				mediaElement.removeEventListener('progress', handleProgressForAutoplay);
				mediaElement.removeEventListener('timeupdate', handleTimeUpdateForAutoplay);
			}

			// Очищаем Intersection Observer
			if (intersectionObserver) {
				intersectionObserver.disconnect();
				intersectionObserver = null;
			}

			if (retryTimeoutRef.current) {
				clearTimeout(retryTimeoutRef.current);
				retryTimeoutRef.current = null;
			}
			
			if (bufferCheckIntervalRef.current) {
				clearInterval(bufferCheckIntervalRef.current);
				bufferCheckIntervalRef.current = null;
			}
			
			if (playPromise) {
				playPromise.catch(() => {});
			}
			
			mediaElement.pause();
			mediaElement.currentTime = 0;
		};
		}, [autoPlay, onEnd, onPlay, media.id]);

	const togglePlayPause = useCallback(async () => {
		const mediaElement = mediaRef.current;
		if (!mediaElement) return;

		try {
			if (isPlaying) {
				mediaElement.pause();
				isPlayingRef.current = false;
				userPausedRef.current = true;
				setIsPlaying(false);
				setUserPaused(true);
				onPause?.();
			} else {
				setError(null);
				userPausedRef.current = false;
				setUserPaused(false);
				
				// Устанавливаем isPlaying сразу, чтобы play button не моргал
				isPlayingRef.current = true;
				setIsPlaying(true);
				
				// Небольшая задержка перед play для стабильности
				await new Promise(resolve => setTimeout(resolve, 10));
				
				const playPromise = mediaElement.play();
				await playPromise;
				
				setUserPaused(false);
				onPlay?.();
			}
		} catch (error) {
			console.error('Error toggling media:', error);
			// В случае ошибки возвращаем состояние
			isPlayingRef.current = false;
			setIsPlaying(false);
			setError('Failed to play media. Please try again.');
		}
	}, [isPlaying, onPause, onPlay]);

	const handleError = useCallback((e: React.SyntheticEvent<HTMLVideoElement, Event>) => {
		const videoElement = e.target as HTMLVideoElement;
		const error = videoElement.error;
		
		// Для ошибок декодирования и пайплайна пробуем исправить причину
		// Часто это происходит из-за того, что видео загружается несколько раз
		// или источник недоступен
		if (error && (error.code === MediaError.MEDIA_ERR_DECODE || 
			(error.message && error.message.includes('PIPELINE_ERROR_DISCONNECTED')))) {
			// Сбрасываем src и перезагружаем
			if (mediaRef.current && isMountedRef.current) {
				const video = mediaRef.current;
				const currentSrc = video.src;
				const sourceElement = video.querySelector('source');
				
				// Очищаем src
				video.src = '';
				video.load();
				
				// Устанавливаем src заново с небольшой задержкой
				setTimeout(() => {
					if (mediaRef.current && isMountedRef.current) {
						if (sourceElement && media.url) {
							sourceElement.src = media.url;
							mediaRef.current.load();
						} else if (media.url) {
							video.src = media.url;
							video.load();
						}
					}
				}, 100);
			}
		}
		
		const errorMessage = handleMediaError(error, media.url, () => {
			if (mediaRef.current && isMountedRef.current) {
				// Дополнительная проверка перед retry
				const video = mediaRef.current;
				const sourceElement = video.querySelector('source');
				
				// Убеждаемся что src установлен правильно
				if (!video.src && sourceElement && media.url) {
					sourceElement.src = media.url;
				} else if (!video.src && media.url) {
					video.src = media.url;
				}
				
				video.load();
			}
		});

		if (errorMessage) {
			setError(errorMessage);
		}
		setIsLoading(false);
	}, [media.url]);

	const handleLoadedData = useCallback(() => {
		setError(null);
		setHasLoadedData(true);
		setIsLoading(false);
		isLoadingRef.current = false;
		if (media.url) {
			mediaCache.markAsLoaded(media.url);
		}
	}, [media.url]);

	const handleCanPlay = useCallback(() => {
		setError(null);
		if (media.url) {
			mediaCache.markAsLoaded(media.url);
		}
	}, [media.url]);

	const handleLoadedMetadata = useCallback(() => {
		if (mediaRef.current && !hasLoadedData) {
			mediaRef.current.currentTime = 0.1;
		}
	}, [hasLoadedData]);

	return {
		mediaRef,
		isMuted,
		isPlaying,
		error,
		userPaused,
		isPlayButtonBlocked,
		togglePlayPause,
		handleError,
		handleLoadedData,
		handleCanPlay,
		handleLoadedMetadata,
		preloadStrategy: preloadStrategyRef.current,
		isLoading,
		networkSpeed,
	};
}
