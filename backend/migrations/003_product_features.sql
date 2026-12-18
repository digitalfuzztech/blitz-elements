INSERT INTO be_products (code,name,description) VALUES
 ('ai-powered-crm','AI Powered CRM','Planned customer relationship management.'),
 ('all-in-one','All In One','Planned bundle of shared WhatsApp and CRM capabilities.');
CREATE TABLE be_product_lifecycle (
 product_code VARCHAR(40) PRIMARY KEY, display_name VARCHAR(120) NOT NULL,
 lifecycle ENUM('planned','development','pilot','available','disabled') NOT NULL,
 operational TINYINT NOT NULL DEFAULT 0,
 created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
 FOREIGN KEY (product_code) REFERENCES be_products(code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
INSERT INTO be_product_lifecycle (product_code,display_name,lifecycle,operational) VALUES
 ('task-manager','Task Manager','available',1),
 ('whatsapp-ai-chatbot','WhatsApp Automation','development',0),
 ('ai-powered-crm','AI Powered CRM','planned',0),
 ('all-in-one','All In One','planned',0);
CREATE TABLE be_features (
 code VARCHAR(80) PRIMARY KEY, module_product VARCHAR(40) NOT NULL,
 implementation ENUM('planned','available','disabled') NOT NULL DEFAULT 'planned',
 created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
 FOREIGN KEY (module_product) REFERENCES be_products(code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
INSERT INTO be_features (code,module_product,implementation) VALUES
 ('task_manager.access','task-manager','available'),
 ('whatsapp.access','whatsapp-ai-chatbot','planned'),
 ('whatsapp.ai_chatbot','whatsapp-ai-chatbot','planned'),
 ('whatsapp.shared_inbox','whatsapp-ai-chatbot','planned'),
 ('whatsapp.human_takeover','whatsapp-ai-chatbot','planned'),
 ('whatsapp.knowledge_base','whatsapp-ai-chatbot','planned'),
 ('whatsapp.conversation_history','whatsapp-ai-chatbot','planned'),
 ('whatsapp.inquiry_capture','whatsapp-ai-chatbot','planned'),
 ('whatsapp.multilingual','whatsapp-ai-chatbot','planned'),
 ('whatsapp.analytics','whatsapp-ai-chatbot','planned'),
 ('crm.access','ai-powered-crm','planned'),
 ('crm.contacts','ai-powered-crm','planned'),
 ('crm.companies','ai-powered-crm','planned'),
 ('crm.leads','ai-powered-crm','planned'),
 ('crm.deals','ai-powered-crm','planned'),
 ('crm.pipelines','ai-powered-crm','planned'),
 ('crm.activities','ai-powered-crm','planned'),
 ('crm.followups','ai-powered-crm','planned'),
 ('crm.customer_history','ai-powered-crm','planned'),
 ('crm.ai_summaries','ai-powered-crm','planned'),
 ('crm.ai_lead_insights','ai-powered-crm','planned'),
 ('crm.analytics','ai-powered-crm','planned'),
 ('crm.import_export','ai-powered-crm','planned'),
 ('integration.access','all-in-one','planned'),
 ('integration.conversation_to_crm','all-in-one','planned'),
 ('integration.unified_inbox','all-in-one','planned'),
 ('integration.customer_journey','all-in-one','planned'),
 ('integration.cross_product_workflows','all-in-one','planned'),
 ('integration.combined_analytics','all-in-one','planned');
CREATE TABLE be_product_features (
 product_code VARCHAR(40) NOT NULL, feature_code VARCHAR(80) NOT NULL,
 PRIMARY KEY (product_code,feature_code),
 FOREIGN KEY (product_code) REFERENCES be_products(code), FOREIGN KEY (feature_code) REFERENCES be_features(code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
INSERT INTO be_product_features (product_code,feature_code) SELECT module_product,code FROM be_features;
INSERT INTO be_product_features (product_code,feature_code) SELECT 'all-in-one',code FROM be_features WHERE module_product IN ('whatsapp-ai-chatbot','ai-powered-crm');
CREATE TABLE be_limit_definitions (
 code VARCHAR(50) PRIMARY KEY, created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
INSERT INTO be_limit_definitions (code) VALUES ('team_members'),('whatsapp_connections'),('ai_requests'),('ai_tokens'),('messages'),('crm_contacts'),('storage_bytes'),('workflow_executions');
CREATE TABLE be_plan_feature_sets (
 id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY, plan_id BIGINT UNSIGNED NOT NULL,
 version_number INT UNSIGNED NOT NULL, status ENUM('draft','published') NOT NULL DEFAULT 'draft',
 created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
 UNIQUE (plan_id,version_number), UNIQUE (id,plan_id), FOREIGN KEY (plan_id) REFERENCES be_plans(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE be_plan_features (
 feature_set_id BIGINT UNSIGNED NOT NULL, feature_code VARCHAR(80) NOT NULL,
 PRIMARY KEY (feature_set_id,feature_code),
 FOREIGN KEY (feature_set_id) REFERENCES be_plan_feature_sets(id), FOREIGN KEY (feature_code) REFERENCES be_features(code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE be_plan_limits (
 feature_set_id BIGINT UNSIGNED NOT NULL, limit_code VARCHAR(50) NOT NULL,
 limit_state ENUM('unconfigured','disabled','limited','unlimited') NOT NULL DEFAULT 'unconfigured',
 limit_value BIGINT UNSIGNED NULL, PRIMARY KEY (feature_set_id,limit_code),
 FOREIGN KEY (feature_set_id) REFERENCES be_plan_feature_sets(id), FOREIGN KEY (limit_code) REFERENCES be_limit_definitions(code),
 CHECK ((limit_state='limited' AND limit_value IS NOT NULL) OR (limit_state<>'limited' AND limit_value IS NULL))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE be_plan_settings (
 plan_id BIGINT UNSIGNED PRIMARY KEY,
 availability ENUM('draft','available','disabled') NOT NULL DEFAULT 'draft',
 interval_unit ENUM('day','month','year','custom') NOT NULL DEFAULT 'custom', interval_count INT UNSIGNED NULL,
 active_feature_set_id BIGINT UNSIGNED NULL, created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
 FOREIGN KEY (plan_id) REFERENCES be_plans(id),
 FOREIGN KEY (active_feature_set_id,plan_id) REFERENCES be_plan_feature_sets(id,plan_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE be_order_feature_sets (
 order_id BIGINT UNSIGNED PRIMARY KEY, feature_set_id BIGINT UNSIGNED NOT NULL,
 created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
 FOREIGN KEY (order_id) REFERENCES be_orders(id), FOREIGN KEY (feature_set_id) REFERENCES be_plan_feature_sets(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE be_entitlement_feature_sets (
 entitlement_id BIGINT UNSIGNED PRIMARY KEY, feature_set_id BIGINT UNSIGNED NOT NULL,
 created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
 FOREIGN KEY (entitlement_id) REFERENCES be_entitlements(id), FOREIGN KEY (feature_set_id) REFERENCES be_plan_feature_sets(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
