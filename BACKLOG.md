# Product Backlog

## Epics & User Stories

### Epic: Public Site
**S1-01: As a visitor, I want to browse event details so that I can decide to apply.**
- **Phase:** P1
- **Priority:** Must
- **Estimate:** M
- **Acceptance Criteria:**
  - Given I am a visitor, When I land on the public site, Then I should see a list of upcoming events.
  - Given I am looking at an event, When I click on an event, Then I should see its detailed description and registration deadline.
  - Given I am on the event details page, When I click 'Apply', Then I should be redirected to the registration flow.

### Epic: Events
**S1-02: As an event admin, I want to create events so that applicants can register.**
- **Phase:** P1
- **Priority:** Must
- **Estimate:** L
- **Acceptance Criteria:**
  - Given I am an event admin, When I create a new event, Then I should be able to define title, date, location, and capacity.
  - Given I have created an event, When I save it, Then it should appear on the public site.
  - Given I am an event admin, When I update an event, Then the changes should reflect on the public site immediately.

### Epic: Identity & Magic Link
**S2-01: As an applicant, I want to login via magic link so that I don't need a password.**
- **Phase:** P1
- **Priority:** Must
- **Estimate:** S
- **Acceptance Criteria:**
  - Given I am an applicant, When I enter my email, Then I should receive a magic link via email.
  - Given I receive the email, When I click the magic link, Then I should be logged in automatically.
  - Given I click the link, When it expires, Then I should be asked to request a new link.

### Epic: Application & Screening
**S3-01: As an applicant, I want to apply for events so that I can join.**
- **Phase:** P1
- **Priority:** Must
- **Estimate:** L
- **Acceptance Criteria:**
  - Given I am on the registration flow, When I fill out the application form, Then I should be able to submit it.
  - Given I have submitted the application, When I view my dashboard, Then I should see 'Pending' status.
  - Given I submit an application, When I make an error, Then I should see validation feedback.

**S3-02: As a follow-up officer, I want to screen applicants so that we select the best candidates.**
- **Phase:** P2
- **Priority:** Must
- **Estimate:** M
- **Acceptance Criteria:**
  - Given I am a follow-up officer, When I view the list of applicants, Then I should be able to review their profiles.
  - Given I am reviewing an application, When I approve it, Then the trainee receives a confirmation email.
  - Given I am reviewing an application, When I reject it, Then I should provide a reason.

### Epic: Automation Engine
**S4-01: As an admin, I want to automate follow-up emails so that we stay connected.**
- **Phase:** P3
- **Priority:** Should
- **Estimate:** L
- **Acceptance Criteria:**
  - Given I am an admin, When I set up a campaign, Then I should define triggers (e.g., 3 days after event).
  - Given a trigger occurs, When the engine runs, Then the email is sent automatically.
  - Given the email is sent, When I view the campaign report, Then I should see the delivery status.

### Epic: Notifications
**S4-02: As a trainee, I want to receive SMS notifications so that I don't miss updates.**
- **Phase:** P2
- **Priority:** Must
- **Estimate:** S
- **Acceptance Criteria:**
  - Given an event update, When the system triggers, Then an SMS notification is sent to the trainee.
  - Given the trainee receives the SMS, When they read it, Then they should see the event details.
  - Given an invalid phone number, When the system attempts to send, Then it should log the failure.

### Epic: Field Reports & Scoring
**S5-01: As a trained imam, I want to submit field reports so that the organization can track progress.**
- **Phase:** P4
- **Priority:** Should
- **Estimate:** M
- **Acceptance Criteria:**
  - Given I am an imam, When I log in, Then I should see a button to submit a report.
  - Given I fill the report form, When I submit, Then the report is saved in the database.
  - Given I submit a report, When I view my submissions, Then I should see the status and score assigned.

### Epic: Ranking & Red Flag
**S5-02: As a senior authority, I want to see flagged trainees so that I can intervene.**
- **Phase:** P5
- **Priority:** Could
- **Estimate:** L
- **Acceptance Criteria:**
  - Given I am a senior authority, When I view the dashboard, Then I should see a list of 'Red Flag' trainees.
  - Given a trainee is flagged, When I click their profile, Then I should see why they were flagged.
  - Given I intervene, When I resolve the issue, Then I should be able to clear the flag.

