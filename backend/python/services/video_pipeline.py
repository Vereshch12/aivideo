"""
Video pipeline orchestrator
Coordinates LLM script generation and video generation services
Includes comprehensive visual context for character/style consistency
"""
import logging
import asyncio
import json
from pathlib import Path
from typing import Dict, List, Optional
from datetime import datetime

# Import services
from .llm_service import generate_script_async
from .video_generation_service import (
    generate_videos_for_scenes,
    enhance_scenes_with_comprehensive_context
)

# Setup logging
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

# Configuration
OUTPUT_DIR = Path("outputs")


async def run_pipeline_async(
    prompt: str,
    output_dir: str = "outputs",
    llm_model: str = "local",
    video_model: str = "kling",
    user_id: Optional[str] = None,
    task_id: Optional[str] = None,
    scene_count: int = 4,
    scenario: Optional[List[Dict]] = None,
    aspect_ratio: Optional[str] = None,
    style: Optional[str] = None,
    mood: Optional[str] = None,
    temperature: Optional[float] = None,
    products: Optional[List[Dict]] = None,
) -> Dict:
    """
    Запускает полный пайплайн генерации сценария и видео.
    
    Args:
        prompt: Текстовое описание желаемого видео/сценария
        output_dir: Директория для сохранения результатов
        llm_model: LLM модель для генерации сценария ("local", "gpt-5-nano", "gpt-5-mini", "gpt-5")
        video_model: Модель для генерации видео ("kling" или "sora")
        user_id: ID пользователя для организации файлов
        task_id: ID задачи для отслеживания прогресса
        scene_count: Количество сцен (от 1 до 10)
        scenario: Предоставленный сценарий (если есть, используется вместо генерации)
    
    Returns:
        Dict с результатами: сценарий (scenes), пути к видео, метаданные
    """
    logger.info("=" * 60)
    logger.info(f"🎬 ЗАПУСК ПАЙПЛАЙНА ГЕНЕРАЦИИ ВИДЕО С {scene_count} СЦЕНАМИ")
    logger.info(f"🤖 LLM Model: {llm_model}")
    logger.info(f"🎥 Video Model: {video_model}")
    logger.info("=" * 60)
    
    start_time = datetime.now()
    
    # Шаг 1: Генерация сценария или использование предоставленного
    if scenario:
        logger.info(f"\n📝 ШАГ 1: Использование предоставленного сценария с {len(scenario)} сценами...")
        script = scenario
    else:
        logger.info(f"\n📝 ШАГ 1: Генерация сценария с {scene_count} сценами...")
        # Use provided temperature or default
        script_temperature = temperature if temperature is not None else 0.8
        script = await generate_script_async(
            prompt, 
            llm_model=llm_model, 
            scene_count=scene_count,
            temperature=script_temperature,
            style=style,
            mood=mood
        )
    
    # Шаг 2: Генерация видео (по одному на сцену)
    logger.info(f"\n🎥 ШАГ 2: Генерация {len(script)} видео для сцен с моделью {video_model}...")
    
    # Проверяем что сценарий содержит правильное количество сцен
    if len(script) != scene_count:
        logger.warning(f"⚠️ Script содержит {len(script)} сцен, ожидалось {scene_count}. Используем фактическое количество.")
        scene_count = len(script)
    
    # Extract products_by_scene from products if available
    products_by_scene = None
    if products and isinstance(products, dict) and "products_by_scene" in products:
        products_by_scene = products.get("products_by_scene")
    elif isinstance(products, dict):
        # Check if products itself is products_by_scene
        products_by_scene = products
    
    # Extract general products if available
    general_products = None
    if products and isinstance(products, list):
        general_products = products
    elif products and isinstance(products, dict) and "products" in products:
        general_products = products.get("products")
    
    video_paths = await generate_videos_for_scenes(
        script, 
        model=video_model,
        output_dir=output_dir,
        user_id=user_id,
        task_id=task_id,
        aspect_ratio=aspect_ratio,
        style=style,
        mood=mood,
        products=general_products,
        products_by_scene=products_by_scene
    )
    
    # Проверяем что получили хотя бы одно видео (не обязательно все)
    if len(video_paths) == 0:
        logger.error(f"❌ Не удалось сгенерировать ни одного видео")
        raise ValueError(f"Failed to generate any videos")
    
    # Если получили меньше видео чем ожидалось, логируем предупреждение, но продолжаем
    if len(video_paths) < scene_count:
        logger.warning(f"⚠️ Сгенерировано только {len(video_paths)} видео из {scene_count} (некоторые могли завершиться с ошибкой)")
    
    # Формируем метаданные для возврата (НЕ сохраняем в файл)
    metadata = {
        "prompt": prompt,
        "script": script,
        "videos": video_paths,
        "generated_at": datetime.now().isoformat(),
        "total_scenes": len(script),
        "total_videos": len(video_paths),
        "llm_model": llm_model,
        "video_model": video_model
    }
    
    end_time = datetime.now()
    duration = (end_time - start_time).total_seconds()
    
    logger.info("\n" + "=" * 60)
    logger.info("✅ ПАЙПЛАЙН ЗАВЕРШЕН УСПЕШНО!")
    logger.info("=" * 60)
    logger.info(f"⏱️ Время выполнения: {duration:.1f} секунд")
    logger.info(f"🎥 Видео сгенерировано: {len(video_paths)}")
    
    return metadata


