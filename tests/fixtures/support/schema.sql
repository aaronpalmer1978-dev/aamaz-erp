-- SYNTHETIC LOCAL FIXTURE ONLY. Not an allocated ERP migration.
CREATE ROLE support_tenant NOLOGIN;
CREATE ROLE support_operator NOLOGIN;
CREATE SCHEMA support_local;
REVOKE ALL ON SCHEMA support_local FROM PUBLIC;
SET search_path = support_local, pg_catalog;

CREATE TABLE businesses(id uuid PRIMARY KEY, name text NOT NULL, active boolean NOT NULL DEFAULT true);
CREATE TABLE memberships(business_id uuid REFERENCES businesses(id), user_id uuid, role text NOT NULL CHECK(role IN ('owner','admin','staff')), active boolean NOT NULL DEFAULT true, PRIMARY KEY(business_id,user_id));
CREATE TABLE operators(id uuid PRIMARY KEY, kind text NOT NULL CHECK(kind IN ('agent','lead')), active boolean NOT NULL DEFAULT true);
CREATE TABLE articles(
 slug text PRIMARY KEY CHECK(slug ~ '^[a-z0-9-]{1,80}$'), title text NOT NULL CHECK(length(btrim(title)) BETWEEN 1 AND 160),
 summary text NOT NULL CHECK(length(btrim(summary)) BETWEEN 1 AND 300), body text NOT NULL CHECK(length(btrim(body)) BETWEEN 1 AND 10000),
 category text NOT NULL CHECK(category IN ('account','inventory','support')), published boolean NOT NULL DEFAULT false,
 updated_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE TABLE announcements(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), title text NOT NULL CHECK(length(btrim(title)) BETWEEN 1 AND 160),
 body text NOT NULL CHECK(length(btrim(body)) BETWEEN 1 AND 4000),
 status text NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','published','retracted')),
 version bigint NOT NULL DEFAULT 1, created_by uuid NOT NULL REFERENCES operators(id), published_by uuid REFERENCES operators(id),
 published_at timestamptz, created_at timestamptz NOT NULL DEFAULT clock_timestamp(), updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 CHECK(status<>'published' OR (published_at IS NOT NULL AND published_by IS NOT NULL))
);
CREATE TABLE announcement_events(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), announcement_id uuid NOT NULL REFERENCES announcements(id),
 actor_id uuid NOT NULL REFERENCES operators(id), action text NOT NULL CHECK(action IN ('created','published','retracted')),
 status text NOT NULL CHECK(status IN ('draft','published','retracted')), created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE TABLE announcement_retries(
 actor_id uuid NOT NULL REFERENCES operators(id), operation text NOT NULL, request_key text NOT NULL,
 payload jsonb NOT NULL, announcement_id uuid NOT NULL REFERENCES announcements(id),
 PRIMARY KEY(actor_id,operation,request_key)
);
CREATE TABLE tickets(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), business_id uuid NOT NULL REFERENCES businesses(id),
 requester_id uuid NOT NULL, subject text NOT NULL CHECK(length(btrim(subject)) BETWEEN 1 AND 160),
 category text NOT NULL CHECK(category IN ('help','bug','feature','access')),
 status text NOT NULL DEFAULT 'new' CHECK(status IN ('new','triaged','in_progress','waiting_customer','resolved','closed')),
 priority text NOT NULL DEFAULT 'p3' CHECK(priority IN ('p1','p2','p3','p4')),
 assigned_id uuid REFERENCES operators(id), version bigint NOT NULL DEFAULT 1,
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(), updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 UNIQUE(business_id,id), FOREIGN KEY(business_id,requester_id) REFERENCES memberships(business_id,user_id)
);
CREATE INDEX tickets_tenant_history ON tickets(business_id,requester_id,updated_at DESC,id);
CREATE INDEX tickets_operator_queue ON tickets(assigned_id,status,updated_at DESC,id);
CREATE TABLE messages(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), business_id uuid NOT NULL, ticket_id uuid NOT NULL,
 author_id uuid NOT NULL, author_kind text NOT NULL CHECK(author_kind IN ('tenant','operator')),
 visibility text NOT NULL CHECK(visibility IN ('customer','internal')),
 body text NOT NULL CHECK(length(btrim(body)) BETWEEN 1 AND 20000), created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 FOREIGN KEY(business_id,ticket_id) REFERENCES tickets(business_id,id),
 CHECK(author_kind='operator' OR visibility='customer')
);
CREATE TABLE events(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), business_id uuid NOT NULL, ticket_id uuid NOT NULL,
 actor_id uuid NOT NULL, actor_kind text NOT NULL, action text NOT NULL,
 visibility text NOT NULL CHECK(visibility IN ('customer','internal')), version bigint NOT NULL,
 details jsonb NOT NULL DEFAULT '{}', created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 FOREIGN KEY(business_id,ticket_id) REFERENCES tickets(business_id,id)
);
CREATE TABLE retries(
 actor_kind text NOT NULL, actor_id uuid NOT NULL, operation text NOT NULL, request_key text NOT NULL,
 payload jsonb NOT NULL, ticket_id uuid NOT NULL REFERENCES tickets(id), PRIMARY KEY(actor_kind,actor_id,operation,request_key)
);

