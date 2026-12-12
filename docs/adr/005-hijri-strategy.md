# ADR 005: Hijri Strategy

## Status
Proposed

## Context
Event management requires support for the Hijri calendar in addition to Gregorian.

## Decision
Store all dates in Gregorian format (`DateTime` in database). Use a library to convert to Hijri on the application layer/API response.

## Consequences
- Simplifies database operations (sorting, filtering, date range queries).
- Keeps the data model consistent and avoids issues with database-level calendar support.
