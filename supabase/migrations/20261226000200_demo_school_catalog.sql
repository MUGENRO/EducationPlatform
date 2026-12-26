-- Replace the course catalog with the fictional demo school's courses and English goals.
-- Must match directions and englishGoals in lib/registration.ts (checked by tests/catalog.test.mjs).
-- Apply right before deploying the matching website: courses missing here are refused.
-- Validation, limits, ownership and grants are unchanged. Existing rows are not touched.
CREATE OR REPLACE FUNCTION registration_private.submit_registration(payload jsonb)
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
    ('german','Немецкий язык','language',ARRAY['adult','child','teen']),
    ('spanish','Испанский язык','language',ARRAY['adult','teen']),
    ('conversation','Разговорная практика','exam',ARRAY['adult','teen']),
    ('programming','Программирование','other',ARRAY['adult','teen']),
    ('design','Графический дизайн','other',ARRAY['adult','teen']),
    ('public-speaking','Ораторское мастерство','other',ARRAY['adult','teen']),
    ('marketing','Интернет-маркетинг','other',ARRAY['adult']),
    ('school-math','Школьная математика','other',ARRAY['child','teen']),
    ('robotics','Робототехника','other',ARRAY['child','teen']),
    ('art-studio','Творческая студия','other',ARRAY['child']),
    ('logic','Развитие логики','other',ARRAY['child'])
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
    IF NOT coalesce(goal_value = ANY(ARRAY['general','conversation','work','travel','school']),false) THEN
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
