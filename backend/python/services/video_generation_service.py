"""
Video generation service using AIMLAPI
Supports text-to-video-base and text-to-video-pro models for video generation
Includes comprehensive visual context for character/style consistency
"""
import os
import json
import re
import logging
import asyncio
import aiohttp
from typing import Dict, List, Optional, Any
from pathlib import Path
from dotenv import load_dotenv

load_dotenv()

logger = logging.getLogger(__name__)

# AIMLAPI configuration
AIMLAPI_BASE_URL = "https://api.aimlapi.com/v1"
AIMLAPI_API_KEY = os.getenv("AIMLAPI_KEY", "") or os.getenv("AIMLAPI_API_KEY", "")

if not AIMLAPI_API_KEY:
    logger.warning("⚠️ AIMLAPI_KEY not found in environment variables. Video generation via API will fail.")

# Video generation endpoints
KLING_ENDPOINT = "https://api.aimlapi.com/v2/generate/video/kling/generation"
SORA_ENDPOINT = "https://api.aimlapi.com/v2/video/generations"

# Model configurations (hidden -> real)
# Maps user-facing model names to actual API model names
VIDEO_MODEL_MAPPING = {
    "text-to-video-base": "kling-video/v1/standard/text-to-video",
    "text-to-video-pro": "openai/sora-2-pro-t2v",
    # Legacy support (will be removed)
    "kling": "kling-video/v1/standard/text-to-video",
    "sora": "openai/sora-2-pro-t2v",
}

KLING_MODEL = VIDEO_MODEL_MAPPING["text-to-video-base"]
SORA_MODEL = VIDEO_MODEL_MAPPING["text-to-video-pro"]

# Default parameters
SCENE_DURATION = 10  # seconds per scene
RATIO = "9:16"

# Model mapping for LLM calls (used for context extraction)
MODEL_MAPPING = {
    "llm-base": "openai/gpt-5-nano-2025-08-07",
    "llm-pro": "openai/gpt-5-mini-2025-08-07",
    "llm-ultra": "openai/gpt-5-2025-08-07",
    # Legacy support (will be removed)
    "gpt-5-nano": "openai/gpt-5-nano-2025-08-07",
    "gpt-5-mini": "openai/gpt-5-mini-2025-08-07",
    "gpt-5": "openai/gpt-5-2025-08-07",
}


# =============================================================================
# Video File Validation
# =============================================================================

def validate_video_file(video_path: Path) -> Dict[str, Any]:
    """
    Validate MP4 video file integrity.
    
    Args:
        video_path: Path to the video file
        
    Returns:
        Dict with validation results: valid, exists, size, is_mp4, error
    """
    result = {
        "valid": False,
        "exists": False,
        "size": 0,
        "is_mp4": False,
        "error": None
    }
    
    try:
        video_path = Path(video_path)
        
        # Check if file exists
        if not video_path.exists():
            result["error"] = "File does not exist"
            return result
        
        result["exists"] = True
        
        # Check file size
        file_size = video_path.stat().st_size
        result["size"] = file_size
        
        if file_size == 0:
            result["error"] = "File is empty (0 bytes)"
            return result
        
        # Check if file has .mp4 extension
        if video_path.suffix.lower() != ".mp4":
            result["error"] = f"File is not .mp4 (extension: {video_path.suffix})"
            return result
        
        result["is_mp4"] = True
        
        # Check MP4 file header (should start with ftyp box)
        with open(video_path, "rb") as f:
            header = f.read(12)
            if len(header) < 12:
                result["error"] = "File too small to be valid MP4"
                return result
            
            # MP4 files should start with box size (4 bytes) and "ftyp" (4 bytes)
            # Skip first 4 bytes (box size), check for "ftyp"
            if header[4:8] != b"ftyp":
                result["error"] = "Invalid MP4 header (missing ftyp box)"
                return result
        
        # Try to read file to check if it's corrupted
        with open(video_path, "rb") as f:
            # Read entire file to check for read errors
            f.seek(0, 2)  # Seek to end
            file_size_check = f.tell()
            if file_size_check != file_size:
                result["error"] = "File size mismatch"
                return result
        
        result["valid"] = True
        return result
    
    except Exception as e:
        result["error"] = str(e)
        return result


# =============================================================================
# Speech Detection and Duration Adjustment
# =============================================================================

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


def adjust_prompt_for_duration(prompt: str, duration: int) -> str:
    """
    Adjust prompt to ensure speech fits within video duration.
    
    Args:
        prompt: The original prompt
        duration: Video duration in seconds
        
    Returns:
        Adjusted prompt with duration-aware instructions
    """
    speech_info = detect_speech_in_prompt(prompt)
    
    if not speech_info['has_speech']:
        return prompt
    
    # Average speaking rate is ~150 words per minute = 2.5 words per second
    # For safety, use ~2 words per second
    max_words_for_duration = duration * 2
    
    # If prompt has too many words for the duration, add a note
    if speech_info['word_count'] > max_words_for_duration:
        # Add instruction to keep speech brief
        duration_note = f" (keep any speech/dialogue brief and complete within {duration} seconds, avoid mid-sentence cuts)"
        if not prompt.endswith('.'):
            prompt = prompt + duration_note
        else:
            prompt = prompt[:-1] + duration_note + '.'
    else:
        # Add instruction to ensure speech completes naturally
        duration_note = f" (ensure any speech/dialogue completes naturally within the {duration} second duration)"
        if not prompt.endswith('.'):
            prompt = prompt + duration_note
        else:
            prompt = prompt[:-1] + duration_note + '.'
    
    return prompt


# =============================================================================
# Character and Context Extraction
# =============================================================================

def extract_characters_from_text(text: str) -> List[Dict[str, str]]:
    """
    Extract character descriptions from scene text using pattern matching.
    
    Args:
        text: Scene description text
        
    Returns:
        List of character dictionaries with 'description' key
    """
    characters = []
    text_lower = text.lower()
    character_patterns = [
        r'\b(?:a|the|this)\s+(?:character|person|man|woman|girl|boy|child|hero|protagonist|figure)',
        r'\b(?:wearing|with|has|have)\s+[^.]*(?:hair|eyes|clothes|outfit|appearance)',
    ]
    sentences = re.split(r'[.!?]+', text)
    for sentence in sentences:
        sentence = sentence.strip()
        if not sentence:
            continue
        if any(re.search(pattern, sentence.lower()) for pattern in character_patterns):
            char_desc = sentence.strip()
            if len(char_desc) > 10:
                characters.append({'description': char_desc})
    if not characters:
        descriptive_phrases = re.findall(
            r'\b(?:young|old|tall|short|beautiful|handsome|mysterious|elderly)\s+\w+\s+(?:man|woman|person|figure|character)',
            text_lower
        )
        if descriptive_phrases:
            for phrase in descriptive_phrases[:2]:
                for sentence in sentences:
                    if phrase.lower() in sentence.lower():
                        characters.append({'description': sentence.strip()})
                        break
    return characters


def extract_detailed_character_info(scene: Dict) -> Dict[str, Any]:
    """
    Extract detailed character information from a scene using simple pattern matching.
    
    Args:
        scene: Scene dictionary with 'description' and 'image_prompt' keys
        
    Returns:
        Dict with 'characters' list and 'character_description' string
    """
    description = scene.get('description', '')
    image_prompt = scene.get('image_prompt', '')
    combined_text = f"{description} {image_prompt}"
    characters = extract_characters_from_text(combined_text)
    char_desc = ". ".join([char['description'] for char in characters]) if characters else ""
    return {'characters': characters, 'character_description': char_desc}


