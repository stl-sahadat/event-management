# Feature: Imam/Volunteer Profile Registry

## 1. User Story
As an Imam/Volunteer, I want to register my profile using my mobile number so that I can apply for foundation events and track my activity.

## 2. Acceptance Criteria
- Given I am a new user, When I enter my mobile number, Then I should receive an OTP.
- Given I have a mobile number, When I enter the OTP correctly, Then I should be logged in or asked to create a profile.
- Given I am creating a profile, When I submit the form (Name, Role, Location), Then it should be saved and normalised.
- Given the mobile number already exists, When I register, Then it should be identified as a returning user and auto-filled.
- Given I am an admin, When I view the profile, Then I should see the normalised mobile, category, and status.

## 3. Functional Requirements
- Mobile number normalisation to +8801XXXXXXXXX.
- Role-based category (Imam, Teacher, Volunteer, etc.).
- Location hierarchy: Division > District > Upazila > Union.
- Immutable point ledger tracking.
