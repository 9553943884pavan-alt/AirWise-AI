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
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$;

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
    FOR SELECT TO authenticated USING ((select auth.uid()) = id);
CREATE POLICY profiles_insert_own ON public.profiles
    FOR INSERT TO authenticated WITH CHECK ((select auth.uid()) = id);
CREATE POLICY profiles_update_own ON public.profiles
    FOR UPDATE TO authenticated USING ((select auth.uid()) = id) WITH CHECK ((select auth.uid()) = id);
CREATE POLICY profiles_delete_own ON public.profiles
    FOR DELETE TO authenticated USING ((select auth.uid()) = id);

-- Checklist policies
CREATE POLICY checklist_select_own ON public.checklist_items
    FOR SELECT TO authenticated USING ((select auth.uid()) = user_id);
CREATE POLICY checklist_insert_own ON public.checklist_items
    FOR INSERT TO authenticated WITH CHECK ((select auth.uid()) = user_id);
CREATE POLICY checklist_update_own ON public.checklist_items
    FOR UPDATE TO authenticated USING ((select auth.uid()) = user_id) WITH CHECK ((select auth.uid()) = user_id);
CREATE POLICY checklist_delete_own ON public.checklist_items
    FOR DELETE TO authenticated USING ((select auth.uid()) = user_id);

-- Saved recommendations policies
CREATE POLICY saved_select_own ON public.saved_recommendations
    FOR SELECT TO authenticated USING ((select auth.uid()) = user_id);
CREATE POLICY saved_insert_own ON public.saved_recommendations
    FOR INSERT TO authenticated WITH CHECK ((select auth.uid()) = user_id);
CREATE POLICY saved_update_own ON public.saved_recommendations
    FOR UPDATE TO authenticated USING ((select auth.uid()) = user_id) WITH CHECK ((select auth.uid()) = user_id);
CREATE POLICY saved_delete_own ON public.saved_recommendations
    FOR DELETE TO authenticated USING ((select auth.uid()) = user_id);

-- Assistant usage policies
CREATE POLICY assistant_usage_select_own ON public.assistant_usage
    FOR SELECT TO authenticated USING ((select auth.uid()) = user_id);
CREATE POLICY assistant_usage_insert_own ON public.assistant_usage
    FOR INSERT TO authenticated WITH CHECK ((select auth.uid()) = user_id);
CREATE POLICY assistant_usage_update_own ON public.assistant_usage
    FOR UPDATE TO authenticated USING ((select auth.uid()) = user_id) WITH CHECK ((select auth.uid()) = user_id);
CREATE POLICY assistant_usage_delete_own ON public.assistant_usage
    FOR DELETE TO authenticated USING ((select auth.uid()) = user_id);
