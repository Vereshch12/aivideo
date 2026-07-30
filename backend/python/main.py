"""
FastAPI сервис для обработки AI задач генерации видео
Генерирует видео из 4 сцен по промпту пользователя
Поддерживает API модели (AIMLAPI) и пользовательские GPU серверы
"""
import os

# Настройка переменных окружения для Triton (оптимизация кеша)
os.environ.setdefault("TRITON_CACHE_DIR", "/tmp/triton_cache")

from fastapi import FastAPI, HTTPException, File, UploadFile, Form, Request
from fastapi.responses import FileResponse
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from typing import Optional
from pathlib import Path
import uvicorn
import json

# Локальная генерация изображений (опционально, только если установлены зависимости)
try:
    from services.video_pipeline import run_pipeline
    LOCAL_GENERATION_AVAILABLE = True
except ImportError:
    LOCAL_GENERATION_AVAILABLE = False
    print("⚠️ Локальная генерация недоступна: установите ML зависимости")

app = FastAPI(title="AI Video Generation Service", version="0.1.0")

# Блокировка одновременных генераций для одного пользователя
active_generations: dict[str, bool] = {}

# Хранилище прогресса генерации (taskId -> прогресс)
# Формат: {
#   "taskId": {
#     "status": "generating" | "completed" | "failed",
#     "total_scenes": 4,
#     "completed_scenes": 2,
#     "videos": ["scene_01.mp4", "scene_02.mp4", None, None],  # None для еще не готовых
#     "started_at": "2025-01-01T00:00:00",
#     "user_id": "userId"
#   }
# }
generation_progress: dict[str, dict] = {}

# CORS middleware
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

class VideoGenerationRequest(BaseModel):
    prompt: str
    llm_model: str = "local"  # Модель для генерации сценария: "local", "llm-base", "llm-pro", "llm-ultra"
    video_model: str = "text-to-video-base"  # Модель для генерации видео: "text-to-video-base", "text-to-video-pro"
    parameters: Optional[dict] = None
    user_id: Optional[str] = None

@app.get("/")
async def root():
    return {"message": "AI Video Generation Service", "status": "running"}

@app.get("/health")
async def health():
    return {"status": "healthy"}

@app.get("/health/gpu")
async def health_gpu():
    """Проверка доступности GPU и локальной генерации"""
    try:
        import torch  # Lazy import - только если установлен
        cuda_available = torch.cuda.is_available()
        gpu_info = {}
        if cuda_available:
            gpu_info = {
                "device_name": torch.cuda.get_device_name(0),
                "memory_total": torch.cuda.get_device_properties(0).total_memory / 1024**3,
                "memory_allocated": torch.cuda.memory_allocated(0) / 1024**3,
                "memory_reserved": torch.cuda.memory_reserved(0) / 1024**3,
            }
        return {
            "status": "healthy",
            "cuda_available": cuda_available,
            "local_generation_available": LOCAL_GENERATION_AVAILABLE,
            "gpu_info": gpu_info if cuda_available else None
        }
    except ImportError:
        # На основном сервере torch не установлен - это нормально
        return {
            "status": "healthy",
            "cuda_available": False,
            "local_generation_available": False,
            "gpu_info": None,
            "note": "ML libraries not installed - API-only mode"
        }

