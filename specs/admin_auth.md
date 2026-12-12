# Spec: Secure Admin Access

## 1. Goal
Implement secure admin access including authentication (AuthN) and role-based access control (RBAC).

## 2. Requirements
- **Auth:** Email + password (Argon2id) + TOTP two-factor.
- **Session:** Account lockout, session timeout, secure cookies, CSRF protection.
- **RBAC:** Define roles (Super Admin, Event Manager, Content Editor, Follow-up Officer, Reviewer/Monitor, Regional Coordinator) and fine-grained permissions.
- **Audit:** Logging for critical admin actions.
- **Enforcement:** Guard/decorator for all admin endpoints.

## 3. Scope
- Admin API endpoints.
- User management and role assignment.

## 4. Success Metrics
- 100% of admin endpoints protected by RBAC.
- Audit logs generated for all critical actions.
- Users without permission cannot access restricted endpoints.
