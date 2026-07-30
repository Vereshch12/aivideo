-- Миграция 002: Система публикаций (посты с медиа)
-- Переход от отдельных видео к публикациям как в Instagram

-- Таблица для публикаций (постов)
CREATE TABLE IF NOT EXISTS posts (
    id SERIAL PRIMARY KEY,
    caption TEXT, -- Описание публикации (аналог prompt)
    description TEXT, -- Дополнительное описание
    created_by_user_id VARCHAR(255) NOT NULL, -- ссылка на пользователя из MongoDB
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Таблица для медиа в публикациях (видео и фото)
CREATE TABLE IF NOT EXISTS post_media (
    id SERIAL PRIMARY KEY,
    post_id INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
    media_type VARCHAR(10) NOT NULL CHECK (media_type IN ('video', 'image')), -- тип медиа
    media_url TEXT NOT NULL, -- URL для доступа к файлу
    thumbnail_url TEXT, -- URL для превью (для видео)
    order_index INTEGER NOT NULL DEFAULT 0, -- порядок отображения (0-9, до 10 медиа)
    duration_seconds INTEGER, -- длительность для видео
    file_size_bytes BIGINT,
    width INTEGER,
    height INTEGER,
    fps INTEGER, -- для видео
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(post_id, order_index) -- один порядковый номер на пост
);

-- Обновляем таблицу лайков - теперь лайки к постам, а не к видео
CREATE TABLE IF NOT EXISTS post_likes (
    id SERIAL PRIMARY KEY,
    post_id INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
    user_id VARCHAR(255) NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(post_id, user_id)
);

-- Обновляем таблицу комментариев - теперь комментарии к постам
CREATE TABLE IF NOT EXISTS post_comments (
    id SERIAL PRIMARY KEY,
    post_id INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
    user_id VARCHAR(255) NOT NULL,
    text TEXT NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Обновляем таблицу просмотров - теперь просмотры постов
CREATE TABLE IF NOT EXISTS post_views (
    id SERIAL PRIMARY KEY,
    post_id INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
    user_id VARCHAR(255), -- может быть null для анонимных просмотров
    view_duration_seconds INTEGER, -- сколько секунд просмотрел
    viewed_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    is_random_feed BOOLEAN DEFAULT FALSE -- был ли просмотр из случайного фида
);

-- Обновляем таблицу рекомендаций - теперь рекомендации постов
CREATE TABLE IF NOT EXISTS post_recommendations (
    id SERIAL PRIMARY KEY,
    post_id INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
    user_id VARCHAR(255),
    score REAL, -- ML score рекомендации
    shown_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    clicked BOOLEAN DEFAULT FALSE
);

-- Индексы для производительности
CREATE INDEX IF NOT EXISTS idx_posts_created_by_user_id ON posts(created_by_user_id);
CREATE INDEX IF NOT EXISTS idx_posts_created_at ON posts(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_posts_created_by_user_id_created_at ON posts(created_by_user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_post_media_post_id ON post_media(post_id);
CREATE INDEX IF NOT EXISTS idx_post_media_post_id_order ON post_media(post_id, order_index);
CREATE INDEX IF NOT EXISTS idx_post_media_type ON post_media(media_type);

CREATE INDEX IF NOT EXISTS idx_post_likes_post_id ON post_likes(post_id);
CREATE INDEX IF NOT EXISTS idx_post_likes_user_id ON post_likes(user_id);

CREATE INDEX IF NOT EXISTS idx_post_comments_post_id ON post_comments(post_id);
CREATE INDEX IF NOT EXISTS idx_post_comments_user_id ON post_comments(user_id);
CREATE INDEX IF NOT EXISTS idx_post_comments_created_at ON post_comments(created_at DESC);

CREATE INDEX IF NOT EXISTS idx_post_views_post_id ON post_views(post_id);
CREATE INDEX IF NOT EXISTS idx_post_views_user_id ON post_views(user_id);
CREATE INDEX IF NOT EXISTS idx_post_views_is_random_feed ON post_views(is_random_feed) WHERE is_random_feed = TRUE;

CREATE INDEX IF NOT EXISTS idx_post_recommendations_user_id ON post_recommendations(user_id);
CREATE INDEX IF NOT EXISTS idx_post_recommendations_post_id_user_id ON post_recommendations(post_id, user_id);

