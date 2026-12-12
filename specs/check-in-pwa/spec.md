# Feature Spec: Check-in PWA

## Overview
Build a check-in Progressive Web Application (PWA) for volunteers at the auditorium. The application must support offline-first operation, QR code scanning, manual check-in, and real-time monitoring.

## Goals
- Provide a lightweight, offline-capable PWA for auditorium check-ins.
- Implement camera-based QR code scanning on Android devices.
- Support offline queueing of scans using IndexedDB/localforage.
- Sync queued scans automatically upon network reconnection.
- Support manual check-in via mobile number or application number.
- Enable permissioned walk-in registration.
- Provide live attendance monitoring (counters).
- Ensure data integrity (prevent duplicate scans, record check-in time/gate).
- Mark participation as completed for checked-in profiles upon event completion.

## User Scenarios
- As a volunteer, I want to scan a participant's QR code to check them in, even if I have no internet access.
- As a volunteer, I want to manually check in a participant if their QR code is unreadable.
- As an admin, I want to see real-time check-in statistics at the event.
- As an admin, I want to export attendance reports after the event.

## Functional Requirements
- Scan QR codes and display success/error with participant details.
- Queue scans in IndexedDB when offline.
- Sync queued scans once online.
- Handle conflicts like duplicates gracefully.
- Support manual check-in.
- Support walk-in registration.
- Live counters for expected, checked-in, and remaining participants.
- Export attendance report functionality.
- Block duplicate scans.
- Record check-in time and gate ID.
- Mark attendance completed upon event completion.

## Success Criteria
- 200+ scans in airplane mode are successfully queued and synced correctly once online.
- Application remains responsive on low-end Android devices.
- Check-in process is accurate and prevents duplicates.
- Sync mechanism handles reconnection reliably without data loss.
- Live counters accurately reflect the current check-in status.

## Assumptions
- Participants have unique QR codes linked to their profiles.
- Volunteers have Android devices with camera access.
- Auditorium has intermittent or no network connectivity during the event.
- Offline-first storage capacity on devices is sufficient for 200+ scans.