async def extract_comprehensive_scene_context(
    scene: Dict,
    llm_model: str = "gpt-5-nano"
) -> Dict[str, Any]:
    """
    Extract comprehensive visual context from a scene using LLM.
    
    This function uses an LLM to analyze scene descriptions and extract
    characters, visual style, color palette, lighting, atmosphere, and
    recurring elements to maintain consistency across scenes.
    
    Args:
        scene: Scene dictionary with 'description' and 'image_prompt'
        llm_model: LLM model to use for extraction
        
    Returns:
        Dict with comprehensive context: characters, visual_style, color_palette,
        lighting, atmosphere, recurring_elements
    """
    if not AIMLAPI_API_KEY:
        return extract_detailed_character_info(scene)
    
    api_model_name = MODEL_MAPPING.get(llm_model, MODEL_MAPPING["gpt-5-nano"])
    description = scene.get('description', '')
    image_prompt = scene.get('image_prompt', '')
    combined_text = f"{description}\n\nVisual description: {image_prompt}"
    
    system_prompt = """Extract comprehensive visual consistency information from a scene description.
Return ONLY a JSON object with this exact structure:
{
  "characters": [
    {"description": "detailed character description including appearance, clothing, distinctive features"}
  ],
  "visual_style": "description of visual style (cinematic, realistic, stylized, etc.)",
  "color_palette": "dominant colors and color mood",
  "lighting": "lighting style and mood",
  "atmosphere": "overall atmosphere and mood",
  "recurring_elements": ["list of recurring visual elements like specific locations, objects, symbols"]
}

Focus on information that should be CONSISTENT across different scenes.
If a field doesn't apply, use empty array/string."""

    user_prompt = f"Extract visual consistency context from this scene:\n\n{combined_text}"
    headers = {"Content-Type": "application/json", "Authorization": f"Bearer {AIMLAPI_API_KEY}"}
    
    payload = {
        "model": api_model_name,
        "messages": [{"role": "system", "content": system_prompt}, {"role": "user", "content": user_prompt}],
        "temperature": 0.2,
        "max_tokens": 800,
    }
    
    try:
        async with aiohttp.ClientSession() as session:
            async with session.post(
                f"{AIMLAPI_BASE_URL}/chat/completions",
                headers=headers,
                json=payload,
                timeout=aiohttp.ClientTimeout(total=30)
            ) as response:
                if response.status not in [200, 201]:
                    return extract_detailed_character_info(scene)
                
                result = await response.json()
                if "choices" not in result or len(result["choices"]) == 0:
                    return extract_detailed_character_info(scene)
                
                generated_text = result["choices"][0]["message"]["content"]
                json_match = re.search(r'\{.*\}', generated_text, re.DOTALL)
                if json_match:
                    try:
                        context = json.loads(json_match.group(0))
                        if isinstance(context, dict):
                            return context
                    except json.JSONDecodeError:
                        pass
                
                return extract_detailed_character_info(scene)
    except Exception as e:
        logger.warning(f"Context extraction error: {e}, using simple extraction")
        return extract_detailed_character_info(scene)


# =============================================================================
# Context Merging and Prompt Enhancement
# =============================================================================

def merge_contexts(existing_context: Dict, new_context: Dict) -> Dict:
    """
    Merge new context into existing context, intelligently combining information.
    
    This function avoids duplicates and combines similar information while
    preserving unique elements from both contexts.
    
    Args:
        existing_context: Accumulated context from previous scenes
        new_context: New context from current scene
        
    Returns:
        Merged context dictionary
    """
    merged = existing_context.copy()
    
    # Merge characters (avoid duplicates)
    existing_chars = {char.get('description', '').lower(): char 
                     for char in existing_context.get('characters', [])}
    
    for new_char in new_context.get('characters', []):
        char_desc = new_char.get('description', '')
        char_key = char_desc.lower()
        is_duplicate = False
        for existing_key in existing_chars.keys():
            existing_words = set(existing_key.split())
            new_words = set(char_key.split())
            overlap = len(existing_words & new_words) / max(len(new_words), 1)
            if overlap > 0.4:
                is_duplicate = True
                if len(char_desc) > len(existing_chars[existing_key].get('description', '')):
                    existing_chars[existing_key] = new_char
                break
        if not is_duplicate:
            existing_chars[char_key] = new_char
    
    merged['characters'] = list(existing_chars.values())
    
    # Merge visual style
    new_style = new_context.get('visual_style', '').strip()
    existing_style = merged.get('visual_style', '').strip()
    if new_style and not existing_style:
        merged['visual_style'] = new_style
    elif new_style and existing_style and new_style.lower() != existing_style.lower():
        merged['visual_style'] = f"{existing_style}, {new_style}"
    
    # Merge color palette
    existing_colors = set(merged.get('color_palette', '').lower().split(', '))
    new_colors = set(new_context.get('color_palette', '').lower().split(', '))
    merged['color_palette'] = ', '.join(existing_colors | new_colors) if (existing_colors | new_colors) else merged.get('color_palette', '')
    
    # Merge recurring elements
    existing_elements = set(merged.get('recurring_elements', []))
    new_elements = set(new_context.get('recurring_elements', []))
    merged['recurring_elements'] = list(existing_elements | new_elements)
    
    # Update lighting and atmosphere (prefer longer/more detailed)
    if new_context.get('lighting'):
        if not merged.get('lighting') or len(new_context['lighting']) > len(merged.get('lighting', '')):
            merged['lighting'] = new_context['lighting']
    
    if new_context.get('atmosphere'):
        if not merged.get('atmosphere') or len(new_context['atmosphere']) > len(merged.get('atmosphere', '')):
            merged['atmosphere'] = new_context['atmosphere']
    
    return merged


async def build_contextual_prompt(
    scene: Dict,
    accumulated_context: Dict,
    llm_model: str = "gpt-5-nano",
    brand: Optional[str] = None
) -> str:
    """
    Build an enhanced prompt that maintains consistency and handles speech duration.
    
    Uses LLM to naturally integrate accumulated visual context into the scene
    prompt while preserving the scene's unique elements.
    
    Args:
        scene: Current scene dictionary
        accumulated_context: Accumulated context from previous scenes
        llm_model: LLM model to use
        brand: Optional brand/product to integrate
        
    Returns:
        Enhanced prompt string
    """
    if not AIMLAPI_API_KEY or not accumulated_context.get('characters'):
        original_prompt = scene.get('image_prompt', '')
        if accumulated_context.get('characters'):
            char_descs = [char.get('description', '') for char in accumulated_context['characters']]
            context_str = " | Character consistency: " + ". ".join(char_descs)
            return original_prompt + context_str
        return original_prompt
    
    api_model_name = MODEL_MAPPING.get(llm_model, MODEL_MAPPING["gpt-5-nano"])
    original_prompt = scene.get('image_prompt', '')
    scene_description = scene.get('description', '')
    scene_duration = scene.get('duration', 8)
    
    # Check for speech in original prompt
    speech_info = detect_speech_in_prompt(original_prompt)
    
    # Build context summary
    context_parts = []
    if accumulated_context.get('characters'):
        char_descs = [char.get('description', '') for char in accumulated_context['characters']]
        context_parts.append(f"Characters: {'; '.join(char_descs)}")
    if accumulated_context.get('visual_style'):
        context_parts.append(f"Visual style: {accumulated_context['visual_style']}")
    if accumulated_context.get('color_palette'):
        context_parts.append(f"Color palette: {accumulated_context['color_palette']}")
    if accumulated_context.get('lighting'):
        context_parts.append(f"Lighting: {accumulated_context['lighting']}")
    
    context_summary = "\n".join(context_parts)
    
    # Build brand instruction if provided
    brand_instruction = ""
    if brand:
        brand_instruction = f"\n5. Naturally features the brand/product: {brand} in the scene (integrate it organically, not forced)"
        context_summary += f"\nBrand/Product to feature: {brand}"
    
    # Add speech duration instruction if speech is detected
    speech_instruction = ""
    if speech_info['has_speech']:
        max_words = scene_duration * 2  # ~2 words per second
        speech_instruction = f"\n6. CRITICAL: This scene contains speech/dialogue and is {scene_duration} seconds long. Ensure any speech:\n"
        speech_instruction += f"   - Is brief (max ~{max_words} words for {scene_duration}s duration)\n"
        speech_instruction += f"   - Completes naturally BEFORE the video ends\n"
        speech_instruction += f"   - Never gets cut off mid-sentence or mid-word\n"
        speech_instruction += f"   - If describing dialogue, keep it very concise and appropriate for {scene_duration} seconds"

    system_prompt = f"""You are a prompt engineer for video generation.
Your task is to create an enhanced image/video prompt that:
1. Preserves the original scene-specific content (new location, new action, new elements)
2. Naturally integrates consistency context (characters, style, colors) from previous scenes
3. Maintains the same visual style and character appearances across scenes
4. Creates a cohesive visual narrative{brand_instruction}{speech_instruction}

Return ONLY the enhanced prompt, no explanations or markdown."""

    user_prompt = f"""Original scene description: {scene_description}

Original image prompt: {original_prompt}

Consistency context from previous scenes:
{context_summary}

Create an enhanced prompt that integrates the consistency context naturally while preserving the scene's unique elements:"""

    headers = {"Content-Type": "application/json", "Authorization": f"Bearer {AIMLAPI_API_KEY}"}
    payload = {
        "model": api_model_name,
        "messages": [{"role": "system", "content": system_prompt}, {"role": "user", "content": user_prompt}],
        "temperature": 0.7,
        "max_tokens": 500,
    }
    
    try:
        async with aiohttp.ClientSession() as session:
            async with session.post(
                f"{AIMLAPI_BASE_URL}/chat/completions",
                headers=headers,
                json=payload,
                timeout=aiohttp.ClientTimeout(total=30)
            ) as response:
                if response.status not in [200, 201]:
                    char_descs = [char.get('description', '') for char in accumulated_context.get('characters', [])]
                    context_str = " | Character consistency: " + ". ".join(char_descs)
                    return original_prompt + context_str
                
                result = await response.json()
                if "choices" not in result or len(result["choices"]) == 0:
                    char_descs = [char.get('description', '') for char in accumulated_context.get('characters', [])]
                    context_str = " | Character consistency: " + ". ".join(char_descs)
                    return original_prompt + context_str
                
                enhanced_prompt = result["choices"][0]["message"]["content"].strip()
                enhanced_prompt = re.sub(r'^```[\w]*\n?', '', enhanced_prompt)
                enhanced_prompt = re.sub(r'\n?```$', '', enhanced_prompt)
                enhanced_prompt = enhanced_prompt.strip()
                
                # Adjust prompt for duration if speech is detected
                if speech_info['has_speech']:
                    enhanced_prompt = adjust_prompt_for_duration(enhanced_prompt, scene_duration)
                
                return enhanced_prompt if enhanced_prompt else original_prompt
    except Exception as e:
        logger.warning(f"Prompt enhancement error: {e}, using simple concatenation")
        char_descs = [char.get('description', '') for char in accumulated_context.get('characters', [])]
        context_str = " | Character consistency: " + ". ".join(char_descs)
        return original_prompt + context_str


