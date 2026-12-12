# Research: Check-in PWA

## Offline-First Sync
- **Decision**: Use `localforage` for simple key-value storage in IndexedDB, and `Workbox` for Service Worker caching/background sync.
- **Rationale**: `localforage` provides a simple API for IndexedDB. `Workbox` is the standard for PWA service workers and background sync.
- **Alternatives**: PouchDB/CouchDB (too heavy), raw IndexedDB (too complex).

## QR Scanning
- **Decision**: Use `html5-qrcode` library.
- **Rationale**: Widely used, supports camera access on mobile browsers, lightweight.
- **Alternatives**: `jsQR` (requires custom camera handling), `zxing-js` (heavier).

## PWA Setup
- **Decision**: Use Next.js PWA configuration with `next-pwa`.
- **Rationale**: Standard Next.js PWA implementation, handles `manifest.json` and service worker generation.