def run_pipeline(
    prompt: str,
    output_dir: str = "outputs",
    num_inference_steps: int = 25,
    llm_model: str = "local",
    video_model: str = "kling",
    user_id: Optional[str] = None
) -> Dict:
    """
    Синхронная обертка для run_pipeline_async
    
    Args:
        prompt: Текстовое описание желаемого видео/сценария
        output_dir: Директория для сохранения результатов
        num_inference_steps: Не используется, оставлено для совместимости
        llm_model: LLM модель для генерации сценария
        video_model: Модель для генерации видео ("kling" или "sora")
        user_id: ID пользователя для организации файлов
    
    Returns:
        Dict с результатами: сценарий (scenes), пути к видео, метаданные
    """
    return asyncio.run(run_pipeline_async(
        prompt=prompt,
        output_dir=output_dir,
        llm_model=llm_model,
        video_model=video_model,
        user_id=user_id
    ))


async def run_pipeline_with_character_context(
    prompt: str,
    output_dir: str = "outputs",
    llm_model: str = "gpt-5-nano",
    video_model: str = "sora",
    scene_count: int = 4,
    style: Optional[str] = None,
    mood: Optional[str] = None,
    temperature: Optional[float] = None,
    use_comprehensive_context: bool = True,
    use_llm_integration: bool = True,
    brand: Optional[str] = None,
    user_id: Optional[str] = None,
    task_id: Optional[str] = None,
    aspect_ratio: Optional[str] = None,
    products: Optional[List[Dict]] = None,
) -> Dict:
    """
    Run video pipeline with comprehensive visual context consistency.
    
    This function allows the model complete freedom in generating different scenes
    while maintaining visual consistency (same characters, style, colors, lighting).
    
    Key Features:
    - Extracts comprehensive visual context from each scene (characters, style, colors, etc.)
    - Accumulates context across scenes for consistency
    - Uses LLM to naturally integrate context into prompts
    - Supports brand/product placement
    - Includes duration and timeline in scene generation
    
    Args:
        prompt: Text description for video scenario
        output_dir: Output directory for results
        llm_model: LLM model for script generation ("gpt-5-nano", "gpt-5-mini", "gpt-5")
        video_model: Video model ("kling", "sora", "sora-2-pro")
        scene_count: Number of scenes (1-10)
        style: Optional style parameter
        mood: Optional mood parameter
        temperature: Optional temperature for LLM script generation
        use_comprehensive_context: Use comprehensive context (recommended)
        use_llm_integration: Use LLM for intelligent context integration (recommended)
        brand: Optional brand or product name to include in the scenario
        user_id: User ID for file organization
        task_id: Task ID for progress tracking
        aspect_ratio: Video aspect ratio (e.g., "9:16", "16:9")
        products: Optional list of products to feature
    
    Returns:
        Dict with results including enhanced scenes with comprehensive context
    """
    logger.info("=" * 60)
    logger.info(f"🎬 VIDEO PIPELINE WITH COMPREHENSIVE CONTEXT")
    logger.info(f"📝 Prompt: {prompt[:60]}...")
    logger.info(f"🎭 Scene count: {scene_count}")
    logger.info(f"🎨 Comprehensive context: {use_comprehensive_context}")
    logger.info(f"🤖 LLM Integration: {use_llm_integration}")
    logger.info(f"🎥 Video Model: {video_model}")
    if brand:
        logger.info(f"🏷️ Brand/Product: {brand}")
    logger.info("=" * 60)
    logger.info("\n⏱️ Estimated time:")
    logger.info("  - Script generation: ~30-60 seconds")
    logger.info("  - Context extraction: ~10-20 seconds per scene")
    logger.info("  - Video generation: ~2-5 minutes per scene")
    logger.info(f"  - Total: ~15-40 minutes for {scene_count} scenes\n")
    
    start_time = datetime.now()
    
    # Step 1: Generate script with duration and timeline
    logger.info(f"\n📝 STEP 1: Generating script with {scene_count} scenes...")
    enhanced_prompt = prompt
    if brand:
        enhanced_prompt = f"{prompt}. Include brand/product: {brand} in the scenario naturally."
        logger.info(f"   Brand/Product will be included: {brand}")
    
    script_temperature = temperature if temperature is not None else 0.8
    script = await generate_script_async(
        enhanced_prompt,
        llm_model=llm_model,
        scene_count=scene_count,
        temperature=script_temperature,
        style=style,
        mood=mood
    )
    logger.info(f"✅ Generated {len(script)} scenes")
    
    # Log script with duration info
    for i, scene in enumerate(script):
        duration = scene.get('duration', 8)
        timeline = scene.get('timeline', 'N/A')
        logger.info(f"  Scene {i+1}: {duration}s - {scene.get('description', '')[:50]}...")
    
    # Step 2: Extract comprehensive context and enhance scenes
    logger.info(f"\n🎭 STEP 2: Extracting comprehensive visual context...")
    logger.info("   This step makes multiple API calls:")
    logger.info(f"   - {len(script)} calls for context extraction")
    if use_llm_integration:
        logger.info(f"   - {len(script)-1} calls for prompt enhancement (scenes 2-{len(script)})")
    
    if use_comprehensive_context:
        enhanced_script = await enhance_scenes_with_comprehensive_context(
            script,
            llm_model=llm_model,
            use_llm_integration=use_llm_integration,
            brand=brand
        )
    else:
        enhanced_script = script
        if brand:
            for scene in enhanced_script:
                scene['image_prompt'] = f"{scene.get('image_prompt', '')}, featuring {brand} product/brand"
    
    # Log context tracking and duration information
    logger.info(f"\n📋 Generated Script Summary:")
    for i, scene in enumerate(enhanced_script):
        scene_duration = scene.get('duration', 8)
        timeline = scene.get('timeline', 'N/A')
        logger.info(f"  Scene {i+1}: {scene_duration}s duration")
        logger.info(f"    Timeline: {timeline[:80]}..." if len(str(timeline)) > 80 else f"    Timeline: {timeline}")
        if use_comprehensive_context:
            context = scene.get('context', {})
            chars = context.get('characters', [])
            visual_style = context.get('visual_style', 'N/A')
            logger.info(f"    Context: {len(chars)} character(s), style: {visual_style[:40] if visual_style else 'N/A'}")
    
    # Step 3: Generate videos using enhanced script
    logger.info(f"\n🎥 STEP 3: Generating videos with {video_model} and comprehensive context...")
    logger.info("   ⚠️ This is the LONGEST step - video generation can take 2-5 minutes per scene!")
    
    # Extract products_by_scene if available
    products_by_scene = None
    general_products = None
    if products:
        if isinstance(products, dict) and "products_by_scene" in products:
            products_by_scene = products.get("products_by_scene")
            general_products = products.get("products")
        elif isinstance(products, dict):
            products_by_scene = products
        elif isinstance(products, list):
            general_products = products
    
    video_paths = await generate_videos_for_scenes(
        enhanced_script,
        model=video_model,
        output_dir=output_dir,
        user_id=user_id,
        task_id=task_id,
        aspect_ratio=aspect_ratio,
        style=style,
        mood=mood,
        products=general_products,
        products_by_scene=products_by_scene
    )
    
    if len(video_paths) == 0:
        logger.error("❌ Failed to generate any videos")
        raise ValueError("Failed to generate any videos")
    
    # Prepare metadata
    end_time = datetime.now()
    duration = (end_time - start_time).total_seconds()
    
    metadata = {
        "prompt": prompt,
        "brand": brand,
        "script": enhanced_script,
        "original_script": script,
        "videos": video_paths,
        "generated_at": datetime.now().isoformat(),
        "total_scenes": len(enhanced_script),
        "total_videos": len(video_paths),
        "llm_model": llm_model,
        "video_model": video_model,
        "duration_seconds": duration,
        "comprehensive_context": use_comprehensive_context,
        "llm_integration": use_llm_integration
    }
    
    logger.info("\n" + "=" * 60)
    logger.info("✅ PIPELINE COMPLETED SUCCESSFULLY!")
    logger.info("=" * 60)
    logger.info(f"⏱️ Duration: {duration:.1f} seconds ({duration/60:.1f} minutes)")
    logger.info(f"🎥 Videos generated: {len(video_paths)}")
    
    return metadata


