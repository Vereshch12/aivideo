"""
LLM service for script generation
Supports both local (Phi-2) and external (AIMLAPI.com) LLM models
Supports llm-base, llm-pro, and llm-ultra models for external generation
Includes duration and timeline generation for video scenes
"""
import os
import json
import re
import logging
import uuid
import secrets
import asyncio
from typing import Dict, List, Optional, Any
import aiohttp
from dotenv import load_dotenv

# ML библиотеки импортируются только при использовании local модели (lazy import)
# На основном сервере они не нужны - только API запросы

# Load environment variables
load_dotenv()

logger = logging.getLogger(__name__)

# Global variables for local LLM model (lazy loading)
_llm_model = None
_tokenizer = None

# Configuration
LLM_MODEL_NAME = "microsoft/phi-2"

# Configuration
AIMLAPI_BASE_URL = "https://api.aimlapi.com/v1"
AIMLAPI_API_KEY = os.getenv("AIMLAPI_KEY", "") or os.getenv("AIMLAPI_API_KEY", "")

# Model name mapping (hidden -> real)
# Maps user-facing model names to actual API model names
MODEL_MAPPING = {
    "llm-base": "openai/gpt-5-nano-2025-08-07",
    "llm-pro": "openai/gpt-5-mini-2025-08-07",
    "llm-ultra": "openai/gpt-5-2025-08-07",
    # Legacy support (will be removed)
    "gpt-5-nano": "openai/gpt-5-nano-2025-08-07",
    "gpt-5-mini": "openai/gpt-5-mini-2025-08-07",
    "gpt-5": "openai/gpt-5-2025-08-07",
}


def detect_speech_in_prompt(prompt: str) -> Dict[str, Any]:
    """
    Detect if prompt contains speech/dialogue that might get cut off.
    
    Args:
        prompt: The text prompt to analyze
        
    Returns:
        Dict with speech detection results
    """
    speech_keywords = [
        'speaks', 'says', 'talks', 'tells', 'explains', 'lectures', 'presents',
        'dialogue', 'conversation', 'speech', 'monologue', 'narrates', 'announces',
        'pronounces', 'utters', 'voices', 'expresses', 'states', 'declares',
        'words', 'sentence', 'phrase', 'quote', 'quotes'
    ]
    
    prompt_lower = prompt.lower()
    detected_keywords = [kw for kw in speech_keywords if kw in prompt_lower]
    
    # Estimate word count in prompt (rough estimate of speech length)
    words = prompt.split()
    word_count = len(words)
    
    # Check for quotation marks (often indicate dialogue)
    has_quotes = '"' in prompt or "'" in prompt
    
    return {
        'has_speech': len(detected_keywords) > 0 or has_quotes,
        'keywords': detected_keywords,
        'has_quotes': has_quotes,
        'word_count': word_count,
        'estimated_speech_duration': word_count * 0.5  # Rough estimate: 0.5 seconds per word
    }


