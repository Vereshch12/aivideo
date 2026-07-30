-- Migration 003: Add post_type field to support media, prompts, and scenarios
-- This allows posts to be categorized into different feed types

-- Add post_type column with default 'media' for existing posts
ALTER TABLE posts 
ADD COLUMN IF NOT EXISTS post_type VARCHAR(20) DEFAULT 'media' 
CHECK (post_type IN ('media', 'prompt', 'scenario'));

-- Create index for filtering by post_type
CREATE INDEX IF NOT EXISTS idx_posts_post_type ON posts(post_type);
CREATE INDEX IF NOT EXISTS idx_posts_post_type_created_at ON posts(post_type, created_at DESC);

-- Update existing posts to have 'media' type (they already have media)
UPDATE posts SET post_type = 'media' WHERE post_type IS NULL;

