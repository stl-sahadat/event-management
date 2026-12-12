-- ============================================================================
-- As-Sunnah Foundation Event & Trainee Platform
-- Database Security Hardening: Least-Privilege Role Separation
-- ASVS V14.2 & Database Least-Privilege Compliance
-- ============================================================================

-- 1. Create Roles
-- Application runtime role (DML only, no DDL/DROP/ALTER)
DO $$
BEGIN
    IF NOT EXISTS (SELECT FROM pg_catalog.pg_roles WHERE rolname = 'as_sunnah_app') THEN
        CREATE ROLE as_sunnah_app WITH LOGIN PASSWORD 'CHANGE_ME_IN_PROD_APP_PASS';
    END IF;
END
$$;

-- Schema migration runner role (DDL privileges for deployment pipeline only)
DO $$
BEGIN
    IF NOT EXISTS (SELECT FROM pg_catalog.pg_roles WHERE rolname = 'as_sunnah_migrator') THEN
        CREATE ROLE as_sunnah_migrator WITH LOGIN CREATEDB PASSWORD 'CHANGE_ME_IN_PROD_MIGRATOR_PASS';
    END IF;
END
$$;

-- Read-only analytics / audit role (for replica queries & CSV export read-only mirrors)
DO $$
BEGIN
    IF NOT EXISTS (SELECT FROM pg_catalog.pg_roles WHERE rolname = 'as_sunnah_readonly') THEN
        CREATE ROLE as_sunnah_readonly WITH LOGIN PASSWORD 'CHANGE_ME_IN_PROD_READONLY_PASS';
    END IF;
END
$$;

-- 2. Database Connection Grants
REVOKE ALL ON DATABASE event_management FROM PUBLIC;
GRANT CONNECT ON DATABASE event_management TO as_sunnah_app;
GRANT CONNECT ON DATABASE event_management TO as_sunnah_migrator;
GRANT CONNECT ON DATABASE event_management TO as_sunnah_readonly;

-- 3. Schema Usage Grants
GRANT USAGE ON SCHEMA public TO as_sunnah_app;
GRANT USAGE, CREATE ON SCHEMA public TO as_sunnah_migrator;
GRANT USAGE ON SCHEMA public TO as_sunnah_readonly;

-- 4. Application Runtime Privileges (DML ONLY: SELECT, INSERT, UPDATE, DELETE)
-- Cannot DROP, TRUNCATE, or ALTER tables
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO as_sunnah_app;
GRANT USAGE, SELECT, UPDATE ON ALL SEQUENCES IN SCHEMA public TO as_sunnah_app;

-- 5. Readonly Analytics Privileges (SELECT ONLY)
GRANT SELECT ON ALL TABLES IN SCHEMA public TO as_sunnah_readonly;
GRANT SELECT ON ALL SEQUENCES IN SCHEMA public TO as_sunnah_readonly;

-- 6. Future-Proofing Default Privileges
-- Automatically grant permissions on tables created during future migrations
ALTER DEFAULT PRIVILEGES IN SCHEMA public
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO as_sunnah_app;

ALTER DEFAULT PRIVILEGES IN SCHEMA public
    GRANT USAGE, SELECT, UPDATE ON SEQUENCES TO as_sunnah_app;

ALTER DEFAULT PRIVILEGES IN SCHEMA public
    GRANT SELECT ON TABLES TO as_sunnah_readonly;

ALTER DEFAULT PRIVILEGES IN SCHEMA public
    GRANT SELECT ON SEQUENCES TO as_sunnah_readonly;

-- Verification query:
-- SELECT grantee, table_name, privilege_type FROM information_schema.table_privileges WHERE grantee IN ('as_sunnah_app', 'as_sunnah_readonly');
