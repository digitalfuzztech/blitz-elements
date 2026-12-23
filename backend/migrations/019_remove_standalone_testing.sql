DELETE FROM be_platform_permission_overrides WHERE permission='platform.testers.manage';
DELETE FROM be_platform_role_permissions WHERE permission='platform.testers.manage';
DELETE FROM be_platform_permission_definitions WHERE permission='platform.testers.manage';
DROP TABLE be_testing_selection;
DROP TABLE be_testing_workspaces;
DROP TABLE be_product_testers;
ALTER TABLE be_account_setup_grants DROP CONSTRAINT CONSTRAINT_1, ADD CHECK(purpose='recovery');
