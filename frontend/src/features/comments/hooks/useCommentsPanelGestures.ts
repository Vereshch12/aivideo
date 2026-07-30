import { useState, useRef, useCallback, useEffect } from 'react';

interface UseCommentsPanelGesturesOptions {
	panelHeight: 'half' | 'full';
	setPanelHeight: (height: 'half' | 'full') => void;
	isOpen: boolean;
	onPanelHeightChange?: (height: 'half' | 'full') => void;
	onClose: () => void;
}

export function useCommentsPanelGestures({
	panelHeight,
	setPanelHeight,
	isOpen,
	onPanelHeightChange,
	onClose,
}: UseCommentsPanelGesturesOptions) {
	const [dragY, setDragY] = useState<number | null>(null);
	const [isDragging, setIsDragging] = useState(false);
	const [isClosing, setIsClosing] = useState(false);
	const dragStartYRef = useRef<number>(0);
	const panelHeightRef = useRef<'half' | 'full'>('half');
	const touchIdRef = useRef<number | null>(null);
	const isDraggingRef = useRef(false);
	const dragYRef = useRef<number | null>(null);
	const handleGlobalTouchMoveRef = useRef<((e: TouchEvent) => void) | null>(null);
	const handleGlobalTouchEndRef = useRef<((e: TouchEvent) => void) | null>(null);

	const handleGlobalTouchMove = useCallback((e: TouchEvent) => {
		if (!isDraggingRef.current || touchIdRef.current === null) return;
		
		const touch = Array.from(e.touches).find(t => t.identifier === touchIdRef.current);
		if (!touch) return;
		
		e.stopPropagation();
		e.preventDefault();
		
		const deltaY = touch.clientY - dragStartYRef.current;
		const windowHeight = window.innerHeight;
		const pointsOffset = 96;
		const safeAreaTop = 44;
		const maxHeight = windowHeight - pointsOffset - safeAreaTop;
		const halfHeight = windowHeight * 0.5;
		
		let newY = deltaY;
		
		if (panelHeightRef.current === 'half') {
			if (deltaY < 0) {
				const maxExpand = -(maxHeight - halfHeight);
				newY = Math.max(deltaY, maxExpand);
			} else {
				newY = Math.min(deltaY, windowHeight * 0.3);
			}
		} else {
			if (deltaY > 0) {
				newY = Math.min(deltaY, windowHeight * 0.5);
			} else {
				newY = 0;
			}
		}
		
		setDragY(newY);
		dragYRef.current = newY;
	}, []);

	const handleGlobalTouchEnd = useCallback((e: TouchEvent) => {
		if (!isDraggingRef.current) return;
		
		const touch = Array.from(e.changedTouches).find(t => t.identifier === touchIdRef.current);
		if (!touch && touchIdRef.current !== null) return;
		
		e.stopPropagation();
		e.preventDefault();
		
		if (handleGlobalTouchMoveRef.current) {
			document.removeEventListener('touchmove', handleGlobalTouchMoveRef.current);
		}
		if (handleGlobalTouchEndRef.current) {
			document.removeEventListener('touchend', handleGlobalTouchEndRef.current);
			document.removeEventListener('touchcancel', handleGlobalTouchEndRef.current);
		}
		
		const currentDragY = dragYRef.current ?? 0;
		const windowHeight = window.innerHeight;
		const threshold = windowHeight * 0.15;
		const velocity = Math.abs(currentDragY) / 300;
		
		if (panelHeightRef.current === 'half') {
			if (currentDragY < -threshold || (currentDragY < -50 && velocity > 0.3)) {
				setPanelHeight('full');
				onPanelHeightChange?.('full');
				setDragY(null);
			} else if (currentDragY > threshold || (currentDragY > 50 && velocity > 0.3)) {
				onClose();
			} else {
				setPanelHeight('half');
				onPanelHeightChange?.('half');
				setDragY(null);
			}
		} else {
			if (currentDragY > threshold || (currentDragY > 50 && velocity > 0.3)) {
				setPanelHeight('half');
				onPanelHeightChange?.('half');
				setDragY(null);
			} else {
				setPanelHeight('full');
				onPanelHeightChange?.('full');
				setDragY(null);
			}
		}
		
		setIsDragging(false);
		isDraggingRef.current = false;
		touchIdRef.current = null;
	}, [onClose, onPanelHeightChange]);

	useEffect(() => {
		handleGlobalTouchMoveRef.current = handleGlobalTouchMove;
		handleGlobalTouchEndRef.current = handleGlobalTouchEnd;
	}, [handleGlobalTouchMove, handleGlobalTouchEnd]);

	useEffect(() => {
		if (!isOpen) {
			setPanelHeight('half');
			setDragY(null);
			setIsDragging(false);
			isDraggingRef.current = false;
			touchIdRef.current = null;
			dragYRef.current = null;
			if (handleGlobalTouchMoveRef.current) {
				document.removeEventListener('touchmove', handleGlobalTouchMoveRef.current);
			}
			if (handleGlobalTouchEndRef.current) {
				document.removeEventListener('touchend', handleGlobalTouchEndRef.current);
				document.removeEventListener('touchcancel', handleGlobalTouchEndRef.current);
			}
			const video = document.querySelector('video');
			if (video && video.paused) {
				video.play().catch(() => {});
			}
		} else {
			setPanelHeight('half');
			setIsClosing(false);
		}
		
		return () => {
			document.removeEventListener('touchmove', handleGlobalTouchMove);
			document.removeEventListener('touchend', handleGlobalTouchEnd);
			document.removeEventListener('touchcancel', handleGlobalTouchEnd);
		};
	}, [isOpen, handleGlobalTouchMove, handleGlobalTouchEnd]);

	const handleTouchStart = useCallback((e: React.TouchEvent) => {
		e.stopPropagation();
		
		const touch = e.touches[0];
		if (!touch) return;
		
		touchIdRef.current = touch.identifier;
		dragStartYRef.current = touch.clientY;
		panelHeightRef.current = panelHeight;
		
		isDraggingRef.current = true;
		setIsDragging(true);
		setDragY(0);
		dragYRef.current = 0;
		
		if (handleGlobalTouchMoveRef.current) {
			document.removeEventListener('touchmove', handleGlobalTouchMoveRef.current);
		}
		if (handleGlobalTouchEndRef.current) {
			document.removeEventListener('touchend', handleGlobalTouchEndRef.current);
			document.removeEventListener('touchcancel', handleGlobalTouchEndRef.current);
		}
		
		handleGlobalTouchMoveRef.current = handleGlobalTouchMove;
		handleGlobalTouchEndRef.current = handleGlobalTouchEnd;
		
		document.addEventListener('touchmove', handleGlobalTouchMove, { passive: false });
		document.addEventListener('touchend', handleGlobalTouchEnd, { passive: false });
		document.addEventListener('touchcancel', handleGlobalTouchEnd, { passive: false });
		
		// Не вызываем preventDefault на React событии - оно может быть passive
		// preventDefault будет вызываться в глобальных обработчиках
	}, [panelHeight, handleGlobalTouchMove, handleGlobalTouchEnd]);

	const handleTouchMove = useCallback((e: React.TouchEvent) => {
		if (!isDraggingRef.current || touchIdRef.current === null) return;
		
		const touch = Array.from(e.touches).find(t => t.identifier === touchIdRef.current);
		if (!touch) return;
		
		e.stopPropagation();
		// Не вызываем preventDefault на React событии - оно может быть passive
		// preventDefault будет вызываться в глобальных обработчиках document
		
		const deltaY = touch.clientY - dragStartYRef.current;
		const windowHeight = window.innerHeight;
		const pointsOffset = 96;
		const safeAreaTop = 44;
		const maxHeight = windowHeight - pointsOffset - safeAreaTop;
		const halfHeight = windowHeight * 0.5;
		
		let newY = deltaY;
		
		if (panelHeightRef.current === 'half') {
			if (deltaY < 0) {
				const maxExpand = -(maxHeight - halfHeight);
				newY = Math.max(deltaY, maxExpand);
			} else {
				newY = Math.min(deltaY, windowHeight * 0.3);
			}
		} else {
			if (deltaY > 0) {
				newY = Math.min(deltaY, windowHeight * 0.5);
			} else {
				newY = 0;
			}
		}
		
		setDragY(newY);
		dragYRef.current = newY;
	}, []);

	const handleTouchEnd = useCallback((e?: React.TouchEvent) => {
		if (!isDraggingRef.current) {
			setIsDragging(false);
			isDraggingRef.current = false;
			touchIdRef.current = null;
			return;
		}
		
		if (e) {
			e.stopPropagation();
			e.preventDefault();
		}
		
		if (handleGlobalTouchMoveRef.current) {
			document.removeEventListener('touchmove', handleGlobalTouchMoveRef.current);
		}
		if (handleGlobalTouchEndRef.current) {
			document.removeEventListener('touchend', handleGlobalTouchEndRef.current);
			document.removeEventListener('touchcancel', handleGlobalTouchEndRef.current);
		}
		
		const currentDragY = dragYRef.current ?? 0;
		const windowHeight = window.innerHeight;
		const threshold = windowHeight * 0.15;
		const velocity = Math.abs(currentDragY) / 300;
		
		if (panelHeightRef.current === 'half') {
			if (currentDragY < -threshold || (currentDragY < -50 && velocity > 0.3)) {
				setPanelHeight('full');
				onPanelHeightChange?.('full');
				setDragY(null);
			} else if (currentDragY > threshold || (currentDragY > 50 && velocity > 0.3)) {
				onClose();
			} else {
				setPanelHeight('half');
				onPanelHeightChange?.('half');
				setDragY(null);
			}
		} else {
			if (currentDragY > threshold || (currentDragY > 50 && velocity > 0.3)) {
				setPanelHeight('half');
				onPanelHeightChange?.('half');
				setDragY(null);
			} else {
				setPanelHeight('full');
				onPanelHeightChange?.('full');
				setDragY(null);
			}
		}
		
		setIsDragging(false);
		isDraggingRef.current = false;
		touchIdRef.current = null;
	}, [onClose, onPanelHeightChange]);

	const handleClose = useCallback(() => {
		setIsClosing(true);
		setDragY(null);
		
		if (panelHeight === 'full') {
			setPanelHeight('half');
			setTimeout(() => {
				onClose();
				setIsClosing(false);
			}, 400);
		} else {
			// При закрытии из half делаем такую же плавную анимацию как при развороте в full (400ms)
			setTimeout(() => {
				onClose();
				setIsClosing(false);
			}, 400);
		}
	}, [panelHeight, onClose]);

	return {
		dragY,
		isDragging,
		isClosing,
		handleTouchStart,
		handleTouchMove,
		handleTouchEnd,
		handleClose,
		isDraggingRef,
	};
}