async def generate_script_external(
    prompt: str,
    model: str = "llm-pro",
    temperature: float = 0.8,
    max_tokens: int = 5000,
    scene_count: int = 4,
    style: Optional[str] = None,
    mood: Optional[str] = None,
) -> List[Dict]:
    """
    Generate video script using external LLM API (AIMLAPI.com)
    
    Args:
        prompt: User prompt for video scenario
        model: Model name (llm-base, llm-pro, llm-ultra)
        temperature: Sampling temperature
        max_tokens: Maximum tokens to generate
    
    Returns:
        List[Dict]: List of scene dictionaries with scene, description, image_prompt
    """
    logger.info(f"📝 External LLM generation with model '{model}': '{prompt[:50]}...'")
    
    # Validate model name and get real API model name
    if model not in MODEL_MAPPING:
        raise ValueError(f"Unsupported model: {model}. Supported: {list(MODEL_MAPPING.keys())}")
    
    api_model_name = MODEL_MAPPING[model]
    
    # Prepare system and user prompts (same structure as local model)
    # Use provided style or choose random
    style_tag = style or secrets.choice([
        "cinematic", "noir", "mysterious", "dramatic", "atmospheric"
    ])
    unique_token = str(uuid.uuid4())[:8]
    
    # Валидация scene_count
    if not isinstance(scene_count, int) or scene_count < 1 or scene_count > 10:
        scene_count = 4
        logger.warning(f"⚠️ Invalid scene_count, using default: 4")
    
    # Генерируем примеры сцен динамически с duration и timeline
    scenes_example = ",\n    ".join([
        f'{{\n      "scene": {i},\n      "title": "Title for scene {i}",\n      "description": "2-3 sentence description of what happens in scene {i}",\n      "image_prompt": "Detailed visual description for image generation",\n      "duration": 8,\n      "timeline": "0-2s: action 1, 2-5s: action 2, 5-8s: action 3"\n    }}'
        for i in range(1, scene_count + 1)
    ])
    
    system_prompt = f"""You are a creative writer creating a video scenario with timed actions.
Generate a JSON object with exactly this structure:
{{
  "scenario_overview": "Brief overview of the story",
  "scenes": [
    {scenes_example}
  ]
}}

IMPORTANT: 
- Return ONLY the JSON object. No additional text.
- Generate exactly {scene_count} scenes.
- Each scene should advance the story logically.
- Make each scene DISTINCT: different location, different main action, different mood and color palette.
- image_prompt must be very detailed and visually descriptive (lighting, camera angle, color mood, props, clothing).
- duration must be one of: 4, 8, or 12 seconds (choose based on scene complexity and action requirements).
- timeline must break down actions within the scene duration (e.g., "0-2s: character enters, 2-5s: character speaks, 5-8s: character exits").
- The timeline should match the duration (if duration is 8s, timeline should cover 0-8s).
- Consider the prompt and scene content when determining appropriate duration.
- CRITICAL FOR SPEECH/DIALOGUE: If a scene contains speech, dialogue, or talking:
  * Choose a longer duration (8 or 12 seconds) to allow speech to complete naturally
  * Keep dialogue brief and appropriate for the duration (average speaking rate: ~2 words per second)
  * Ensure speech completes BEFORE the video ends - never cut off mid-sentence or mid-word
  * For 4s videos: avoid complex speech, use only very brief phrases or gestures
  * For 8s videos: can include 1-2 short sentences or brief dialogue
  * For 12s videos: can include longer speech, multiple sentences, or extended dialogue
  * In timeline, allocate sufficient time for speech to complete (e.g., "2-6s: character speaks briefly about topic")"""

    # Build user prompt with style and mood
    mood_text = f" Mood: {mood}." if mood else ""
    
    # Check if prompt contains speech
    speech_info = detect_speech_in_prompt(prompt)
    speech_warning = ""
    if speech_info['has_speech']:
        speech_warning = f"\n\n⚠️ SPEECH DETECTED: The prompt contains speech/dialogue elements. IMPORTANT:\n"
        speech_warning += "- For scenes with speech: use 8 or 12 seconds duration (NOT 4 seconds)\n"
        speech_warning += "- Keep dialogue brief: ~2 words per second (e.g., 8s = ~16 words max, 12s = ~24 words max)\n"
        speech_warning += "- Ensure speech completes naturally before video ends - never cut off mid-sentence\n"
        speech_warning += "- In timeline, allocate time for speech to complete (e.g., '2-7s: character speaks briefly')\n"
    
    user_prompt = f"""Create a video scenario about: {prompt}
Style: {style_tag}.{mood_text}
Make it engaging and visual.

For each scene:
- Choose an appropriate duration (4, 8, or 12 seconds) based on the scene's complexity and action
- Create a timeline that breaks down what happens at each time segment within the scene
- The duration should reflect how much time is needed to show the scene's actions naturally
- The timeline should describe specific actions that occur at different time intervals{speech_warning}

JSON Output:"""
    
    # Prepare API request
    headers = {
        "Content-Type": "application/json",
    }
    
    # Add API key if provided
    if AIMLAPI_API_KEY:
        headers["Authorization"] = f"Bearer {AIMLAPI_API_KEY}"
    
    payload = {
        "model": api_model_name,
        "messages": [
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": user_prompt}
        ],
        "temperature": temperature,
        "max_tokens": max_tokens,
    }
    
    logger.info(f"🔄 Calling external API for LLM generation")
    
    try:
        async with aiohttp.ClientSession() as session:
            async with session.post(
                f"{AIMLAPI_BASE_URL}/chat/completions",
                headers=headers,
                json=payload,
                timeout=aiohttp.ClientTimeout(total=120)  # 2 minute timeout
            ) as response:
                # 200 (OK) и 201 (Created) - оба успешные статусы
                if response.status not in [200, 201]:
                    error_text = await response.text()
                    logger.error(f"❌ API error (status {response.status}): {error_text}")
                    raise Exception(f"AIMLAPI API error: {response.status} - {error_text}")
                
                result = await response.json()
                
                # Extract content from response
                if "choices" not in result or len(result["choices"]) == 0:
                    raise Exception("No choices in API response")
                
                generated_text = result["choices"][0]["message"]["content"]
                logger.info("🔍 Generated text preview:")
                logger.info(generated_text[:300] + "...")
                
                # Extract and parse JSON
                scenes = extract_json_from_text(generated_text, prompt, style_tag, unique_token, scene_count)
                
                if scenes:
                    # Add style tag and UID to image prompts
                    for i, s in enumerate(scenes, 1):
                        s["scene"] = i
                        s["image_prompt"] = (s.get("image_prompt", "") + f", {style_tag}, UID:{unique_token}").strip()
                    
                    logger.info("✅ Successfully parsed JSON from external LLM response")
                    return scenes
                else:
                    logger.warning("⚠️ No JSON found in generated text or parsing failed")
                    # Return fallback scenes
                    return create_fallback_scenes(prompt, style_tag, unique_token, scene_count)
                    
    except aiohttp.ClientError as e:
        logger.error(f"❌ Network error calling AIMLAPI: {e}")
        raise Exception(f"Network error: {str(e)}")
    except Exception as e:
        logger.error(f"❌ Error in external LLM generation: {e}")
        raise


