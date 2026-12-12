# ADR 007: Realtime Strategy

## Status
Proposed

## Context
Need to support realtime notifications and updates.

## Decision
Use Server-Sent Events (SSE) for server-to-client updates.

## Consequences
- Simpler to implement than full WebSocket in many scenarios.
- One-way communication is sufficient for our notification requirements.
