# ADR 004: Ledger-based Points

## Status
Proposed

## Context
Need to track points for users, which can be earned or spent.

## Decision
Use an append-only ledger (`PointsLedger`) to record all point transactions.

## Consequences
- Ensures auditability of all point movements.
- Calculating the current balance requires summing the transactions.