### Epic: Admin Portal
**S6-01: As a super admin, I want to manage users so that I can control access.**
- **Phase:** P1
- **Priority:** Must
- **Estimate:** M
- **Acceptance Criteria:**
  - Given I am a super admin, When I view the users list, Then I should be able to edit roles.
  - Given I change a role, When I save, Then the user access is updated immediately.
  - Given a new user, When I create an account, Then I should assign the correct role.

### Epic: Live Dashboard
**S6-02: As a regional coordinator, I want to view a live dashboard so that I can see real-time status.**
- **Phase:** P3
- **Priority:** Should
- **Estimate:** L
- **Acceptance Criteria:**
  - Given I am a regional coordinator, When I open the dashboard, Then I should see real-time metrics.
  - Given the dashboard is open, When data updates, Then the view should refresh automatically.
  - Given I am viewing the dashboard, When I filter by region, Then the data should update accordingly.

### Epic: Security
**S7-01: As a super admin, I want to audit all actions so that we remain secure.**
- **Phase:** P1
- **Priority:** Must
- **Estimate:** L
- **Acceptance Criteria:**
  - Given any user action, When it is performed, Then it should be recorded in the audit log.
  - Given I am a super admin, When I view logs, Then I should be able to search by user and date.
  - Given sensitive action, When it is performed, Then the audit log should include the previous and new values.

### Epic: Reports
**S8-01: As a monitor, I want to generate performance reports so that we can evaluate effectiveness.**
- **Phase:** P4
- **Priority:** Should
- **Estimate:** M
- **Acceptance Criteria:**
  - Given I am a monitor, When I select criteria, Then I should be able to generate a report.
  - Given the report is generated, When I view it, Then I should see charts and tables.
  - Given the report, When I export it, Then it should be available in CSV/PDF format.

### Epic: Trainee Portal
**S8-02: As a trained volunteer, I want to access my learning profile so that I can track my progress.**
- **Phase:** P2
- **Priority:** Should
- **Estimate:** S
- **Acceptance Criteria:**
  - Given I am a trainee, When I log in, Then I should see my profile and progress metrics.
  - Given I am on my profile, When I click 'View Details', Then I should see a summary of completed activities.
  - Given I have completed an activity, When I view my profile, Then the progress bar should update.

### Epic: Resource Library
**S8-03: As a content editor, I want to manage library resources so that trainees have updated materials.**
- **Phase:** P2
- **Priority:** Should
- **Estimate:** M
- **Acceptance Criteria:**
  - Given I am a content editor, When I log in, Then I should see the 'Manage Resources' option.
  - Given I am in 'Manage Resources', When I upload a document, Then it should be added to the library.
  - Given I have uploaded a resource, When I view the library as a trainee, Then the resource should be accessible.

### Epic: Regional Engagement
**S8-04: As a regional coordinator, I want to manage regional events so that we reach more people.**
- **Phase:** P5
- **Priority:** Could
- **Estimate:** L
- **Acceptance Criteria:**
  - Given I am a regional coordinator, When I create an event, Then I should assign it to my region.
  - Given I view regional events, When I filter, Then I should see only my region's events.
  - Given an event, When it is assigned to my region, Then regional volunteers should be invited automatically.

## Traceability Table

| Proposal Section | Epic | Story IDs |
|---|---|---|
| 1.1 (1) | Events | S1-02 |
| 1.1 (2) | Admin Portal | S6-01 |
| 1.1 (3) | Automation Engine | S4-01 |
| 1.1 (4) | Resource Library | S8-03 |
| 1.1 (5) | Regional Engagement | S8-04 |
| 2 Layer 1 | Public Site | S1-01 |
| 2 Layer 2 | Scoring & Ranking | S5-01 |
| 3.1 | Public Site | S1-01 |
| 4.1 | Events | S1-02 |
| 5.0 | Trainee Portal | S8-02 |
| 6.4 | Notifications | S4-02 |
| 7.0 | Ranking & Red Flag | S5-02 |
| 9.0 | Admin Portal | S6-01 |
| 11.0 | Security | S7-01 |
| 11.1 | Live Dashboard | S6-02 |
