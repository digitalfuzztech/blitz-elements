CREATE TABLE be_projects (
 id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY, business_id BIGINT UNSIGNED NOT NULL,
 product_code VARCHAR(40) NOT NULL DEFAULT 'task-manager', name VARCHAR(160) NOT NULL,
 description TEXT NOT NULL, status VARCHAR(20) NOT NULL DEFAULT 'active', created_by BIGINT UNSIGNED NOT NULL,
 start_date DATE NULL, due_date DATE NULL, created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
 UNIQUE (id,business_id), FOREIGN KEY (business_id,product_code) REFERENCES be_business_products(business_id,product_code),
 FOREIGN KEY (created_by) REFERENCES be_users(id), INDEX (business_id,status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE be_project_members (
 project_id BIGINT UNSIGNED NOT NULL, user_id BIGINT UNSIGNED NOT NULL,
 PRIMARY KEY (project_id,user_id), FOREIGN KEY (project_id) REFERENCES be_projects(id),
 FOREIGN KEY (user_id) REFERENCES be_users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE be_tasks (
 id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY, project_id BIGINT UNSIGNED NOT NULL,
 business_id BIGINT UNSIGNED NOT NULL, parent_id BIGINT UNSIGNED NULL,
 title VARCHAR(200) NOT NULL, description TEXT NOT NULL, status VARCHAR(20) NOT NULL DEFAULT 'todo',
 priority VARCHAR(20) NOT NULL DEFAULT 'normal', assignee_id BIGINT UNSIGNED NULL,
 created_by BIGINT UNSIGNED NOT NULL, start_date DATE NULL, due_date DATE NULL,
 estimate_hours INT UNSIGNED NOT NULL DEFAULT 0, updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
 created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
 UNIQUE (id,project_id,business_id), FOREIGN KEY (project_id,business_id) REFERENCES be_projects(id,business_id),
 FOREIGN KEY (parent_id,project_id,business_id) REFERENCES be_tasks(id,project_id,business_id),
 FOREIGN KEY (assignee_id) REFERENCES be_users(id), FOREIGN KEY (created_by) REFERENCES be_users(id),
 INDEX (business_id,status,due_date), INDEX (assignee_id,status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE be_comments (
 id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY, task_id BIGINT UNSIGNED NOT NULL,
 user_id BIGINT UNSIGNED NOT NULL, body TEXT NOT NULL, created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
 FOREIGN KEY (task_id) REFERENCES be_tasks(id), FOREIGN KEY (user_id) REFERENCES be_users(id), INDEX (task_id,created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE be_attachments (
 id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY, task_id BIGINT UNSIGNED NOT NULL,
 user_id BIGINT UNSIGNED NOT NULL, original_name VARCHAR(160) NOT NULL, storage_name CHAR(64) NOT NULL UNIQUE,
 mime_type VARCHAR(80) NOT NULL, size_bytes INT UNSIGNED NOT NULL, created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
 FOREIGN KEY (task_id) REFERENCES be_tasks(id), FOREIGN KEY (user_id) REFERENCES be_users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE be_task_dependencies (
 task_id BIGINT UNSIGNED NOT NULL, depends_on_id BIGINT UNSIGNED NOT NULL,
 PRIMARY KEY (task_id,depends_on_id), FOREIGN KEY (task_id) REFERENCES be_tasks(id),
 FOREIGN KEY (depends_on_id) REFERENCES be_tasks(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE be_notifications (
 id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY, user_id BIGINT UNSIGNED NOT NULL,
 business_id BIGINT UNSIGNED NOT NULL, product_code VARCHAR(40) NOT NULL, message VARCHAR(255) NOT NULL,
 read_at DATETIME NULL, created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
 FOREIGN KEY (user_id) REFERENCES be_users(id), INDEX (user_id,read_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