def extract_json_from_text(
    generated_text: str,
    prompt: str,
    style_tag: str,
    unique_token: str,
    scene_count: int = 4
) -> Optional[List[Dict]]:
    """Extract list of scenes from JSON in generated text with duration and timeline support"""
    logger.debug(f"🔎 Attempting to extract JSON from text (first 300): {generated_text[:300]}...")
    
    # Валидация scene_count
    if not isinstance(scene_count, int) or scene_count < 1 or scene_count > 10:
        scene_count = 4
    
    # Find JSON pattern
    json_match = re.search(r'\{.*\}', generated_text, re.DOTALL)
    if not json_match:
        return None
    
    json_str = json_match.group(0).strip()
    logger.info(f"✅ Found JSON string (length: {len(json_str)} chars)")
    
    try:
        result = json.loads(json_str)
        logger.info("✅ Successfully parsed JSON")
        
        # Validate result
        if isinstance(result, dict):
            scenes = result.get("scenes", [])
            
            # Ensure we have enough scenes
            if len(scenes) < scene_count:
                logger.warning(f"⚠️ Only {len(scenes)} scenes generated, adding more...")
                for i in range(len(scenes) + 1, scene_count + 1):
                    scenes.append({
                        "scene": i,
                        "title": f"Scene {i}: The Story Continues",
                        "description": f"The story continues with the theme: {prompt}",
                        "image_prompt": f"{prompt}, scene {i}, {style_tag} style, atmospheric",
                        "duration": 8,  # Default duration
                        "timeline": f"0-8s: {prompt}"
                    })
            
            # Limit to scene_count
            scenes = scenes[:scene_count]
            
            # Normalize scene format (ensure all required fields exist including duration and timeline)
            normalized_scenes = []
            supported_durations = [4, 8, 12]
            
            for i, scene in enumerate(scenes, 1):
                # Extract and validate duration
                duration = scene.get("duration", 8)
                if not isinstance(duration, int):
                    try:
                        duration = int(duration)
                    except (ValueError, TypeError):
                        duration = 8
                
                # Validate duration to supported values
                if duration not in supported_durations:
                    closest = min(supported_durations, key=lambda x: abs(x - duration))
                    logger.warning(f"Scene {i}: Duration {duration}s not supported, using {closest}s")
                    duration = closest
                
                # Extract timeline or create default
                timeline = scene.get("timeline", scene.get("action_timeline", f"0-{duration}s: {scene.get('description', '')}"))
                
                normalized_scenes.append({
                    "scene": i,
                    "description": scene.get("description", scene.get("title", f"Scene {i}: {prompt}")),
                    "image_prompt": scene.get("image_prompt", f"{prompt}, scene {i}, {style_tag}"),
                    "duration": duration,
                    "timeline": timeline
                })
            
            return normalized_scenes
    except json.JSONDecodeError as e:
        logger.warning(f"⚠️ JSON parsing error: {e}")
        logger.debug(f"📝 JSON string that failed: {json_str[:200]}...")
    except Exception as e:
        logger.warning(f"⚠️ Error processing JSON: {e}")
    
    return None


