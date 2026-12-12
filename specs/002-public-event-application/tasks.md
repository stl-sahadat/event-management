# Tasks: Public Event Application Flow

- [ ] Create `OTP` model in `prisma/schema.prisma`
- [ ] Implement `AuthService` (NestJS) with OTP logic (generate, verify, rate-limit, expiry)
- [ ] Implement `ApplicationService` (NestJS) for profile/submission logic
- [ ] Implement `POST /auth/otp/send` and `POST /auth/otp/verify` in API
- [ ] Implement `POST /applications` in API
- [ ] Set up BullMQ consumer for SMS confirmation
- [ ] Build Application Form UI in Next.js
- [ ] Implement local-storage draft management in Next.js
- [ ] Implement invisible captcha integration
- [ ] Write Playwright test simulating network drop
