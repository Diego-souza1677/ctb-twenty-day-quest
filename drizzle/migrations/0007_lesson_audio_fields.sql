ALTER TABLE public.lessons
  ADD COLUMN IF NOT EXISTS roteiro_audio text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS audio_url text;