async def enhance_scenes_with_comprehensive_context(
    scenes: List[Dict],
    llm_model: str = "gpt-5-nano",
    use_llm_integration: bool = True,
    brand: Optional[str] = None
) -> List[Dict]:
    """
    Enhance scenes with comprehensive visual context for consistency.
    
    This is the main function that processes all scenes, extracts context from each,
    accumulates it, and enhances subsequent scene prompts with consistency information.
    
    Args:
        scenes: List of scene dictionaries
        llm_model: LLM model for context extraction and prompt enhancement
        use_llm_integration: Whether to use LLM for intelligent integration
        brand: Optional brand/product to feature
        
    Returns:
        List of enhanced scene dictionaries with context information
    """
    enhanced_scenes = []
    accumulated_context: Dict = {
        'characters': [],
        'visual_style': '',
        'color_palette': '',
        'lighting': '',
        'atmosphere': '',
        'recurring_elements': []
    }
    
    for i, scene in enumerate(scenes):
        logger.info(f"🎭 Processing scene {i+1}/{len(scenes)} for context...")
        
        # Extract context from current scene
        scene_context = await extract_comprehensive_scene_context(scene, llm_model)
        accumulated_context = merge_contexts(accumulated_context, scene_context)
        enhanced_scene = scene.copy()
        
        # For scenes after the first one, enhance with accumulated context
        if i > 0 and any(accumulated_context.values()):
            if use_llm_integration:
                logger.info(f"🎨 Enhancing prompt for scene {i+1} with LLM integration...")
                enhanced_prompt = await build_contextual_prompt(scene, accumulated_context, llm_model, brand=brand)
            else:
                # Simple concatenation fallback
                original_prompt = enhanced_scene.get('image_prompt', '')
                char_descs = [char.get('description', '') for char in accumulated_context.get('characters', [])]
                context_str = " | Character consistency: " + ". ".join(char_descs)
                enhanced_prompt = original_prompt + context_str
                if brand:
                    enhanced_prompt = f"{enhanced_prompt}, featuring {brand} product/brand naturally"
            
            enhanced_scene['image_prompt'] = enhanced_prompt
            enhanced_scene['original_image_prompt'] = scene.get('image_prompt', '')
        elif i == 0 and brand:
            # First scene with brand - add brand integration
            original_prompt = enhanced_scene.get('image_prompt', '')
            if use_llm_integration:
                logger.info(f"🎨 Adding brand to scene 1 with LLM integration...")
                enhanced_prompt = await build_contextual_prompt(scene, {}, llm_model, brand=brand)
                enhanced_scene['image_prompt'] = enhanced_prompt
            else:
                enhanced_scene['image_prompt'] = f"{original_prompt}, featuring {brand} product/brand naturally"
            enhanced_scene['original_image_prompt'] = original_prompt
        
        enhanced_scene['context'] = accumulated_context.copy()
        enhanced_scenes.append(enhanced_scene)
    
    return enhanced_scenes


# =============================================================================
# Video Generation Functions
# =============================================================================

async def generate_video_with_kling(
    prompt: str,
    duration: int = SCENE_DURATION,
    ratio: str = RATIO,
    model: str = KLING_MODEL
) -> Dict:
    """
    Generate video using base model via external API
    Использует логику из notebook Video_gen.ipynb
    
    Args:
        prompt: Text prompt for video generation
        duration: Duration in seconds
        ratio: Aspect ratio (e.g., "9:16")
        model: Model name
    
    Returns:
        Dict with generation result (может содержать video_url или task_id)
    """
    logger.info(f"🎬 Generating video with base model: '{prompt[:50]}...'")
    
    if not AIMLAPI_API_KEY:
        raise Exception("AIMLAPI_KEY not set in environment variables")
    
    headers = {
        "Authorization": f"Bearer {AIMLAPI_API_KEY}",
        "Content-Type": "application/json",
    }
    
    logger.info(f"⚠️⚠️⚠️ SENDING PROMPT DIRECTLY TO VIDEO GENERATION API - THIS IS THE VIDEO PROMPT, NOT LLM PROMPT ⚠️⚠️⚠️")
    
    # Base model supports duration as integer (only 5 or 10 seconds)
    # According to AIMLAPI docs, duration should be passed as integer
    # Uses "aspect_ratio" parameter
    payload = {
        "model": model,
        "prompt": prompt,  # ⚠️ THIS PROMPT IS SENT DIRECTLY TO VIDEO API - PRODUCT INSTRUCTIONS ARE HERE
        "aspect_ratio": ratio,  # Aspect ratio: "9:16" or "16:9"
        "duration": int(duration),  # Pass as integer, not string
    }
    
    logger.info(f"📊 Video API payload: duration={int(duration)}s, aspect_ratio={ratio}")
    logger.info(f"📝 PROMPT BEING SENT TO VIDEO API (first 300 chars): {prompt[:300]}...")
    logger.info(f"📝 PROMPT BEING SENT TO VIDEO API (last 300 chars): ...{prompt[-300:]}")
    
    try:
        async with aiohttp.ClientSession() as session:
            async with session.post(
                KLING_ENDPOINT,
                json=payload,
                headers=headers,
                timeout=aiohttp.ClientTimeout(total=300)  # 5 minutes
            ) as response:
                # 201 = Created/Queued - это нормально, задача поставлена в очередь
                if response.status not in [200, 201]:
                    error_text = await response.text()
                    logger.error(f"❌ Video API error (status {response.status}): {error_text}")
                    raise Exception(f"Video API error: {response.status} - {error_text}")
                
                result = await response.json()
                logger.info(f"✅ Video API response received (status {response.status}): {json.dumps(result, indent=2)[:500]}...")
                return result
                
    except aiohttp.ClientError as e:
        logger.error(f"❌ Network error calling video API: {e}")
        raise Exception(f"Network error: {str(e)}")
    except Exception as e:
        logger.error(f"❌ Error in video generation: {e}")
        raise


