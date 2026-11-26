-- Synthetic historical state loaded only after migrations 001-036 on the
-- dedicated package-a upgrade database.
INSERT INTO auth.users(id,email,email_confirmed_at) VALUES
 ('91000000-0000-4000-8000-000000000001','owner-a@synthetic.invalid',now()),
 ('91000000-0000-4000-8000-000000000002','staff-a@synthetic.invalid',now()),
 ('91000000-0000-4000-8000-000000000003','owner-b@synthetic.invalid',now()),
 ('91000000-0000-4000-8000-000000000004','admin-a@synthetic.invalid',now());
INSERT INTO public.businesses(id,legal_name,is_active) VALUES
 ('90000000-0000-4000-8000-000000000001','Synthetic Business One',true),
 ('90000000-0000-4000-8000-000000000002','Synthetic Business Two',true);
INSERT INTO public.business_memberships(id,business_id,user_id,role,is_active) VALUES
 ('92000000-0000-4000-8000-000000000001','90000000-0000-4000-8000-000000000001','91000000-0000-4000-8000-000000000001','owner',true),
 ('92000000-0000-4000-8000-000000000002','90000000-0000-4000-8000-000000000001','91000000-0000-4000-8000-000000000002','staff',true),
 ('92000000-0000-4000-8000-000000000003','90000000-0000-4000-8000-000000000002','91000000-0000-4000-8000-000000000003','owner',true),
 ('92000000-0000-4000-8000-000000000004','90000000-0000-4000-8000-000000000001','91000000-0000-4000-8000-000000000004','admin',true);
INSERT INTO public.business_products(business_id,id,sku,product_name,base_unit,track_stock)
 VALUES ('90000000-0000-4000-8000-000000000001','93000000-0000-4000-8000-000000000001','SYN-PG17-001','Synthetic upgrade item','each',true);
INSERT INTO public.business_stock_control(business_id,product_id,quantity_on_hand,stock_unit)
 VALUES ('90000000-0000-4000-8000-000000000001','93000000-0000-4000-8000-000000000001',5,'each');
INSERT INTO public.business_stock_movements(
 id,business_id,product_id,movement_type,quantity_delta,quantity_before,quantity_after,stock_unit,
 reason,idempotency_key,actor_user_id
) VALUES (
 '94000000-0000-4000-8000-000000000001','90000000-0000-4000-8000-000000000001','93000000-0000-4000-8000-000000000001',
 'adjustment_increase',5,0,5,'each','Synthetic legacy opening movement','legacy-pg17-opening-001',
 '91000000-0000-4000-8000-000000000001');
INSERT INTO public.business_audit_events(business_id,actor_user_id,entity_type,entity_id,action,details)
 VALUES ('90000000-0000-4000-8000-000000000001','91000000-0000-4000-8000-000000000001','stock_movement',
 '94000000-0000-4000-8000-000000000001','synthetic_legacy_opening',jsonb_build_object('test_only',true));
CREATE TABLE public.marketnexa_synthetic_legacy_snapshot AS
 SELECT to_jsonb(m) AS movement,
  (SELECT to_jsonb(a) FROM public.business_audit_events a
    WHERE a.business_id=m.business_id AND a.entity_type='stock_movement' AND a.entity_id=m.id
      AND a.action='synthetic_legacy_opening') AS audit_record
 FROM public.business_stock_movements m WHERE m.id='94000000-0000-4000-8000-000000000001';
