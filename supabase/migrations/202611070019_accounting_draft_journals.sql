-- AAMAZ ERP P6a: configurable account catalog and balanced draft journals.
-- This migration deliberately creates no posting function or posted state.
BEGIN;

CREATE TABLE public.business_accounting_accounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE RESTRICT,
  account_code text NOT NULL CHECK (
    account_code = upper(btrim(account_code))
    AND account_code ~ '^[A-Z0-9][A-Z0-9._/-]{0,31}$'
  ),
  account_name text NOT NULL CHECK (
    account_name = btrim(account_name) AND length(account_name) BETWEEN 1 AND 120
  ),
  account_type text NOT NULL CHECK (
    account_type IN ('asset','liability','equity','revenue','expense')
  ),
  idempotency_key text NOT NULL CHECK (
    idempotency_key = btrim(idempotency_key) AND length(idempotency_key) BETWEEN 1 AND 120
  ),
  request_fingerprint text NOT NULL CHECK (request_fingerprint ~ '^[0-9a-f]{32}$'),
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (business_id, id),
  UNIQUE (business_id, idempotency_key)
);
CREATE UNIQUE INDEX idx_business_accounting_accounts_code
  ON public.business_accounting_accounts(business_id, account_code);
CREATE INDEX idx_business_accounting_accounts_name
  ON public.business_accounting_accounts(business_id, lower(account_name));

CREATE TABLE public.business_journal_drafts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE RESTRICT,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','voided')),
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  voided_by uuid,
  voided_at timestamptz,
  void_reason text,
  void_idempotency_key text,
  void_request_fingerprint text,
  UNIQUE (business_id, id),
  CHECK (
    (status = 'draft' AND voided_by IS NULL AND voided_at IS NULL AND void_reason IS NULL
      AND void_idempotency_key IS NULL AND void_request_fingerprint IS NULL)
    OR
    (status = 'voided' AND voided_by IS NOT NULL AND voided_at IS NOT NULL
      AND void_reason IS NOT NULL AND void_idempotency_key IS NOT NULL
      AND void_request_fingerprint ~ '^[0-9a-f]{32}$')
  )
);
CREATE UNIQUE INDEX idx_business_journal_void_idempotency
  ON public.business_journal_drafts(business_id, void_idempotency_key)
  WHERE void_idempotency_key IS NOT NULL;

CREATE TABLE public.business_journal_draft_versions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL,
  journal_draft_id uuid NOT NULL,
  revision integer NOT NULL CHECK (revision >= 1),
  previous_version_id uuid,
  journal_date date NOT NULL,
  memo text NOT NULL CHECK (memo = btrim(memo) AND length(memo) BETWEEN 1 AND 500),
  external_reference text CHECK (
    external_reference IS NULL OR (external_reference = btrim(external_reference) AND length(external_reference) <= 120)
  ),
  currency_code text NOT NULL CHECK (currency_code ~ '^[A-Z]{3}$'),
  line_count integer NOT NULL CHECK (line_count BETWEEN 2 AND 100),
  total_debits numeric(18,2) NOT NULL CHECK (total_debits > 0),
  total_credits numeric(18,2) NOT NULL CHECK (total_credits > 0),
  idempotency_key text NOT NULL CHECK (
    idempotency_key = btrim(idempotency_key) AND length(idempotency_key) BETWEEN 1 AND 120
  ),
  request_fingerprint text NOT NULL CHECK (request_fingerprint ~ '^[0-9a-f]{32}$'),
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (business_id, id),
  UNIQUE (business_id, journal_draft_id, revision),
  UNIQUE (business_id, idempotency_key),
  FOREIGN KEY (business_id, journal_draft_id)
    REFERENCES public.business_journal_drafts(business_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (business_id, previous_version_id)
    REFERENCES public.business_journal_draft_versions(business_id, id) ON DELETE RESTRICT,
  CHECK (total_debits = total_credits)
);
CREATE INDEX idx_business_journal_versions_latest
  ON public.business_journal_draft_versions(business_id, journal_draft_id, revision DESC);