async def generate_video_with_sora(
    prompt: str,
    duration: int = SCENE_DURATION,
    ratio: str = RATIO,
    model: str = SORA_MODEL
) -> Dict:
    """
    Generate video using pro model via external API
    
    Args:
        prompt: Text prompt for video generation
        duration: Duration in seconds
        ratio: Aspect ratio (e.g., "9:16")
        model: Model name
    
    Returns:
        Dict with generation task ID
    """
    logger.info(f"🎬 Generating video with pro model: '{prompt[:50]}...'")
    logger.info(f"⚠️⚠️⚠️ SENDING PROMPT DIRECTLY TO VIDEO GENERATION API - THIS IS THE VIDEO PROMPT, NOT LLM PROMPT ⚠️⚠️⚠️")
    
    headers = {
        "Authorization": f"Bearer {AIMLAPI_API_KEY}",
        "Content-Type": "application/json",
    }
    
    # Pro model supports duration as integer (4, 8, 12 seconds)
    # According to AIMLAPI docs, uses "aspect_ratio" parameter
    # Format: "9:16" or "16:9" (default: "16:9")
    payload = {
        "model": model,
        "prompt": prompt,  # ⚠️ THIS PROMPT IS SENT DIRECTLY TO VIDEO API - PRODUCT INSTRUCTIONS ARE HERE
        "duration": int(duration),  # Pass as integer, not string
        "aspect_ratio": ratio,  # Aspect ratio: "9:16" or "16:9"
    }
    
    logger.info(f"📊 Video API payload: duration={int(duration)}s, aspect_ratio={ratio}")
    logger.info(f"📝 PROMPT BEING SENT TO VIDEO API (first 300 chars): {prompt[:300]}...")
    logger.info(f"📝 PROMPT BEING SENT TO VIDEO API (last 300 chars): ...{prompt[-300:]}")
    
    try:
        async with aiohttp.ClientSession() as session:
            async with session.post(
                SORA_ENDPOINT,
                json=payload,
                headers=headers,
                timeout=aiohttp.ClientTimeout(total=300)  # 5 minutes
            ) as response:
                # 201 = Created/Queued - это нормально, задача поставлена в очередь
                if response.status not in [200, 201]:
                    error_text = await response.text()
                    logger.error(f"❌ Video API error (status {response.status}): {error_text}")
                    raise Exception(f"Video API error: {response.status} - {error_text}")
                
                result = await response.json()
                logger.info(f"✅ Video API response received (status {response.status}): {json.dumps(result, indent=2)[:500]}...")
                
                # Проверяем статус в ответе
                if isinstance(result, dict):
                    status = result.get('status', '').lower()
                    if status == 'queued':
                        logger.info(f"📊 Video task queued, will poll for completion (ID: {result.get('id', 'unknown')})")
                    elif status == 'completed':
                        logger.info(f"✅ Video task already completed")
                
                return result
                
    except aiohttp.ClientError as e:
        logger.error(f"❌ Network error calling video API: {e}")
        raise Exception(f"Network error: {str(e)}")
    except Exception as e:
        logger.error(f"❌ Error in video generation: {e}")
        raise


async def check_sora_status(generation_id: str) -> Dict:
    """
    Check status of Sora video generation task
    
    Args:
        generation_id: Task ID from create_sora_job (format: "video_xxx:openai/sora-2-pro-t2v")
    
    Returns:
        Dict with status and result
    """
    headers = {
        "Authorization": f"Bearer {AIMLAPI_API_KEY}",
    }
    
    # Согласно документации и ошибкам API, используем полный ID (с моделью)
    # ID имеет формат "video_xxx:openai/sora-2-pro-t2v"
    params = {"generation_id": generation_id}
    
    try:
        async with aiohttp.ClientSession() as session:
            async with session.get(
                SORA_ENDPOINT,
                params=params,
                headers=headers,
                timeout=aiohttp.ClientTimeout(total=30)
            ) as response:
                if response.status in [200, 201]:
                    result = await response.json()
                    return result
                else:
                    error_text = await response.text()
                    # Ошибки 500 - временные ошибки сервера, не прерываем процесс
                    if response.status == 500:
                        # Пытаемся распарсить JSON для детального логирования
                        try:
                            error_json = json.loads(error_text)
                            logger.warning(
                                f"⚠️ Sora API temporary error (status 500): "
                                f"message={error_json.get('message', 'unknown')}, "
                                f"requestId={error_json.get('requestId', 'unknown')}, "
                                f"path={error_json.get('path', 'unknown')}, "
                                f"timestamp={error_json.get('timestamp', 'unknown')}, "
                                f"full_response={error_text[:500]}"
                            )
                        except:
                            logger.warning(f"⚠️ Sora API temporary error (status 500): {error_text[:500]}")
                        return {}  # Возвращаем пустой dict, чтобы продолжить polling
                    else:
                        # Для других ошибок (400, 404 и т.д.) выбрасываем исключение
                        logger.error(f"❌ Sora status check error (status {response.status}): {error_text}")
                        raise Exception(f"Sora status check error: {response.status} - {error_text}")
                
    except aiohttp.ClientError as e:
        logger.error(f"❌ Network error checking Sora status: {e}")
        raise Exception(f"Network error: {str(e)}")
    except Exception as e:
        logger.error(f"❌ Error checking Sora status: {e}")
        raise


async def check_kling_status(generation_id: str) -> Dict:
    """
    Check status of Kling video generation task
    
    Args:
        generation_id: Task ID from generate_video_with_kling (format: "id:model")
        
    Returns:
        Dict with status and result
    """
    headers = {
        "Authorization": f"Bearer {AIMLAPI_API_KEY}",
    }
    
    # Kling API ожидает параметр generation_id (не id)
    # ID имеет формат "830706626130346006:kling-video/v1/standard/text-to-video"
    # Используем весь ID как есть
    params = {"generation_id": generation_id}
    
    try:
        async with aiohttp.ClientSession() as session:
            async with session.get(
                KLING_ENDPOINT,
                params=params,
                headers=headers,
                timeout=aiohttp.ClientTimeout(total=30)
            ) as response:
                if response.status != 200:
                    error_text = await response.text()
                    logger.warning(f"⚠️ Kling status check error (status {response.status}): {error_text}")
                    return {}
                
                result = await response.json()
                # Логируем полный ответ если статус completed
                if isinstance(result, dict) and (result.get('status') == 'completed' or result.get('state') == 'completed'):
                    logger.info(f"📋 Kling completed response: {json.dumps(result, indent=2)}")
                return result
                
    except aiohttp.ClientError as e:
        logger.warning(f"⚠️ Network error checking Kling status: {e}")
        return {}
    except Exception as e:
        logger.warning(f"⚠️ Error checking Kling status: {e}")
        return {}


