import { useEffect, useState } from 'react';

interface WelcomeBonusData {
	amount: number;
	isReferral: boolean;
	referrerUsername: string | null;
}

export function useWelcomeBonus(isAuthenticated: boolean) {
	const [showWelcomeBonusDialog, setShowWelcomeBonusDialog] = useState(false);
	const [welcomeBonusData, setWelcomeBonusData] = useState<WelcomeBonusData | null>(null);

	useEffect(() => {
		if (typeof window === 'undefined' || !isAuthenticated) return;
		
		const welcomeBonusDataStr = sessionStorage.getItem('showWelcomeBonus');
		if (welcomeBonusDataStr) {
			try {
				const data = JSON.parse(welcomeBonusDataStr);
				setWelcomeBonusData(data);
				setShowWelcomeBonusDialog(true);
				sessionStorage.removeItem('showWelcomeBonus');
			} catch (error) {
				console.error('Error parsing welcome bonus data:', error);
				sessionStorage.removeItem('showWelcomeBonus');
			}
		}
	}, [isAuthenticated]);

	const closeWelcomeBonus = () => {
		setShowWelcomeBonusDialog(false);
		setWelcomeBonusData(null);
	};

	return {
		showWelcomeBonusDialog,
		welcomeBonusData,
		closeWelcomeBonus,
	};
}
