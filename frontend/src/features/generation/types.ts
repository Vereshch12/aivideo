export type GenerationPhase = 
  | 'initial' 
  | 'script_generating' 
  | 'script_complete' 
  | 'images_generating' 
  | 'images_complete';

export interface StoryboardFrame {
  scene: number;
  description: string;
  duration?: number; // Duration in seconds for this specific scene
}

export interface SavedMedia {
  mediaType: 'video' | 'image';
  mediaUrl: string;
  thumbnailUrl?: string;
  orderIndex: number;
  fileSizeBytes?: number;
  width?: number;
  height?: number;
}

export interface GenerationResult {
  script?: Array<{ scene: number; description: string; image_prompt?: string }>;
  images?: string[];
  videos?: string[];
  prompt?: string;
  metadata?: any;
  savedMedia?: SavedMedia[];
  caption?: string;
  description?: string;
  postId?: number;
  productAssociations?: Array<{
    productId: string;
    sceneNumber?: number;
    isActive: boolean;
    relevanceScore?: number;
    matchedKeywords?: string[];
  }>;
  progress?: {
    completed_scenes: number;
    total_scenes: number;
    status: string;
    videos?: (string | null)[];
  };
}

export interface GenerationState {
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
  postId: number | null;
  savedMedia: SavedMedia[];
  caption: string;
  description: string;
  isPublishing: boolean;
  isGenerating: boolean;
}

