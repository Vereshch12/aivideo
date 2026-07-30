'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { getApiBaseUrl } from '@/shared/utils/apiUrl';
import { useTranslation } from '@/shared/hooks/useTranslation';
import { SparklesIcon, PlayIcon, PauseIcon, TrashIcon } from '@heroicons/react/24/outline';
import { LLM_MODEL_OPTIONS, VIDEO_MODEL_CONFIGS, getDurationOptionsForModel } from '@/features/generation/constants';

interface QueueItem {
	id: string;
	prompt: string;
	sceneCount: number;
	llmModel: string;
	videoModel: string;
	duration: number;
	status: 'pending' | 'processing' | 'completed' | 'failed';
	createdAt: string;
	error?: string;
}

export default function AdminGenerationPage() {
	const router = useRouter();
	const { t } = useTranslation();
	const [queue, setQueue] = useState<QueueItem[]>([]);
	const [isPaused, setIsPaused] = useState(false);
	const [isProcessing, setIsProcessing] = useState(false);
	const [loading, setLoading] = useState(true);
	const [prompt, setPrompt] = useState('');
	const [sceneCount, setSceneCount] = useState(4);
	const [llmModel, setLlmModel] = useState('llm-pro');
	const [videoModel, setVideoModel] = useState('text-to-video-pro');
	const [duration, setDuration] = useState(8);
	const [submitting, setSubmitting] = useState(false);
	const [cancelConfirm, setCancelConfirm] = useState<string | null>(null);
	const apiBaseUrl = getApiBaseUrl();

	const loadQueue = async () => {
		try {
			const response = await fetch(`${apiBaseUrl}/api/admin/generation/queue`, {
				credentials: 'include',
			});

			if (response.ok) {
				const data = await response.json();
				setQueue(data.data?.queue || []);
				setIsPaused(data.data?.isPaused || false);
				setIsProcessing(data.data?.isProcessing || false);
			} else if (response.status === 401) {
				router.push('/admin/login');
			}
		} catch (error) {
			console.error('Failed to load queue:', error);
		} finally {
			setLoading(false);
		}
	};

	useEffect(() => {
		loadQueue();
		const interval = setInterval(loadQueue, 5000); // Обновляем каждые 5 секунд
		return () => clearInterval(interval);
	}, []);

	const handleAddToQueue = async () => {
		if (!prompt.trim()) {
			alert(t('admin.generation.promptPlaceholder'));
			return;
		}

		setSubmitting(true);
		try {
			const response = await fetch(`${apiBaseUrl}/api/admin/generation/queue`, {
				method: 'POST',
				headers: {
					'Content-Type': 'application/json',
				},
				credentials: 'include',
				body: JSON.stringify({
					prompt: prompt.trim(),
					sceneCount: sceneCount,
					llmModel: llmModel,
					videoModel: videoModel,
					duration: duration,
				}),
			});

			if (response.ok) {
				const data = await response.json();
				setQueue(prev => [...prev, data.data.queueItem]);
				setPrompt('');
				setSceneCount(4);
				setLlmModel('llm-pro');
				setVideoModel('text-to-video-pro');
				setDuration(8);
				loadQueue();
			} else {
				const errorData = await response.json();
				alert(errorData.error || t('errors.generic'));
			}
		} catch (error) {
			alert(t('errors.generic'));
		} finally {
			setSubmitting(false);
		}
	};

	const handlePause = async () => {
		try {
			const response = await fetch(`${apiBaseUrl}/api/admin/generation/pause`, {
				method: 'POST',
				credentials: 'include',
			});

			if (response.ok) {
				setIsPaused(true);
				loadQueue();
			}
		} catch (error) {
			alert('Ошибка при паузе генерации');
		}
	};

	const handleResume = async () => {
		try {
			const response = await fetch(`${apiBaseUrl}/api/admin/generation/resume`, {
				method: 'POST',
				credentials: 'include',
			});

			if (response.ok) {
				setIsPaused(false);
				loadQueue();
			}
		} catch (error) {
			alert('Ошибка при возобновлении генерации');
		}
	};

	const getStatusColor = (status: string) => {
		switch (status) {
			case 'pending':
				return 'bg-gray-700 text-gray-300';
			case 'processing':
				return 'bg-blue-600 text-white';
			case 'completed':
				return 'bg-green-600 text-white';
			case 'failed':
				return 'bg-red-600 text-white';
			default:
				return 'bg-gray-700 text-gray-300';
		}
	};

	const getStatusText = (status: string) => {
		switch (status) {
			case 'pending':
				return t('admin.generation.statusPending');
			case 'processing':
				return t('admin.generation.statusProcessing');
			case 'completed':
				return t('admin.generation.statusCompleted');
			case 'failed':
				return t('admin.generation.statusFailed');
			default:
				return status;
		}
	};

	const handleCancelTask = async (taskId: string) => {
		try {
			const response = await fetch(`${apiBaseUrl}/api/admin/generation/queue/${taskId}`, {
				method: 'DELETE',
				credentials: 'include',
			});

			if (response.ok) {
				setCancelConfirm(null);
				loadQueue();
			} else {
				const errorData = await response.json();
				alert(errorData.error || t('errors.generic'));
			}
		} catch (error) {
			alert(t('errors.generic'));
		}
	};

	return (
		<div className="max-w-7xl mx-auto space-y-3 sm:space-y-4 md:space-y-6">
			<div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 sm:gap-4">
				<div>
					<h1 className="text-xl sm:text-2xl font-semibold text-white">{t('admin.generation.title')}</h1>
					<p className="text-gray-400 text-xs sm:text-sm mt-1">{t('admin.generation.description')}</p>
				</div>
				<div className="flex gap-2">
					{isPaused ? (
						<button
							onClick={handleResume}
							className="flex items-center gap-1.5 sm:gap-2 px-3 sm:px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors text-xs sm:text-sm"
						>
							<PlayIcon className="w-4 h-4 sm:w-5 sm:h-5" />
							{t('admin.generation.resume')}
						</button>
					) : (
						<button
							type="button"
							onClick={(e) => {
								e.preventDefault();
								e.stopPropagation();
								handlePause();
							}}
							className="flex items-center gap-1.5 sm:gap-2 px-3 sm:px-4 py-2 bg-yellow-600 text-white rounded-lg hover:bg-yellow-700 transition-colors cursor-pointer active:bg-yellow-800 focus:outline-none focus:ring-2 focus:ring-yellow-500 text-xs sm:text-sm"
						>
							<PauseIcon className="w-4 h-4 sm:w-5 sm:h-5" />
							<span className="hidden sm:inline">{t('admin.generation.pauseCurrentTask')}</span>
							<span className="sm:hidden">{t('admin.generation.pause')}</span>
						</button>
					)}
				</div>
			</div>

			{/* Add to Queue Form */}
			<div className="bg-gray-900 rounded-lg border border-gray-800 p-3 sm:p-4 md:p-6 space-y-3 sm:space-y-4">
				<div>
					<label className="block text-xs sm:text-sm font-medium text-gray-300 mb-2">
						{t('admin.generation.prompt')}
					</label>
					<textarea
						value={prompt}
						onChange={(e) => setPrompt(e.target.value)}
						placeholder={t('admin.generation.promptPlaceholder')}
						rows={3}
						className="w-full px-3 sm:px-4 py-2 bg-gray-800 border border-gray-700 rounded-lg text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500 resize-none text-sm sm:text-base"
					/>
				</div>
				<div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
					<div>
						<label className="block text-xs sm:text-sm font-medium text-gray-300 mb-2">
							{t('admin.generation.sceneCount')}
						</label>
						<input
							type="number"
							value={sceneCount}
							onChange={(e) => setSceneCount(Math.max(1, Math.min(10, parseInt(e.target.value) || 4)))}
							min="1"
							max="10"
							className="w-full px-3 sm:px-4 py-2 bg-gray-800 border border-gray-700 rounded-lg text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm sm:text-base"
						/>
					</div>
					<div>
						<label className="block text-xs sm:text-sm font-medium text-gray-300 mb-2">
							{t('admin.generation.llmModel')}
						</label>
						<select
							value={llmModel}
							onChange={(e) => setLlmModel(e.target.value)}
							className="w-full px-3 sm:px-4 py-2 bg-gray-800 border border-gray-700 rounded-lg text-white focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm sm:text-base"
						>
							{LLM_MODEL_OPTIONS.filter(opt => !opt.disabled).map(option => (
								<option key={option.value} value={option.value}>
									{option.label}
								</option>
							))}
						</select>
					</div>
					<div>
						<label className="block text-xs sm:text-sm font-medium text-gray-300 mb-2">
							{t('admin.generation.videoModel')}
						</label>
						<select
							value={videoModel}
							onChange={(e) => {
								const newVideoModel = e.target.value;
								setVideoModel(newVideoModel);
								// Обновляем длительность при смене модели
								const durations = getDurationOptionsForModel(newVideoModel);
								if (durations.length > 0) {
									const middleIndex = Math.floor(durations.length / 2);
									setDuration(parseInt(durations[middleIndex].value));
								}
							}}
							className="w-full px-3 sm:px-4 py-2 bg-gray-800 border border-gray-700 rounded-lg text-white focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm sm:text-base"
						>
							{VIDEO_MODEL_CONFIGS.filter(config => !config.disabled).map(config => (
								<option key={config.value} value={config.value}>
									{config.label}
								</option>
							))}
						</select>
					</div>
					<div>
						<label className="block text-xs sm:text-sm font-medium text-gray-300 mb-2">
							{t('admin.generation.duration')}
						</label>
						<select
							value={duration}
							onChange={(e) => setDuration(parseInt(e.target.value))}
							className="w-full px-3 sm:px-4 py-2 bg-gray-800 border border-gray-700 rounded-lg text-white focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm sm:text-base"
						>
							{getDurationOptionsForModel(videoModel).map(option => (
								<option key={option.value} value={option.value}>
									{option.label}
								</option>
							))}
						</select>
					</div>
				</div>
				<div className="flex justify-end">
					<button
						onClick={handleAddToQueue}
						disabled={!prompt.trim() || submitting}
						className="w-full sm:w-auto px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed text-sm sm:text-base"
					>
						{submitting ? t('common.loading') : t('admin.generation.addToQueue')}
					</button>
				</div>
			</div>

			{/* Queue Status */}
			<div className="bg-gray-900 rounded-lg border border-gray-800 p-3 sm:p-4">
				<div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
					<div className="text-xs sm:text-sm text-gray-400">
						{t('admin.generation.status', { status: isPaused ? t('admin.generation.statusPaused') : isProcessing ? t('admin.generation.statusProcessing') : t('admin.generation.statusActive') })}
					</div>
					<div className="text-xs sm:text-sm text-gray-400 break-words">
						{t('admin.generation.queueStats', {
							total: queue.length,
							waiting: queue.filter(q => q.status === 'pending').length,
							processing: queue.filter(q => q.status === 'processing').length,
							completed: queue.filter(q => q.status === 'completed').length,
							errors: queue.filter(q => q.status === 'failed').length
						})}
					</div>
				</div>
			</div>

			{/* Queue List */}
			<div className="bg-gray-900 rounded-lg border border-gray-800 overflow-hidden">
				{loading && queue.length === 0 ? (
					<div className="flex items-center justify-center py-8 sm:py-12">
						<div className="animate-spin rounded-full h-6 w-6 sm:h-8 sm:w-8 border-2 border-blue-500 border-t-transparent"></div>
					</div>
				) : (
					<>
						{/* Mobile Cards View */}
						<div className="md:hidden divide-y divide-gray-800">
							{queue.map((item) => (
								<div key={item.id} className="p-3 hover:bg-gray-800/50">
									<div className="flex items-start justify-between gap-2 mb-2">
										<div className="flex-1 min-w-0">
											<p className="text-sm text-gray-300 line-clamp-2 break-words mb-2">
												{item.prompt}
											</p>
											<div className="flex items-center gap-3 flex-wrap">
												<span className="text-xs text-gray-400">
													{t('admin.generation.sceneCount')}: <span className="text-gray-300">{item.sceneCount}</span>
												</span>
												<span className={`px-2 py-0.5 rounded text-xs ${getStatusColor(item.status)}`}>
													{getStatusText(item.status)}
												</span>
											</div>
											<p className="text-xs text-gray-400 mt-1">
												{new Date(item.createdAt).toLocaleString()}
											</p>
											{item.error && (
												<p className="text-xs text-red-400 mt-1 break-words">
													{item.error}
												</p>
											)}
										</div>
										{item.status === 'pending' && (
											<button
												onClick={() => setCancelConfirm(item.id)}
												className="text-red-400 hover:text-red-300 transition-colors p-2 flex-shrink-0"
												title={t('admin.generation.deleteFromQueue')}
											>
												<TrashIcon className="w-5 h-5" />
											</button>
										)}
									</div>
								</div>
							))}
						</div>

						{/* Desktop Table View */}
						<div className="hidden md:block overflow-x-auto">
							<table className="w-full">
								<thead className="bg-gray-800 border-b border-gray-700">
									<tr>
										<th className="px-4 py-3 text-left text-xs font-medium text-gray-400 uppercase tracking-wider">{t('admin.generation.prompt')}</th>
										<th className="px-4 py-3 text-left text-xs font-medium text-gray-400 uppercase tracking-wider">{t('admin.generation.sceneCount')}</th>
										<th className="px-4 py-3 text-left text-xs font-medium text-gray-400 uppercase tracking-wider">{t('admin.moderation.status')}</th>
										<th className="px-4 py-3 text-left text-xs font-medium text-gray-400 uppercase tracking-wider">{t('admin.moderation.date')}</th>
										<th className="px-4 py-3 text-left text-xs font-medium text-gray-400 uppercase tracking-wider">{t('admin.generation.error')}</th>
										<th className="px-4 py-3 text-left text-xs font-medium text-gray-400 uppercase tracking-wider">{t('admin.moderation.actions')}</th>
									</tr>
								</thead>
								<tbody className="divide-y divide-gray-800">
									{queue.map((item) => (
										<tr key={item.id} className="hover:bg-gray-800/50">
											<td className="px-4 py-3 text-sm text-gray-300 max-w-md">
												<div className="truncate" title={item.prompt}>
													{item.prompt}
												</div>
											</td>
											<td className="px-4 py-3 text-sm text-gray-300">{item.sceneCount}</td>
											<td className="px-4 py-3 text-sm">
												<span className={`px-2 py-1 rounded text-xs ${getStatusColor(item.status)}`}>
													{getStatusText(item.status)}
												</span>
											</td>
											<td className="px-4 py-3 text-sm text-gray-400">
												{new Date(item.createdAt).toLocaleString()}
											</td>
											<td className="px-4 py-3 text-sm text-red-400 max-w-md">
												{item.error ? (
													<div className="truncate" title={item.error}>
														{item.error}
													</div>
												) : (
													'-'
												)}
											</td>
											<td className="px-4 py-3 text-sm">
												{item.status === 'pending' && (
													<button
														onClick={() => setCancelConfirm(item.id)}
														className="text-red-400 hover:text-red-300 transition-colors"
														title={t('admin.generation.deleteFromQueue')}
													>
														<TrashIcon className="w-5 h-5" />
													</button>
												)}
											</td>
										</tr>
									))}
								</tbody>
							</table>
						</div>
					</>
				)}

				{queue.length === 0 && !loading && (
					<div className="text-center py-8 sm:py-12 text-gray-400 text-sm sm:text-base">
						{t('admin.generation.noQueue')}
					</div>
				)}
			</div>

			{/* Cancel Confirmation Dialog */}
			{cancelConfirm && (
				<div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-3 sm:p-4">
					<div className="bg-gray-900 rounded-lg border border-gray-800 p-4 sm:p-6 max-w-md w-full">
						<h2 className="text-lg sm:text-xl font-semibold text-white mb-3 sm:mb-4">{t('admin.generation.deleteConfirm')}</h2>
						<p className="text-sm sm:text-base text-gray-300 mb-4 sm:mb-6">
							{t('admin.generation.deleteMessage')}
						</p>
						<div className="flex flex-col sm:flex-row gap-2 sm:gap-3 justify-end">
							<button
								onClick={() => setCancelConfirm(null)}
								className="w-full sm:w-auto px-3 sm:px-4 py-2 bg-gray-800 text-gray-300 rounded-lg hover:bg-gray-700 transition-colors text-sm sm:text-base"
							>
								{t('common.cancel')}
							</button>
							<button
								onClick={() => handleCancelTask(cancelConfirm)}
								className="w-full sm:w-auto px-3 sm:px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors text-sm sm:text-base"
							>
								{t('admin.generation.deleteFromQueue')}
							</button>
						</div>
					</div>
				</div>
			)}
		</div>
	);
}