def run_pipeline_with_context(
    prompt: str,
    output_dir: str = "outputs",
    llm_model: str = "gpt-5-nano",
    video_model: str = "sora",
    scene_count: int = 4,
    style: Optional[str] = None,
    mood: Optional[str] = None,
    use_comprehensive_context: bool = True,
    use_llm_integration: bool = True,
    brand: Optional[str] = None,
) -> Dict:
    """
    Synchronous wrapper for run_pipeline_with_character_context.
    
    Args:
        prompt: Text description for video scenario
        output_dir: Output directory for results
        llm_model: LLM model for script generation
        video_model: Video model
        scene_count: Number of scenes (1-10)
        style: Optional style parameter
        mood: Optional mood parameter
        use_comprehensive_context: Use comprehensive context
        use_llm_integration: Use LLM for intelligent integration
        brand: Optional brand or product name
    
    Returns:
        Dict with results including enhanced scenes with comprehensive context
    """
    return asyncio.run(run_pipeline_with_character_context(
        prompt=prompt,
        output_dir=output_dir,
        llm_model=llm_model,
        video_model=video_model,
        scene_count=scene_count,
        style=style,
        mood=mood,
        use_comprehensive_context=use_comprehensive_context,
        use_llm_integration=use_llm_integration,
        brand=brand
    ))
