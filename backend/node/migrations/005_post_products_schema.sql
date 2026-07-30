-- Migration 005: Product-Post associations
-- Tracks which products were added to which posts/scenes
-- This allows us to:
-- 1. Remember which products were used in which videos
-- 2. Show posts containing a specific product
-- 3. Manage product associations (change, disable, delete)

-- Table for product-post associations
CREATE TABLE IF NOT EXISTS post_products (
    id SERIAL PRIMARY KEY,
    post_id INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
    product_id VARCHAR(255) NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Add missing columns if they don't exist (for existing tables)
ALTER TABLE post_products 
ADD COLUMN IF NOT EXISTS scene_number INTEGER,
ADD COLUMN IF NOT EXISTS is_active BOOLEAN DEFAULT TRUE,
ADD COLUMN IF NOT EXISTS relevance_score REAL,
ADD COLUMN IF NOT EXISTS matched_keywords TEXT[],
ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP;

-- Drop old unique constraint if exists
ALTER TABLE post_products DROP CONSTRAINT IF EXISTS post_products_post_id_product_id_key;

-- Add new unique constraint with scene_number
-- Using IF NOT EXISTS would be ideal but PostgreSQL doesn't support it for constraints
-- So we'll let it fail silently if constraint already exists (handled in migrations.ts)
ALTER TABLE post_products ADD CONSTRAINT post_products_post_id_product_id_scene_number_key UNIQUE(post_id, product_id, scene_number);

-- Indexes for performance
CREATE INDEX IF NOT EXISTS idx_post_products_post_id ON post_products(post_id);
CREATE INDEX IF NOT EXISTS idx_post_products_product_id ON post_products(product_id);
CREATE INDEX IF NOT EXISTS idx_post_products_is_active ON post_products(is_active) WHERE is_active = TRUE;
CREATE INDEX IF NOT EXISTS idx_post_products_scene_number ON post_products(scene_number) WHERE scene_number IS NOT NULL;

-- Composite index for common queries
CREATE INDEX IF NOT EXISTS idx_post_products_product_active ON post_products(product_id, is_active);