def create_fallback_scenes(prompt: str, style_tag: str, unique_token: str, scene_count: int = 4) -> List[Dict]:
    """Create fallback scenes when JSON parsing fails, including duration and timeline"""
    logger.warning(f"⚠️ Using fallback scenes (count: {scene_count})")
    
    # Валидация scene_count
    if not isinstance(scene_count, int) or scene_count < 1 or scene_count > 10:
        scene_count = 4
    
    scene_templates = [
        "Introduction to",
        "Development of",
        "Climax of",
        "Resolution of",
        "Continuation of",
        "Expansion of",
        "Transformation of",
        "Conclusion of",
        "Reflection on",
        "Final chapter of"
    ]
    
    scenes = []
    for i in range(1, scene_count + 1):
        template = scene_templates[(i - 1) % len(scene_templates)]
        scenes.append({
            "scene": i,
            "description": f"Scene {i}: {template} {prompt}",
            "image_prompt": f"{prompt}, scene {i} {template.lower()}, {style_tag} style, cinematic lighting, UID:{unique_token}",
            "duration": 8,  # Default duration
            "timeline": f"0-8s: {template.lower()} {prompt}"
        })
    
    return scenes


def initialize_llm_model():
    """Initialize Phi-2 model (no quantization needed as model is compact)"""
    global _llm_model, _tokenizer
    
    if _llm_model is not None and _tokenizer is not None:
        logger.info("LLM model already loaded")
        return _llm_model, _tokenizer
    
    # Lazy import ML библиотек - только если используется local модель
    try:
        import torch
        from transformers import (
            AutoTokenizer,
            AutoModelForCausalLM,
        )
    except ImportError as e:
        raise ImportError(
            "ML libraries (torch, transformers) not installed. "
            "Local LLM model requires GPU server setup. "
            "Use API models (gpt-5-nano, gpt-5-mini, gpt-5) instead."
        ) from e
    
    logger.info(f"🔄 Loading LLM model ({LLM_MODEL_NAME})...")
    logger.info("This may take several minutes on first run...")
    
    try:
        # Load tokenizer
        _tokenizer = AutoTokenizer.from_pretrained(
            LLM_MODEL_NAME,
            trust_remote_code=True
        )
        
        # Set pad_token if not present
        if _tokenizer.pad_token is None:
            _tokenizer.pad_token = _tokenizer.eos_token
        
        # Load Phi-2 model (no quantization needed as model is compact)
        _llm_model = AutoModelForCausalLM.from_pretrained(
            LLM_MODEL_NAME,
            torch_dtype=torch.float16 if torch.cuda.is_available() else torch.float32,
            device_map="auto",
            trust_remote_code=True
        )
        
        logger.info("✅ LLM model successfully loaded!")
        if hasattr(_llm_model, 'get_memory_footprint'):
            memory_gb = _llm_model.get_memory_footprint() / 1024**3
            logger.info(f"Model uses ~{memory_gb:.2f} GB memory")
        
        return _llm_model, _tokenizer
        
    except Exception as e:
        logger.error(f"❌ Error loading LLM model: {e}")
        raise


