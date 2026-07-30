import React, { useRef, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import toast from 'react-hot-toast';
import { postService } from '@/entities/post';
import { pollingService } from '../services/pollingService';
import { processScript, processVideos, formatStoryboardText } from '../lib/resultProcessor';
import { getDurationOptionsForModel } from '../constants';
import { GenerationResult } from '../types';
import { useGenerationState } from './useGenerationState';
import { useGameHintAnimation } from './useGameHintAnimation';
import { useAnalytics } from '@/shared/analytics';
import { useAuthStore } from '@/features/auth/model/useAuthStore';

interface UseGenerationFlowOptions {
	state: ReturnType<typeof useGenerationState>;
	gameHint: ReturnType<typeof useGameHintAnimation>;
	mode?: string;
	generationIdRef: React.MutableRefObject<string | null>;
}

export function useGenerationFlow({ state, gameHint, mode = 'step-by-step', generationIdRef }: UseGenerationFlowOptions) {
	const router = useRouter();
	const scriptIntervalRef = useRef<NodeJS.Timeout | null>(null);
	const { trackGeneration } = useAnalytics();
	const { isAuthenticated } = useAuthStore();

	const startProgressSimulation = useCallback(() => {
		if (scriptIntervalRef.current) {
			clearInterval(scriptIntervalRef.current);
		}
		scriptIntervalRef.current = setInterval(() => {
			const currentProgress = state.scriptGenerationProgress;
			if (currentProgress >= 95) {
				if (scriptIntervalRef.current) {
					clearInterval(scriptIntervalRef.current);
				}
				state.setScriptGenerationProgress(95);
			} else {
				state.setScriptGenerationProgress(currentProgress + 2);
			}
		}, 1000);
	}, [state]);

	const processApiResult = useCallback((result: GenerationResult) => {
		const storyboard = processScript(result);
		if (storyboard) {
			const durationOptions = getDurationOptionsForModel(state.videoModel);
			const defaultDuration = parseInt(durationOptions[0]?.value || '5');
			
			const storyboardWithDurations = storyboard.map(frame => ({
				...frame,
				duration: frame.duration || defaultDuration,
			}));
			
			state.setStoryboard(storyboardWithDurations);
			const storyboardText = formatStoryboardText(storyboardWithDurations);
			let textIndex = 0;
			const textInterval = setInterval(() => {
				state.setDisplayedText(storyboardText.slice(0, textIndex + 1));
				textIndex++;
				if (textIndex === storyboardText.length) {
					clearInterval(textInterval);
				}
			}, 25);
		}

		const videos = processVideos(result);
		if (videos.length > 0) {
			state.setImages(videos);
			state.setScriptGenerationProgress(100);
			state.setPhase('images_complete');

			if (result.savedMedia && Array.isArray(result.savedMedia)) {
				state.setSavedMedia(result.savedMedia);
			}
			if (result.caption) {
				state.setCaption(result.caption);
			}
			if (result.description) {
				state.setDescription(result.description);
			}
			if (result.postId) {
				state.setPostId(result.postId);
			}

			if (generationIdRef.current) {
				trackGeneration(generationIdRef.current, 'complete', {
					videos_count: videos.length,
					has_caption: !!result.caption,
					has_description: !!result.description,
				});
			}
		} else {
			state.setScriptGenerationProgress(100);
			state.setPhase('script_complete');
			
			if (generationIdRef.current) {
				trackGeneration(generationIdRef.current, 'complete', {
					videos_count: 0,
					phase: 'script_only',
				});
			}
		}

		if (scriptIntervalRef.current) {
			clearInterval(scriptIntervalRef.current);
			scriptIntervalRef.current = null;
		}
		state.setIsGenerating(false);
	}, [state, trackGeneration]);

	const resetGenerationState = useCallback(() => {
		state.setIsGenerating(true);
		state.setPhase('script_generating');
		state.setScriptGenerationProgress(0);
		state.setStoryboard([]);
		state.setDisplayedText('');
		state.setImages([]);
		state.setCurrentImageIndex(0);
		state.setPostId(null);
		gameHint.stopAnimation();
		gameHint.startAnimation();
		startProgressSimulation();
	}, [state, gameHint, startProgressSimulation]);

	const handleSubmit = useCallback(async (e?: React.FormEvent) => {
		if (e) {
			e.preventDefault();
		}
		state.setError('');

		if (!isAuthenticated) {
			toast.error('Please login to generate content');
			router.push('/login');
			return;
		}

		if (!state.prompt.trim()) {
			state.setError('Please enter a prompt for your post');
			return;
		}

		if (state.isGenerating) {
			toast.error('Generation is already in progress. Please wait for it to complete.');
			return;
		}

		resetGenerationState();

		const genId = `gen_${Date.now()}_${Math.random().toString(36).substring(2, 15)}`;
		generationIdRef.current = genId;

		trackGeneration(genId, 'start', {
			prompt: state.prompt,
			llm_model: state.llmModel,
			scene_count: state.sceneCount,
			mode: mode,
		});

		try {
			const parameters = {
				sceneCount: parseInt(state.sceneCount),
			};

			const response = await postService.generateVideo(
				state.prompt,
				state.llmModel,
				undefined,
				false,
				parameters,
				undefined,
				undefined
			);

			if (response.success && response.taskId) {
				if (response.task?.status === 'completed' && response.task?.result) {
					processApiResult(response.task.result as GenerationResult);
				} else {
					pollingService.startPolling(response.taskId);
				}
			} else {
				if (generationIdRef.current) {
					trackGeneration(generationIdRef.current, 'fail', {
						error: response.error || 'Failed to start video generation',
					});
				}
				state.setError(response.error || 'Failed to start video generation');
				state.setPhase('initial');
				state.setIsGenerating(false);
			}
		} catch (error: any) {
			console.error('Error generating post:', error);
			const is429Error = error?.response?.status === 429;
			const errorMessage = error?.response?.data?.error || error?.message || 'Failed to start video generation';

			if (generationIdRef.current) {
				trackGeneration(generationIdRef.current, 'fail', {
					error: errorMessage,
					is_429: is429Error,
				});
			}

			if (is429Error && errorMessage.includes('already in progress')) {
				toast.error('Generation is already in progress. Please wait for it to complete.');
				state.setError('Generation is already in progress. Please wait for the current generation to complete.');
			} else {
				state.setError(errorMessage);
			}

			state.setPhase('initial');
			state.setIsGenerating(false);
			if (scriptIntervalRef.current) {
				clearInterval(scriptIntervalRef.current);
			}
			pollingService.stopPolling();
		}
	}, [state, isAuthenticated, router, mode, resetGenerationState, processApiResult, trackGeneration]);

	const handleGenerateImages = useCallback(async () => {
		if (!isAuthenticated) {
			toast.error('Вы не в аккаунте. Пожалуйста, войдите или зарегистрируйтесь');
			router.push('/login');
			return;
		}

		if (state.images.length > 0) {
			state.setPhase('images_complete');
			return;
		}

		if (state.isGenerating) {
			toast.error('Generation is already in progress. Please wait for it to complete.');
			return;
		}

		state.setError('');
		resetGenerationState();

		try {
			const parameters = {
				sceneCount: state.storyboard.length || parseInt(state.sceneCount),
				scenario: state.storyboard,
				aspectRatio: state.aspectRatio as '9:16' | '16:9' | '1:1',
				style: state.videoStyle as 'realistic' | 'animated' | '3d' | 'drawn' | 'minimalistic',
				mood: state.videoMood as 'happy' | 'serious' | 'dramatic' | 'calm' | 'energetic',
				temperature: state.llmTemperature,
			};

			const response = await postService.generateVideo(
				state.prompt,
				state.llmModel,
				state.videoModel,
				false,
				parameters,
				undefined,
				undefined
			);

			if (response.success && response.taskId) {
				if (response.task?.status === 'completed' && response.task?.result) {
					processApiResult(response.task.result as GenerationResult);
				} else {
					pollingService.startPolling(response.taskId);
				}
			} else {
				state.setError(response.error || 'Failed to start video generation');
				state.setPhase('initial');
				state.setIsGenerating(false);
			}
		} catch (error: any) {
			console.error('Error generating post:', error);
			const is429Error = error?.response?.status === 429;
			const errorMessage = error?.response?.data?.error || error?.message || 'Failed to start video generation';

			if (is429Error && errorMessage.includes('already in progress')) {
				toast.error('Generation is already in progress. Please wait for it to complete.');
				state.setError('Generation is already in progress. Please wait for the current generation to complete.');
			} else {
				state.setError(errorMessage);
			}

			state.setPhase('initial');
			state.setIsGenerating(false);
			if (scriptIntervalRef.current) {
				clearInterval(scriptIntervalRef.current);
			}
			pollingService.stopPolling();
		}
	}, [state, isAuthenticated, router, resetGenerationState, processApiResult]);

	const handleCancelScriptGeneration = useCallback(() => {
		if (scriptIntervalRef.current) {
			clearInterval(scriptIntervalRef.current);
			scriptIntervalRef.current = null;
		}
		pollingService.stopPolling();
		gameHint.stopAnimation();
		state.setPhase('initial');
		state.setScriptGenerationProgress(0);
		state.setDisplayedText('');
		state.setIsGenerating(false);
	}, [state, gameHint]);

	const handleCancelImageGeneration = useCallback(() => {
		gameHint.stopAnimation();
		state.setPhase('script_complete');
		state.setImageGenerationProgress(0);
	}, [state, gameHint]);

	const handleRegenerate = useCallback(() => {
		if (scriptIntervalRef.current) {
			clearInterval(scriptIntervalRef.current);
			scriptIntervalRef.current = null;
		}
		pollingService.stopPolling();
		gameHint.stopAnimation();
		state.resetState();
	}, [state, gameHint]);

	return {
		handleSubmit,
		handleGenerateImages,
		handleCancelScriptGeneration,
		handleCancelImageGeneration,
		handleRegenerate,
		processApiResult,
		scriptIntervalRef,
	};
}
