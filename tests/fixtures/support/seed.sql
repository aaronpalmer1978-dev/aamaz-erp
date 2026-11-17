-- SYNTHETIC ONLY. Smiddy's is not a real/provisioned tenant.
INSERT INTO support_local.businesses VALUES
('10000000-0000-4000-8000-000000000001','SYNTHETIC AAMAZ',true),
('10000000-0000-4000-8000-000000000002','SYNTHETIC Smiddy',true);
INSERT INTO support_local.memberships VALUES
('10000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','owner',true),
('10000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000002','staff',true),
('10000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000003','admin',true),
('10000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000004','owner',true);
INSERT INTO support_local.operators VALUES
('30000000-0000-4000-8000-000000000001','lead',true),
('30000000-0000-4000-8000-000000000002','agent',true),
('30000000-0000-4000-8000-000000000003','agent',true),
('30000000-0000-4000-8000-000000000004','agent',false);
INSERT INTO support_local.articles(slug,title,summary,body,category,published) VALUES
('getting-started','Getting started with support','How to report a product issue safely.','Describe the expected and actual result. Use synthetic examples and do not include passwords or customer records.','support',true),
('inventory-refresh','Refreshing inventory views','When a local inventory view looks out of date.','Refresh the page once. If the issue continues, include the screen name and a safe correlation ID in your support request.','inventory',true),
('draft-example','Internal draft article','Not available to customers.','Synthetic draft content.','support',false);
INSERT INTO support_local.announcements(title,body,status,version,created_by,published_by,published_at) VALUES
('Synthetic maintenance complete','The local demonstration environment is available.','published',2,
 '30000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000001',clock_timestamp()),
('Synthetic draft notice','This draft must remain operator-only.','draft',1,'30000000-0000-4000-8000-000000000001',NULL,NULL);
INSERT INTO support_local.announcement_events(announcement_id,actor_id,action,status)
SELECT id,published_by,'published','published' FROM support_local.announcements WHERE status='published';
