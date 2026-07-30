-- Миграция 001: Начальная схема БД
-- Я вынес SQL из кода в отдельные миграции, теперь все чисто и понятно

-- Таблица для видео метаданных
CREATE TABLE IF NOT EXISTS videos (
    id SERIAL PRIMARY KEY,
    video_hash VARCHAR(64) UNIQUE NOT NULL,
    video_url TEXT,
    thumbnail_url TEXT,
    prompt TEXT NOT NULL,
    description TEXT,
    duration_seconds INTEGER,
    file_size_bytes BIGINT,
    width INTEGER,
    height INTEGER,
    fps INTEGER,
    created_by_user_id VARCHAR(255),
    generated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Таблица для тегов видео
CREATE TABLE IF NOT EXISTS video_tags (
    id SERIAL PRIMARY KEY,
    video_id INTEGER REFERENCES videos(id) ON DELETE CASCADE,
    tag VARCHAR(100) NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(video_id, tag)
);

-- Таблица для статистики просмотров
CREATE TABLE IF NOT EXISTS video_views (
    id SERIAL PRIMARY KEY,
    video_id INTEGER REFERENCES videos(id) ON DELETE CASCADE,
    user_id VARCHAR(255),
    view_duration_seconds INTEGER,
    viewed_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    is_random_feed BOOLEAN DEFAULT FALSE
);

-- Таблица для рекомендаций
CREATE TABLE IF NOT EXISTS video_recommendations (
    id SERIAL PRIMARY KEY,
    video_id INTEGER REFERENCES videos(id) ON DELETE CASCADE,
    user_id VARCHAR(255),
    score REAL,
    shown_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    clicked BOOLEAN DEFAULT FALSE
);

-- Таблица для комментариев к видео
CREATE TABLE IF NOT EXISTS video_comments (
    id SERIAL PRIMARY KEY,
    video_id INTEGER REFERENCES videos(id) ON DELETE CASCADE,
    user_id VARCHAR(255) NOT NULL,
    text TEXT NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Таблица для лайков
CREATE TABLE IF NOT EXISTS video_likes (
    id SERIAL PRIMARY KEY,
    video_id INTEGER REFERENCES videos(id) ON DELETE CASCADE,
    user_id VARCHAR(255) NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(video_id, user_id)
);

-- Индексы для производительности
CREATE INDEX IF NOT EXISTS idx_videos_hash ON videos(video_hash);
CREATE INDEX IF NOT EXISTS idx_videos_created_at ON videos(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_videos_created_by_user_id ON videos(created_by_user_id);
CREATE INDEX IF NOT EXISTS idx_video_tags_tag ON video_tags(tag);
CREATE INDEX IF NOT EXISTS idx_video_views_video_id ON video_views(video_id);
CREATE INDEX IF NOT EXISTS idx_video_views_user_id ON video_views(user_id);
CREATE INDEX IF NOT EXISTS idx_video_views_is_random_feed ON video_views(is_random_feed) WHERE is_random_feed = TRUE;
CREATE INDEX IF NOT EXISTS idx_video_recommendations_user_id ON video_recommendations(user_id);
CREATE INDEX IF NOT EXISTS idx_video_comments_video_id ON video_comments(video_id);
CREATE INDEX IF NOT EXISTS idx_video_comments_user_id ON video_comments(user_id);
CREATE INDEX IF NOT EXISTS idx_video_comments_created_at ON video_comments(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_video_likes_video_id ON video_likes(video_id);
CREATE INDEX IF NOT EXISTS idx_video_likes_user_id ON video_likes(user_id);

-- Дополнительные индексы для оптимизации частых запросов
CREATE INDEX IF NOT EXISTS idx_videos_created_by_user_id_created_at ON videos(created_by_user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_video_views_video_id_user_id ON video_views(video_id, user_id);
CREATE INDEX IF NOT EXISTS idx_video_recommendations_video_id_user_id ON video_recommendations(video_id, user_id);

