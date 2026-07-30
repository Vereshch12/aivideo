import { create } from 'zustand';

interface PwaState {
	isInstallable: boolean;
	deferredPrompt: any;
	setIsInstallable: (isInstallable: boolean) => void;
	setDeferredPrompt: (prompt: any) => void;
	hideInstallPrompt: () => void;
}

export const usePwaStore = create<PwaState>(set => ({
	isInstallable: false,
	deferredPrompt: null,

	setIsInstallable: isInstallable => set({ isInstallable }),
	setDeferredPrompt: deferredPrompt => set({ deferredPrompt }),

	hideInstallPrompt: () => {
		set({ isInstallable: false, deferredPrompt: null });
		// Сохраняем в localStorage, чтобы не показывать снова некоторое время
		localStorage.setItem('pwa-install-prompt-hidden', Date.now().toString());
	},
}));
