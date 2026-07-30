import { create } from 'zustand';
import { GenerationPhase, StoryboardFrame, SavedMedia } from '../types';
import { getDefaultAspectRatioForModel, DEFAULT_VIDEO_STYLE, DEFAULT_VIDEO_MOOD, DEFAULT_LLM_TEMPERATURE } from '../constants';

interface GenerationStore {
  // State
  prompt: string;
  error: string;
  phase: GenerationPhase;
  storyboard: StoryboardFrame[];
  displayedText: string;
  images: string[];
  currentImageIndex: number;
  scriptGenerationProgress: number;
  imageGenerationProgress: number;
  gameHintText: string;
  showArrow: boolean;
  arrowProgress: number;
  gifKey: number;
  isGifAnimating: boolean;
  llmModel: string;
  videoModel: string;
  aspectRatio: string;
  videoStyle: string;
  videoMood: string;
  llmTemperature: number;
  postId: number | null;
  savedMedia: SavedMedia[];
  caption: string;
  description: string;
  isPublishing: boolean;
  isGenerating: boolean;
  sceneCount: string;
  duration: string;
  currentTaskId: string | null; // Для отслеживания активной генерации
  productAssociations: Array<{
    productId: string;
    sceneNumber?: number;
    isActive: boolean;
    relevanceScore?: number;
    matchedKeywords?: string[];
  }>; // Связи продуктов с постами

  // Setters
  setPrompt: (prompt: string) => void;
  setError: (error: string) => void;
  setPhase: (phase: GenerationPhase) => void;
  setStoryboard: (storyboard: StoryboardFrame[]) => void;
  setDisplayedText: (text: string) => void;
  setImages: (images: string[]) => void;
  setCurrentImageIndex: (index: number) => void;
  setScriptGenerationProgress: (progress: number) => void;
  setImageGenerationProgress: (progress: number) => void;
  setGameHintText: (text: string) => void;
  setShowArrow: (show: boolean) => void;
  setArrowProgress: (progress: number) => void;
  setGifKey: (key: number) => void;
  setIsGifAnimating: (animating: boolean) => void;
  setLlmModel: (model: string) => void;
  setVideoModel: (model: string) => void;
  setAspectRatio: (ratio: string) => void;
  setVideoStyle: (style: string) => void;
  setVideoMood: (mood: string) => void;
  setLlmTemperature: (temp: number) => void;
  setPostId: (postId: number | null) => void;
  setSavedMedia: (media: SavedMedia[]) => void;
  setCaption: (caption: string) => void;
  setDescription: (description: string) => void;
  setIsPublishing: (publishing: boolean) => void;
  setIsGenerating: (generating: boolean) => void;
  setSceneCount: (count: string) => void;
  setDuration: (duration: string) => void;
  setCurrentTaskId: (taskId: string | null) => void;
  setProductAssociations: (associations: Array<{
    productId: string;
    sceneNumber?: number;
    isActive: boolean;
    relevanceScore?: number;
    matchedKeywords?: string[];
  }>) => void;

  // Utilities
  resetState: () => void;
}

export const useGenerationStore = create<GenerationStore>((set) => ({
  // Initial state
  prompt: '',
  error: '',
  phase: 'initial',
  storyboard: [],
  displayedText: '',
  images: [],
  currentImageIndex: 0,
  scriptGenerationProgress: 0,
  imageGenerationProgress: 0,
  gameHintText: '',
  showArrow: false,
  arrowProgress: 0,
  gifKey: 0,
  isGifAnimating: false,
  llmModel: 'llm-pro',
  videoModel: 'text-to-video-pro',
  aspectRatio: getDefaultAspectRatioForModel('text-to-video-base'),
  videoStyle: DEFAULT_VIDEO_STYLE,
  videoMood: DEFAULT_VIDEO_MOOD,
  llmTemperature: DEFAULT_LLM_TEMPERATURE,
  postId: null,
  savedMedia: [],
  caption: '',
  description: '',
  isPublishing: false,
  isGenerating: false,
  sceneCount: '4',
  duration: '30',
  currentTaskId: null,
  productAssociations: [],

  // Setters
  setPrompt: (prompt) => set({ prompt }),
  setError: (error) => set({ error }),
  setPhase: (phase) => set({ phase }),
  setStoryboard: (storyboard) => set({ storyboard }),
  setDisplayedText: (text) => set({ displayedText: text }),
  setImages: (images) => set({ images }),
  setCurrentImageIndex: (index) => set({ currentImageIndex: index }),
  setScriptGenerationProgress: (progress) => set({ scriptGenerationProgress: progress }),
  setImageGenerationProgress: (progress) => set({ imageGenerationProgress: progress }),
  setGameHintText: (text) => set({ gameHintText: text }),
  setShowArrow: (show) => set({ showArrow: show }),
  setArrowProgress: (progress) => set({ arrowProgress: progress }),
  setGifKey: (key) => set({ gifKey: key }),
  setIsGifAnimating: (animating) => set({ isGifAnimating: animating }),
  setLlmModel: (model) => set({ llmModel: model }),
  setVideoModel: (model) => set({ videoModel: model }),
  setAspectRatio: (ratio) => set({ aspectRatio: ratio }),
  setVideoStyle: (style) => set({ videoStyle: style }),
  setVideoMood: (mood) => set({ videoMood: mood }),
  setLlmTemperature: (temp) => set({ llmTemperature: temp }),
  setPostId: (postId) => set({ postId }),
  setSavedMedia: (media) => set({ savedMedia: media }),
  setCaption: (caption) => set({ caption }),
  setDescription: (description) => set({ description }),
  setIsPublishing: (publishing) => set({ isPublishing: publishing }),
  setIsGenerating: (generating) => set({ isGenerating: generating }),
  setSceneCount: (count) => set({ sceneCount: count }),
  setDuration: (duration) => set({ duration }),
  setCurrentTaskId: (taskId) => set({ currentTaskId: taskId }),
  setProductAssociations: (associations) => set({ productAssociations: associations }),

  // Reset state
  resetState: () => set({
    phase: 'initial',
    prompt: '',
    storyboard: [],
    displayedText: '',
    images: [],
    currentImageIndex: 0,
    scriptGenerationProgress: 0,
    imageGenerationProgress: 0,
    gameHintText: '',
    showArrow: false,
    arrowProgress: 0,
    gifKey: 0,
    isGifAnimating: false,
    llmModel: 'llm-pro',
    videoModel: 'text-to-video-pro',
    aspectRatio: getDefaultAspectRatioForModel('text-to-video-pro'),
    videoStyle: DEFAULT_VIDEO_STYLE,
    videoMood: DEFAULT_VIDEO_MOOD,
    llmTemperature: DEFAULT_LLM_TEMPERATURE,
    error: '',
    postId: null,
    savedMedia: [],
    caption: '',
    description: '',
    isPublishing: false,
    isGenerating: false,
    sceneCount: '4',
    duration: '30',
    currentTaskId: null,
    productAssociations: [],
  }),
}));

