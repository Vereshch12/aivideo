-- ClickHouse schema initialization for analytics
-- This file is automatically executed when ClickHouse container starts

-- Create database if not exists
CREATE DATABASE IF NOT EXISTS aivideo_analytics;

USE aivideo_analytics;

-- Main events table for all analytics events
CREATE TABLE IF NOT EXISTS events
(
    timestamp DateTime DEFAULT now(),
    event_type String,
    event_category String,  -- 'click', 'view', 'action', 'search', 'generation', etc.
    element_id String,       -- ID of the element (button, link, etc.)
    element_text String,     -- Text/label of the element
    element_type String,     -- 'button', 'link', 'post', 'profile', etc.
    page_path String,        -- Current page path
    page_title String,       -- Page title
    user_id Nullable(String),
    session_id String,
    post_id Nullable(String),
    profile_id Nullable(String),
    search_query Nullable(String),  -- For search events
    generation_id Nullable(String),  -- For generation events
    properties String,       -- JSON string with additional properties
    device_type String,      -- 'desktop', 'mobile', 'tablet'
    browser String,
    browser_version String,
    os String,
    os_version String,
    screen_width Nullable(UInt16),
    screen_height Nullable(UInt16),
    referrer String,
    utm_source Nullable(String),
    utm_medium Nullable(String),
    utm_campaign Nullable(String),
    ip String
)
ENGINE = MergeTree()
PARTITION BY toYYYYMM(timestamp)
ORDER BY (timestamp, event_type, event_category, element_id)
TTL timestamp + INTERVAL 1 YEAR
SETTINGS index_granularity = 8192;

-- Materialized view for daily statistics
CREATE MATERIALIZED VIEW IF NOT EXISTS daily_stats
ENGINE = SummingMergeTree()
PARTITION BY toYYYYMM(date)
ORDER BY (date, event_type, event_category, element_id)
AS SELECT
    toDate(timestamp) as date,
    event_type,
    event_category,
    element_id,
    count() as event_count,
    uniq(user_id) as unique_users,
    uniq(session_id) as unique_sessions
FROM events
GROUP BY date, event_type, event_category, element_id;

-- Index for fast queries by user_id
CREATE TABLE IF NOT EXISTS user_events
(
    timestamp DateTime,
    user_id String,
    event_type String,
    event_category String,
    element_id String,
    page_path String
)
ENGINE = MergeTree()
PARTITION BY toYYYYMM(timestamp)
ORDER BY (user_id, timestamp, event_type)
TTL timestamp + INTERVAL 1 YEAR;

-- Materialized view to populate user_events
CREATE MATERIALIZED VIEW IF NOT EXISTS user_events_mv
TO user_events
AS SELECT
    timestamp,
    user_id,
    event_type,
    event_category,
    element_id,
    page_path
FROM events
WHERE user_id IS NOT NULL AND user_id != '';

