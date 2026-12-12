# ADR 003: Token Design

## Status
Proposed

## Context
Need a mechanism for magic links, authentication, and password reset tokens.

## Decision
Use JWT for session management and cryptographically secure random strings (opaque tokens) stored in the database for `link_token` and `otp` verification.

## Consequences
- Opaque tokens provide better security by allowing instant revocation by deleting the token record.
- JWT for sessions provides stateless authorization checks.
