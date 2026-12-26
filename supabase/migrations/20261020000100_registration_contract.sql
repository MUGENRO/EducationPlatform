-- Additive migration: existing registrations are preserved.
ALTER TABLE public.registrations
  ADD COLUMN request_id uuid,
  ADD COLUMN audience text,
  ADD COLUMN direction text,
  ADD COLUMN goal text,
  ADD COLUMN child_age_group text,
  ADD COLUMN preferred_time text,
  ADD COLUMN parent_name text;
CREATE UNIQUE INDEX registrations_request_id_key ON public.registrations(request_id);
CREATE INDEX registrations_phone_created_at_idx ON public.registrations(phone, created_at DESC);

-- NOT VALID preserves legacy rows while enforcing checks on new writes.
ALTER TABLE public.registrations ADD CONSTRAINT registrations_contact_check CHECK (
  name IS NOT NULL AND char_length(btrim(name)) BETWEEN 2 AND 100
  AND phone IS NOT NULL AND phone ~ '^\+[1-9][0-9]{7,14}$'
  AND course IS NOT NULL AND char_length(btrim(course)) BETWEEN 1 AND 100
) NOT VALID;
ALTER TABLE public.registrations ENABLE ROW LEVEL SECURITY;
REVOKE SELECT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.registrations FROM anon, authenticated;

-- Retain the old insert path during rollout; its new contact CHECK applies.
-- Remove legacy INSERT in a later deployment after every client uses the RPC.
CREATE SCHEMA IF NOT EXISTS registration_private;
REVOKE ALL ON SCHEMA registration_private FROM PUBLIC;
GRANT USAGE ON SCHEMA registration_private TO anon, authenticated;

CREATE FUNCTION registration_private.submit_registration(payload jsonb)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $function$
DECLARE
  request_uuid uuid;
  course_name text;
  kind text;
  allowed_audiences text[];
  goal_value text;
  level_value text;
  phone_value text;
  existing public.registrations%ROWTYPE;