@app.get("/api/files/{filepath:path}")
async def get_file(filepath: str):
    """
    Endpoint для скачивания сгенерированных файлов (видео и изображения)
    Безопасно отдает файлы только из директории outputs
    """
    # Защита от path traversal
    if '..' in filepath:
        raise HTTPException(status_code=400, detail="Invalid filepath")
    
    # Ищем файл в директории outputs
    outputs_dir = Path("outputs")
    file_path = outputs_dir / filepath
    
    # Проверяем что файл существует и находится в outputs
    try:
        resolved_path = file_path.resolve()
        resolved_outputs = outputs_dir.resolve()
        if not resolved_path.exists() or not str(resolved_path).startswith(str(resolved_outputs)):
            raise HTTPException(status_code=404, detail="File not found")
    except Exception:
        raise HTTPException(status_code=404, detail="File not found")
    
    # Определяем MIME тип
    mime_types = {
        '.png': 'image/png',
        '.jpg': 'image/jpeg',
        '.jpeg': 'image/jpeg',
        '.gif': 'image/gif',
        '.webp': 'image/webp',
        '.mp4': 'video/mp4',
        '.webm': 'video/webm',
        '.mov': 'video/quicktime',
    }
    ext = Path(filepath).suffix.lower()
    media_type = mime_types.get(ext, 'application/octet-stream')
    
    return FileResponse(
        path=str(file_path),
        media_type=media_type,
        filename=Path(filepath).name
    )

@app.get("/api/video/progress/{task_id}")
async def get_generation_progress(task_id: str):
    """
    Получение прогресса генерации видео по task_id
    """
    import logging
    logger = logging.getLogger(__name__)
    
    if task_id not in generation_progress:
        raise HTTPException(status_code=404, detail=f"Task {task_id} not found")
    
    progress = generation_progress[task_id]
    
    # Формируем ответ с прогрессом
    return {
        "success": True,
        "data": {
            "status": progress.get("status", "unknown"),
            "completed_scenes": progress.get("completed_scenes", 0),
                "total_scenes": progress.get("total_scenes", 4),  # Может быть любое число от 1 до 10
            "videos": progress.get("videos", [None, None, None, None]),  # Массив имен файлов или None
            "started_at": progress.get("started_at"),
            "error": progress.get("error")
        }
    }

