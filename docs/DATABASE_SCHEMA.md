# Database Schema & Data Governance — AirWise AI

## 1. Overview & Storage Choice

AirWise AI uses **Supabase Managed PostgreSQL** (Free Tier: 500 MB storage, 50,000 MAUs) with **Supabase Auth** (`auth.users`) as the identity provider.

- **Minimal Retention**: Chat transcripts are **not persisted** in PostgreSQL to protect user privacy and keep database storage minimal.
- **Two-Layer Isolation**:
  1. **Application Layer**: FastAPI verifies the Supabase JWT locally via JWKS and scopes every SQLAlchemy query with `WHERE user_id = :sub`.
  2. **Database Layer (Defense-in-Depth)**: PostgreSQL **Row-Level Security (RLS)** is enabled on every public table (`auth.uid() = user_id` for `authenticated`; zero access for `anon`).
- **Coordinate Privacy**: `home_lat` and `home_lon` are rounded to 2 decimal places (`NUMERIC(5,2)`, ~1.1 km precision) before client transmission and enforced via server validation.
- **Health Data Consent**: `sensitive_groups` can only contain non-`'none'` values when `health_data_consent = TRUE`.

## 2. Entity Relationship Diagram

```mermaid
erDiagram
    AUTH_USERS ||--o| PROFILES : "1:0..1 (cascade delete)"
    AUTH_USERS ||--o{ CHECKLIST_ITEMS : "1:N (cascade delete)"
    AUTH_USERS ||--o{ SAVED_RECOMMENDATIONS : "1:N (cascade delete)"
    AUTH_USERS ||--o{ ASSISTANT_USAGE : "1:N (cascade delete)"

    PROFILES {
        uuid id PK
        text display_name
        text city_label
        numeric home_lat
        numeric home_lon
        smallint household_size
        boolean has_children
        boolean has_elderly
        text[] sensitive_groups
        boolean health_data_consent
        commute_mode_enum commute_mode
        smallint commute_minutes
        activity_level_enum outdoor_activity
        boolean has_air_purifier
        cooking_fuel_enum cooking_fuel
        boolean smoking_indoors
        timestamptz created_at
        timestamptz updated_at
    }

    CHECKLIST_ITEMS {
        uuid id PK
        uuid user_id FK
        text recommendation_id
        text title
        text category
        date for_date
        timestamptz completed_at
        timestamptz created_at
    }

    SAVED_RECOMMENDATIONS {
        uuid id PK
        uuid user_id FK
        text recommendation_id
        text note
        timestamptz created_at
    }

    ASSISTANT_USAGE {
        uuid user_id PK
        date usage_date PK
        integer count
    }
```

## 3. PostgreSQL DDL (`supabase/migrations/0001_init.sql`)

