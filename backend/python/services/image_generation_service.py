"""
Image generation service using Stable Diffusion
GPU-based image generation for video scenes
Optimized for RTX 4070 8GB VRAM
"""
import os

# Configure cache for Triton
os.environ.setdefault("TRITON_CACHE_DIR", "/tmp/triton_cache")

import torch
import logging
from pathlib import Path
from typing import Dict, List

# PIL for image processing
from PIL import Image

# Setup logging
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

# Global variable for Stable Diffusion pipeline (lazy loading)
_sd_pipeline = None

# Configuration
SD_MODEL_ID = "runwayml/stable-diffusion-v1-5"


def initialize_sd_pipeline():
    """Initialize Stable Diffusion pipeline"""
    global _sd_pipeline
    
    if _sd_pipeline is not None:
        logger.info("Stable Diffusion model already loaded")
        return _sd_pipeline
    
    logger.info(f"🔄 Loading Stable Diffusion model ({SD_MODEL_ID})...")
    logger.info("This may take several minutes on first run...")
    
    try:
        # Lazy import diffusers
        try:
            from diffusers import StableDiffusionPipeline
        except RuntimeError as import_err:
            error_str = str(import_err).lower()
            # Check if error is related to Triton/CUDA compilation
            if "python.h" in error_str or ("gcc" in error_str and "main.c" in error_str):
                logger.error("❌ Triton compilation error - python3-dev not installed")
                logger.error("   Install: sudo apt-get install -y python3-dev python3.10-dev")
                raise RuntimeError(
                    "Triton cannot compile: python3-dev missing. "
                    "Install: sudo apt-get install -y python3-dev python3.10-dev"
                ) from import_err
            raise
        
        # Load pipeline with optimizations
        _sd_pipeline = StableDiffusionPipeline.from_pretrained(
            SD_MODEL_ID,
            torch_dtype=torch.float16
        )
        
        # Move to GPU if available
        if torch.cuda.is_available():
            _sd_pipeline = _sd_pipeline.to("cuda")
        
        # Optimizations for VRAM savings
        _sd_pipeline.enable_attention_slicing()  # Attention slicing
        _sd_pipeline.enable_vae_slicing()  # VAE slicing
        
        logger.info("✅ Stable Diffusion model successfully loaded!")
        return _sd_pipeline
        
    except Exception as e:
        logger.error(f"❌ Error loading Stable Diffusion model: {e}")
        raise


def generate_images(scenes: List[Dict], output_dir: str = "outputs", num_inference_steps: int = 25) -> List[str]:
    """
    Generate 4 images for scenes using Stable Diffusion.
    One image is generated per scene based on image_prompt.
    
    Args:
        scenes: List of 4 scenes, each containing scene, description, image_prompt
        output_dir: Directory for saving images
        num_inference_steps: Number of generation steps
    
    Returns:
        List with paths to generated images
    """
    logger.info(f"🎨 Generating 4 images for scenes...")
    
    # Initialize pipeline if needed
    sd_pipeline = initialize_sd_pipeline()
    
    # Create directory if needed
    output_path = Path(output_dir)
    output_path.mkdir(parents=True, exist_ok=True)
    
    image_paths = []
    
    for i, scene in enumerate(scenes, 1):
        scene_num = scene.get('scene', i)
        description = scene.get('description', '')
        image_prompt = scene.get('image_prompt', '')
        
        logger.info(f"  Generating image {i}/4 for scene {scene_num}...")
        logger.info(f"  Scene description: {description[:60]}...")
        logger.info(f"  Image prompt: {image_prompt[:80]}...")
        
        try:
            # Clear memory before generation
            if torch.cuda.is_available():
                torch.cuda.empty_cache()
            
            # Generate image
            with torch.no_grad():
                image = sd_pipeline(
                    prompt=image_prompt,
                    num_inference_steps=num_inference_steps,
                    height=512,
                    width=512,
                    guidance_scale=7.5
                ).images[0]
            
            # Save
            image_filename = f"scene_{scene_num:02d}.png"
            image_path = output_path / image_filename
            image.save(image_path)
            image_paths.append(str(image_path))
            
            logger.info(f"  ✅ Image for scene {scene_num} saved: {image_filename}")
            
        except torch.cuda.OutOfMemoryError:
            logger.error(f"  ❌ GPU memory shortage for image {i}")
            logger.info("  💡 Try reducing num_inference_steps or resolution")
            raise
        except Exception as e:
            logger.error(f"  ❌ Error generating image {i}: {e}")
            raise
    
    logger.info(f"✅ All 4 images successfully generated!")
    return image_paths
