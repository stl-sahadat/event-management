# Entity Relationship Diagram

```mermaid
erDiagram
    Profile ||--o{ Application : submits
    Profile ||--o{ Participation : has
    Profile ||--o{ Submission : makes
    Profile ||--o{ ResourceView : views
    Profile ||--o{ Attendance : records
    Profile ||--o{ Session : has

    Event ||--o{ Application : receives
    Event ||--o{ Participation : contains
    Event ||--o{ EventForm : has
    Event ||--o{ ClassSession : includes
    Event ||--o{ Poll : contains
    Event ||--o{ ReliefTeam : employs
    Event ||--o{ ScreeningRule : applies
    Event ||--o{ Pass : offers

    EventForm ||--o{ FormField : contains

    Application ||--o{ Selection : processes
    Pass ||--o{ Selection : assigned

    ClassSession ||--o{ Attendance : tracks

    AutomationJob ||--o{ AutomationRun : triggers

    Poll ||--o{ PollResponse : receives
    PollResponse ||--o{ Profile : submits

    Notice ||--o{ Media : contains
    Blog ||--o{ Media : contains
    Album ||--o{ Media : contains

    AdminUser ||--o{ Role : assigned
    Role ||--o{ Permission : grants
    AdminUser ||--o{ AuditLog : performs

    GeoUnit ||--o{ Event : hosts
```