@app.post("/api/video/generate")
async def generate_video(
    http_request: Request,
    request: Optional[VideoGenerationRequest] = None,
    prompt: Optional[str] = Form(None),
    llm_model: Optional[str] = Form(None),
    video_model: Optional[str] = Form(None),
    parameters: Optional[str] = Form(None),
    user_id: Optional[str] = Form(None),
    transaction_id: Optional[str] = Form(None),
    audioFile: Optional[UploadFile] = File(None),
    documentFile: Optional[UploadFile] = File(None)
):
    """
    Генерация видео из 4 сцен по промпту
    Поддерживает как JSON, так и multipart/form-data
    """
    import logging
    logger = logging.getLogger(__name__)
    
    # Определяем тип запроса: JSON или FormData
    content_type = http_request.headers.get("content-type", "")
    
    # Приоритет: FormData параметры > Pydantic модель > JSON body
    if prompt is not None or llm_model is not None or video_model is not None or parameters is not None:
        # FormData запрос
        logger.info(f"📥 Получен FormData запрос")
        logger.info(f"   prompt: {repr(prompt)}")
        logger.info(f"   llm_model: {llm_model}")
        logger.info(f"   video_model: {video_model}")
        
        if transaction_id:
            logger.info(f"💰 Transaction ID: {transaction_id}")
        
        if not prompt:
            raise HTTPException(status_code=400, detail="Prompt is required")
        
        llm_model = llm_model or "local"
        video_model = video_model or "text-to-video-base"
        
        # Парсим parameters из JSON строки или объекта
        params = {}
        if parameters:
            try:
                # Если parameters уже словарь (из JSON запроса), используем его напрямую
                if isinstance(parameters, dict):
                    params = parameters
                elif isinstance(parameters, str):
                    # Если это строка, парсим JSON
                    params = json.loads(parameters)
                else:
                    params = {}
            except (json.JSONDecodeError, TypeError) as e:
                logger.warning(f"⚠️ Failed to parse parameters: {e}")
                params = {}
        
        logger.info(f"📊 Parameters parsed: sceneCount={params.get('sceneCount')}, hasScenario={bool(params.get('scenario'))}, scenarioLength={len(params.get('scenario', []))}")
        
    elif request:
        # Pydantic модель
        prompt = request.prompt
        llm_model = request.llm_model or "local"
        video_model = request.video_model or "text-to-video-base"
        params = request.parameters or {}
        user_id = request.user_id
        task_id = getattr(request, 'task_id', None)
    elif "application/json" in content_type and not audioFile and not documentFile:
        # JSON запрос
        try:
            body = await http_request.json()
            prompt = body.get("prompt")
            llm_model = body.get("llm_model", "local")
            video_model = body.get("video_model")  # Опционально - может быть не указан при первой генерации
            # parameters уже объект в JSON запросе
            params = body.get("parameters", {})
            if not isinstance(params, dict):
                params = {}
            user_id = body.get("user_id")
            task_id = body.get("task_id")  # TaskId от Node.js
            transaction_id = body.get("transaction_id")  # Transaction ID для связи с транзакцией поинтов
            if transaction_id:
                logger.info(f"💰 Transaction ID: {transaction_id}")
            if not prompt:
                raise HTTPException(status_code=400, detail="Prompt is required")
            logger.info(f"📊 JSON request parameters: sceneCount={params.get('sceneCount')}, hasScenario={bool(params.get('scenario'))}, scenarioLength={len(params.get('scenario', []))}")
        except json.JSONDecodeError:
            raise HTTPException(status_code=400, detail="Invalid JSON")
    else:
        raise HTTPException(status_code=400, detail="Prompt is required")
    
    # Validate models (accept both hidden and legacy names)
    valid_llm_models = ["local", "llm-base", "llm-pro", "llm-ultra", "gpt-5-nano", "gpt-5-mini", "gpt-5"]
    if llm_model not in valid_llm_models:
        raise HTTPException(
            status_code=400,
            detail=f"Unknown LLM model: {llm_model}. Supported: local, llm-base, llm-pro, llm-ultra"
        )
    
    # video_model опционален - валидируем только если указан
    if video_model:
        valid_video_models = ["text-to-video-base", "text-to-video-pro", "kling", "sora"]
        if video_model not in valid_video_models:
            raise HTTPException(
                status_code=400,
                detail=f"Unknown video model: {video_model}. Supported: text-to-video-base, text-to-video-pro"
            )
    # Если video_model не указан, генерируем только сценарий (без видео)
    
    # Для local LLM нужна локальная генерация (только на GPU серверах)
    if llm_model == "local":
        # Проверяем доступность torch ДО попытки использования
        try:
            import torch  # Проверка доступности
        except ImportError:
            raise HTTPException(
                status_code=503,
                detail="Local LLM model requires ML libraries (torch, transformers) which are not installed. "
                       "Local model can only be used on GPU servers. "
                       "On main server, please use API models: llm-base, llm-pro, or llm-ultra"
            )
        
        if not LOCAL_GENERATION_AVAILABLE:
            raise HTTPException(
                status_code=503,
                detail="Local LLM model is not available on main server. "
                       "Please use API models (llm-base, llm-pro, llm-ultra) or configure user GPU server for local model."
            )
    
    logger.info(f"📥 Получен промпт: '{prompt}' (длина: {len(prompt) if prompt else 0})")
    logger.info(f"📥 LLM модель: {llm_model}")
    logger.info(f"📥 Video модель: {video_model or 'not specified (script only)'}")
    logger.info(f"📥 User ID: {user_id}")
    
    # Блокируем повторные запросы для одного пользователя
    # Сохраняем флаг, что блокировка была установлена, чтобы снять её в finally
    lock_acquired = False
    if user_id and video_model:
        # Добавляем небольшую задержку перед проверкой, чтобы дать время первому запросу установить блокировку
        # Это помогает избежать race condition при одновременных запросах
        import asyncio
        await asyncio.sleep(0.1)  # 100ms задержка
        
        if active_generations.get(user_id, False):
            # Проверяем, есть ли активная задача для этого пользователя
            active_task_id = None
            for task_id, progress in generation_progress.items():
                if progress.get("user_id") == user_id and progress.get("status") in ["generating"]:
                    active_task_id = task_id
                    break
            
            # Возвращаем 429 с информацией о текущей задаче (если есть)
            # НЕ логируем это как предупреждение - это нормальная ситуация при дублирующихся запросах
            error_detail = "Generation already in progress for this user. Please wait for the current generation to complete."
            if active_task_id:
                error_detail += f" Active task ID: {active_task_id}"
            
            # Логируем только на уровне info, не warning
            logger.info(f"ℹ️ Запрос на генерацию для пользователя {user_id} во время активной генерации (task_id: {active_task_id}) - возвращаем 429")
            raise HTTPException(
                status_code=429,
                detail=error_detail
            )
        active_generations[user_id] = True
        lock_acquired = True
        logger.info(f"🔒 Блокировка установлена для пользователя {user_id}")
    
    try:
        # Если user_id указан, сохраняем сразу в uploads/media_posts/{user_id}/
        # Иначе используем временную директорию outputs
        output_dir = "outputs"  # Будет переопределено в generate_videos_for_scenes если user_id указан
        
        # Генерируем taskId если не передан (для всех случаев)
        if not task_id:
            import time
            task_id = f"{user_id or 'anonymous'}_{int(time.time() * 1000)}"
        
        # Извлекаем параметры из params
        scene_count = params.get("sceneCount", 4)  # По умолчанию 4 сцены
        scenario = params.get("scenario")  # Может быть None или список сцен с длительностями
        aspect_ratio = params.get("aspectRatio")  # Ориентация видео (9:16, 16:9, 1:1)
        style = params.get("style")  # Стиль видео
        mood = params.get("mood")  # Настроение видео
        temperature = params.get("temperature")  # Температура для LLM
        products = params.get("products")  # Активные продукты для встраивания в видео (legacy)
        products_by_scene = params.get("products_by_scene")  # Продукты по сценам (новый формат)
        
        logger.info(f"🔍 DEBUG main.py: products parameter: {products}")
        logger.info(f"🔍 DEBUG main.py: products_by_scene parameter: {products_by_scene}")
        if products_by_scene:
            logger.info(f"🔍 DEBUG main.py: products_by_scene type: {type(products_by_scene)}, keys: {list(products_by_scene.keys()) if isinstance(products_by_scene, dict) else 'N/A'}")
        
        # Валидация scene_count
        if not isinstance(scene_count, int) or scene_count < 1 or scene_count > 10:
            scene_count = 4  # Fallback на 4 если невалидное значение
            logger.warning(f"⚠️ Invalid sceneCount, using default: 4")
        
        # Валидация temperature
        if temperature is not None:
            try:
                temperature = float(temperature)
                if temperature < 0.1 or temperature > 1.5:
                    logger.warning(f"⚠️ Invalid temperature {temperature}, using default: 0.8")
                    temperature = 0.8
            except (ValueError, TypeError):
                logger.warning(f"⚠️ Invalid temperature type, using default: 0.8")
                temperature = 0.8
        
        logger.info(f"📊 Scene count: {scene_count}")
        if scenario:
            logger.info(f"📊 Scenario provided with {len(scenario)} scenes")
        if aspect_ratio:
            logger.info(f"📊 Aspect ratio: {aspect_ratio}")
        if style:
            logger.info(f"📊 Style: {style}")
        if mood:
            logger.info(f"📊 Mood: {mood}")
        if temperature:
            logger.info(f"📊 Temperature: {temperature}")
        
        # Если video_model не указан, генерируем только сценарий (без видео)
        if not video_model:
            logger.info("📝 Video model not specified - generating script only")
            from services.llm_service import generate_script_async
            from datetime import datetime
            
            # Если scenario предоставлен, используем его, иначе генерируем
            if scenario:
                script = scenario  # Используем предоставленный сценарий
            else:
                script_temperature = temperature if temperature is not None else 0.8
                script = await generate_script_async(
                    prompt, 
                    llm_model=llm_model, 
                    scene_count=scene_count,
                    temperature=script_temperature,
                    style=style,
                    mood=mood
                )
            
            # Возвращаем только сценарий
            result_metadata = {
                "script": script,
                "videos": [],  # Видео не генерировались
                "generated_at": datetime.now().isoformat(),
                "total_scenes": len(script),
                "total_videos": 0,
                "llm_model": llm_model,
                "video_model": None,
            }
        else:
            # Инициализируем прогресс (task_id уже определен выше)
            from datetime import datetime
            generation_progress[task_id] = {
                "status": "generating",
                "total_scenes": scene_count,
                "completed_scenes": 0,
                "videos": [None] * scene_count,  # Динамическое количество сцен
                "started_at": datetime.now().isoformat(),
                "user_id": user_id
            }
            
            try:
                # Запускаем полный пайплайн генерации (сценарий + видео)
                from services.video_pipeline import run_pipeline_async
                result_metadata = await run_pipeline_async(
                    prompt=prompt,
                    output_dir=output_dir,
                    llm_model=llm_model,
                    video_model=video_model,
                    user_id=user_id,
                    task_id=task_id,  # Передаем taskId для обновления прогресса
                    scene_count=scene_count,
                    scenario=scenario,  # Передаем scenario если есть
                    aspect_ratio=aspect_ratio,  # Передаем aspect_ratio если есть
                    style=style,  # Передаем style если есть
                    mood=mood,  # Передаем mood если есть
                    temperature=temperature,  # Передаем temperature если есть
                    products={"products_by_scene": products_by_scene, "products": products} if products_by_scene else (products if products else None)  # Передаем продукты для встраивания в видео
                )
                
                # Обновляем прогресс на завершенный
                # Подсчитываем количество успешно сгенерированных видео
                videos = result_metadata.get("videos", [])
                completed_count = len(videos)
                
                if task_id in generation_progress:
                    generation_progress[task_id].update({
                        "status": "completed" if completed_count > 0 else "failed",
                        "completed_scenes": completed_count,
                        "total_scenes": scene_count,
                        "videos": videos
                    })
                
                # Если не все видео сгенерировались, логируем предупреждение, но не прерываем
                if completed_count < scene_count:
                    logger.warning(f"⚠️ Сгенерировано только {completed_count} из {scene_count} видео")
            except Exception as e:
                # Обновляем прогресс на ошибку
                if task_id in generation_progress:
                    generation_progress[task_id].update({
                        "status": "failed",
                        "error": str(e)
                    })
                # Логируем ошибку, но не прерываем - блокировка все равно снимется в finally
                logger.error(f"❌ Ошибка в пайплайне генерации: {e}")
                raise
        
        # Обрабатываем пути к видео
        # Файлы уже в uploads/media_posts/ с уникальными именами - возвращаем только имена файлов
        video_paths = []
        for video_path in result_metadata.get("videos", []):
            # video_path уже в формате "uploads/media_posts/{filename}.mp4"
            # Извлекаем только имя файла для формирования URL
            path_obj = Path(video_path)
            filename = path_obj.name  # Получаем только имя файла (например, "taskId_scene_01.mp4")
            video_paths.append(filename)
        
        result = {
            "status": "completed",
            "prompt": prompt,
            "script": result_metadata.get("script", []),
            "videos": video_paths,
            "metadata": result_metadata,
            "task_id": task_id  # Возвращаем taskId для polling
        }
        
        return {
            "success": True,
            "data": result
        }
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        import traceback
        logger.error(f"❌ Ошибка генерации видео: {e}")
        logger.error(traceback.format_exc())
        raise HTTPException(status_code=500, detail=str(e))
    finally:
        # Снимаем блокировку после завершения (всегда, если была установлена)
        if lock_acquired and user_id:
            active_generations.pop(user_id, None)
            logger.info(f"🔓 Блокировка снята для пользователя {user_id}")

if __name__ == "__main__":
    uvicorn.run(app, host="0.0.0.0", port=8000)

