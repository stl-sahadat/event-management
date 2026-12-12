-- Rollback: Remove ClassSession and Attendance models
-- Reversible rollback for 20261121120000_add_class_session_and_attendance

DROP TABLE IF EXISTS "public"."Attendance" CASCADE;
DROP TABLE IF EXISTS "public"."ClassSession" CASCADE;