```sql
-- AirWise AI — Initial Schema Migration (PostgreSQL / Supabase)

CREATE TYPE public.commute_mode_enum AS ENUM (
    'walk',
    'cycle',
    'bus',
    'metro',
    'auto_rickshaw',
    'two_wheeler',
    'car',
    'wfh'
);

CREATE TYPE public.activity_level_enum AS ENUM (
    'low',
    'moderate',
    'high'
);

CREATE TYPE public.cooking_fuel_enum AS ENUM (
    'lpg',
    'png',
    'electric',
    'biomass',
    'other'
);

CREATE TYPE public.recommendation_category_enum AS ENUM (
    'routine',
    'indoor',
    'transport',
    'health',
    'sustainable'
);

-- 1. User household & lifestyle profile
CREATE TABLE public.profiles (
    id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    display_name TEXT CHECK (display_name IS NULL OR char_length(display_name) <= 60),
    city_label TEXT CHECK (city_label IS NULL OR char_length(city_label) <= 80),
    home_lat NUMERIC(5, 2) CHECK (home_lat IS NULL OR (home_lat >= -90.00 AND home_lat <= 90.00)),
    home_lon NUMERIC(5, 2) CHECK (home_lon IS NULL OR (home_lon >= -180.00 AND home_lon <= 180.00)),
    household_size SMALLINT NOT NULL DEFAULT 1 CHECK (household_size BETWEEN 1 AND 20),
    has_children BOOLEAN NOT NULL DEFAULT FALSE,
    has_elderly BOOLEAN NOT NULL DEFAULT FALSE,
    sensitive_groups TEXT[] NOT NULL DEFAULT ARRAY['none']::TEXT[]
        CHECK (
            sensitive_groups <@ ARRAY['asthma', 'copd', 'heart', 'pregnancy', 'none']::TEXT[]
            AND cardinality(sensitive_groups) >= 1
        ),
    health_data_consent BOOLEAN NOT NULL DEFAULT FALSE,
    commute_mode public.commute_mode_enum NOT NULL DEFAULT 'metro',
    commute_minutes SMALLINT NOT NULL DEFAULT 30 CHECK (commute_minutes BETWEEN 0 AND 360),
    outdoor_activity public.activity_level_enum NOT NULL DEFAULT 'moderate',
    has_air_purifier BOOLEAN NOT NULL DEFAULT FALSE,
    cooking_fuel public.cooking_fuel_enum NOT NULL DEFAULT 'lpg',
    smoking_indoors BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_sensitive_requires_consent CHECK (
        health_data_consent = TRUE
        OR sensitive_groups = ARRAY['none']::TEXT[]
    )
);

-- Automatic updated_at trigger
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_profiles_updated_at
BEFORE UPDATE ON public.profiles
FOR EACH ROW
EXECUTE FUNCTION public.set_updated_at();

-- 2. Daily personal action checklist
CREATE TABLE public.checklist_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    recommendation_id TEXT NOT NULL CHECK (char_length(recommendation_id) BETWEEN 1 AND 64),
    title TEXT NOT NULL CHECK (char_length(title) BETWEEN 1 AND 140),
    category public.recommendation_category_enum NOT NULL,
    for_date DATE NOT NULL DEFAULT CURRENT_DATE,
    completed_at TIMESTAMPTZ NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_checklist_user_rec_date UNIQUE (user_id, recommendation_id, for_date)
);

CREATE INDEX idx_checklist_user_date ON public.checklist_items (user_id, for_date);

-- 3. Saved / bookmarked recommendations
CREATE TABLE public.saved_recommendations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    recommendation_id TEXT NOT NULL CHECK (char_length(recommendation_id) BETWEEN 1 AND 64),
    note TEXT NULL CHECK (note IS NULL OR char_length(note) <= 280),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_saved_user_rec UNIQUE (user_id, recommendation_id)
);

CREATE INDEX idx_saved_user_created ON public.saved_recommendations (user_id, created_at DESC);

-- 4. Per-user daily assistant quota tracking
CREATE TABLE public.assistant_usage (
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    usage_date DATE NOT NULL DEFAULT CURRENT_DATE,
    count INTEGER NOT NULL DEFAULT 0 CHECK (count >= 0),
    PRIMARY KEY (user_id, usage_date)
);

-- 5. Enable Row-Level Security (RLS) on all tables
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.checklist_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.saved_recommendations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.assistant_usage ENABLE ROW LEVEL SECURITY;

-- Profiles policies
CREATE POLICY profiles_select_own ON public.profiles
    FOR SELECT TO authenticated USING (auth.uid() = id);
CREATE POLICY profiles_insert_own ON public.profiles
    FOR INSERT TO authenticated WITH CHECK (auth.uid() = id);
CREATE POLICY profiles_update_own ON public.profiles
    FOR UPDATE TO authenticated USING (auth.uid() = id) WITH CHECK (auth.uid() = id);
CREATE POLICY profiles_delete_own ON public.profiles
    FOR DELETE TO authenticated USING (auth.uid() = id);

-- Checklist policies
CREATE POLICY checklist_select_own ON public.checklist_items
    FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY checklist_insert_own ON public.checklist_items
    FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE POLICY checklist_update_own ON public.checklist_items
    FOR UPDATE TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY checklist_delete_own ON public.checklist_items
    FOR DELETE TO authenticated USING (auth.uid() = user_id);

-- Saved recommendations policies
CREATE POLICY saved_select_own ON public.saved_recommendations
    FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY saved_insert_own ON public.saved_recommendations
    FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE POLICY saved_update_own ON public.saved_recommendations
    FOR UPDATE TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY saved_delete_own ON public.saved_recommendations
    FOR DELETE TO authenticated USING (auth.uid() = user_id);

-- Assistant usage policies
CREATE POLICY assistant_usage_select_own ON public.assistant_usage
    FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY assistant_usage_insert_own ON public.assistant_usage
    FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE POLICY assistant_usage_update_own ON public.assistant_usage
    FOR UPDATE TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY assistant_usage_delete_own ON public.assistant_usage
    FOR DELETE TO authenticated USING (auth.uid() = user_id);
```

## 4. Test Compatibility & Migrations Strategy

- **Production / Supabase**: Migrations are stored in `supabase/migrations/0001_init.sql` and applied via Supabase MCP (`apply_migration`) in Phase 2. Backend connects via Supabase Transaction/Session Pooler (`DATABASE_URL` with `asyncpg`, `prepared_statement_cache_size=0` if using transaction pooler).
- **Local Unit/Integration Tests**: SQLAlchemy 2.0 models use portable type decorators (UUID stored as `CHAR(36)` on SQLite, native `UUID` on Postgres; `sensitive_groups` serialized cleanly on SQLite, `ARRAY(TEXT)` on Postgres) so `pytest` runs instantaneously against in-memory/temp `aiosqlite`, paired with a dedicated CI job testing against a real PostgreSQL 16 service container.
- **Account Deletion (`DELETE /api/v1/me`)**: Backend calls `supabase.auth.admin.delete_user(user_id)` via `SUPABASE_SERVICE_ROLE_KEY`. `ON DELETE CASCADE` on all foreign keys guarantees immediate erasure of `profiles`, `checklist_items`, `saved_recommendations`, and `assistant_usage`.