CREATE FUNCTION actor() RETURNS uuid LANGUAGE sql STABLE SET search_path='' AS $$
 SELECT nullif(current_setting('support.actor',true),'')::uuid
$$;
CREATE FUNCTION operator_kind() RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT kind FROM support_local.operators WHERE id=support_local.actor() AND active
 AND current_setting('role')='support_operator'
$$;
CREATE FUNCTION tenant_role(b uuid) RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT m.role FROM support_local.memberships m JOIN support_local.businesses x ON x.id=m.business_id
 WHERE m.business_id=b AND m.user_id=support_local.actor() AND m.active AND x.active
 AND current_setting('role')='support_tenant'
$$;
CREATE FUNCTION active_tenant() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT EXISTS(SELECT 1 FROM support_local.memberships m JOIN support_local.businesses b ON b.id=m.business_id
 WHERE m.user_id=support_local.actor() AND m.active AND b.active AND current_setting('role')='support_tenant')
$$;
CREATE FUNCTION can_read(t uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT EXISTS(SELECT 1 FROM support_local.tickets x JOIN support_local.businesses b ON b.id=x.business_id AND b.active
 WHERE x.id=t AND (
 (support_local.tenant_role(x.business_id) IS NOT NULL AND (x.requester_id=support_local.actor() OR support_local.tenant_role(x.business_id)='owner'))
 OR (support_local.operator_kind() IS NOT NULL AND (x.assigned_id=support_local.actor() OR support_local.operator_kind()='lead'))))
$$;

ALTER TABLE tickets ENABLE ROW LEVEL SECURITY;
ALTER TABLE messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE events ENABLE ROW LEVEL SECURITY;
CREATE POLICY ticket_read ON tickets FOR SELECT USING(support_local.can_read(id));
CREATE POLICY message_read ON messages FOR SELECT USING(support_local.can_read(ticket_id) AND (visibility='customer' OR support_local.operator_kind() IS NOT NULL));
CREATE POLICY event_read ON events FOR SELECT USING(support_local.can_read(ticket_id) AND (visibility='customer' OR support_local.operator_kind() IS NOT NULL));
ALTER TABLE articles ENABLE ROW LEVEL SECURITY;
ALTER TABLE announcements ENABLE ROW LEVEL SECURITY;
ALTER TABLE announcement_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE announcement_retries ENABLE ROW LEVEL SECURITY;
CREATE POLICY article_published_read ON articles FOR SELECT USING(published AND (support_local.active_tenant() OR support_local.operator_kind() IS NOT NULL));
CREATE POLICY announcement_read ON announcements FOR SELECT USING(
 (status='published' AND (support_local.active_tenant() OR support_local.operator_kind() IS NOT NULL))
 OR support_local.operator_kind()='lead');

CREATE FUNCTION detail(t uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE result jsonb;
BEGIN
 SELECT to_jsonb(x) INTO result FROM support_local.tickets x WHERE id=t;
 IF result IS NULL THEN RAISE EXCEPTION 'Ticket unavailable' USING ERRCODE='P0002'; END IF;
 -- Private note counts, bodies and audit entries never enter the tenant projection.
 IF support_local.operator_kind() IS NULL THEN result := result - 'assigned_id'; END IF;
 RETURN result || jsonb_build_object(
 'messages',coalesce((SELECT jsonb_agg(to_jsonb(m) ORDER BY m.created_at,m.id) FROM support_local.messages m WHERE ticket_id=t),'[]'),
 'events',coalesce((SELECT jsonb_agg(to_jsonb(e) ORDER BY e.created_at,e.id) FROM support_local.events e WHERE ticket_id=t),'[]'));
END $$;

CREATE FUNCTION announcement_command(op text, a_id uuid, k text, p jsonb) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_actor uuid := support_local.actor(); prior support_local.announcement_retries; item support_local.announcements;
 next_status text; action_name text; result_id uuid;
BEGIN
 IF current_setting('role') <> 'support_operator' OR support_local.operator_kind() IS DISTINCT FROM 'lead' THEN
   RAISE EXCEPTION 'Lead operator required' USING ERRCODE='42501';
 END IF;
 IF op NOT IN ('create','publish','retract') OR jsonb_typeof(p) IS DISTINCT FROM 'object'
    OR k IS NULL OR length(k) NOT BETWEEN 1 AND 128 THEN
   RAISE EXCEPTION 'Invalid announcement command' USING ERRCODE='22023';
 END IF;
 IF (op='create' AND EXISTS(SELECT 1 FROM jsonb_object_keys(p) z WHERE NOT(z=ANY(ARRAY['title','body']))))
    OR (op<>'create' AND p <> '{}'::jsonb) THEN
   RAISE EXCEPTION 'Invalid announcement payload' USING ERRCODE='22023';
 END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(v_actor::text||op||k,0));
 SELECT * INTO prior FROM support_local.announcement_retries WHERE actor_id=v_actor AND operation=op AND request_key=k;
 IF FOUND THEN
   IF prior.payload IS DISTINCT FROM jsonb_build_object('id',a_id,'payload',p) THEN
     RAISE EXCEPTION 'Retry conflict' USING ERRCODE='23505';
   END IF;
   RETURN prior.announcement_id;
 END IF;
 IF op='create' THEN
   IF length(btrim(coalesce(p->>'title',''))) NOT BETWEEN 1 AND 160
      OR length(btrim(coalesce(p->>'body',''))) NOT BETWEEN 1 AND 4000 THEN
     RAISE EXCEPTION 'Invalid announcement content' USING ERRCODE='22023';
   END IF;
   INSERT INTO support_local.announcements(title,body,created_by) VALUES(btrim(p->>'title'),btrim(p->>'body'),v_actor) RETURNING * INTO item;
   next_status:='draft'; action_name:='created'; result_id:=item.id;
 ELSE
   SELECT * INTO item FROM support_local.announcements WHERE id=a_id FOR UPDATE;
   IF NOT FOUND THEN RAISE EXCEPTION 'Announcement unavailable' USING ERRCODE='P0002'; END IF;
   IF op='publish' AND item.status='draft' THEN
     UPDATE support_local.announcements SET status='published',published_by=v_actor,published_at=clock_timestamp(),
       version=version+1,updated_at=clock_timestamp() WHERE id=a_id RETURNING * INTO item;
     next_status:='published'; action_name:='published';
   ELSIF op='retract' AND item.status='published' THEN
     UPDATE support_local.announcements SET status='retracted',version=version+1,updated_at=clock_timestamp()
       WHERE id=a_id RETURNING * INTO item;
     next_status:='retracted'; action_name:='retracted';
   ELSE RAISE EXCEPTION 'Invalid announcement state' USING ERRCODE='23514';
   END IF;
   result_id:=item.id;
 END IF;
 INSERT INTO support_local.announcement_events(announcement_id,actor_id,action,status)
   VALUES(result_id,v_actor,action_name,next_status);
 INSERT INTO support_local.announcement_retries(actor_id,operation,request_key,payload,announcement_id)
   VALUES(v_actor,op,k,jsonb_build_object('id',a_id,'payload',p),result_id);
 RETURN result_id;
END $$;

REVOKE ALL ON FUNCTION support_local.announcement_command(text,uuid,text,jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION support_local.announcement_command(text,uuid,text,jsonb) TO support_operator;

CREATE FUNCTION command(op text,b uuid,t uuid,k text,p jsonb) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE a uuid := support_local.actor(); kind text; tr text; x support_local.tickets; prior support_local.retries;
 target text; vis text := 'customer'; action_name text; allowed text[]; expected bigint; dest uuid;
BEGIN
 kind := CASE current_setting('role') WHEN 'support_tenant' THEN 'tenant' WHEN 'support_operator' THEN 'operator' END;
 IF a IS NULL OR kind IS NULL OR (kind='operator' AND support_local.operator_kind() IS NULL)
 THEN RAISE EXCEPTION 'Identity denied' USING ERRCODE='42501'; END IF;
 IF k IS NULL OR length(k) NOT BETWEEN 1 AND 128 THEN RAISE EXCEPTION 'Retry key required' USING ERRCODE='22023'; END IF;
 -- Serializes a retry even before a ticket exists. No client SQL/actor input is accepted by HTTP.
 PERFORM pg_advisory_xact_lock(hashtextextended(kind||a::text||op||k,0));
 IF op='create' THEN
   tr:=support_local.tenant_role(b);
   IF kind<>'tenant' OR tr IS NULL THEN RAISE EXCEPTION 'Business denied' USING ERRCODE='42501'; END IF;
 ELSE
   SELECT * INTO x FROM support_local.tickets WHERE id=t AND business_id=b FOR UPDATE;
   IF NOT FOUND OR NOT support_local.can_read(t) THEN RAISE EXCEPTION 'Ticket unavailable' USING ERRCODE='P0002'; END IF;
 END IF;
 SELECT * INTO prior FROM support_local.retries WHERE actor_kind=kind AND actor_id=a AND operation=op AND request_key=k;
 IF FOUND THEN
   IF prior.payload IS DISTINCT FROM jsonb_build_object('b',b,'t',t,'p',p) THEN RAISE EXCEPTION 'Retry conflict' USING ERRCODE='23505'; END IF;
   IF NOT support_local.can_read(prior.ticket_id) THEN RAISE EXCEPTION 'Ticket unavailable' USING ERRCODE='P0002'; END IF;
   RETURN prior.ticket_id;
 END IF;
 allowed := CASE op WHEN 'create' THEN ARRAY['subject','category','body'] WHEN 'message' THEN ARRAY['body','version']
 WHEN 'note' THEN ARRAY['body','version'] WHEN 'assign' THEN ARRAY['operator_id','version']
 WHEN 'transition' THEN ARRAY['status','reason','priority','version'] ELSE ARRAY[]::text[] END;
 IF op NOT IN ('create','message','note','assign','transition') OR jsonb_typeof(p)<>'object' OR EXISTS(SELECT 1 FROM jsonb_object_keys(p) z WHERE NOT(z=ANY(allowed)))
 THEN RAISE EXCEPTION 'Invalid command' USING ERRCODE='22023'; END IF;
 IF op<>'create' THEN
   expected := (p->>'version')::bigint;
   IF expected IS NULL OR expected<>x.version THEN RAISE EXCEPTION 'Version conflict' USING ERRCODE='23505'; END IF;
 END IF;
 IF op='create' THEN
   INSERT INTO support_local.tickets(business_id,requester_id,subject,category) VALUES(b,a,p->>'subject',p->>'category') RETURNING * INTO x;
   INSERT INTO support_local.messages(business_id,ticket_id,author_id,author_kind,visibility,body) VALUES(b,x.id,a,kind,'customer',p->>'body');
   action_name:='created';
 ELSIF op IN ('message','note') THEN
   IF x.status IN ('resolved','closed') THEN RAISE EXCEPTION 'Reopen before replying' USING ERRCODE='22023'; END IF;
   IF op='note' THEN
     IF kind<>'operator' THEN RAISE EXCEPTION 'Operator only' USING ERRCODE='42501'; END IF;
     vis:='internal';
   END IF;
   INSERT INTO support_local.messages(business_id,ticket_id,author_id,author_kind,visibility,body) VALUES(b,t,a,kind,vis,p->>'body');
   -- Internal actions never advance customer-visible version/history or timestamps.
   IF op='message' AND kind='tenant' AND x.status='waiting_customer' THEN x.status:='in_progress'; END IF;
   action_name:=CASE op WHEN 'note' THEN 'noted' ELSE 'replied' END;
 ELSIF op='assign' THEN
   IF support_local.operator_kind() IS DISTINCT FROM 'lead' THEN RAISE EXCEPTION 'Lead only' USING ERRCODE='42501'; END IF;
   dest:=(p->>'operator_id')::uuid;
   IF NOT EXISTS(SELECT 1 FROM support_local.operators WHERE id=dest AND active) THEN RAISE EXCEPTION 'Operator unavailable' USING ERRCODE='22023'; END IF;
   x.assigned_id:=dest; action_name:='assigned'; vis:='internal';
 ELSIF op='transition' THEN
   target:=p->>'status';
   IF length(btrim(coalesce(p->>'reason',''))) NOT BETWEEN 3 AND 2000 THEN RAISE EXCEPTION 'Reason required' USING ERRCODE='22023'; END IF;
   IF kind='tenant' THEN
     IF p ? 'priority' OR NOT ((x.status='resolved' AND target='closed') OR (x.status IN ('resolved','closed') AND target='triaged'))
     THEN RAISE EXCEPTION 'Transition denied' USING ERRCODE='42501'; END IF;
   ELSE
     IF NOT ((x.status='new' AND target='triaged') OR (x.status IN ('triaged','waiting_customer') AND target='in_progress')
       OR (x.status='in_progress' AND target='waiting_customer') OR (x.status IN ('triaged','in_progress','waiting_customer') AND target='resolved')
       OR (x.status='resolved' AND target='closed') OR (x.status IN ('resolved','closed') AND target='triaged'))
     THEN RAISE EXCEPTION 'Invalid transition' USING ERRCODE='22023'; END IF;
     IF p ? 'priority' THEN x.priority:=p->>'priority'; END IF;
   END IF;
   x.status:=target; action_name:='status_changed';
   INSERT INTO support_local.messages(business_id,ticket_id,author_id,author_kind,visibility,body) VALUES(b,t,a,kind,'customer',p->>'reason');
 END IF;
 IF op NOT IN ('create','note') THEN
   UPDATE support_local.tickets SET status=x.status,priority=x.priority,assigned_id=x.assigned_id,
   version=version+1,updated_at=clock_timestamp() WHERE id=x.id RETURNING * INTO x;
 END IF;
 INSERT INTO support_local.events(business_id,ticket_id,actor_id,actor_kind,action,visibility,version,details)
 VALUES(b,x.id,a,kind,action_name,vis,x.version,
   CASE WHEN op='assign' THEN jsonb_build_object('assigned_id',x.assigned_id) ELSE jsonb_build_object('status',x.status) END);
 INSERT INTO support_local.retries VALUES(kind,a,op,k,jsonb_build_object('b',b,'t',t,'p',p),x.id);
 RETURN x.id;
END $$;

REVOKE ALL ON ALL TABLES IN SCHEMA support_local FROM PUBLIC,support_tenant,support_operator;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA support_local FROM PUBLIC;
GRANT USAGE ON SCHEMA support_local TO support_tenant,support_operator;
GRANT SELECT ON tickets,messages,events,articles,announcements TO support_tenant,support_operator;
REVOKE ALL ON announcement_events,announcement_retries FROM PUBLIC,support_tenant,support_operator;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA support_local TO support_tenant,support_operator;
-- These NOLOGIN roles are used only by the trusted local adapter after token verification.
-- They have no privileges on business memberships, operator registry, retry bodies or ERP tables.
