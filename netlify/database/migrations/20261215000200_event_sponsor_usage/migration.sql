-- Unanswered questions stay distinct from explicit negative answers.
ALTER TABLE event_entries ADD COLUMN sponsor_usage jsonb;
