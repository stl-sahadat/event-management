# ADR 006: File Storage

## Status
Proposed

## Context
Need to store media, documents, and resources.

## Decision
Use object storage (e.g., S3-compatible) for files. Store references (URLs) in the database.

## Consequences
- Decouples storage from the application server.
- Scalable and cost-effective storage.
