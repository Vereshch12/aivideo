'use client';

import { useState, useEffect } from 'react';
import { settingsService } from '@/features/settings/api/settingsService';
import { Button } from '@/shared/ui/button/button';
import { Dropdown } from '@/shared/ui/dropdown/dropdown';
import { useTheme, Theme } from '@/shared/hooks/useTheme';
import { useTranslation } from '@/shared/hooks/useTranslation';
import { useLanguageStore } from '@/features/settings/model/useLanguageStore';
import { localeNames, Locale } from '@/i18n';
import toast from 'react-hot-toast';

interface AdditionalSettingsSectionProps {
	settings: {
		language: string;
		theme: string;
		autoplayVideos: boolean;
		defaultVideoQuality: string;
		autoSavePosts: boolean;
		showWarnings: boolean;
	};
	onUpdate: (updated: Partial<AdditionalSettingsSectionProps['settings']>) => void;
}

export function AdditionalSettingsSection({ settings, onUpdate }: AdditionalSettingsSectionProps) {
	const [localSettings, setLocalSettings] = useState(settings);
	const [saving, setSaving] = useState(false);
	const { theme, setTheme } = useTheme();
	const { t } = useTranslation();
	const { locale, setLocale } = useLanguageStore();

	// Синхронизируем локальные настройки с текущей темой и языком
	useEffect(() => {
		setLocalSettings(prev => ({ ...prev, theme, language: locale }));
	}, [theme, locale]);

	const handleToggle = (field: keyof typeof localSettings) => {
		if (field === 'language' || field === 'theme' || field === 'defaultVideoQuality') {
			return; // Эти поля обрабатываются отдельно
		}
		setLocalSettings(prev => ({
			...prev,
			[field]: !prev[field],
		}));
	};

	const handleSave = async () => {
		setSaving(true);
		try {
			await settingsService.updateAdditionalSettings(localSettings);
			// Update language store when saving
			if (localSettings.language && localSettings.language !== locale) {
				setLocale(localSettings.language as Locale);
			}
			onUpdate(localSettings);
			toast.success(t('settings.settingsUpdated'));
		} catch (error: any) {
			toast.error(error.message || t('settings.failedToUpdate'));
		} finally {
			setSaving(false);
		}
	};

	const ToggleSwitch = ({ checked, onChange }: { checked: boolean; onChange: () => void }) => (
		<button
			type="button"
			onClick={onChange}
			className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
				checked ? 'bg-primary-600' : 'bg-gray-300'
			}`}
		>
			<span
				className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
					checked ? 'translate-x-6' : 'translate-x-1'
				}`}
			/>
		</button>
	);

	return (
		<div className="bg-[var(--card-bg)] rounded-2xl p-6 border border-[var(--border-color)]">
			<h2 className="text-xl font-semibold text-[var(--foreground)] mb-6">{t('settings.additionalSettings')}</h2>
			
			<div className="space-y-6">
				<div>
					<label className="block text-sm font-medium text-[var(--foreground)] mb-2">
						{t('settings.interfaceLanguage')}
					</label>
					<Dropdown
						options={(['en', 'ru', 'es', 'fr', 'de'] as Locale[]).map(lang => ({
							value: lang,
							label: localeNames[lang],
						}))}
						value={localSettings.language}
						onChange={(value) => {
							setLocalSettings(prev => ({ ...prev, language: value }));
							setLocale(value as Locale);
						}}
						placeholder={t('settings.selectLanguage')}
					/>
				</div>

				<div>
					<label className="block text-sm font-medium text-[var(--foreground)] mb-2">
						{t('nav.theme')}
					</label>
					<Dropdown
						options={[
							{ value: 'dark', label: 'Dark' },
							{ value: 'light', label: 'Light' },
						]}
						value={theme}
						onChange={(value) => setTheme(value as Theme)}
						placeholder="Select theme"
					/>
				</div>

				<div className="space-y-4 pt-4 border-t border-[var(--border-color)]">
					<SettingItem
						label="Autoplay Videos in Feed"
						description="Automatically play videos when scrolling through the feed"
						checked={localSettings.autoplayVideos}
						onChange={() => handleToggle('autoplayVideos')}
						comingSoon
					/>

					<div>
						<label className="block text-sm font-medium text-[var(--foreground)] mb-2">
							Default Video Quality
						</label>
						<Dropdown
							options={[
								{ value: 'auto', label: 'Auto' },
								{ value: '1080p', label: '1080p' },
								{ value: '720p', label: '720p' },
								{ value: '480p', label: '480p' },
							]}
							value={localSettings.defaultVideoQuality}
							onChange={(value) => setLocalSettings(prev => ({ ...prev, defaultVideoQuality: value }))}
							placeholder="Select quality"
						/>
						<p className="mt-1 text-xs text-purple-500 font-medium">Coming soon</p>
					</div>

					<SettingItem
						label="Auto-save Posts"
						description="Automatically save drafts of your posts"
						checked={localSettings.autoSavePosts}
						onChange={() => handleToggle('autoSavePosts')}
						comingSoon
					/>

					<SettingItem
						label="Show Warnings Before Actions"
						description="Display confirmation dialogs before important actions"
						checked={localSettings.showWarnings}
						onChange={() => handleToggle('showWarnings')}
						comingSoon
					/>
				</div>
			</div>

			<div className="flex justify-end pt-6 border-t border-[var(--border-color)] mt-6">
				<Button onClick={handleSave} disabled={saving} isLoading={saving}>
					{t('settings.saveChanges')}
				</Button>
			</div>
		</div>
	);
}

function SettingItem({ label, description, checked, onChange, comingSoon }: { 
	label: string; 
	description: string; 
	checked: boolean; 
	onChange: () => void;
	comingSoon?: boolean;
}) {
	return (
		<div className="flex items-center justify-between">
			<div className="flex-1">
				<p className="text-[var(--foreground)] font-medium">{label}</p>
				<p className="text-sm text-[var(--text-secondary)]">{description}</p>
				{comingSoon && (
					<p className="text-xs text-purple-500 font-medium mt-1">Coming soon</p>
				)}
			</div>
			<button
				type="button"
				onClick={onChange}
				className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ml-4 ${
					checked ? 'bg-primary-600' : 'bg-gray-300'
				}`}
			>
				<span
					className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
						checked ? 'translate-x-6' : 'translate-x-1'
					}`}
				/>
			</button>
		</div>
	);
}