async def wait_for_kling_completion(
    generation_id: str,
    max_attempts: int = 120,
    poll_interval: int = 5
) -> Optional[str]:
    """
    Wait for Kling video generation to complete and return video URL
    
    Args:
        generation_id: Task ID (format: "id:model")
        max_attempts: Maximum polling attempts (default: 120 = 10 minutes)
        poll_interval: Seconds between polls (default: 5)
    
    Returns:
        Video URL or None if failed
    """
    logger.info(f"⏳ Waiting for Kling generation to complete (ID: {generation_id})...")
    import time
    start_time = time.time()
    max_wait_time = max_attempts * poll_interval  # Максимальное время ожидания в секундах
    
    for attempt in range(max_attempts):
        # Проверяем общий таймаут
        elapsed = time.time() - start_time
        if elapsed > max_wait_time:
            logger.warning(f"⚠️ Kling generation timeout after {elapsed:.1f} seconds (max: {max_wait_time}s)")
            return None
        
        await asyncio.sleep(poll_interval)
        
        try:
            status = await check_kling_status(generation_id)
            
            if not status:
                # Логируем каждые 10 попыток для отладки
                if attempt % 10 == 0:
                    logger.info(f"📊 Kling status check attempt {attempt + 1}/{max_attempts} - no response yet")
                continue
            
            # Check for completion
            video_url = None
            if isinstance(status, dict):
                st = status.get('status') or status.get('state')
                
                # Обрабатываем статус failed/error
                if st in ['failed', 'error', 'cancelled']:
                    error_msg = status.get('error') or status.get('message') or status.get('error_message') or 'Unknown error'
                    # Логируем детальную информацию об ошибке
                    logger.error(f"❌ Kling generation failed (status: {st}): {error_msg}")
                    # Если это ошибка risk control - это нормально, просто пропускаем эту сцену
                    if 'risk control' in str(error_msg).lower() or 'risk' in str(error_msg).lower():
                        logger.warning(f"⚠️ Video rejected by risk control system - skipping this scene (this is normal)")
                    return None
                
                # Если статус completed, ищем URL более тщательно
                if st == 'completed':
                    logger.info(f"📊 Kling status: {st} - ищем video URL...")
                    logger.info(f"📋 Полный ответ Kling при completed: {json.dumps(status, indent=2)}")
                
                # Try different possible response structures
                # Сначала проверяем status['video']['url'] - это основной формат для Kling
                if status.get('video') and isinstance(status.get('video'), dict):
                    video_url = status['video'].get('url') or status['video'].get('video_url')
                
                if not video_url and status.get('result') and isinstance(status.get('result'), dict):
                    result = status['result']
                    video_url = result.get('video_url') or result.get('url') or result.get('videoUrl')
                    # Также проверяем вложенные структуры
                    if not video_url and isinstance(result.get('data'), dict):
                        video_url = result['data'].get('url') or result['data'].get('video_url')
                
                if not video_url and status.get('outputs'):
                    outputs = status.get('outputs')
                    if isinstance(outputs, list) and len(outputs) > 0:
                        first = outputs[0]
                        if isinstance(first, dict):
                            video_url = first.get('url') or first.get('video_url') or first.get('videoUrl')
                
                # Проверяем поле 'data' в корне
                if not video_url and status.get('data'):
                    data = status['data']
                    if isinstance(data, dict):
                        video_url = data.get('url') or data.get('video_url') or data.get('videoUrl')
                    elif isinstance(data, str) and data.startswith('http'):
                        video_url = data
                
                # Также проверяем прямые поля в корне ответа
                if not video_url:
                    for key, value in status.items():
                        if isinstance(value, str):
                            # Ищем URL в строковых полях
                            if value.startswith('http') and ('.mp4' in value.lower() or 'video' in key.lower()):
                                video_url = value
                                break
                        elif isinstance(value, dict):
                            # Рекурсивно ищем в словарях
                            if 'url' in value or 'video_url' in value:
                                video_url = value.get('url') or value.get('video_url')
                                if video_url:
                                    break
                
                if video_url:
                    logger.info(f"✅ Kling generation completed: {video_url}")
                    return video_url
                
                # Log status if available
                if st:
                    # Логируем каждые 5 попыток для отладки
                    if attempt % 5 == 0:
                        logger.info(f"📊 Kling status: {st} (attempt {attempt + 1}/{max_attempts}, elapsed: {elapsed:.1f}s)")
                    # Если completed но URL не найден - логируем полный ответ для отладки
                    if st == 'completed' and not video_url:
                        logger.warning(f"⚠️ Kling status completed, но video_url не найден. Полный ответ: {json.dumps(status, indent=2)}")
                    
        except asyncio.TimeoutError:
            logger.warning(f"⚠️ Timeout checking Kling status (attempt {attempt + 1}/{max_attempts})")
            continue
        except Exception as e:
            logger.warning(f"⚠️ Error checking Kling status (attempt {attempt + 1}/{max_attempts}): {e}")
            # Продолжаем polling даже при ошибках, но логируем
            if attempt % 10 == 0:
                logger.warning(f"⚠️ Still polling despite errors... (attempt {attempt + 1}/{max_attempts})")
            continue
    
    elapsed_total = time.time() - start_time
    logger.warning(f"⚠️ Kling generation timeout after {elapsed_total:.1f} seconds ({max_attempts} attempts)")
    return None


async def wait_for_sora_completion(
    generation_id: str,
    max_attempts: int = 120,
    poll_interval: int = 5
) -> Optional[str]:
    """
    Wait for Sora video generation to complete and return video URL
    
    Args:
        generation_id: Task ID
        max_attempts: Maximum polling attempts
        poll_interval: Seconds between polls
    
    Returns:
        Video URL or None if failed
    """
    logger.info(f"⏳ Waiting for Sora generation to complete (ID: {generation_id})...")
    
    consecutive_500_errors = 0  # Счетчик последовательных ошибок 500
    
    for attempt in range(max_attempts):
        await asyncio.sleep(poll_interval)
        
        try:
            status = await check_sora_status(generation_id)
            
            # Если получили пустой dict (ошибка 500), увеличиваем задержку
            if not status or len(status) == 0:
                consecutive_500_errors += 1
                # Экспоненциальная задержка при ошибках 500 (максимум 30 секунд)
                if consecutive_500_errors > 1:
                    extra_delay = min(5 * (consecutive_500_errors - 1), 25)
                    logger.warning(f"⚠️ Consecutive 500 errors: {consecutive_500_errors}, adding {extra_delay}s delay")
                    await asyncio.sleep(extra_delay)
                continue
            else:
                # Сброс счетчика при успешном ответе
                if consecutive_500_errors > 0:
                    logger.info(f"✅ Sora API recovered after {consecutive_500_errors} consecutive 500 errors")
                consecutive_500_errors = 0
            
            # Check for completion
            video_url = None
            if isinstance(status, dict):
                # Log full response for debugging (first time only)
                if attempt == 0:
                    logger.debug(f"📊 Sora status response: {json.dumps(status, indent=2)[:1000]}")
                
                # Try different possible response structures
                # Согласно документации: https://docs.aimlapi.com/api-references/video-models/openai/sora-2-t2v
                # Структура ответа: {"status": "completed", "video": {"url": "..."}}
                # 1. Проверяем стандартную структуру из документации (video.url)
                if status.get('video') and isinstance(status.get('video'), dict):
                    video_url = status['video'].get('url')
                
                # 2. Direct video_url or url in result (для обратной совместимости)
                if not video_url and status.get('result') and isinstance(status.get('result'), dict):
                    video_url = status['result'].get('video_url') or status['result'].get('url')
                
                # 3. Check outputs array (для обратной совместимости)
                if not video_url and status.get('outputs'):
                    outputs = status.get('outputs')
                    if isinstance(outputs, list) and len(outputs) > 0:
                        first = outputs[0]
                        if isinstance(first, dict):
                            video_url = first.get('url') or first.get('video_url')
                
                # 4. Check direct fields in response (для обратной совместимости)
                if not video_url:
                    video_url = status.get('video_url') or status.get('url')
                
                # 5. Check if there's a data field (для обратной совместимости)
                if not video_url and status.get('data'):
                    data = status.get('data')
                    if isinstance(data, dict):
                        video_url = data.get('video_url') or data.get('url')
                    elif isinstance(data, list) and len(data) > 0:
                        first = data[0]
                        if isinstance(first, dict):
                            video_url = first.get('url') or first.get('video_url')
                
                if video_url:
                    logger.info(f"✅ Sora generation completed: {video_url}")
                    return video_url
                
                # Log status if available
                # Согласно документации, проверяем статусы: "waiting", "active", "queued", "generating"
                st = status.get('status') or status.get('state')
                if st:
                    # Если статус один из ожидающих - продолжаем polling
                    if st in ["waiting", "active", "queued", "generating"]:
                        if attempt % 10 == 0:  # Log every 10 attempts to avoid spam
                            logger.info(f"📊 Sora status: {st} (attempt {attempt + 1}/{max_attempts})")
                    else:
                        # Если статус другой (например "completed" или "failed"), логируем
                        logger.info(f"📊 Sora status: {st} (attempt {attempt + 1}/{max_attempts})")
                    
        except Exception as e:
            logger.warning(f"⚠️ Error checking Sora status (attempt {attempt + 1}): {e}")
    
    logger.warning(f"⚠️ Sora generation timeout after {max_attempts * poll_interval} seconds")
    return None


async def download_video(url: str, output_path: Path) -> Path:
    """
    Download video from URL to local path with validation.
    
    Args:
        url: Video URL
        output_path: Local path to save video
    
    Returns:
        Path to saved video
        
    Raises:
        Exception: If download fails or video is invalid
    """
    import traceback
    
    logger.info(f"📥 Downloading video from {url} to {output_path}")
    
    try:
        async with aiohttp.ClientSession() as session:
            async with session.get(url, timeout=aiohttp.ClientTimeout(total=300)) as response:
                if response.status != 200:
                    error_text = await response.text()
                    error_msg = f"Failed to download video: HTTP {response.status}"
                    if error_text:
                        error_msg += f" - {error_text[:200]}"
                    raise Exception(error_msg)
                
                output_path.parent.mkdir(parents=True, exist_ok=True)
                
                with open(output_path, 'wb') as f:
                    async for chunk in response.content.iter_chunked(8192):
                        f.write(chunk)
                
                logger.info(f"✅ Video downloaded: {output_path}")
                
                # Validate downloaded video
                validation = validate_video_file(output_path)
                if not validation["valid"]:
                    error_msg = validation.get("error", "Unknown validation error")
                    logger.error(f"❌ Downloaded video is invalid: {error_msg}")
                    try:
                        output_path.unlink()
                        logger.info(f"🗑️ Deleted invalid file: {output_path}")
                    except Exception:
                        pass
                    raise Exception(f"Downloaded video file is corrupted: {error_msg}")
                else:
                    size_mb = validation["size"] / (1024 * 1024)
                    logger.info(f"✅ Video validated: {size_mb:.2f} MB")
                
                return output_path
                
    except aiohttp.ClientError as e:
        error_msg = f"Network error downloading video: {str(e) or type(e).__name__}"
        logger.error(f"❌ {error_msg}")
        logger.debug(f"Traceback: {traceback.format_exc()}")
        raise Exception(error_msg)
    except Exception as e:
        error_msg = str(e) if str(e) else f"{type(e).__name__}: {repr(e)}"
        logger.error(f"❌ Error downloading video: {error_msg}")
        logger.debug(f"Traceback: {traceback.format_exc()}")
        raise