def _reseed_torch_rng() -> int:
    """
    Reinitialize Torch random number generators with OS entropy.
    Helps avoid deterministic behavior if a global seed is set somewhere.
    Returns the used CPU generator seed (for logging/debugging).
    """
    import torch  # Lazy import
    seed_cpu = torch.seed()
    if torch.cuda.is_available():
        torch.cuda.seed_all()
    return seed_cpu


def _extract_json_from_text_local(generated_text: str, prompt: str, style_tag: str, scene_count: int = 4) -> Optional[List[Dict]]:
    """Extract list of scenes from JSON in generated text (for local model)"""
    logger.debug(f"🔎 Attempting to extract JSON from text (first 300): {generated_text[:300]}...")
    
    # Валидация scene_count
    if not isinstance(scene_count, int) or scene_count < 1 or scene_count > 10:
        scene_count = 4
    
    # Find JSON pattern
    json_match = re.search(r'\{.*\}', generated_text, re.DOTALL)
    if not json_match:
        return None

    json_str = json_match.group(0).strip()
    logger.info(f"✅ Found JSON string (length: {len(json_str)} chars)")

    try:
        result = json.loads(json_str)
        logger.info("✅ Successfully parsed JSON")

        # Validate result
        if isinstance(result, dict):
            scenes = result.get("scenes", [])
            
            # Ensure we have enough scenes
            if len(scenes) < scene_count:
                logger.warning(f"⚠️ Only {len(scenes)} scenes generated, adding more...")
                for i in range(len(scenes) + 1, scene_count + 1):
                    scenes.append({
                        "scene": i,
                        "title": f"Scene {i}: The Story Continues",
                        "description": f"The story continues with the theme: {prompt}",
                        "image_prompt": f"{prompt}, scene {i}, {style_tag} style, atmospheric"
                    })

            # Limit to scene_count
            scenes = scenes[:scene_count]
            
            # Normalize scene format (ensure all required fields exist)
            normalized_scenes = []
            for i, scene in enumerate(scenes, 1):
                normalized_scenes.append({
                    "scene": i,
                    "description": scene.get("description", scene.get("title", f"Scene {i}: {prompt}")),
                    "image_prompt": scene.get("image_prompt", f"{prompt}, scene {i}, {style_tag}")
                })
            
            return normalized_scenes
    except json.JSONDecodeError as e:
        logger.warning(f"⚠️ JSON parsing error: {e}")
        logger.debug(f"📝 JSON string that failed: {json_str[:200]}...")
    except Exception as e:
        logger.warning(f"⚠️ Error processing JSON: {e}")
    
    return None


