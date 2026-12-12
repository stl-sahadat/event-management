# ADR 001: Modular Monolith

## Status
Proposed

## Context
We need a scalable architecture that allows for team autonomy and clear domain boundaries, but we want to avoid the operational complexity of distributed systems (microservices) early on.

## Decision
We will adopt a Modular Monolith architecture within the `apps/api/src/modules` directory.

## Consequences
- Pros: Simplified deployment, easier refactoring between modules, clear boundaries.
- Cons: Still need to manage shared dependencies carefully.