async def generate_videos_for_scenes(
    scenes: List[Dict],
    model: str = "text-to-video-base",
    output_dir: str = "outputs",
    user_id: Optional[str] = None,
    task_id: Optional[str] = None,
    aspect_ratio: Optional[str] = None,
    style: Optional[str] = None,
    mood: Optional[str] = None,
    products: Optional[List[Dict]] = None,
    products_by_scene: Optional[Dict[int, List[Dict]]] = None,
) -> List[str]:
    """
    Generate videos for all scenes in the script

    Args:
        scenes: List of scene dicts with scene, description, image_prompt
        model: Video model ("text-to-video-base" or "text-to-video-pro")
        output_dir: Output directory (если user_id указан, используется uploads/media_posts/{user_id}/)
        user_id: User ID для сохранения в правильную папку

    Returns:
        List of paths to generated video files (абсолютные пути)
    """
    # Map hidden model name to real API model name
    real_model = VIDEO_MODEL_MAPPING.get(model, VIDEO_MODEL_MAPPING["text-to-video-base"])
    is_base_model = model in ["text-to-video-base", "kling"]
    is_pro_model = model in ["text-to-video-pro", "sora"]
    
    logger.info(f"🎬 Generating videos for {len(scenes)} scenes with model: {model}")
    logger.info(f"🔍 DEBUG: products parameter: {products}")
    logger.info(f"🔍 DEBUG: products_by_scene parameter: {products_by_scene}")
    if products:
        logger.info(f"🔍 DEBUG: products type: {type(products)}, length: {len(products) if isinstance(products, list) else 'N/A'}")
    if products_by_scene:
        logger.info(f"🔍 DEBUG: products_by_scene type: {type(products_by_scene)}, keys: {list(products_by_scene.keys()) if isinstance(products_by_scene, dict) else 'N/A'}")

    # Сохраняем все видео в общую папку uploads/media_posts/ (без разделения по userId)
    output_path = Path("uploads") / "media_posts"
    logger.info(f"📁 Сохранение видео в общую папку: {output_path}")
    
    output_path.mkdir(parents=True, exist_ok=True)
    
    video_paths = []
    
    for i, scene in enumerate(scenes, 1):
        scene_num = scene.get('scene', i)
        description = scene.get('description', '')
        image_prompt = scene.get('image_prompt', description)
        
        # Enhance prompt with style and mood if provided
        enhanced_prompt = image_prompt
        if style:
            enhanced_prompt = f"{enhanced_prompt}, {style} style"
        if mood:
            enhanced_prompt = f"{enhanced_prompt}, {mood} mood"
        
        # Inject products into image_prompt - products should be prominently featured
        # Check if we have scene-specific products (products_by_scene) or general products
        scene_products = []
        logger.info(f"  🔍 DEBUG scene {scene_num}: Checking for products...")
        logger.info(f"  🔍 DEBUG scene {scene_num}: products_by_scene type={type(products_by_scene)}, scene_num type={type(scene_num)}")
        if products_by_scene:
            logger.info(f"  🔍 DEBUG scene {scene_num}: products_by_scene keys={list(products_by_scene.keys()) if isinstance(products_by_scene, dict) else 'N/A'}")
            # Проверяем и строковый, и числовой ключ
            scene_num_int = int(scene_num) if isinstance(scene_num, (str, float)) else scene_num
            scene_num_str = str(scene_num) if isinstance(scene_num, (int, float)) else scene_num
            logger.info(f"  🔍 DEBUG scene {scene_num}: Checking keys: int={scene_num_int}, str={scene_num_str}")
            logger.info(f"  🔍 DEBUG scene {scene_num}: scene_num_int in products_by_scene={scene_num_int in products_by_scene if isinstance(products_by_scene, dict) else False}")
            logger.info(f"  🔍 DEBUG scene {scene_num}: scene_num_str in products_by_scene={scene_num_str in products_by_scene if isinstance(products_by_scene, dict) else False}")
        logger.info(f"  🔍 DEBUG scene {scene_num}: products={products}, len={len(products) if products else 0}")
        
        # Проверяем products_by_scene с учетом того, что ключи могут быть строками или числами
        if products_by_scene and isinstance(products_by_scene, dict):
            # Пробуем найти продукты по числовому ключу
            scene_num_int = int(scene_num) if isinstance(scene_num, (str, float)) else scene_num
            scene_num_str = str(scene_num) if isinstance(scene_num, (int, float)) else scene_num
            
            if scene_num_int in products_by_scene:
                scene_products = products_by_scene[scene_num_int]
                logger.info(f"  🎯 Using scene-specific products for scene {scene_num} (int key): {len(scene_products)} products")
            elif scene_num_str in products_by_scene:
                scene_products = products_by_scene[scene_num_str]
                logger.info(f"  🎯 Using scene-specific products for scene {scene_num} (str key): {len(scene_products)} products")
            elif scene_num in products_by_scene:
                scene_products = products_by_scene[scene_num]
                logger.info(f"  🎯 Using scene-specific products for scene {scene_num} (direct key): {len(scene_products)} products")
        elif products and len(products) > 0:
            # Fallback to general products (for backward compatibility)
            scene_products = products
            logger.info(f"  🎯 Using general products for scene {scene_num}: {len(scene_products)} products")
        
        if not scene_products or len(scene_products) == 0:
            logger.warning(f"  ⚠️ NO PRODUCTS FOUND for scene {scene_num}! products_by_scene={products_by_scene}, products={products}")
        
        if scene_products and len(scene_products) > 0:
            # Логируем входящие данные о продуктах для отладки
            logger.info(f"  🔍 DEBUG: Received {len(scene_products)} products for scene {scene_num}")
            for idx, p in enumerate(scene_products):
                logger.info(f"    Product {idx + 1}: brandName={p.get('brandName', 'MISSING')}, productName={p.get('productName', 'MISSING')}, logoDesc={p.get('logoDescription', 'MISSING')[:50] if p.get('logoDescription') else 'MISSING'}")
            
            # ADVANCED: Build natural product integration descriptions
            # Strategy: Create contextual, natural-sounding product placements
            product_descriptions = []
            product_categories = [p.get('category', 'other').lower() for p in scene_products]
            
            for i, product in enumerate(scene_products):
                # Поддержка разных форматов (brandName/brand, productName/product)
                brand_name = product.get('brandName', product.get('brand', '')).strip()
                product_name = product.get('productName', product.get('product', '')).strip()
                logo_desc = product.get('logoDescription', product.get('logoDescription', '')).strip()
                visual_desc = product.get('visualDescription', product.get('visualDescription', '')).strip()
                placement = product.get('placementGuidelines', product.get('placementGuidelines', '')).strip()
                category = product.get('category', 'other').lower()
                
                # ADVANCED: Create natural, contextual product description based on category and scene context
                product_text = ""
                
                # Primary product gets prominent but natural placement
                if i == 0:
                    if category == 'clothing':
                        product_text = f"Naturally featuring {brand_name} {product_name or 'branded clothing'} worn by characters in the scene. The {brand_name} brand logo and name should be subtly visible but clearly recognizable on the clothing items. The product appears organically as part of the characters' attire, fitting naturally into the scene's aesthetic."
                    elif category == 'footwear':
                        product_text = f"Characters wear {brand_name} {product_name or 'branded footwear'}. The {brand_name} brand logo is visible on the shoes, integrated naturally into the scene. The footwear appears as a natural part of the characters' outfit."
                    elif category == 'food':
                        product_text = f"The scene naturally includes {brand_name} {product_name or 'branded food products'}. The {brand_name} brand logo and packaging are clearly visible on food items, bottles, plates, or containers, appearing organically as part of dining or food scenes."
                    elif category == 'electronics':
                        product_text = f"Electronic devices such as phones, tablets, or screens naturally feature {brand_name} {product_name or 'branded products'}. The {brand_name} brand logo and name are clearly visible on the devices, appearing as realistic consumer electronics in the scene."
                    elif category == 'home':
                        product_text = f"Furniture, decor, or home goods naturally feature {brand_name} {product_name or 'branded products'}. The {brand_name} brand logo is subtly but clearly visible, integrated naturally into the room or interior setting."
                    elif category == 'automotive':
                        product_text = f"Vehicles or automotive elements naturally feature {brand_name} {product_name or 'branded vehicles'}. The {brand_name} brand logo and name are clearly visible on vehicles, appearing as realistic branded transportation in the scene."
                    else:
                        # Generic product integration
                        product_text = f"Naturally featuring {brand_name} {product_name or 'branded products'} in the scene. The {brand_name} brand logo and name are clearly visible and well-lit, appearing organically as part of the scene composition."
                    
                    # Add visual and logo details if available
                    if visual_desc:
                        product_text += f" Visual details: {visual_desc}."
                    if logo_desc:
                        product_text += f" Logo appearance: {logo_desc}."
                    if placement:
                        product_text += f" Integration guidance: {placement}."
                
                # Secondary product gets subtle, supporting placement
                elif i == 1:
                    if category == 'clothing':
                        product_text = f"Additionally, characters may wear {brand_name} {product_name or 'branded items'}. The {brand_name} logo is visible but secondary to the primary product."
                    elif category == 'food':
                        product_text = f"The scene also includes {brand_name} {product_name or 'branded items'} such as drinks or snacks, with the brand logo visible."
                    elif category == 'electronics':
                        product_text = f"Electronic accessories or devices feature {brand_name} {product_name or 'branded products'}, with the brand logo subtly visible."
                    else:
                        product_text = f"Also naturally featuring {brand_name} {product_name or 'branded products'} with visible brand logo, integrated as a supporting element in the scene."
                
                # Additional products get minimal but visible placement
                else:
                    product_text = f"Subtly featuring {brand_name} {product_name or 'branded items'} with visible brand logo, naturally integrated into the background or as minor scene elements."
                
                product_descriptions.append(product_text)
            
            # ADVANCED: Build natural, context-aware product integration instructions
            # Group products by category for intelligent contextual placement
            products_by_category = {}
            for p in scene_products:
                category = p.get('category', 'other').lower()
                if category not in products_by_category:
                    products_by_category[category] = []
                products_by_category[category].append(p)
            
            # ADVANCED: Create natural integration instructions that feel organic, not forced
            natural_integration_instructions = []
            
            # Analyze scene context for better integration
            prompt_lower = enhanced_prompt.lower()
            has_people = any(word in prompt_lower for word in ['person', 'people', 'character', 'man', 'woman', 'guy', 'girl', 'individual', 'human'])
            has_food_scene = any(word in prompt_lower for word in ['food', 'eat', 'meal', 'restaurant', 'dining', 'plate', 'bowl', 'cup', 'bottle', 'drink'])
            has_indoor = any(word in prompt_lower for word in ['room', 'home', 'house', 'indoor', 'interior', 'furniture', 'living', 'kitchen'])
            has_tech = any(word in prompt_lower for word in ['phone', 'device', 'tech', 'computer', 'screen', 'electronic', 'gadget'])
            has_vehicles = any(word in prompt_lower for word in ['car', 'vehicle', 'automobile', 'drive', 'road', 'street', 'highway'])
            
            # Clothing products - integrate naturally on people
            if 'clothing' in products_by_category and has_people:
                for clothing_product in products_by_category['clothing']:
                    brand = clothing_product.get('brandName', '')
                    product_name = clothing_product.get('productName', '')
                    if brand:
                        natural_integration_instructions.append(
                            f"NATURALLY integrate {brand} {product_name or 'clothing'} into the scene: characters wear {brand} branded clothing with the brand logo and name clearly visible but naturally placed on shirts, jackets, or other garments. The clothing should appear as realistic branded apparel that fits the scene's context and style naturally, not as obvious advertising."
                        )
            
            # Footwear - on people's feet naturally
            if 'footwear' in products_by_category and has_people:
                for footwear_product in products_by_category['footwear']:
                    brand = footwear_product.get('brandName', '')
                    product_name = footwear_product.get('productName', '')
                    if brand:
                        natural_integration_instructions.append(
                            f"NATURALLY integrate {brand} {product_name or 'footwear'}: characters wear {brand} branded shoes or footwear with the brand logo visible on the shoes. The footwear appears as part of the characters' natural attire, with branding that looks authentic and contextually appropriate."
                        )
            
            # Food products - integrate naturally in dining scenes
            if 'food' in products_by_category and has_food_scene:
                for food_product in products_by_category['food']:
                    brand = food_product.get('brandName', '')
                    product_name = food_product.get('productName', '')
                    if brand:
                        natural_integration_instructions.append(
                            f"NATURALLY integrate {brand} {product_name or 'food products'}: show {brand} branded food items, drinks, or packaging with clearly visible brand logos and names on bottles, cans, plates, or containers. The products appear as realistic branded items that would naturally be present in dining or food scenes, with authentic-looking packaging and labels."
                        )
            
            # Electronics - integrate naturally in tech scenes
            if 'electronics' in products_by_category and (has_tech or has_people):
                for electronics_product in products_by_category['electronics']:
                    brand = electronics_product.get('brandName', '')
                    product_name = electronics_product.get('productName', '')
                    if brand:
                        natural_integration_instructions.append(
                            f"NATURALLY integrate {brand} {product_name or 'electronic devices'}: if phones, tablets, computers, TVs, or other electronic devices appear in the scene, they should be {brand} branded products with clearly visible brand logos and names. The devices look realistic and authentic, as if they are genuine consumer electronics naturally present in the scene."
                        )
            
            # Home/Furniture products - integrate naturally in interior scenes
            if 'home' in products_by_category and has_indoor:
                for home_product in products_by_category['home']:
                    brand = home_product.get('brandName', '')
                    product_name = home_product.get('productName', '')
                    if brand:
                        natural_integration_instructions.append(
                            f"NATURALLY integrate {brand} {product_name or 'home products'}: furniture, decor, or home goods feature {brand} branding with logos and names subtly but clearly visible. The branded items appear as authentic home furnishings that naturally belong in the interior setting, with branding that feels integrated rather than added."
                        )
            
            # Automotive products - integrate naturally in vehicle scenes
            if 'automotive' in products_by_category and has_vehicles:
                for auto_product in products_by_category['automotive']:
                    brand = auto_product.get('brandName', '')
                    product_name = auto_product.get('productName', '')
                    if brand:
                        natural_integration_instructions.append(
                            f"NATURALLY integrate {brand} {product_name or 'vehicles'}: vehicles in the scene are {brand} branded with clearly visible brand logos, emblems, and names on the front, back, or sides. The vehicles appear as realistic branded automobiles that naturally belong in the scene, with authentic-looking branding."
                        )
            
            # Combine all product descriptions
            products_text = " | ".join(product_descriptions)
            
            # Build final natural integration instruction
            natural_integration_text = ""
            if natural_integration_instructions:
                natural_integration_text = " " + " | ".join(natural_integration_instructions)
            
            # ADVANCED: Create enhanced prompt with natural product integration
            # Strategy: Integrate products naturally, not as obvious advertising
            enhanced_prompt = (
                f"{enhanced_prompt}. "
                f"NATIVE PRODUCT INTEGRATION (ORGANIC & NATURAL): {products_text}. "
                f"INTEGRATION RULES: All products must appear naturally and organically in the scene as if they are authentic branded items that would realistically be present. "
                f"Brand names and logos must be clearly visible, well-lit, and recognizable, but the integration should feel natural and contextually appropriate, not forced or obvious. "
                f"The primary product's brand should be the most prominent, with secondary products appearing naturally as supporting elements. "
                f"Products should blend seamlessly into the scene composition while maintaining clear brand visibility. "
                f"Avoid making the branding feel like obvious advertising - instead, make it feel like authentic product placement that enhances realism.{natural_integration_text}"
            )
            logger.info(f"  🎯 Products injected into scene {scene_num}: {len(scene_products)} products with native branding instructions")
            logger.info(f"  📦 Product categories: {', '.join([p.get('category', 'N/A') for p in scene_products])}")
            logger.info(f"  🏷️ Brands: {', '.join([p.get('brandName', p.get('brand', 'N/A')) for p in scene_products])}")
            logger.info(f"  📝 Full enhanced prompt length: {len(enhanced_prompt)} chars")
            logger.info(f"  📝 Enhanced prompt preview: {enhanced_prompt[:200]}...")
        
        # Get duration from scene if available, otherwise use default
        scene_duration = scene.get('duration', SCENE_DURATION)
        
        # Validate and adjust duration based on model
        # According to AIMLAPI docs and API errors:
        # - Base model supports: 5, 10 seconds only
        # - Pro model supports: 4, 8, 12 seconds
        if is_base_model:
            # Base model supports only: 5, 10 seconds
            supported_base_durations = [5, 10]
            if scene_duration not in supported_base_durations:
                # Round to nearest supported duration
                closest = min(supported_base_durations, key=lambda x: abs(x - scene_duration))
                logger.warning(f"⚠️ Duration {scene.get('duration')}s not supported by base model. Supported: {supported_base_durations}. Using closest: {closest}s")
                scene_duration = closest
        elif is_pro_model:
            # Pro model supports only: 4, 8, 12 seconds
            supported_pro_durations = [4, 8, 12]
            if scene_duration not in supported_pro_durations:
                # Round to nearest supported duration
                closest = min(supported_pro_durations, key=lambda x: abs(x - scene_duration))
                logger.warning(f"⚠️ Duration {scene.get('duration')}s not supported by pro model. Supported: {supported_pro_durations}. Using closest: {closest}s")
                scene_duration = closest
        
        # Use provided aspect_ratio or default
        video_ratio = aspect_ratio or RATIO
        
        logger.info(f"  Generating video {i}/{len(scenes)} for scene {scene_num} with duration {scene_duration}s, ratio {video_ratio}...")
        logger.info(f"  ⚠️⚠️⚠️ THIS PROMPT IS SENT DIRECTLY TO VIDEO GENERATION API - NOT TO LLM ⚠️⚠️⚠️")
        logger.info(f"  📝 FULL VIDEO PROMPT (first 500 chars): {enhanced_prompt[:500]}...")
        logger.info(f"  📝 FULL VIDEO PROMPT (last 500 chars): ...{enhanced_prompt[-500:]}")
        logger.info(f"  📝 FULL VIDEO PROMPT length: {len(enhanced_prompt)} characters")
        
        try:
            # Generate video based on model
            if is_base_model:
                result = await generate_video_with_kling(
                    prompt=enhanced_prompt,
                    duration=scene_duration,
                    ratio=video_ratio,
                    model=real_model
                )
                
                # Kling may return video URL directly or task ID
                # Логика из notebook: ищем URL в ответе
                video_url = None
                if isinstance(result, dict):
                    # Ищем в ответе любой ключ со ссылкой на mp4
                    for value in result.values():
                        if isinstance(value, str) and value.lower().endswith('.mp4') and value.startswith('http'):
                            video_url = value
                            break
                    
                    # Если не нашли прямой URL, проверяем есть ли task_id для polling
                    if not video_url:
                        task_id = result.get('id') or result.get('task_id') or result.get('generation_id')
                        if task_id:
                            logger.info(f"📊 Base model returned task ID, polling for completion: {task_id}")
                            # Делаем polling для base model
                            # Увеличиваем max_attempts для длительных генераций (180 попыток * 5 сек = 15 минут)
                            video_url = await wait_for_kling_completion(task_id, max_attempts=180, poll_interval=5)
                            if not video_url:
                                logger.error(f"❌ Base model generation failed for scene {scene_num} (timeout or error)")
                                # Продолжаем с следующим видео, не прерывая весь процесс
                                continue
                
                if not video_url:
                    logger.warning(f"⚠️ Base model did not return video URL for scene {scene_num}")
                    logger.debug(f"   Response: {result}")
                    continue
                
            elif is_pro_model:
                result = await generate_video_with_sora(
                    prompt=enhanced_prompt,
                    duration=scene_duration,
                    ratio=video_ratio,
                    model=real_model
                )
                
                # Extract generation ID - согласно документации используем result.get("id")
                generation_id = None
                if isinstance(result, dict):
                    generation_id = result.get('id')  # Согласно примеру: gen_id = gen_response.get("id")
                    logger.info(f"📊 Pro model response for scene {scene_num}: status={result.get('status', 'unknown')}, id={generation_id}")
                
                if not generation_id:
                    logger.warning(f"⚠️ Pro model did not return generation ID for scene {scene_num}")
                    logger.debug(f"   Full response: {json.dumps(result, indent=2)}")
                    continue
                
                # Wait for completion
                logger.info(f"⏳ Waiting for pro model generation to complete (scene {scene_num}, ID: {generation_id})...")
                video_url = await wait_for_sora_completion(generation_id, max_attempts=180, poll_interval=5)
                if not video_url:
                    logger.error(f"❌ Pro model generation failed for scene {scene_num} (timeout or error)")
                    continue
            else:
                raise ValueError(f"Unknown video model: {model}")
            
            # Download video с уникальным именем файла
            # ВАЖНО: сохраняем номер сцены в имени файла (scene_01, scene_02, etc.) для правильного порядка
            # Даже если некоторые сцены не сгенерировались, порядок сохраняется через номер сцены
            import time
            timestamp = int(time.time() * 1000)
            # Добавляем случайное число для уникальности если несколько видео генерируются одновременно
            import random
            random_suffix = random.randint(1000, 9999)
            # Сохраняем номер сцены в имени файла для правильного порядка (scene_01 = orderIndex 0, scene_02 = orderIndex 1, etc.)
            video_filename = f"{timestamp}_{random_suffix}_scene_{scene_num:02d}.mp4"
            
            video_file_path = output_path / video_filename
            await download_video(video_url, video_file_path)
            # Возвращаем относительный путь от uploads для правильного формирования URL
            relative_path = f"uploads/media_posts/{video_filename}"
            video_paths.append(relative_path)
            
            logger.info(f"  ✅ Video for scene {scene_num} saved: {video_filename} (orderIndex will be {scene_num - 1})")
            
            # Обновляем прогресс если task_id передан
            if task_id:
                try:
                    # Импортируем generation_progress из main модуля
                    import sys
                    if 'main' in sys.modules:
                        main_module = sys.modules['main']
                        if hasattr(main_module, 'generation_progress'):
                            progress = main_module.generation_progress.get(task_id)
                            if progress:
                                # Обновляем массив videos с полным путем для URL
                                if i <= len(progress.get("videos", [])):
                                    progress["videos"][i - 1] = video_filename  # Только имя файла для URL
                                progress["completed_scenes"] = i
                                logger.info(f"📊 Progress updated: {i}/4 scenes completed")
                except Exception as e:
                    logger.warning(f"⚠️ Failed to update progress: {e}")
            
        except Exception as e:
            logger.error(f"  ❌ Error generating video for scene {scene_num}: {e}")
            logger.error(f"     Exception type: {type(e).__name__}, message: {str(e)}")
            import traceback
            logger.error(f"     Traceback: {traceback.format_exc()}")
            # Continue with other scenes
            continue
    
    logger.info(f"✅ Generated {len(video_paths)} videos out of {len(scenes)} scenes")
    
    # Проверяем что получили все видео (должно быть 4)
    if len(video_paths) < len(scenes):
        logger.warning(f"⚠️ Generated only {len(video_paths)} videos instead of {len(scenes)} scenes")
        if len(video_paths) == 0:
            raise Exception(f"Failed to generate any videos. Check API responses in {output_path}")
        # Если получили меньше 4, но хотя бы одно - продолжаем (может быть частичный успех)
        logger.warning(f"⚠️ Continuing with {len(video_paths)} videos instead of {len(scenes)}")
    
    # Убеждаемся что у нас правильное количество видео
    if len(video_paths) != len(scenes):
        logger.warning(f"⚠️ Video count mismatch: expected {len(scenes)}, got {len(video_paths)}")
    
    return video_paths