def generate_script_local(
    prompt: str,
    max_length: int = 512,
    temperature: float = 0.8,
    scene_count: int = 4,
    style: Optional[str] = None,
    mood: Optional[str] = None,
) -> List[Dict]:
    """
    Generate video script using local LLM model (Phi-2)
    
    Args:
        prompt: User prompt for video scenario
        max_length: Maximum input length
        temperature: Sampling temperature
        scene_count: Number of scenes to generate (1-10)
    
    Returns:
        List[Dict]: List of scene dictionaries with scene, description, image_prompt
    """
    logger.info(f"📝 Local LLM generation: '{prompt[:50]}...'")
    
    # Валидация scene_count
    if not isinstance(scene_count, int) or scene_count < 1 or scene_count > 10:
        scene_count = 4
        logger.warning(f"⚠️ Invalid scene_count, using default: 4")
    
    # torch уже проверен в generate_script_async перед вызовом этой функции
    # initialize_llm_model() также проверяет torch внутри себя
    model_instance, tokenizer = initialize_llm_model()

    # Генерируем примеры сцен динамически
    scenes_example = ",\n    ".join([
        f'{{\n      "scene": {i},\n      "title": "Title for scene {i}",\n      "description": "2-3 sentence description of what happens in scene {i}",\n      "image_prompt": "Detailed visual description for image generation"\n    }}'
        for i in range(1, scene_count + 1)
    ])
    
    system_prompt = f"""You are a creative writer creating a video scenario.
Generate a JSON object with exactly this structure:
{{
  "scenario_overview": "Brief overview of the story",
  "scenes": [
    {scenes_example}
  ]
}}

IMPORTANT: Return ONLY the JSON object. No additional text.
Generate exactly {scene_count} scenes.
Each scene should advance the story logically.
Make each scene DISTINCT: different location, different main action, different mood and color palette.
image_prompt must be very detailed and visually descriptive (lighting, camera angle, color mood, props, clothing).
"""

    # Use provided style or choose random
    style_tag = style or secrets.choice([
        "cinematic", "noir", "mysterious", "dramatic", "atmospheric"
    ])
    # Small unique token (helps model not output the same template)
    unique_token = str(uuid.uuid4())[:8]

    # Build user prompt with style and mood
    mood_text = f" Mood: {mood}." if mood else ""
    user_prompt = f"""Create a video scenario about: {prompt}
Style: {style_tag}.{mood_text}
Make it engaging and visual."""

    full_prompt = f"{system_prompt}\n\n{user_prompt}\n\nJSON Output:"

    logger.info(f"📝 Full prompt (first 300): {full_prompt[:300]}...")

    # Tokenization: allow truncation, but try to give adequate max_length input
    inputs = tokenizer(
        full_prompt,
        return_tensors="pt",
        truncation=True,
        max_length=1024
    )
    
    # Move to device
    device = next(model_instance.parameters()).device
    inputs = {k: v.to(device) for k, v in inputs.items()}

    # Update torch seeds in case a fixed seed is set globally somewhere
    used_seed = _reseed_torch_rng()
    logger.info(f"🎲 Torch RNG reseeded (seed={used_seed})")

    # Generation parameters for Phi-2 (optimized for JSON generation)
    gen_kwargs = dict(
        **inputs,
        max_new_tokens=600,  # Increased for full JSON scenario
        do_sample=True,
        temperature=0.8,  # Slightly lower for more structured output
        top_k=50,
        top_p=0.95,
        repetition_penalty=1.1,
        pad_token_id=tokenizer.eos_token_id,
        eos_token_id=tokenizer.eos_token_id,
        early_stopping=True,
    )

    # Generate scenario
    logger.info(f"🔄 Generating scenario with style: {style_tag}...")
    with torch.no_grad():
        outputs = model_instance.generate(**gen_kwargs)

    # Decode
    generated_text = tokenizer.decode(outputs[0], skip_special_tokens=True)

    # Extract only the part after the prompt
    generated_part = generated_text[len(full_prompt):].strip()

    logger.info("🔍 Generated text preview:")
    logger.info(generated_part[:300] + "...")

    # Try to parse JSON
    scenes = _extract_json_from_text_local(generated_part, prompt, style_tag, scene_count)
    if scenes:
        # Ensure we have enough scenes
        while len(scenes) < scene_count:
            n = len(scenes) + 1
            scenes.append({
                "scene": n,
                "description": f"Scene {n}: {prompt}",
                "image_prompt": f"{prompt}, scene {n}, {style_tag}"
            })
        scenes = scenes[:scene_count]
        
        # Add style tag and UID to image_prompt so image generator sees variety
        for i, s in enumerate(scenes, 1):
            s["scene"] = i
            s["image_prompt"] = (s.get("image_prompt", "") + f", {style_tag}, UID:{unique_token}").strip()
        
        logger.info("✅ Successfully parsed JSON from generated text")
        return scenes
    else:
        logger.warning("⚠️ No JSON found in generated text or parsing failed")

    # If JSON parsing failed — use fallback scenario
    logger.warning("⚠️ Failed to parse JSON — returning fallback with variation")
    return create_fallback_scenes(prompt, style_tag, unique_token, scene_count)


