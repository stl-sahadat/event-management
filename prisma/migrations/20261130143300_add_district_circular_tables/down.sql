-- Reversible rollback for 20261130143300_add_district_circular_tables
DROP TABLE IF EXISTS "CircularApplicationNote";
DROP TABLE IF EXISTS "CircularApplicationEdit";
DROP TABLE IF EXISTS "CircularApplication";
DROP TABLE IF EXISTS "CircularSubjectQuota";
DROP TABLE IF EXISTS "CircularDistrictAllocation";
DROP TABLE IF EXISTS "CircularSubject";
DROP TABLE IF EXISTS "TrainingCircular";

DROP TYPE IF EXISTS "CircularApplicationStatus";
DROP TYPE IF EXISTS "DistrictAllocationStatus";
DROP TYPE IF EXISTS "CircularStatus";
