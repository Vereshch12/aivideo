/**
 * Сервис для расчета стоимости генерации видео
 * 1 поинт = 1 доллар
 * 
 * Реальные цены на основе:
 * - OpenAI Sora pricing: https://openai.com/api/pricing
 *   - Sora 2 Pro 720p: $0.30/сек
 *   - Sora 2 Pro 1024p: $0.50/сек
 * - OpenAI GPT-5 pricing: https://openai.com/api/pricing
 *   - Input tokens: $1.25 за 1M токенов
 *   - Output tokens: $10 за 1M токенов
 * - AIMLAPI Kling pricing: примерно $0.05/сек (дешевле Sora)
 */

import { estimatePromptTokens, estimateOutputTokens } from './tokenCounter';

export interface GenerationCostParams {
  llmModel: string;
  videoModel?: string;
  sceneCount: number;
  duration?: number; // секунд на сцену
  aspectRatio?: string;
  style?: string;
  mood?: string;
  temperature?: number;
  prompt?: string; // Промпт пользователя для подсчета токенов
  generatedScript?: string; // Сгенерированный сценарий для подсчета output токенов
}

export interface GenerationCost {
  llmCost: number; // стоимость генерации сценария
  videoCost: number; // стоимость генерации видео
  totalCost: number; // общая стоимость
  breakdown: {
    llm: {
      model: string;
      inputTokens?: number;
      outputTokens?: number;
      cost: number;
      description: string;
    };
    video?: {
      model: string;
      scenes: number;
      durationPerScene: number;
      totalDuration: number;
      costPerSecond: number;
      totalCost: number;
      description: string;
    };
  };
}

/**
 * Цены для LLM моделей (OpenAI GPT-5 через AIMLAPI)
 * Источник: https://openai.com/api/pricing
 * - Входные токены: $1.25 за 1M токенов
 * - Выходные токены: $10 за 1M токенов
 */
const LLM_PRICING = {
  'local': {
    inputPricePerMillion: 0, // Бесплатно
    outputPricePerMillion: 0,
  },
  'llm-base': {
    inputPricePerMillion: 1.25,
    outputPricePerMillion: 10,
  },
  'llm-pro': {
    inputPricePerMillion: 1.25,
    outputPricePerMillion: 10,
  },
  'llm-ultra': {
    inputPricePerMillion: 1.25,
    outputPricePerMillion: 10,
  },
  // Legacy support
  'gpt-5-nano': {
    inputPricePerMillion: 1.25,
    outputPricePerMillion: 10,
  },
  'gpt-5-mini': {
    inputPricePerMillion: 1.25,
    outputPricePerMillion: 10,
  },
  'gpt-5': {
    inputPricePerMillion: 1.25,
    outputPricePerMillion: 10,
  },
};

/**
 * Цены для видео моделей
 * Источник: OpenAI Sora pricing + AIMLAPI Kling pricing
 * 
 * Sora 2 Pro:
 * - 720p (9:16, 16:9): $0.30 за секунду
 * - 1024p (1:1, другие): $0.50 за секунду
 * 
 * Kling (через AIMLAPI):
 * - Примерно $0.05-0.10 за секунду (дешевле Sora)
 */
const VIDEO_PRICING: Record<string, Record<string, number>> = {
  'text-to-video-base': {
    '9:16': 0.05,   // $0.05 за секунду для вертикального
    '16:9': 0.05,   // $0.05 за секунду для горизонтального
    '1:1': 0.05,    // $0.05 за секунду для квадратного
    'default': 0.05, // По умолчанию
  },
  'text-to-video-pro': {
    '9:16': 0.30,   // $0.30 за секунду для 720p вертикального
    '16:9': 0.30,   // $0.30 за секунду для 720p горизонтального
    '1:1': 0.50,    // $0.50 за секунду для 1024p квадратного
    'default': 0.30, // По умолчанию 720p
  },
  // Legacy support
  'kling': {
    '9:16': 0.05,
    '16:9': 0.05,
    '1:1': 0.05,
    'default': 0.05,
  },
  'sora': {
    '9:16': 0.30,
    '16:9': 0.30,
    '1:1': 0.50,
    'default': 0.30,
  },
};

/**
 * Расчет стоимости генерации сценария (LLM)
 */
