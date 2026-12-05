-- Core database-readable, versioned currency manifest verifier.
-- Migration 054 binds the database registry to the approved v1.0.0 canonical artifact.
-- Services RPCs consume this helper from a later forward-only migration.

BEGIN;

CREATE TABLE public.core_currency_manifest_versions (
  manifest_version text PRIMARY KEY
    CHECK (manifest_version ~ '^[0-9]+\.[0-9]+\.[0-9]+$'),
  canonical_sha256 text NOT NULL
    CHECK (canonical_sha256 ~ '^[a-f0-9]{64}$'),
  canonical_bytes bytea NOT NULL
    CHECK (octet_length(canonical_bytes) > 0),
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.core_currency_manifest_versions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.core_currency_manifest_versions
  FROM PUBLIC, anon, authenticated, service_role;

CREATE FUNCTION public.aamaz_reject_core_currency_manifest_mutation()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  RAISE EXCEPTION 'Currency manifest versions are immutable; add a new version'
    USING ERRCODE = '55000';
END;
$$;

REVOKE ALL ON FUNCTION public.aamaz_reject_core_currency_manifest_mutation()
  FROM PUBLIC, anon, authenticated, service_role;

CREATE TRIGGER core_currency_manifest_versions_immutable
BEFORE UPDATE OR DELETE ON public.core_currency_manifest_versions
FOR EACH ROW
EXECUTE FUNCTION public.aamaz_reject_core_currency_manifest_mutation();

INSERT INTO public.core_currency_manifest_versions (
  manifest_version, canonical_sha256, canonical_bytes
) VALUES (
  '1.0.0',
  'ce52b8358d1905949b354ba005caac320694e0c6878d76e1d0932d4d18414bdf',
  pg_catalog.decode('ewogICJtYW5pZmVzdF9zY2hlbWFfdmVyc2lvbiI6IDEsCiAgIm1hbmlmZXN0X3ZlcnNpb24iOiAiMS4wLjAiLAogICJvd25lcl9hcHByb3ZhbCI6IHsKICAgICJpc3N1ZSI6IDM0LAogICAgImNvbW1lbnQiOiA3NDA5MTU2MDMwLAogICAgImFwcHJvdmVkX29uIjogIjIwMjYtMTItMDQiCiAgfSwKICAic2NvcGUiOiAiaW5pdGlhbCBBdXN0cmFsaWFuIHBpbG90IHN1cHBvcnRlZC1jdXJyZW5jeSBkYXRhIiwKICAic3RhdHVzIjogIm93bmVyLWFwcHJvdmVkLWRhdGEtYXJ0aWZhY3Qtbm90LXJ1bnRpbWUtZW5hYmxlZCIsCiAgInN1cHBvcnRlZF9jdXJyZW5jaWVzIjogWwogICAgewogICAgICAiYWxwaGFiZXRpY19jb2RlIjogIkFVRCIsCiAgICAgICJudW1lcmljX2NvZGUiOiAiMDM2IiwKICAgICAgIm1pbm9yX3VuaXRfc2NhbGUiOiAyLAogICAgICAiY2xhc3NpZmljYXRpb24iOiAiY3VycmVuY3kiCiAgICB9CiAgXSwKICAic2NhbGVfY29udHJhY3QiOiB7CiAgICAibWluaW11bSI6IDAsCiAgICAibWF4aW11bSI6IDYsCiAgICAiaW5jbHVzaXZlIjogdHJ1ZSwKICAgICJ0eXBlIjogImludGVnZXIiCiAgfSwKICAidW5zdXBwb3J0ZWRfY3VycmVuY3lfYmVoYXZpb3IiOiAiZmFpbF9jbG9zZWQiLAogICJzb3VyY2UiOiB7CiAgICAic3RhbmRhcmQiOiAiSVNPIDQyMTciLAogICAgIm1haW50ZW5hbmNlX2FnZW5jeSI6ICJTSVggRmluYW5jaWFsIEluZm9ybWF0aW9uIEFHIiwKICAgICJsaXN0IjogIkxpc3QgT25lOiBDdXJyZW50IEN1cnJlbmN5ICYgRnVuZHMgWE1MIiwKICAgICJ1cmwiOiAiaHR0cHM6Ly93d3cuc2l4LWdyb3VwLmNvbS9kYW0vZG93bmxvYWQvZmluYW5jaWFsLWluZm9ybWF0aW9uL2RhdGEtY2VudGVyL2lzby1jdXJycmVuY3kvbGlzdHMvbGlzdC1vbmUueG1sIiwKICAgICJzbmFwc2hvdF9wYXRoIjogImRvY3MvcmVmZXJlbmNlL2N1cnJlbmNpZXMvc291cmNlL2lzbzQyMTctbGlzdC1vbmUtMjAyNi0xMi0wNC0zMzEzOWI0Mzg2NTdkMWNlZTExNmJhNzM3ODA3ZWE3MWQxOWQ2ZGU0YjkwZjc5OWEwOWM1NmYwY2M2YTFiMGZmLnhtbCIsCiAgICAic25hcHNob3Rfc2hhMjU2IjogIjMzMTM5YjQzODY1N2QxY2VlMTE2YmE3Mzc4MDdlYTcxZDE5ZDZkZTRiOTBmNzk5YTA5YzU2ZjBjYzZhMWIwZmYiLAogICAgInJldHJpZXZlZF9hdF91dGMiOiAiMjAyNi0xMi0wNFQxMDo0NjozMVoiLAogICAgImxhc3RfbW9kaWZpZWRfdXRjIjogIjIwMjYtMTItMDRUMTA6NDY6MzFaIiwKICAgICJldGFnIjogIlwiYjk4My02NjFjYzk2Y2YyMDQyXCIiLAogICAgInRyYW5zZm9ybWF0aW9uIjogIkV4YWN0LW1hdGNoIEFVRCBjdXJyZW5jeSByb3c7IG5vIG5vcm1hbGl6YXRpb24gb2Ygb3RoZXIgcm93cyBpbnRvIHN1cHBvcnRlZCBlbnRyaWVzLiIKICB9Cn0K', 'base64')
);

CREATE FUNCTION public.aamaz_core_currency_scale(
  p_manifest_version text,
  p_expected_sha256 text,
  p_currency_code text
)
RETURNS smallint
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_manifest public.core_currency_manifest_versions%ROWTYPE;
  v_json jsonb;
  v_entry_count integer;
  v_match_count integer;
  v_scale smallint;
BEGIN
  IF p_manifest_version IS NULL
     OR p_manifest_version !~ '^[0-9]+\.[0-9]+\.[0-9]+$'
     OR p_expected_sha256 IS NULL
     OR p_expected_sha256 !~ '^[a-f0-9]{64}$'
     OR p_currency_code IS NULL
     OR p_currency_code !~ '^[A-Z]{3}$' THEN
    RAISE EXCEPTION 'Invalid currency manifest lookup'
      USING ERRCODE = '22023';
  END IF;

  SELECT m.* INTO v_manifest
  FROM public.core_currency_manifest_versions AS m
  WHERE m.manifest_version = p_manifest_version;

  IF NOT FOUND
     OR v_manifest.canonical_sha256 <> p_expected_sha256
     OR pg_catalog.encode(pg_catalog.sha256(v_manifest.canonical_bytes), 'hex')
          <> v_manifest.canonical_sha256
     OR pg_catalog.encode(pg_catalog.sha256(v_manifest.canonical_bytes), 'hex')
          <> p_expected_sha256 THEN
    RAISE EXCEPTION 'Pinned currency manifest unavailable or mismatched'
      USING ERRCODE = '55000';
  END IF;

  BEGIN
    v_json := pg_catalog.convert_from(v_manifest.canonical_bytes, 'UTF8')::jsonb;
  EXCEPTION WHEN OTHERS THEN
    RAISE EXCEPTION 'Pinned currency manifest is malformed'
      USING ERRCODE = '55000';
  END;

  IF pg_catalog.jsonb_typeof(v_json) <> 'object'
     OR pg_catalog.jsonb_typeof(v_json -> 'manifest_schema_version') IS DISTINCT FROM 'number'
     OR v_json ->> 'manifest_schema_version' IS DISTINCT FROM '1'
     OR pg_catalog.jsonb_typeof(v_json -> 'manifest_version') IS DISTINCT FROM 'string'
     OR v_json ->> 'manifest_version' IS DISTINCT FROM p_manifest_version
     OR v_json ->> 'unsupported_currency_behavior' IS DISTINCT FROM 'fail_closed'
     OR v_json -> 'scale_contract' IS DISTINCT FROM '{"minimum":0,"maximum":6,"inclusive":true,"type":"integer"}'::jsonb
     OR pg_catalog.jsonb_typeof(v_json -> 'supported_currencies') IS DISTINCT FROM 'array' THEN
    RAISE EXCEPTION 'Pinned currency manifest contract is unsupported'
      USING ERRCODE = '55000';
  END IF;

  SELECT pg_catalog.count(*) INTO v_entry_count
  FROM pg_catalog.jsonb_array_elements(v_json -> 'supported_currencies') AS entries(value);

  IF v_entry_count = 0 OR EXISTS (
    SELECT 1
    FROM pg_catalog.jsonb_array_elements(v_json -> 'supported_currencies') AS entries(value)
    WHERE pg_catalog.jsonb_typeof(entries.value) <> 'object'
       OR pg_catalog.jsonb_typeof(entries.value -> 'alphabetic_code') IS DISTINCT FROM 'string'
       OR COALESCE(entries.value ->> 'alphabetic_code', '') !~ '^[A-Z]{3}$'
       OR pg_catalog.jsonb_typeof(entries.value -> 'numeric_code') IS DISTINCT FROM 'string'
       OR COALESCE(entries.value ->> 'numeric_code', '') !~ '^[0-9]{3}$'
       OR pg_catalog.jsonb_typeof(entries.value -> 'minor_unit_scale') IS DISTINCT FROM 'number'
       OR COALESCE(entries.value -> 'minor_unit_scale' #>> '{}', '') !~ '^(0|[1-6])$'
       OR pg_catalog.jsonb_typeof(entries.value -> 'classification') IS DISTINCT FROM 'string'
       OR entries.value ->> 'classification' IS DISTINCT FROM 'currency'
  ) THEN
    RAISE EXCEPTION 'Pinned currency manifest entries are malformed'
      USING ERRCODE = '55000';
  END IF;

  IF EXISTS (
    SELECT entries.value ->> 'alphabetic_code'
    FROM pg_catalog.jsonb_array_elements(v_json -> 'supported_currencies') AS entries(value)
    GROUP BY entries.value ->> 'alphabetic_code'
    HAVING pg_catalog.count(*) > 1
  ) THEN
    RAISE EXCEPTION 'Pinned currency manifest contains duplicate codes'
      USING ERRCODE = '55000';
  END IF;

  SELECT pg_catalog.count(*), pg_catalog.max((entries.value ->> 'minor_unit_scale')::smallint)
    INTO v_match_count, v_scale
  FROM pg_catalog.jsonb_array_elements(v_json -> 'supported_currencies') AS entries(value)
  WHERE entries.value ->> 'alphabetic_code' = p_currency_code;

  IF v_match_count = 0 THEN
    RAISE EXCEPTION 'Currency is not supported by the pinned manifest'
      USING ERRCODE = '22023';
  END IF;

  IF v_match_count <> 1 OR v_scale IS NULL OR v_scale NOT BETWEEN 0 AND 6 THEN
    RAISE EXCEPTION 'Pinned currency entry is invalid'
      USING ERRCODE = '55000';
  END IF;

  RETURN v_scale;
END;
$$;

REVOKE ALL ON FUNCTION public.aamaz_core_currency_scale(text, text, text)
  FROM PUBLIC, anon, authenticated, service_role;

COMMENT ON TABLE public.core_currency_manifest_versions IS
  'Immutable global Core currency metadata snapshots. Canonical bytes and SHA-256 must match the versioned repository artifact; tenant data never mutates this registry.';
COMMENT ON FUNCTION public.aamaz_core_currency_scale(text, text, text) IS
  'Core-only verifier for an exact pinned manifest version and SHA-256; validates canonical bytes and returns a supported currency scale, otherwise fails closed.';

COMMIT;
