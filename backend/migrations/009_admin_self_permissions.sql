INSERT INTO be_platform_permission_definitions(permission) VALUES ('platform.account.self');
INSERT INTO be_platform_role_permissions(role,permission) VALUES ('internal_admin','platform.account.self'),('products_admin','platform.account.self');