function calculateLLMCost(
  llmModel: string,
  prompt?: string,
  generatedScript?: string,
  sceneCount: number = 4
): { cost: number; inputTokens?: number; outputTokens?: number } {
  const pricing = LLM_PRICING[llmModel as keyof typeof LLM_PRICING];
  
  if (!pricing) {
    // Неизвестная модель - возвращаем 0
    return { cost: 0 };
  }
  
  // Если модель local - бесплатно
  if (llmModel === 'local') {
    return { cost: 0 };
  }
  
  // Подсчитываем токены
  let inputTokens = 0;
  let outputTokens = 0;
  
  if (prompt) {
    // Системный промпт для генерации сценария (примерно 400-600 токенов)
    // Включает инструкции, примеры структуры JSON, стиль и настроение
    const systemPrompt = `You are a creative writer creating a video scenario.
Generate a JSON object with exactly this structure:
{
  "scenario_overview": "Brief overview of the story",
  "scenes": [
    {
      "scene": 1,
      "title": "Title for scene 1",
      "description": "2-3 sentence description of what happens in scene 1",
      "image_prompt": "Detailed visual description for image generation"
    }
  ]
}

IMPORTANT: Return ONLY the JSON object. No additional text.
Generate exactly {scene_count} scenes.
Each scene should advance the story logically.
Make each scene DISTINCT: different location, different main action, different mood and color palette.
image_prompt must be very detailed and visually descriptive (lighting, camera angle, color mood, props, clothing).`;
    inputTokens = estimatePromptTokens(systemPrompt, prompt);
  } else {
    // Если промпт не передан, используем среднее значение
    // Средний промпт пользователя: ~50-100 токенов
    // Системный промпт: ~500 токенов
    inputTokens = 600;
  }
  
  if (generatedScript) {
    outputTokens = estimateOutputTokens(generatedScript);
  } else {
    // Если сценарий не передан, используем среднее значение на основе количества сцен
    // Обычно одна сцена = ~200-300 токенов (title + description + image_prompt)
    // Плюс scenario_overview = ~50 токенов
    // Для 4 сцен: ~850-1250 токенов, берем среднее ~1000
    // Используем динамический расчет на основе sceneCount
    outputTokens = 50 + (sceneCount * 250); // ~50 для overview + ~250 на сцену
  }
  
  // Рассчитываем стоимость
  const inputCost = (inputTokens / 1_000_000) * pricing.inputPricePerMillion;
  const outputCost = (outputTokens / 1_000_000) * pricing.outputPricePerMillion;
  const totalCost = inputCost + outputCost;
  
  return {
    cost: totalCost,
    inputTokens,
    outputTokens,
  };
}

/**
 * Расчет стоимости генерации видео
 */
function calculateVideoCost(
  videoModel: string,
  sceneCount: number,
  duration?: number,
  aspectRatio?: string
): { cost: number; totalDuration: number; costPerSecond: number } {
  const modelPricing = VIDEO_PRICING[videoModel as keyof typeof VIDEO_PRICING];
  
  if (!modelPricing) {
    // Неизвестная модель - возвращаем 0
    return { cost: 0, totalDuration: 0, costPerSecond: 0 };
  }
  
  // Определяем длительность на сцену (по умолчанию)
  const durationPerScene = duration || (videoModel === 'text-to-video-base' || videoModel === 'kling' ? 5 : 4);
  
  // Общая длительность всех сцен
  const totalDuration = durationPerScene * sceneCount;
  
  // Определяем цену за секунду на основе aspect ratio
  const ratio = aspectRatio || 'default';
  const costPerSecond = modelPricing[ratio as keyof typeof modelPricing] || modelPricing.default;
  
  // Общая стоимость
  const totalCost = costPerSecond * totalDuration;
  
  return {
    cost: totalCost,
    totalDuration,
    costPerSecond,
  };
}

/**
 * Основная функция расчета стоимости генерации
 */
export function calculateGenerationCost(params: GenerationCostParams): GenerationCost {
  const { 
    llmModel, 
    videoModel, 
    sceneCount, 
    duration, 
    aspectRatio,
    prompt,
    generatedScript,
  } = params;
  
  // Стоимость генерации сценария
  const llmResult = calculateLLMCost(llmModel, prompt, generatedScript, sceneCount);
  const llmCost = llmResult.cost;
  
  // Стоимость генерации видео (если указана модель)
  let videoCost = 0;
  let videoBreakdown = undefined;
  
  if (videoModel) {
    const videoResult = calculateVideoCost(videoModel, sceneCount, duration, aspectRatio);
    videoCost = videoResult.cost;
    
    videoBreakdown = {
      model: videoModel,
      scenes: sceneCount,
      durationPerScene: duration || (videoModel === 'kling' ? 5 : 4),
      totalDuration: videoResult.totalDuration,
      costPerSecond: videoResult.costPerSecond,
      totalCost: videoCost,
      description: `Video generation (${videoModel}, ${sceneCount} scenes, ${videoResult.totalDuration}s total, ${videoResult.costPerSecond.toFixed(2)}$/s)`,
    };
  }
  
  const totalCost = llmCost + videoCost;
  
  return {
    llmCost,
    videoCost,
    totalCost,
    breakdown: {
      llm: {
        model: llmModel,
        inputTokens: llmResult.inputTokens,
        outputTokens: llmResult.outputTokens,
        cost: llmCost,
        description: llmModel === 'local' 
          ? `LLM script generation (${llmModel} - free)`
          : `LLM script generation (${llmModel}, ${llmResult.inputTokens || 0} input + ${llmResult.outputTokens || 0} output tokens)`,
      },
      ...(videoBreakdown ? { video: videoBreakdown } : {}),
    },
  };
}

/**
 * Получить стоимость только для генерации сценария (без видео)
 */
export function calculateScriptGenerationCost(
  llmModel: string,
  prompt?: string,
  generatedScript?: string,
  sceneCount: number = 4
): number {
  return calculateLLMCost(llmModel, prompt, generatedScript, sceneCount).cost;
}

/**
 * Получить стоимость только для генерации видео (без сценария)
 */
export function calculateVideoGenerationCost(
  videoModel: string,
  sceneCount: number,
  duration?: number,
  aspectRatio?: string
): number {
  return calculateVideoCost(videoModel, sceneCount, duration, aspectRatio).cost;
}