BEGIN
  IF jsonb_typeof(payload) IS DISTINCT FROM 'object' OR octet_length(payload::text) > 4096 THEN
    RAISE EXCEPTION 'Invalid registration' USING ERRCODE = '22023';
  END IF;
  IF (payload->>'request_id') IS NULL OR (payload->>'request_id') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
    RAISE EXCEPTION 'Invalid request ID' USING ERRCODE = '22023';
  END IF;
  request_uuid := (payload->>'request_id')::uuid;
  SELECT c.label, c.kind, c.audiences INTO course_name, kind, allowed_audiences
  FROM (VALUES
    ('english','Английский язык','english',ARRAY['adult','child','teen']),
    ('russian','Русский язык','language',ARRAY['adult','child','teen']),
    ('uzbek','Узбекский язык','language',ARRAY['adult','child','teen']),
    ('korean','Корейский язык','language',ARRAY['adult','child','teen']),
    ('ielts','IELTS','exam',ARRAY['adult','teen']),
    ('cefr','CEFR','exam',ARRAY['adult','teen']),
    ('business','Бизнес-английский','exam',ARRAY['adult']),
    ('speaking','Разговорный клуб','exam',ARRAY['adult','teen']),
    ('math','Математика на английском','other',ARRAY['adult','teen']),
    ('admission','Подготовка к поступлению','other',ARRAY['teen']),
    ('mental','Ментальная арифметика','other',ARRAY['child']),
    ('chess','Шахматы','other',ARRAY['child']),
    ('drawing','Рисование','other',ARRAY['child']),
    ('preschool','Подготовка к школе','other',ARRAY['child'])
  ) AS c(id,label,kind,audiences) WHERE c.id=payload->>'direction';
  IF course_name IS NULL OR NOT coalesce((payload->>'audience') = ANY(allowed_audiences),false)
     OR NOT coalesce((payload->>'preferred_time') = ANY(ARRAY['morning','afternoon','evening','flexible']),false) THEN
    RAISE EXCEPTION 'Invalid selection' USING ERRCODE = '22023';
  END IF;
  IF jsonb_typeof(payload->'name') IS DISTINCT FROM 'string' OR char_length(btrim(payload->>'name')) NOT BETWEEN 2 AND 100 THEN
    RAISE EXCEPTION 'Invalid name' USING ERRCODE = '22023';
  END IF;
  phone_value := payload->>'phone';
  IF phone_value IS NULL OR phone_value !~ '^\+[1-9][0-9]{7,14}$' THEN
    RAISE EXCEPTION 'Invalid phone' USING ERRCODE = '22023';
  END IF;
  IF kind='english' THEN
    goal_value := payload->>'goal';
    IF NOT coalesce(goal_value = ANY(ARRAY['general','ielts','cefr','speaking','business','admission']),false) THEN
      RAISE EXCEPTION 'Invalid goal' USING ERRCODE = '22023';
    END IF;
  ELSIF kind='language' THEN
    goal_value := payload->>'goal';
    IF NOT coalesce(goal_value = ANY(ARRAY['from-zero','continuing','speaking','unsure']),false) THEN
      RAISE EXCEPTION 'Invalid goal' USING ERRCODE = '22023';
    END IF;
  END IF;
  IF kind IN ('english','exam') OR (kind='language' AND goal_value IN ('continuing','speaking')) THEN
    level_value := payload->>'level';
    IF NOT coalesce(level_value = ANY(ARRAY['Beginner','Elementary','Pre-Intermediate','Intermediate','Upper-Intermediate','Advanced','unsure']),false) THEN
      RAISE EXCEPTION 'Invalid level' USING ERRCODE = '22023';
    END IF;
  END IF;
  IF payload->>'audience'='child' AND (
    NOT coalesce((payload->>'child_age_group') = ANY(ARRAY['3-4','5-6','7-9','10-12','13-17']),false)
    OR jsonb_typeof(payload->'parent_name') IS DISTINCT FROM 'string'
    OR char_length(btrim(payload->>'parent_name')) NOT BETWEEN 2 AND 100
  ) THEN RAISE EXCEPTION 'Invalid child details' USING ERRCODE = '22023'; END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended(request_uuid::text,0));
  SELECT * INTO existing FROM public.registrations WHERE request_id=request_uuid;
  IF FOUND THEN
    IF existing.phone=phone_value AND existing.name=btrim(payload->>'name')
       AND existing.direction=payload->>'direction' AND existing.audience=payload->>'audience'
       AND existing.preferred_time=payload->>'preferred_time'
       AND existing.goal IS NOT DISTINCT FROM goal_value
       AND existing.level IS NOT DISTINCT FROM level_value
       AND existing.child_age_group IS NOT DISTINCT FROM (CASE WHEN payload->>'audience'='child' THEN payload->>'child_age_group' END)
       AND existing.parent_name IS NOT DISTINCT FROM (CASE WHEN payload->>'audience'='child' THEN btrim(payload->>'parent_name') END)
    THEN RETURN true; END IF;
    RAISE EXCEPTION 'Request ID already used' USING ERRCODE = '22023';
  END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended(phone_value,1));
  IF (SELECT count(*) FROM public.registrations WHERE phone=phone_value AND created_at > now()-interval '1 hour') >= 5 THEN
    RAISE EXCEPTION 'Please try again later' USING ERRCODE = 'P0001';
  END IF;
  INSERT INTO public.registrations(request_id,audience,direction,course,goal,level,child_age_group,preferred_time,name,parent_name,phone,email)
  VALUES(request_uuid,payload->>'audience',payload->>'direction',course_name,goal_value,level_value,
    CASE WHEN payload->>'audience'='child' THEN payload->>'child_age_group' END,
    payload->>'preferred_time',btrim(payload->>'name'),
    CASE WHEN payload->>'audience'='child' THEN btrim(payload->>'parent_name') END,phone_value,NULL);
  RETURN true;
END;
$function$;
REVOKE ALL ON FUNCTION registration_private.submit_registration(jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION registration_private.submit_registration(jsonb) TO anon, authenticated;
CREATE FUNCTION public.submit_registration(payload jsonb)
RETURNS boolean LANGUAGE sql SECURITY INVOKER SET search_path = ''
AS 'SELECT registration_private.submit_registration(payload)';
REVOKE ALL ON FUNCTION public.submit_registration(jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.submit_registration(jsonb) TO anon, authenticated;
NOTIFY pgrst, 'reload schema';