async def generate_script_async(
    prompt: str,
    llm_model: str = "local",
    max_length: int = 512,
    num_return_sequences: int = 3,
    temperature: float = 1.1,
    top_p: float = 0.92,
    top_k: int = 50,
    scene_count: int = 4,
    style: Optional[str] = None,
    mood: Optional[str] = None,
) -> List[Dict]:
    """
    Generate video script using either local or external LLM (async version)
    
    Args:
        prompt: User prompt for video scenario
        llm_model: Model to use ("local", "gpt-5-nano", "gpt-5-mini", "gpt-5")
        max_length: Maximum input length (for local model)
        num_return_sequences: Number of sequences (not used, kept for compatibility)
        temperature: Sampling temperature
        top_p: Top-p sampling (for local model)
        top_k: Top-k sampling (for local model)
        scene_count: Number of scenes to generate (1-10)
    
    Returns:
        List[Dict]: List of scene dictionaries with scene, description, image_prompt
    """
    # Валидация scene_count
    if not isinstance(scene_count, int) or scene_count < 1 or scene_count > 10:
        scene_count = 4
        logger.warning(f"⚠️ Invalid scene_count, using default: 4")
    
    logger.info(f"📝 Generating script with {scene_count} scenes: '{prompt[:50]}...'")
    
    # Check if using external LLM model (support both hidden and legacy names)
    external_models = ["llm-base", "llm-pro", "llm-ultra", "gpt-5-nano", "gpt-5-mini", "gpt-5"]
    if llm_model in external_models:
        logger.info(f"🌐 Using external LLM model: {llm_model}")
        try:
            # Используем await так как уже в async контексте
            return await generate_script_external(prompt, model=llm_model, temperature=temperature, scene_count=scene_count, style=style, mood=mood)
        except Exception as e:
            logger.error(f"❌ Error with external LLM model {llm_model}: {e}")
            # НЕ fallback на local - выбрасываем ошибку, так как на основном сервере local недоступен
            raise ValueError(
                f"Failed to use external LLM model {llm_model}: {str(e)}. "
                f"Local model is not available on main server. "
                f"Please use API models or configure user GPU server."
            ) from e
    
    # Use local model (только на GPU серверах)
    if llm_model == "local":
        logger.info("💻 Using local LLM model (requires GPU server)")
        # Проверяем доступность torch ДО попытки использования
        try:
            import torch  # Проверка доступности
        except ImportError:
            raise ImportError(
                "Local LLM model requires ML libraries (torch, transformers) which are not installed. "
                "Local model can only be used on GPU servers. "
                "On main server, please use API models: llm-base, llm-pro, or llm-ultra"
            )
        
        try:
            return generate_script_local(prompt, max_length=max_length, temperature=temperature, scene_count=scene_count, style=style, mood=mood)
        except ImportError as e:
            raise ImportError(
                "Local LLM model requires ML libraries (torch, transformers) which are not installed. "
                "Local model can only be used on GPU servers. "
                "On main server, please use API models: llm-base, llm-pro, or llm-ultra"
            ) from e
    else:
        raise ValueError(f"Unknown LLM model: {llm_model}. Supported: 'local', llm-base, llm-pro, llm-ultra")


