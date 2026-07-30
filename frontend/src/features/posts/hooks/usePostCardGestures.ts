import { useRef, useState, useCallback } from 'react';
import { flushSync } from 'react-dom';

interface UsePostCardGesturesOptions {
	hasMultipleMedia: boolean;
	currentMediaIndex: number;
	mediaCount: number;
	onMediaIndexChange: (index: number | ((prev: number) => number)) => void;
	onLike: () => void;
	isLikeUpdating: boolean;
	onShowDoubleTapHeart: (show: boolean) => void;
	cardRef: React.RefObject<HTMLDivElement>;
}

export function usePostCardGestures({
	hasMultipleMedia,
	currentMediaIndex,
	mediaCount,
	onMediaIndexChange,
	onLike,
	isLikeUpdating,
	onShowDoubleTapHeart,
	cardRef,
}: UsePostCardGesturesOptions) {
	const lastTapTime = useRef<number>(0);
	const pointerStartX = useRef<number | null>(null);
	const pointerStartY = useRef<number | null>(null);
	const pointerIdRef = useRef<number | null>(null);
	const pointerStartTime = useRef<number>(0);
	const lastWheelTimestamp = useRef<number>(0);
	const dragOffsetX = useRef(0);
	const isDraggingMedia = useRef(false);
	const [isDraggingMediaState, setIsDraggingMediaState] = useState(false);
	const containerWidth = useRef(0);
	const [dragOffsetXState, setDragOffsetXState] = useState(0);
	const swipeDirectionMedia = useRef<'vertical' | 'horizontal' | null>(null);

	const SWIPE_THRESHOLD_X = 50;
	const SWIPE_VELOCITY_THRESHOLD_X = 0.3;
	const SNAP_THRESHOLD_X = 0.3;

	const handleDoubleTap = useCallback(() => {
		const now = Date.now();
		const DOUBLE_TAP_DELAY = 300;

		if (now - lastTapTime.current < DOUBLE_TAP_DELAY) {
			if (!isLikeUpdating) {
				onLike();
				onShowDoubleTapHeart(true);
				setTimeout(() => onShowDoubleTapHeart(false), 800);
			}
		}
		lastTapTime.current = now;
	}, [isLikeUpdating, onLike, onShowDoubleTapHeart]);

	const onPointerDown = useCallback((e: React.PointerEvent) => {
		if (!hasMultipleMedia) return;

		if (e.pointerType === 'mouse' && e.button !== 0) return;

		pointerStartX.current = e.clientX;
		pointerStartY.current = e.clientY;
		pointerIdRef.current = e.pointerId;
		pointerStartTime.current = Date.now();
		dragOffsetX.current = 0;
		setDragOffsetXState(0);
		swipeDirectionMedia.current = null;
		isDraggingMedia.current = true;
		setIsDraggingMediaState(true);

		if (cardRef.current) {
			containerWidth.current = cardRef.current.clientWidth || window.innerWidth;
		}

		try {
			(e.target as Element).setPointerCapture(e.pointerId);
		} catch {
			// Ignore
		}
	}, [hasMultipleMedia, cardRef]);

	const onPointerMove = useCallback((e: React.PointerEvent) => {
		if (pointerStartX.current === null || pointerIdRef.current !== e.pointerId) return;

		const currentX = e.clientX;
		const currentY = e.clientY;
		const dx = pointerStartX.current - currentX;
		const dy = (pointerStartY.current ?? 0) - currentY;
		const absDx = Math.abs(dx);
		const absDy = Math.abs(dy);

		if (swipeDirectionMedia.current === null) {
			const MIN_DELTA = 10;
			if (absDx > MIN_DELTA || absDy > MIN_DELTA) {
				if (absDx > absDy * 1.5) {
					swipeDirectionMedia.current = 'horizontal';
				} else if (absDy > absDx * 1.5) {
					swipeDirectionMedia.current = 'vertical';
					isDraggingMedia.current = false;
					setIsDraggingMediaState(false);
					pointerStartX.current = null;
					pointerStartY.current = null;
					pointerIdRef.current = null;
					return;
				}
			}
		}

		if (swipeDirectionMedia.current !== 'horizontal' || !isDraggingMedia.current) return;

		let dragOffsetValue = dx;

		if (dx < 0 && currentMediaIndex === 0) {
			dragOffsetValue = dx * 0.2;
		}
		if (dx > 0 && currentMediaIndex >= mediaCount - 1) {
			dragOffsetValue = dx * 0.2;
		}

		dragOffsetX.current = dragOffsetValue;
		setDragOffsetXState(dragOffsetValue);
	}, [currentMediaIndex, mediaCount]);

	const onPointerUp = useCallback((e: React.PointerEvent) => {
		if (pointerStartX.current === null || pointerIdRef.current !== e.pointerId) {
			pointerStartX.current = null;
			pointerStartY.current = null;
			pointerIdRef.current = null;
			isDraggingMedia.current = false;
			setIsDraggingMediaState(false);
			dragOffsetX.current = 0;
			setDragOffsetXState(0);
			swipeDirectionMedia.current = null;
			return;
		}

		if (swipeDirectionMedia.current === 'vertical') {
			pointerStartX.current = null;
			pointerStartY.current = null;
			pointerIdRef.current = null;
			isDraggingMedia.current = false;
			setIsDraggingMediaState(false);
			dragOffsetX.current = 0;
			setDragOffsetXState(0);
			swipeDirectionMedia.current = null;
			try {
				(e.target as Element).releasePointerCapture(e.pointerId);
			} catch {}
			return;
		}

		if (swipeDirectionMedia.current !== 'horizontal') {
			pointerStartX.current = null;
			pointerStartY.current = null;
			pointerIdRef.current = null;
			isDraggingMedia.current = false;
			setIsDraggingMediaState(false);
			dragOffsetX.current = 0;
			setDragOffsetXState(0);
			swipeDirectionMedia.current = null;
			try {
				(e.target as Element).releasePointerCapture(e.pointerId);
			} catch {}
			return;
		}

		const dx = pointerStartX.current - e.clientX;
		const dy = (pointerStartY.current ?? 0) - e.clientY;
		const timeDiff = Date.now() - pointerStartTime.current;
		const velocity = Math.abs(dx) / Math.max(timeDiff, 1);

		const dragPercent = Math.abs(dragOffsetX.current) / containerWidth.current;

		const shouldSwipe =
			(Math.abs(dx) > SWIPE_THRESHOLD_X && Math.abs(dx) > Math.abs(dy) * 1.5) ||
			(Math.abs(dx) > 30 && Math.abs(dx) > Math.abs(dy) * 1.5 && velocity > SWIPE_VELOCITY_THRESHOLD_X) ||
			(dragPercent > SNAP_THRESHOLD_X && Math.abs(dx) > Math.abs(dy) * 1.5);

		if (shouldSwipe && Math.abs(dx) > 50) {
			const goingRight = dx > 0;

			isDraggingMedia.current = false;
			setIsDraggingMediaState(false);

			flushSync(() => {
				if (goingRight && currentMediaIndex < mediaCount - 1) {
					onMediaIndexChange((i) => i + 1);
				} else if (!goingRight && currentMediaIndex > 0) {
					onMediaIndexChange((i) => i - 1);
				}

				dragOffsetX.current = 0;
				setDragOffsetXState(0);
			});
		} else {
			isDraggingMedia.current = false;
			setIsDraggingMediaState(false);

			dragOffsetX.current = 0;
			setDragOffsetXState(0);
		}

		swipeDirectionMedia.current = null;
		pointerStartX.current = null;
		pointerStartY.current = null;
		pointerIdRef.current = null;

		try {
			(e.target as Element).releasePointerCapture(e.pointerId);
		} catch {
			// Ignore
		}
	}, [currentMediaIndex, mediaCount, onMediaIndexChange]);

	const onWheel = useCallback((e: React.WheelEvent) => {
		if (!hasMultipleMedia) return;

		const deltaX = e.deltaX;
		const deltaY = e.deltaY;
		const now = Date.now();

		if (Math.abs(deltaY) > Math.abs(deltaX)) return;

		if (now - lastWheelTimestamp.current < 800) {
			return;
		}

		if (deltaX > 10 && currentMediaIndex < mediaCount - 1) {
			onMediaIndexChange((i) => i + 1);
			lastWheelTimestamp.current = now;
		} else if (deltaX < -10 && currentMediaIndex > 0) {
			onMediaIndexChange((i) => i - 1);
			lastWheelTimestamp.current = now;
		}
	}, [hasMultipleMedia, currentMediaIndex, mediaCount, onMediaIndexChange]);

	const resetDragState = useCallback(() => {
		dragOffsetX.current = 0;
		setDragOffsetXState(0);
		isDraggingMedia.current = false;
		setIsDraggingMediaState(false);
	}, []);

	return {
		onPointerDown,
		onPointerMove,
		onPointerUp,
		onWheel,
		handleDoubleTap,
		dragOffsetX: dragOffsetXState,
		isDraggingMedia: isDraggingMediaState,
		resetDragState,
	};
}
