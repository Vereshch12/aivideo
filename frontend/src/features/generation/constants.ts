import { DropdownOption } from '@/shared/ui/dropdown';

export const SCRIPT_LOADING_TEXT = 'The neural network is now creating a script based on your description, this will take some time.';
export const IMAGE_LOADING_TEXT = 'The neural network is now generating images based on the created script, this will take some time.';
export const GAME_HINT_TEXT_FULL = 'You can play the game while you wait';

export const LLM_MODEL_OPTIONS: DropdownOption[] = [
  { value: 'local', label: 'Local GPU (soon)', disabled: true },
  { value: 'llm-base', label: 'LLM Base', disabled: false },
  { value: 'llm-pro', label: 'LLM Pro', disabled: false },
  { value: 'llm-ultra', label: 'LLM Ultra', disabled: false },
];

// Video model configurations with supported durations and aspect ratios
export interface VideoModelConfig {
  value: string;
  label: string;
  disabled: boolean;
  supportedDurations: number[]; // in seconds
  supportedAspectRatios: string[]; // e.g., ['9:16', '16:9', '1:1']
}

export const VIDEO_MODEL_CONFIGS: VideoModelConfig[] = [
  { 
    value: 'text-to-video-base', 
    label: 'Text-to-Video Base', 
    disabled: false,
    // Base model supports only: 5, 10 seconds
    supportedDurations: [5, 10],
    // Supported aspect ratios
    supportedAspectRatios: ['9:16', '16:9', '1:1']
  },
  { 
    value: 'text-to-video-pro', 
    label: 'Text-to-Video Pro', 
    disabled: false,
    supportedDurations: [4, 8, 12], // Pro model supports only 4, 8, 12 seconds
    // Supported aspect ratios
    supportedAspectRatios: ['9:16', '16:9', '1:1']
  },
];

export const VIDEO_MODEL_OPTIONS: DropdownOption[] = VIDEO_MODEL_CONFIGS.map(config => ({
  value: config.value,
  label: config.label,
  disabled: config.disabled,
}));

// Get duration options for a specific model
export function getDurationOptionsForModel(modelValue: string): DropdownOption[] {
  const model = VIDEO_MODEL_CONFIGS.find(m => m.value === modelValue);
  if (!model) {
    // Default to base model options if model not found
    const baseModel = VIDEO_MODEL_CONFIGS.find(m => m.value === 'text-to-video-base');
    if (baseModel) {
      return baseModel.supportedDurations.map(duration => ({
        value: duration.toString(),
        label: `${duration} second${duration !== 1 ? 's' : ''}`,
      }));
    }
    // Ultimate fallback - use base defaults
    return [
      { value: '5', label: '5 seconds' },
      { value: '10', label: '10 seconds' },
    ];
  }
  
  return model.supportedDurations.map(duration => ({
    value: duration.toString(),
    label: `${duration} second${duration !== 1 ? 's' : ''}`,
  }));
}

// Aspect ratio labels
const ASPECT_RATIO_LABELS: Record<string, string> = {
  '9:16': 'Portrait (9:16)',
  '16:9': 'Landscape (16:9)',
  '1:1': 'Square (1:1)',
};

// Get aspect ratio options for a specific model
export function getAspectRatioOptionsForModel(modelValue: string): DropdownOption[] {
  const model = VIDEO_MODEL_CONFIGS.find(m => m.value === modelValue);
  if (!model) {
    // Default to base model options if model not found
    const baseModel = VIDEO_MODEL_CONFIGS.find(m => m.value === 'text-to-video-base');
    if (baseModel) {
      return baseModel.supportedAspectRatios.map(ratio => ({
        value: ratio,
        label: ASPECT_RATIO_LABELS[ratio] || ratio,
      }));
    }
    // Ultimate fallback
    return [
      { value: '9:16', label: 'Portrait (9:16)' },
    ];
  }
  
  return model.supportedAspectRatios.map(ratio => ({
    value: ratio,
    label: ASPECT_RATIO_LABELS[ratio] || ratio,
  }));
}

// Get default aspect ratio for a model
export function getDefaultAspectRatioForModel(modelValue: string): string {
  const options = getAspectRatioOptionsForModel(modelValue);
  return options[0]?.value || '9:16';
}

// Video style options (will be added to prompts)
export const VIDEO_STYLE_OPTIONS: DropdownOption[] = [
  { value: 'realistic', label: 'Realistic' },
  { value: 'animated', label: 'Animated' },
  { value: '3d', label: '3D' },
  { value: 'drawn', label: 'Drawn' },
  { value: 'minimalistic', label: 'Minimalistic' },
  { value: 'cinematic', label: 'Cinematic' },
  { value: 'noir', label: 'Noir' },
  { value: 'mysterious', label: 'Mysterious' },
  { value: 'dramatic', label: 'Dramatic' },
  { value: 'atmospheric', label: 'Atmospheric' },
];

// Video mood options (will be added to prompts)
export const VIDEO_MOOD_OPTIONS: DropdownOption[] = [
  { value: 'happy', label: 'Happy' },
  { value: 'serious', label: 'Serious' },
  { value: 'dramatic', label: 'Dramatic' },
  { value: 'calm', label: 'Calm' },
  { value: 'energetic', label: 'Energetic' },
  { value: 'melancholic', label: 'Melancholic' },
  { value: 'uplifting', label: 'Uplifting' },
  { value: 'mysterious', label: 'Mysterious' },
];

// Default values
export const DEFAULT_VIDEO_STYLE = 'realistic';
export const DEFAULT_VIDEO_MOOD = 'calm';
export const DEFAULT_LLM_TEMPERATURE = 0.8;

export const GRADIENTS = [
  'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
  'linear-gradient(135deg, #f093fb 0%, #f5576c 100%)',
  'linear-gradient(135deg, #4facfe 0%, #00f2fe 100%)',
  'linear-gradient(135deg, #43e97b 0%, #38f9d7 100%)',
  'linear-gradient(135deg, #fa709a 0%, #fee140 100%)',
  'linear-gradient(135deg, #30cfd0 0%, #330867 100%)',
  'linear-gradient(135deg, #a8edea 0%, #fed6e3 100%)',
  'linear-gradient(135deg, #ff9a9e 0%, #fecfef 100%)',
] as const;

export const SOLID_COLORS = [
  '#ff6b6b', '#4ecdc4', '#45b7d1', '#f7b731',
  '#5f27cd', '#00d2d3', '#ff9ff3', '#54a0ff',
] as const;

export const POLLING_INTERVAL = 2000; // 2 seconds
export const MAX_CONSECUTIVE_ERRORS = 10;
export const TYPING_SPEED = 50; // milliseconds per character
export const GAME_HINT_DELAY = 2000; // 2 seconds
export const ARROW_ANIMATION_INTERVAL = 7000; // 7 seconds
export const ARROW_ANIMATION_DURATION = 3000; // 3 seconds