CREATE TABLE public.business_journal_draft_lines (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL,
  journal_draft_version_id uuid NOT NULL,
  line_number integer NOT NULL CHECK (line_number BETWEEN 1 AND 100),
  account_id uuid NOT NULL,
  description text CHECK (description IS NULL OR (description = btrim(description) AND length(description) <= 200)),
  debit_amount numeric(18,2) NOT NULL DEFAULT 0 CHECK (debit_amount >= 0),
  credit_amount numeric(18,2) NOT NULL DEFAULT 0 CHECK (credit_amount >= 0),
  UNIQUE (business_id, journal_draft_version_id, line_number),
  FOREIGN KEY (business_id, journal_draft_version_id)
    REFERENCES public.business_journal_draft_versions(business_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (business_id, account_id)
    REFERENCES public.business_accounting_accounts(business_id, id) ON DELETE RESTRICT,
  CHECK (
    (debit_amount > 0 AND credit_amount = 0)
    OR (credit_amount > 0 AND debit_amount = 0)
  )
);
CREATE INDEX idx_business_journal_lines_version
  ON public.business_journal_draft_lines(business_id, journal_draft_version_id, line_number);

CREATE FUNCTION public.aamaz_reject_accounting_history_mutation()
RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  RAISE EXCEPTION 'Accounting draft history is immutable; save a new version'
    USING ERRCODE = '42501';
END;
$$;
CREATE TRIGGER trg_business_journal_versions_immutable
BEFORE UPDATE OR DELETE ON public.business_journal_draft_versions
FOR EACH ROW EXECUTE FUNCTION public.aamaz_reject_accounting_history_mutation();
CREATE TRIGGER trg_business_journal_lines_immutable
BEFORE UPDATE OR DELETE ON public.business_journal_draft_lines
FOR EACH ROW EXECUTE FUNCTION public.aamaz_reject_accounting_history_mutation();

CREATE FUNCTION public.aamaz_protect_journal_draft_identity()
RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  IF NEW.id IS DISTINCT FROM OLD.id
     OR NEW.business_id IS DISTINCT FROM OLD.business_id
     OR NEW.created_by IS DISTINCT FROM OLD.created_by
     OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
    RAISE EXCEPTION 'Journal draft identity is immutable' USING ERRCODE = '42501';
  END IF;
  IF OLD.status <> 'draft' OR NEW.status <> 'voided'
     OR NEW.voided_by IS NULL OR NEW.voided_at IS NULL
     OR NEW.void_reason IS NULL OR NEW.void_idempotency_key IS NULL
     OR NEW.void_request_fingerprint IS NULL THEN
    RAISE EXCEPTION 'Draft journals may only be voided once' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER trg_business_journal_draft_identity
BEFORE UPDATE ON public.business_journal_drafts
FOR EACH ROW EXECUTE FUNCTION public.aamaz_protect_journal_draft_identity();
CREATE TRIGGER trg_business_journal_draft_no_delete
BEFORE DELETE ON public.business_journal_drafts
FOR EACH ROW EXECUTE FUNCTION public.aamaz_reject_accounting_history_mutation();

CREATE FUNCTION public.aamaz_create_accounting_account(
  p_business_id uuid,
  p_account_code text,
  p_account_name text,
  p_account_type text,
  p_idempotency_key text
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_actor uuid := (SELECT auth.uid());
  v_code text := upper(btrim(coalesce(p_account_code,'')));
  v_name text := btrim(coalesce(p_account_name,''));
  v_key text := btrim(coalesce(p_idempotency_key,''));
  v_fingerprint text;
  v_existing public.business_accounting_accounts%ROWTYPE;
  v_account_id uuid;
BEGIN
  IF v_actor IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.business_memberships m
    JOIN public.businesses b ON b.id = m.business_id
    WHERE m.business_id = p_business_id AND m.user_id = v_actor
      AND m.is_active = true AND b.is_active = true
  ) THEN
    RAISE EXCEPTION 'Active business membership required' USING ERRCODE = '42501';
  END IF;
  IF NOT public.aamaz_has_module_view_access(p_business_id, 'finance_accounting')
     OR NOT public.aamaz_has_module_action_access(p_business_id, 'finance_accounting', 'create') THEN
    RAISE EXCEPTION 'Accounting create permission required' USING ERRCODE = '42501';
  END IF;
  IF v_code !~ '^[A-Z0-9][A-Z0-9._/-]{0,31}$'
     OR length(v_name) NOT BETWEEN 1 AND 120
     OR p_account_type IS NULL
     OR p_account_type NOT IN ('asset','liability','equity','revenue','expense')
     OR length(v_key) NOT BETWEEN 1 AND 120 THEN
    RAISE EXCEPTION 'Invalid accounting account' USING ERRCODE = '22023';
  END IF;

  v_fingerprint := md5(jsonb_build_object(
    'account_code',v_code,'account_name',v_name,'account_type',p_account_type
  )::text);
  PERFORM pg_advisory_xact_lock(hashtextextended(p_business_id::text || ':account:' || v_key, 0));
  SELECT * INTO v_existing FROM public.business_accounting_accounts
  WHERE business_id = p_business_id AND idempotency_key = v_key;
  IF FOUND THEN
    IF v_existing.request_fingerprint IS DISTINCT FROM v_fingerprint THEN
      RAISE EXCEPTION 'Account idempotency key was used for different content' USING ERRCODE = '22023';
    END IF;
    RETURN jsonb_build_object('account',jsonb_build_object(
      'id',v_existing.id,'account_code',v_existing.account_code,
      'account_name',v_existing.account_name,'account_type',v_existing.account_type
    ),'replayed',true);
  END IF;

  INSERT INTO public.business_accounting_accounts(
    business_id,account_code,account_name,account_type,idempotency_key,request_fingerprint,created_by
  ) VALUES (
    p_business_id,v_code,v_name,p_account_type,v_key,v_fingerprint,v_actor
  ) RETURNING id INTO v_account_id;
  INSERT INTO public.business_audit_events(
    business_id,actor_user_id,entity_type,entity_id,action,details
  ) VALUES (
    p_business_id,v_actor,'accounting_account',v_account_id,'account_created',
    jsonb_build_object('changed_fields',jsonb_build_array('account_code','account_name','account_type'))
  );
  RETURN jsonb_build_object('account',jsonb_build_object(
    'id',v_account_id,'account_code',v_code,'account_name',v_name,'account_type',p_account_type
  ),'replayed',false);
END;
$$;

CREATE FUNCTION public.aamaz_save_journal_draft(
  p_business_id uuid,
  p_journal_draft_id uuid,
  p_idempotency_key text,
  p_journal_date date,
  p_memo text,
  p_external_reference text,
  p_lines jsonb
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_actor uuid := (SELECT auth.uid());
  v_key text := btrim(coalesce(p_idempotency_key,''));
  v_memo text := btrim(coalesce(p_memo,''));
  v_reference text := nullif(btrim(coalesce(p_external_reference,'')),'');
  v_action text := CASE WHEN p_journal_draft_id IS NULL THEN 'create' ELSE 'edit' END;
  v_currency text;
  v_fingerprint text;
  v_existing public.business_journal_draft_versions%ROWTYPE;
  v_draft public.business_journal_drafts%ROWTYPE;
  v_journal_id uuid := p_journal_draft_id;
  v_version_id uuid;
  v_previous_version_id uuid;
  v_revision integer;
  v_line jsonb;
  v_account_id uuid;
  v_description text;
  v_debit_text text;
  v_credit_text text;
  v_debit numeric;
  v_credit numeric;
  v_total_debits numeric(18,2) := 0;
  v_total_credits numeric(18,2) := 0;
  v_line_count integer;
  v_line_number integer := 0;
BEGIN
  IF v_actor IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.business_memberships m
    JOIN public.businesses b ON b.id = m.business_id
    WHERE m.business_id = p_business_id AND m.user_id = v_actor
      AND m.is_active = true AND b.is_active = true
  ) THEN
    RAISE EXCEPTION 'Active business membership required' USING ERRCODE = '42501';
  END IF;
  IF NOT public.aamaz_has_module_view_access(p_business_id, 'finance_accounting')
     OR NOT public.aamaz_has_module_action_access(p_business_id, 'finance_accounting', v_action) THEN
    RAISE EXCEPTION 'Accounting draft permission required' USING ERRCODE = '42501';
  END IF;
  IF p_journal_date IS NULL OR length(v_memo) NOT BETWEEN 1 AND 500
     OR coalesce(length(v_reference),0) > 120
     OR length(v_key) NOT BETWEEN 1 AND 120
     OR jsonb_typeof(p_lines) IS DISTINCT FROM 'array' THEN
    RAISE EXCEPTION 'Invalid journal draft' USING ERRCODE = '22023';
  END IF;
  v_line_count := jsonb_array_length(p_lines);
  IF v_line_count NOT BETWEEN 2 AND 100 THEN
    RAISE EXCEPTION 'Journal requires between two and one hundred lines' USING ERRCODE = '22023';
  END IF;
  SELECT currency_code INTO v_currency FROM public.businesses
  WHERE id = p_business_id AND is_active = true;
  IF NOT FOUND THEN RAISE EXCEPTION 'Active business not found' USING ERRCODE = 'P0002'; END IF;

  v_fingerprint := md5(jsonb_build_object(
    'journal_draft_id',p_journal_draft_id,'journal_date',p_journal_date,
    'memo',v_memo,'external_reference',v_reference,'currency_code',v_currency,'lines',p_lines
  )::text);
  PERFORM pg_advisory_xact_lock(hashtextextended(p_business_id::text || ':journal:' || v_key, 0));
  SELECT * INTO v_existing FROM public.business_journal_draft_versions
  WHERE business_id = p_business_id AND idempotency_key = v_key;
  IF FOUND THEN
    IF v_existing.request_fingerprint IS DISTINCT FROM v_fingerprint
       OR (p_journal_draft_id IS NULL AND v_existing.revision <> 1)
       OR (p_journal_draft_id IS NOT NULL AND v_existing.journal_draft_id IS DISTINCT FROM p_journal_draft_id) THEN
      RAISE EXCEPTION 'Journal idempotency key was used for different content' USING ERRCODE = '22023';
    END IF;
    RETURN jsonb_build_object('journal_draft_id',v_existing.journal_draft_id,
      'version_id',v_existing.id,'revision',v_existing.revision,
      'total_debits',v_existing.total_debits::text,'total_credits',v_existing.total_credits::text,
      'replayed',true);
  END IF;

  IF p_journal_draft_id IS NULL THEN
    INSERT INTO public.business_journal_drafts(business_id,created_by)
    VALUES (p_business_id,v_actor) RETURNING id INTO v_journal_id;
    v_revision := 1;
  ELSE
    SELECT * INTO v_draft FROM public.business_journal_drafts
    WHERE business_id = p_business_id AND id = p_journal_draft_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Journal draft not found' USING ERRCODE = 'P0002'; END IF;
    IF v_draft.status <> 'draft' THEN RAISE EXCEPTION 'Only draft journals can be revised' USING ERRCODE = '55000'; END IF;
    SELECT id,revision INTO v_previous_version_id,v_revision
    FROM public.business_journal_draft_versions
    WHERE business_id = p_business_id AND journal_draft_id = p_journal_draft_id
    ORDER BY revision DESC LIMIT 1;
    IF NOT FOUND THEN RAISE EXCEPTION 'Journal draft history is invalid' USING ERRCODE = '55000'; END IF;
    v_revision := v_revision + 1;
  END IF;

  -- Validate all lines and totals before storing any version content.
  FOR v_line IN SELECT value FROM jsonb_array_elements(p_lines) LOOP
    IF jsonb_typeof(v_line) IS DISTINCT FROM 'object'
       OR nullif(btrim(v_line->>'account_id'),'') IS NULL
       OR nullif(btrim(v_line->>'debit_amount'),'') IS NULL
       OR nullif(btrim(v_line->>'credit_amount'),'') IS NULL
       OR (v_line - 'account_id' - 'description' - 'debit_amount' - 'credit_amount') <> '{}'::jsonb
       OR (v_line ? 'description' AND jsonb_typeof(v_line->'description') NOT IN ('string','null')) THEN
      RAISE EXCEPTION 'Invalid journal line shape' USING ERRCODE = '22023';
    END IF;
    IF v_line->>'account_id' !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
      RAISE EXCEPTION 'Invalid account reference' USING ERRCODE = '22023';
    END IF;
    v_account_id := (v_line->>'account_id')::uuid;
    IF NOT EXISTS (
      SELECT 1 FROM public.business_accounting_accounts a
      WHERE a.business_id = p_business_id AND a.id = v_account_id
    ) THEN RAISE EXCEPTION 'Account does not belong to this business' USING ERRCODE = '42501'; END IF;
    v_debit_text := v_line->>'debit_amount';
    v_credit_text := v_line->>'credit_amount';
    IF v_debit_text !~ '^(0|[1-9][0-9]{0,15})(\.[0-9]{1,2})?$'
       OR v_credit_text !~ '^(0|[1-9][0-9]{0,15})(\.[0-9]{1,2})?$' THEN
      RAISE EXCEPTION 'Journal amounts must be non-negative decimal values to the cent' USING ERRCODE = '22023';
    END IF;
    v_debit := v_debit_text::numeric;
    v_credit := v_credit_text::numeric;
    IF (v_debit > 0 AND v_credit > 0) OR (v_debit = 0 AND v_credit = 0) THEN
      RAISE EXCEPTION 'Each journal line must contain one positive debit or credit' USING ERRCODE = '22023';
    END IF;
    v_total_debits := v_total_debits + v_debit;
    v_total_credits := v_total_credits + v_credit;
    IF v_total_debits > 9999999999999999.99 OR v_total_credits > 9999999999999999.99 THEN
      RAISE EXCEPTION 'Journal total exceeds supported precision' USING ERRCODE = '22003';
    END IF;
  END LOOP;
  IF v_total_debits <= 0 OR v_total_debits <> v_total_credits THEN
    RAISE EXCEPTION 'Draft journal debits and credits must balance exactly' USING ERRCODE = '23514';
  END IF;

  INSERT INTO public.business_journal_draft_versions(
    business_id,journal_draft_id,revision,previous_version_id,journal_date,memo,
    external_reference,currency_code,line_count,total_debits,total_credits,
    idempotency_key,request_fingerprint,created_by
  ) VALUES (
    p_business_id,v_journal_id,v_revision,v_previous_version_id,p_journal_date,v_memo,
    v_reference,v_currency,v_line_count,v_total_debits,v_total_credits,
    v_key,v_fingerprint,v_actor
  ) RETURNING id INTO v_version_id;

  FOR v_line IN SELECT value FROM jsonb_array_elements(p_lines) LOOP
    v_line_number := v_line_number + 1;
    v_description := nullif(btrim(coalesce(v_line->>'description','')),'');
    IF coalesce(length(v_description),0) > 200 THEN
      RAISE EXCEPTION 'Journal line description is too long' USING ERRCODE = '22023';
    END IF;
    v_account_id := (v_line->>'account_id')::uuid;
    INSERT INTO public.business_journal_draft_lines(
      business_id,journal_draft_version_id,line_number,account_id,description,debit_amount,credit_amount
    ) VALUES (
      p_business_id,v_version_id,v_line_number,v_account_id,v_description,
      (v_line->>'debit_amount')::numeric,(v_line->>'credit_amount')::numeric
    );
  END LOOP;

  INSERT INTO public.business_audit_events(
    business_id,actor_user_id,entity_type,entity_id,action,details
  ) VALUES (
    p_business_id,v_actor,'journal_draft',v_journal_id,
    CASE WHEN v_revision = 1 THEN 'journal_draft_created' ELSE 'journal_draft_revised' END,
    jsonb_build_object('changed_fields',jsonb_build_array(
      'journal_date','memo','external_reference','lines','total_debits','total_credits'
    ),'revision',v_revision,'currency_code',v_currency)
  );
  RETURN jsonb_build_object('journal_draft_id',v_journal_id,'version_id',v_version_id,
    'revision',v_revision,'line_count',v_line_count,'currency_code',v_currency,
    'total_debits',v_total_debits::text,'total_credits',v_total_credits::text,'replayed',false);
END;
$$;

CREATE FUNCTION public.aamaz_void_journal_draft(
  p_business_id uuid,
  p_journal_draft_id uuid,
  p_reason text,
  p_idempotency_key text
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_actor uuid := (SELECT auth.uid());
  v_draft public.business_journal_drafts%ROWTYPE;
  v_reason text := btrim(coalesce(p_reason,''));
  v_key text := btrim(coalesce(p_idempotency_key,''));
  v_fingerprint text;
BEGIN
  IF v_actor IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.business_memberships m
    JOIN public.businesses b ON b.id = m.business_id
    WHERE m.business_id = p_business_id AND m.user_id = v_actor
      AND m.is_active = true AND b.is_active = true
  ) THEN RAISE EXCEPTION 'Active business membership required' USING ERRCODE = '42501'; END IF;
  IF NOT public.aamaz_has_module_view_access(p_business_id,'finance_accounting')
     OR NOT public.aamaz_has_module_action_access(p_business_id,'finance_accounting','delete') THEN
    RAISE EXCEPTION 'Accounting draft void permission required' USING ERRCODE = '42501';
  END IF;
  IF p_journal_draft_id IS NULL OR length(v_reason) NOT BETWEEN 1 AND 500
     OR length(v_key) NOT BETWEEN 1 AND 120 THEN
    RAISE EXCEPTION 'Invalid journal void request' USING ERRCODE = '22023';
  END IF;
  v_fingerprint := md5(jsonb_build_object('journal_draft_id',p_journal_draft_id,'reason',v_reason)::text);
  PERFORM pg_advisory_xact_lock(hashtextextended(p_business_id::text || ':journal-void:' || v_key, 0));
  SELECT * INTO v_draft FROM public.business_journal_drafts
  WHERE business_id = p_business_id AND id = p_journal_draft_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Journal draft not found' USING ERRCODE = 'P0002'; END IF;
  IF v_draft.status = 'voided' THEN
    IF v_draft.void_idempotency_key = v_key AND v_draft.void_request_fingerprint = v_fingerprint THEN
      RETURN jsonb_build_object('journal_draft_id',v_draft.id,'status','voided','replayed',true);
    END IF;
    RAISE EXCEPTION 'Journal draft has already been voided' USING ERRCODE = '55000';
  END IF;
  UPDATE public.business_journal_drafts SET status='voided',voided_by=v_actor,
    voided_at=statement_timestamp(),void_reason=v_reason,void_idempotency_key=v_key,
    void_request_fingerprint=v_fingerprint
  WHERE business_id=p_business_id AND id=p_journal_draft_id;
  INSERT INTO public.business_audit_events(
    business_id,actor_user_id,entity_type,entity_id,action,details
  ) VALUES (
    p_business_id,v_actor,'journal_draft',p_journal_draft_id,'journal_draft_voided',
    jsonb_build_object('changed_fields',jsonb_build_array('status','void_reason'))
  );
  RETURN jsonb_build_object('journal_draft_id',p_journal_draft_id,'status','voided','replayed',false);
END;
$$;

CREATE FUNCTION public.aamaz_list_accounting_drafts(p_business_id uuid, p_limit integer DEFAULT 50)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_actor uuid := (SELECT auth.uid());
BEGIN
  IF v_actor IS NULL OR NOT public.aamaz_has_module_view_access(p_business_id,'finance_accounting') THEN
    RAISE EXCEPTION 'Accounting view permission required' USING ERRCODE = '42501';
  END IF;
  IF p_limit NOT BETWEEN 1 AND 100 THEN RAISE EXCEPTION 'Invalid list limit' USING ERRCODE = '22023'; END IF;
  RETURN jsonb_build_object(
    'accounts',coalesce((
      SELECT jsonb_agg(jsonb_build_object(
        'id',a.id,'account_code',a.account_code,'account_name',a.account_name,
        'account_type',a.account_type,'created_at',a.created_at
      ) ORDER BY a.account_code)
      FROM public.business_accounting_accounts a WHERE a.business_id=p_business_id
    ),'[]'::jsonb),
    'drafts',coalesce((
      SELECT jsonb_agg(x.payload ORDER BY x.journal_date DESC,x.version_created_at DESC)
      FROM (
        SELECT jsonb_build_object(
          'id',j.id,'status',j.status,'created_at',j.created_at,
          'revision',v.revision,'version_id',v.id,'journal_date',v.journal_date,
          'memo',v.memo,'external_reference',v.external_reference,
          'currency_code',v.currency_code,'line_count',v.line_count,
          'total_debits',v.total_debits::text,'total_credits',v.total_credits::text
        ) AS payload,v.journal_date,v.created_at AS version_created_at
        FROM public.business_journal_drafts j
        JOIN LATERAL (
          SELECT ver.* FROM public.business_journal_draft_versions ver
          WHERE ver.business_id=j.business_id AND ver.journal_draft_id=j.id
          ORDER BY ver.revision DESC LIMIT 1
        ) v ON true
        WHERE j.business_id=p_business_id
        ORDER BY v.journal_date DESC,v.created_at DESC
        LIMIT p_limit
      ) x
    ),'[]'::jsonb)
  );
END;
$$;

CREATE FUNCTION public.aamaz_get_accounting_draft(p_business_id uuid, p_journal_draft_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_actor uuid := (SELECT auth.uid());
  v_result jsonb;
BEGIN
  IF v_actor IS NULL OR NOT public.aamaz_has_module_view_access(p_business_id,'finance_accounting') THEN
    RAISE EXCEPTION 'Accounting view permission required' USING ERRCODE = '42501';
  END IF;
  SELECT jsonb_build_object(
    'id',j.id,'status',j.status,'created_at',j.created_at,
    'voided_at',j.voided_at,'void_reason',j.void_reason,
    'versions',coalesce((
      SELECT jsonb_agg(jsonb_build_object(
        'id',v.id,'revision',v.revision,'previous_version_id',v.previous_version_id,
        'journal_date',v.journal_date,'memo',v.memo,'external_reference',v.external_reference,
        'currency_code',v.currency_code,'line_count',v.line_count,
        'total_debits',v.total_debits::text,'total_credits',v.total_credits::text,
        'created_at',v.created_at,
        'lines',coalesce((
          SELECT jsonb_agg(jsonb_build_object(
            'line_number',l.line_number,'account_id',l.account_id,
            'account_code',a.account_code,'account_name',a.account_name,
            'description',l.description,'debit_amount',l.debit_amount::text,
            'credit_amount',l.credit_amount::text
          ) ORDER BY l.line_number)
          FROM public.business_journal_draft_lines l
          JOIN public.business_accounting_accounts a
            ON a.business_id=l.business_id AND a.id=l.account_id
          WHERE l.business_id=v.business_id AND l.journal_draft_version_id=v.id
        ),'[]'::jsonb)
      ) ORDER BY v.revision DESC)
      FROM public.business_journal_draft_versions v
      WHERE v.business_id=j.business_id AND v.journal_draft_id=j.id
    ),'[]'::jsonb)
  ) INTO v_result
  FROM public.business_journal_drafts j
  WHERE j.business_id=p_business_id AND j.id=p_journal_draft_id;
  IF v_result IS NULL THEN RAISE EXCEPTION 'Journal draft not found' USING ERRCODE = 'P0002'; END IF;
  RETURN v_result;
END;
$$;

ALTER TABLE public.business_accounting_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.business_journal_drafts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.business_journal_draft_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.business_journal_draft_lines ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.business_accounting_accounts,public.business_journal_drafts,
  public.business_journal_draft_versions,public.business_journal_draft_lines FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.business_accounting_accounts,public.business_journal_drafts,
  public.business_journal_draft_versions,public.business_journal_draft_lines TO authenticated;

CREATE POLICY accounting_accounts_read ON public.business_accounting_accounts
  FOR SELECT TO authenticated USING (public.aamaz_has_module_view_access(business_id,'finance_accounting'));
CREATE POLICY journal_drafts_read ON public.business_journal_drafts
  FOR SELECT TO authenticated USING (public.aamaz_has_module_view_access(business_id,'finance_accounting'));
CREATE POLICY journal_versions_read ON public.business_journal_draft_versions
  FOR SELECT TO authenticated USING (public.aamaz_has_module_view_access(business_id,'finance_accounting'));
CREATE POLICY journal_lines_read ON public.business_journal_draft_lines
  FOR SELECT TO authenticated USING (public.aamaz_has_module_view_access(business_id,'finance_accounting'));

REVOKE ALL ON FUNCTION public.aamaz_reject_accounting_history_mutation() FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.aamaz_protect_journal_draft_identity() FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.aamaz_create_accounting_account(uuid,text,text,text,text) FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.aamaz_save_journal_draft(uuid,uuid,text,date,text,text,jsonb) FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.aamaz_void_journal_draft(uuid,uuid,text,text) FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.aamaz_list_accounting_drafts(uuid,integer) FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.aamaz_get_accounting_draft(uuid,uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.aamaz_create_accounting_account(uuid,text,text,text,text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.aamaz_save_journal_draft(uuid,uuid,text,date,text,text,jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.aamaz_void_journal_draft(uuid,uuid,text,text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.aamaz_list_accounting_drafts(uuid,integer) TO authenticated;
GRANT EXECUTE ON FUNCTION public.aamaz_get_accounting_draft(uuid,uuid) TO authenticated;

COMMENT ON TABLE public.business_accounting_accounts IS
  'User-configured tenant chart entries. No default account codes are seeded; account codes remain a business decision.';
COMMENT ON TABLE public.business_journal_drafts IS
  'Draft-only journal aggregates. The allowed status has no posted state and does not affect balances or reports.';
COMMENT ON TABLE public.business_journal_draft_versions IS
  'Immutable, balanced-to-the-cent journal draft versions. No posting or account balance effect.';
COMMENT ON TABLE public.business_journal_draft_lines IS
  'Immutable decimal draft lines. Posted financial transactions and GST attribution are not implemented here.';

COMMIT;