def generate_script(
    prompt: str,
    llm_model: str = "local",
    max_length: int = 512,
    num_return_sequences: int = 3,
    temperature: float = 1.1,
    top_p: float = 0.92,
    top_k: int = 50,
) -> List[Dict]:
    """
    Generate video script using either local or external LLM (sync wrapper)
    
    Args:
        prompt: User prompt for video scenario
        llm_model: Model to use ("local", "gpt-5-nano", "gpt-5-mini", "gpt-5")
        max_length: Maximum input length (for local model)
        num_return_sequences: Number of sequences (not used, kept for compatibility)
        temperature: Sampling temperature
        top_p: Top-p sampling (for local model)
        top_k: Top-k sampling (for local model)
    
    Returns:
        List[Dict]: List of scene dictionaries with scene, description, image_prompt
    """
    # Проверяем есть ли уже запущенный event loop
    try:
        loop = asyncio.get_running_loop()
        # Если event loop уже запущен, нужно использовать await (но это sync функция)
        # В этом случае выбрасываем ошибку - нужно использовать async версию
        raise RuntimeError(
            "generate_script() called from async context. "
            "Use generate_script_async() instead or call from sync context."
        )
    except RuntimeError:
        # Нет запущенного event loop - можно использовать asyncio.run()
        return asyncio.run(generate_script_async(
            prompt=prompt,
            llm_model=llm_model,
            max_length=max_length,
            num_return_sequences=num_return_sequences,
            temperature=temperature,
            top_p=top_p,
            top_k=top_k
        ))


def generate_script_by_scene(prompt: str) -> List[Dict]:
    """
    Generate script with 4 scenes one at a time, passing brief context
    from previous scenes to ensure logical coherence and variety.
    Returns list of 4 scene objects:
    [{ "scene": n, "description": "...", "image_prompt": "..." }, ...]
    """
    logger.info(f"📝 Scene-by-scene script generation: '{prompt[:50]}...'")
    llm_model, tokenizer = initialize_llm_model()

    base_system = (
        "You are a creative screenwriter. Generate ONE scene as a compact JSON object: "
        '{"scene":<n>,"description":"...","image_prompt":"..."} . '
        "Return ONLY the JSON object with no extra text."
    )

    scenes: List[Dict] = []
    prev_context = ""

    for n in range(1, 5):
        user_txt = (
            f"User description: {prompt}\n"
            f"Scene_number: {n}\n"
            f"Previous_scenes: {prev_context}"
        )
        full = f"<s>[INST] {base_system}\n\n{user_txt}\n[/INST]"

        inputs = tokenizer(full, return_tensors="pt", truncation=True, max_length=1024)
        if torch.cuda.is_available():
            inputs = {k: v.to("cuda") for k, v in inputs.items()}

        # Update RNG before each scene for more variety
        used_seed = _reseed_torch_rng()
        logger.info(f"🎲 Reseed before scene {n}: seed={used_seed}")

        with torch.no_grad():
            out = llm_model.generate(
                **inputs,
                max_new_tokens=256,
                do_sample=True,
                temperature=0.9,
                top_p=0.92,
                repetition_penalty=1.2,
                pad_token_id=tokenizer.eos_token_id,
                eos_token_id=tokenizer.eos_token_id,
            )

        text = tokenizer.decode(out[0], skip_special_tokens=True).strip()

        # Try parsing — if model gave extra text, extract JSON object by curly braces
        json_start = text.find('{')
        json_end = text.rfind('}') + 1

        if json_start != -1 and json_end != -1 and json_end > json_start:
            try:
                obj = json.loads(text[json_start:json_end])
                if not isinstance(obj, dict):
                    raise ValueError("Top-level JSON is not an object")
            except Exception:
                obj = {
                    "scene": n,
                    "description": f"Scene {n}: {prompt}",
                    "image_prompt": f"{prompt}, scene {n}",
                }
        else:
            obj = {
                "scene": n,
                "description": f"Scene {n}: {prompt}",
                "image_prompt": f"{prompt}, scene {n}",
            }

        # Force correct scene number
        obj["scene"] = n
        scenes.append(obj)

        # Update brief context for next scene
        prev_context += f"Scene {n}: {obj.get('description','')}\n"

    logger.info("✅ Scene-by-scene generation completed successfully")
    return scenes
