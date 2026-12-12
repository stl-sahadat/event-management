# Data Model: Check-in PWA

## CheckIn Entity
- `id`: UUID, primary key
- `profileId`: UUID, indexed, foreign key to Profile
- `gateId`: String, required
- `checkInTime`: DateTime, required
- `status`: Enum (CHECKED_IN, WALK_IN)
- `syncStatus`: Enum (SYNCED, PENDING)
- `offlineId`: UUID (optional, to track locally queued scans)

## Relationships
- `CheckIn` belongs to `Profile`.
- `CheckIn` belongs to `Event` (implicit via Profile/Event linkage, or direct link).
