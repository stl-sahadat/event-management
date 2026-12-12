# Quickstart: Check-in PWA

## Overview
This document guides you through validating the Check-in PWA.

## Setup
1. Clone the repository.
2. Install dependencies: `npm install`.
3. Run the development server: `npm run dev`.

## Validation Scenarios
### 1. Successful Online Check-in
- Open the app in a browser.
- Scan a valid QR code.
- Observe success indicator (green) and participant details.

### 2. Offline Sync
- Disconnect internet.
- Scan 200+ QR codes.
- Reconnect internet.
- Observe scans automatically syncing to the backend.

### 3. Manual Check-in
- Navigate to the manual check-in form.
- Enter a valid mobile/application number.
- Submit and verify check-in status.
