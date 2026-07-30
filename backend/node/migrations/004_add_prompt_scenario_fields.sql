-- Migration 004: Add fields for storing original prompt and scenario for search and recommendations
-- This allows us to use prompts and scenarios for semantic search and better recommendations

-- Add original_prompt field to store the user's original prompt
ALTER TABLE posts 
ADD COLUMN IF NOT EXISTS original_prompt TEXT;

-- Add original_scenario field to store the full scenario JSON
ALTER TABLE posts 
ADD COLUMN IF NOT EXISTS original_scenario JSONB;

-- Create indexes for full-text search on prompts and scenarios
CREATE INDEX IF NOT EXISTS idx_posts_original_prompt_gin ON posts USING gin(to_tsvector('russian', coalesce(original_prompt, '')));
CREATE INDEX IF NOT EXISTS idx_posts_caption_gin ON posts USING gin(to_tsvector('russian', coalesce(caption, '')));
CREATE INDEX IF NOT EXISTS idx_posts_description_gin ON posts USING gin(to_tsvector('russian', coalesce(description, '')));

-- Index for JSONB scenario search
CREATE INDEX IF NOT EXISTS idx_posts_original_scenario_gin ON posts USING gin(original_scenario);

-- Composite index for recommendation queries (popularity + recency)
CREATE INDEX IF NOT EXISTS idx_posts_recommendation_score ON posts(created_at DESC, id DESC);

-- Index for user preferences (likes, views)
CREATE INDEX IF NOT EXISTS idx_post_likes_created_at ON post_likes(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_post_views_viewed_at ON post_views(viewed_at DESC);

