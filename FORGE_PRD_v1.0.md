# FORGE — Product Requirements Document (PRD)

> **Product:** FORGE  
> **Tagline:** Built Through Progress.  
> **Document:** PRD v1.0  
> **Date:** 28 November 2026  
> **Product Type:** Gym Management & Fitness Performance Platform  
> **Platform:** Responsive Web Application

---

## 1. Product Overview

### 1.1 Product Identity

| Attribute | Description |
|---|---|
| Product Name | FORGE |
| Product Type | Web-based Gym Management & Fitness Tracking Platform |
| Product Category | Fitness SaaS / Gym Management |
| Tagline | Built Through Progress. |
| Primary Platform | Web Application |
| Responsive Support | Desktop, Tablet, Mobile |
| Primary Users | Gym Owner, Admin, Trainer, Member |
| Product Vision | Integrate gym operations and workout tracking into a structured, measurable, progressive experience. |

### 1.2 Product Vision

To build a fitness management platform that transforms gym operations and workout tracking into a structured, measurable, and progressive experience.

FORGE aims to help gyms manage member operations and help members understand, record, and measure their training development consistently.

### 1.3 Product Mission

- Simplify member and membership management.
- Provide structured workout programs.
- Record workout performance in detail.
- Support data-informed progressive overload.
- Provide insight into training consistency and performance.
- Reduce fragmented manual recordkeeping.

---

## 2. Problem Statement

Some small gyms and personal gyms manage operations using spreadsheets, chat, notes, and disconnected apps.

### 2.1 Problems FORGE Solves

- **Fragmented membership tracking:** Member data, packages, payments, and expiration dates are difficult to monitor in one system.
- **Unstructured workout programs:** Training plans are often stored in chats, notes, or spreadsheets.
- **Unmeasured progression:** Members lack a complete history of weight, reps, volume, and personal records.
- **No feedback loop:** Workout plans are not connected to actual training performance.
- **Operational inefficiency:** Administrators manually check membership status and payments.

### 2.2 Proposed Solution

FORGE provides five integrated domains:

1. Membership Management
2. Workout Program Management
3. Workout Tracking
4. Progressive Overload & Performance
5. Financial Management & Analytics

---

## 3. Target Users

FORGE will have four primary roles.

### 3.1 Gym Owner

- Manages overall gym operations.
- Oversees membership, finance, and performance.
- Manages users, roles, and system settings.

### 3.2 Admin

- Manages members, membership, payments, attendance, and operations.
- Performs day-to-day gym administration.

### 3.3 Trainer

- Creates workout programs.
- Manages assignments.
- Monitors member progress.
- Reviews workout sessions and provides feedback.

### 3.4 Member

- Views membership.
- Executes assigned workout programs.
- Records workout sessions.
- Views personal progression.

### 3.5 Role & Access Matrix

| Feature | Owner | Admin | Trainer | Member |
|---|---|---|---|---|
| Dashboard | Full | Full | Limited | Personal |
| Members | Full | Full | Assigned | Self |
| Membership | Full | Full | View | View |
| Payments | Full | Full | No | Own |
| Exercise Library | Full | Full | Full | View |
| Workout Program | Full | Full | Full | Assigned |
| Program Assignment | Full | Full | Full | No |
| Workout Session | Full | Full | View | Own |
| Progression | Full | Full | Assigned | Own |
| Analytics | Full | Full | Assigned | Personal |
| User Management | Full | Limited | No | No |
| Settings | Full | Limited | No | No |

> This is an initial matrix. Final access must use granular backend permissions, not merely frontend menu visibility.

---

## 4. Product Scope

### 4.1 Modules

| Module | Description | Priority |
|---|---|---|
| Authentication | Login, logout, password reset | P0 |
| Dashboard | Operational and performance summary | P0 |
| User Management | Roles and user accounts | P0 |
| Member Management | Member profile and status | P0 |
| Membership | Plans, renewal, expiration | P0 |
| Payment Management | Transaction recording | P0 |
| Exercise Library | Exercise master data | P0 |
| Workout Program | Program builder | P0 |
| Program Assignment | Training assignment | P0 |
| Workout Session | Actual training logs | P0 |
| Progression Tracking | Exercise performance history | P0 |
| Attendance | Gym check-in | P1 |
| Body Metrics | Body measurements | P1 |
| Analytics | Detailed analytics | P1 |
| Notification | Reminder and alert | P1 |
| QR Check-in | QR-based attendance | P2 |
| Nutrition | Food and nutrition tracking | P2 |
| AI Assistant | Intelligent fitness assistance | P2 |

**Priority definitions:** P0 = core MVP; P1 = enhancement after MVP; P2 = future development.

---

## 5. Functional Requirements

### 5.1 Authentication & Authorization

**FR-AUTH-001 — Authentication**

System must provide secure authentication for registered users.

| ID | Requirement | Priority |
|---|---|---|
| FR-AUTH-001 | Login using email and password | P0 |
| FR-AUTH-002 | Logout | P0 |
| FR-AUTH-003 | Password reset | P0 |
| FR-AUTH-004 | Role-based access control | P0 |
| FR-AUTH-005 | User activation and deactivation | P0 |
| FR-AUTH-006 | Authentication session management | P0 |
| FR-AUTH-007 | Login history | P1 |
| FR-AUTH-008 | Optional two-factor authentication | P2 |

#### Business Rules

- User cannot access protected pages or API endpoints without authentication.
- Members can only access permitted personal data.
- Trainers can access assigned members or data permitted by their permissions.
- Admin access to sensitive settings must be explicitly authorized.
- Deactivated users cannot log in.
- Authorization must be enforced on the backend.

### 5.2 Dashboard

**FR-DASH-001 — Dashboard Overview**

System must provide dashboards based on user role.

#### Owner/Admin Dashboard

- Total members.
- Active members.
- Expired members.
- Memberships expiring soon.
- Total revenue.
- Revenue trend.
- New members.
- Today's attendance.
- Recent payment activities.
- Membership distribution.

#### Trainer Dashboard

- Assigned members.
- Today's training schedule.
- Program assignments.
- Member training activity.
- Members with missed sessions.
- Progress review reminders.

#### Member Dashboard

- Current membership status.
- Membership expiration.
- Current active workout program.
- Today's workout.
- Recent workout activity.
- Personal records.
- Progress summary.

#### Acceptance Criteria

- Dashboard data is role-scoped.
- Member dashboards do not expose other members' data.
- Period filters are available where relevant.
- Loading, empty, and error states are implemented.
- Dashboard metrics are derived from persisted data, not hardcoded values.

### 5.3 Member Management

**FR-MEM-001 — Member CRUD**

System must allow authorized users to create and manage gym member records.

#### Member Data

| Field | Required | Description |
|---|---|---|
| Member ID | Yes | Unique identifier |
| Full Name | Yes | Member name |
| Email | Optional | Email |
| Phone | Yes | Phone number |
| Gender | Optional | Gender |
| Birth Date | Optional | Birth date |
| Address | Optional | Address |
| Photo | Optional | Profile photo |
| Join Date | Yes | Registration date |
| Status | Yes | Member status |
| Emergency Contact | Optional | Emergency contact |
| Notes | Optional | Admin notes |

#### Features

- Create member.
- Edit member.
- View member detail.
- Search and filter members.
- Manage member status.
- View member profile history.
- Assign trainer.
- Export member data.
- Archive member.

#### Member Status

| Status | Meaning |
|---|---|
| Active | Member active operationally |
| Inactive | Member inactive |
| Suspended | Member suspended |
| Archived | Member archived |

> Member status and membership status must be separate. A member account can be Active while its membership is Expired.

### 5.4 Membership Management

**FR-MSHIP-001 — Membership Lifecycle**

System must allow administrators to create, manage, renew, and monitor membership subscriptions.

#### Membership Package Fields

| Field | Description |
|---|---|
| Package Name | Package name |
| Duration | Package duration |
| Duration Unit | Days, weeks, or months |
| Price | Package price |
| Description | Package description |
| Status | Active / Inactive |
| Benefits | Membership benefits |
| Sessions Limit | Optional session limit |
| Freeze Eligibility | Optional freeze allowance |

#### Features

- Create, update, and disable packages.
- Assign package to member.
- Renew membership.
- Freeze membership (optional for MVP).
- Expiration management.
- Membership history.
- Payment linkage.
- Expiration reminders.
- Status monitoring.

#### Membership Status

| Status | Description |
|---|---|
| Pending | Awaiting activation or payment |
| Active | Membership active |
| Expired | Membership ended |
| Cancelled | Membership cancelled |
| Frozen | Membership temporarily frozen |

#### Membership Workflow

1. Select member.
2. Select package.
3. Create membership record.
4. Record payment.
5. Confirm activation according to configured policy.
6. Send expiration reminders.
7. Renew or allow expiration.

#### Business Rules

1. Each membership has its own record.
2. New membership records must not overwrite previous membership history.
3. Renewal must create a new membership or a clearly defined renewal record.
4. Membership has start and end dates.
5. Activation follows configured payment policy.
6. Expiration does not delete the member.
7. Cancellation requires a reason and audit history.
8. Package changes must not alter historical membership transactions.
9. Membership lifecycle status is derived or synchronized based on dates and lifecycle rules, not only manually.
10. Renewal policy is configurable.

#### Recommended Renewal Policy

Renewal begins after the current membership ends when the member renews before expiration.

Example:

| Membership | Start | End |
|---|---|---|
| Current | 1 Nov | 30 Nov |
| Renewal | 1 Dec | 30 Dec |

If the membership has expired, the next membership can begin on a selected activation date.

### 5.5 Payment Management

**FR-PAY-001 — Payment Records**

System must provide payment transaction management for membership purchases and renewals.

#### Payment Fields

| Field | Description |
|---|---|
| Payment ID | Unique payment ID |
| Membership ID | Related membership |
| Member ID | Related member |
| Amount | Payment amount |
| Payment Method | Cash, transfer, gateway |
| Payment Date | Payment date |
| Payment Status | Paid, Pending, Failed, Refunded |
| Reference Number | Transaction reference |
| Notes | Payment notes |
| Recorded By | Admin user |

#### Features

- Record payment.
- View payment history.
- Update payment status with authorization.
- Reconcile payments.
- Generate receipts.
- Record cancellation/refund adjustments.
- Revenue reporting.
- Filter by date, member, payment method, and status.

#### Business Rules

- Amount must be validated.
- Payments must not be deleted without audit history.
- Refunds must have transaction or adjustment records.
- Confirmation must be performed by an authorized user or verified gateway callback.
- Payment status and membership status must remain separate.
- Invoice numbers must be unique.

### 5.6 Exercise Library

**FR-EX-001 — Exercise Master**

System must provide a centralized exercise library.

#### Exercise Fields

| Field | Description |
|---|---|
| Exercise ID | Unique identifier |
| Name | Exercise name |
| Muscle Group | Primary muscle group |
| Secondary Muscle | Optional |
| Equipment | Equipment |
| Exercise Type | Compound / Isolation |
| Instructions | Description |
| Image | Exercise image |
| Video | Demonstration URL |
| Difficulty | Optional |
| Status | Active / Inactive |

#### Muscle Groups

- Chest
- Back
- Shoulders
- Biceps
- Triceps
- Quadriceps
- Hamstrings
- Glutes
- Calves
- Core

#### Equipment

- Barbell
- Dumbbell
- Machine
- Cable
- Bodyweight
- Resistance band
- Smith machine
- Other

#### Features

- Search exercise.
- Filter by muscle group.
- Filter by equipment.
- Create and update exercises.
- Exercise media.
- Duplicate exercise.
- Custom exercise.
- Exercise favorites (P1).

### 5.7 Workout Program Management

**FR-WP-001 — Workout Program Builder**

System must allow trainers and authorized administrators to create structured workout programs.

#### Program Fields

| Field | Description |
|---|---|
| Program ID | Unique identifier |
| Program Name | Program name |
| Description | Program overview |
| Goal | Strength, hypertrophy, endurance, general fitness |
| Difficulty | Beginner, intermediate, advanced |
| Duration | Program duration |
| Creator | User |
| Status | Draft, Active, Archived |

#### Program Structure

Program → Training Days → Program Exercises → Set Configuration.

Training days are ordered training days and are not restricted to calendar weekdays.

Examples:

- Day 1 – Push.
- Day 2 – Pull.
- Day 3 – Legs.
- Day 4 – Rest.
- Day 5 – Upper Body.
- Day 6 – Lower Body.
- Day 7 – Rest.

#### Program Exercise Fields

| Field | Description |
|---|---|
| Exercise | Exercise reference |
| Order | Exercise sequence |
| Sets | Target sets |
| Rep Range | Target repetitions |
| Target Weight | Optional |
| Target RPE | Optional |
| Rest Time | Rest duration |
| Tempo | Optional |
| Notes | Instructions |

#### Features

- Create and edit programs.
- Duplicate programs.
- Add training days.
- Add exercises.
- Drag-and-drop ordering.
- Configure sets and reps.
- Configure rest time.
- Program templates.
- Assign program to member.
- Program revision.
- Archive program.

#### Program Assignment Fields

| Field | Description |
|---|---|
| Member | Member reference |
| Program | Program reference |
| Trainer | Trainer reference |
| Start Date | Assignment start |
| End Date | Optional |
| Status | Active, Completed, Cancelled |
| Notes | Assignment notes |

> Assignment must reference a version or snapshot of the program. Editing a template must not retroactively change an assignment's historical program.

### 5.8 Workout Session & Logging

**FR-WS-001 — Workout Session Tracking**

System must allow members to execute assigned workouts and record actual performance.

#### Workout Session Fields

| Field | Description |
|---|---|
| Session ID | Unique session |
| Member | Member |
| Program Assignment | Assigned program |
| Training Day | Selected training day |
| Start Time | Session start |
| End Time | Session end |
| Status | In progress, Completed, Abandoned |
| Notes | Session notes |

#### Features

- Start workout.
- Resume workout.
- Finish workout.
- Abandon workout.
- Record exercise performance.
- Record sets, reps, weight, RPE, and rest.
- Exercise and session notes.
- Exercise substitution.
- Workout history.
- Session completion summary.

#### Set Log Fields

| Field | Description |
|---|---|
| Set Number | Set sequence |
| Weight | Actual weight |
| Reps | Actual reps |
| RPE | Effort level |
| Completed | Completion state |
| Notes | Optional |

#### UX Requirements

- Large touch targets.
- Minimal navigation during session.
- Previous workout data visible.
- Easy weight and reps input.
- Set completion feedback.
- Rest timer.
- Autosave.
- Workout resume.
- Session completion summary.

> Workout logging should tolerate unstable network conditions. Implement autosave and local session caching initially; full offline synchronization can be considered when validated.

### 5.9 Progressive Overload Engine

**FR-PROG-001 — Performance Progression**

System must provide performance analysis and progression suggestions based on historical workout data.

#### Objectives

- Track strength development.
- Track repetition development.
- Track training volume.
- Track consistency.
- Identify personal records.
- Suggest progression.
- Provide performance history.

#### Initial Progression Model

FORGE will initially implement **Double Progression**.

Maintain a weight until the member consistently meets the configured rep target across working sets, with suitable technique and effort. Then suggest a small weight increase.

#### Example

| Week | Weight | Set 1 | Set 2 | Set 3 |
|---|---:|---:|---:|---:|
| 1 | 40 kg | 8 | 8 | 8 |
| 2 | 40 kg | 9 | 8 | 8 |
| 3 | 40 kg | 10 | 9 | 9 |
| 4 | 40 kg | 12 | 12 | 12 |
| 5 | 42.5 kg | 8 | 8 | 8 |

This is an illustrative example. Progression must consider technique, effort, readiness, and tolerance to weight increases.

#### Progression Configuration

| Parameter | Default | Configurable |
|---|---|---|
| Minimum Reps | 8 | Yes |
| Maximum Reps | 12 | Yes |
| Number of Sets | 3 | Yes |
| Weight Increment | 2.5 kg | Yes |
| Progression Method | Double Progression | Yes |
| Target RPE | Optional | Yes |
| Minimum Progress Sessions | 1–2 | Yes |
| Deload Policy | Manual initially | Yes |

> Increment must not be hardcoded globally. Dumbbells, barbells, cables, and machines have different increments. Increasing weight is not always appropriate for every exercise or member.

#### Recommendation Rules

- If all working sets are completed at the upper end of the rep range, with suitable technique and effort, the system may suggest a weight increase.
- If the member is still within the rep range, maintain the weight and aim to gradually improve reps.
- If reps decrease or targets are not met, do not automatically suggest an increase.
- If the member reports pain or poor technique, pause progression and recommend review.
- Trainers or members can accept, ignore, or adjust suggestions according to permissions.

#### Progression Output

- Current weight.
- Previous weight.
- Previous reps.
- Current reps.
- Total volume.
- Progression status.
- Suggested next weight.
- Suggestion rationale.
- PR status.
- Performance trend.

#### Progression States

| State | Meaning |
|---|---|
| Maintain | Maintain current weight |
| Increase Suggested | Weight increase suggested |
| Reps Progression | Focus on reps |
| Performance Declined | Performance decreased |
| Review Required | Trainer review recommended |
| PR Achieved | Personal record achieved |

#### Personal Records

FORGE should support PR tracking based on:

- Maximum weight lifted.
- Best reps at a given weight.
- Estimated 1RM.
- Highest volume in a session.
- Highest volume for a specific exercise.

#### Estimated 1RM

A common estimation formula such as Epley may be used:

`Estimated 1RM = Weight × (1 + Reps / 30)`

Where:

- Weight = weight lifted.
- Reps = repetitions performed.

Estimated 1RM is an estimate, not a measured maximum. Use it for trend tracking, not as a substitute for safe assessment.

### 5.10 Body Metrics

**FR-BODY-001 — Body Metrics**

System must allow authorized users to record body metrics.

| Metric | MVP |
|---|---|
| Body Weight | Yes |
| Height | Yes |
| Waist | Optional |
| Chest | Optional |
| Arms | Optional |
| Thigh | Optional |
| Body Fat % | Optional |
| Photos | Later |

#### Requirements

- Record date.
- Record measurement.
- Display history and trends.
- Allow authorized trainer access.
- Protect privacy.
- Do not provide automated diagnoses or health claims.

### 5.11 Attendance & Check-in

**FR-ATT-001 — Attendance**

System must record gym attendance.

#### Attendance Fields

- Attendance ID.
- Member.
- Check-in date.
- Check-in time.
- Check-out time (optional).
- Check-in method.
- Recorded by.

#### MVP Features

- Manual check-in by admin.
- Search member.
- Attendance record.
- Attendance history.
- Daily attendance report.

#### P1 Features

- QR check-in.
- Self check-in.
- Membership validation.
- Duplicate check-in rules.
- Check-in analytics.

---

## 6. Analytics & Reporting

### 6.1 Gym Analytics

Owner/Admin can view operational analytics by period.

| Metric | Description |
|---|---|
| Total Members | Total registered members |
| Active Members | Members with active membership |
| Expired Members | Members with expired membership |
| New Members | Members registered during period |
| Membership Renewal Rate | Renewed / eligible memberships |
| Monthly Revenue | Total payments during period |
| Pending Payments | Unpaid transactions |
| Attendance Rate | Member attendance |
| Member Retention | Members retained |

#### Charts

- Member growth.
- Revenue trend.
- Membership distribution.
- Membership renewal.
- Attendance trend.
- Payment distribution.

### 6.2 Training Analytics

#### Member-level Metrics

| Metric | Description |
|---|---|
| Workout Frequency | Sessions per week |
| Workout Completion | Completed / planned sessions |
| Exercise Progress | Weight and reps development |
| Total Volume | Workload trend |
| PR History | Personal records |
| Program Adherence | Training completion |
| Body Metrics Trend | Body measurements |

#### Visualizations

- Strength progression.
- Volume trend.
- Workout consistency.
- Personal records.

---

## 7. Notifications

### 7.1 Notification System

FORGE should provide an internal notification system.

| Event | Recipient | Priority |
|---|---|---|
| Membership expiring | Member, Admin | P0 |
| Membership expired | Member, Admin | P0 |
| Payment pending | Admin | P0 |
| Payment confirmed | Member | P0 |
| New workout assigned | Member | P1 |
| Workout reminder | Member | P1 |
| PR achieved | Member | P1 |
| Trainer feedback | Member | P1 |
| Inactive member reminder | Admin/Trainer | P1 |

#### Channels

| Channel | Priority |
|---|---|
| In-app | P0 |
| Email | P1 |
| WhatsApp | P2 |
| Push Notification | P2 |

#### Membership Reminder Policy

Default configuration:

- 7 days before expiration.
- 3 days before expiration.
- 1 day before expiration.
- On expiration date.

Reminder schedules must be configurable. Notifications must not be sent repeatedly without appropriate controls.

---

## 8. User Experience Requirements

### 8.1 Admin UX

#### Design Principles

- Sidebar navigation.
- Table-based data management.
- Quick search.
- Filtering.
- Pagination.
- Bulk actions where appropriate.
- Clear status indicators.
- Quick member registration.
- Quick payment recording.
- Responsive layout.

### 8.2 Trainer UX

Trainers must be able to:

- View assigned members.
- Create programs.
- Assign programs.
- View member history.
- View progression.
- Review workout sessions.
- Provide feedback.

### 8.3 Member UX

#### Member Navigation

- Home.
- My Workout.
- Workout Session.
- Progress.
- Membership.
- Profile.

#### UX Requirements

- Mobile-first.
- Fast workout logging.
- Minimal form inputs.
- Visible previous workout performance.
- Clear workout status.
- Autosave.
- Accessible buttons.
- Readable text.
- Minimal navigation during workouts.

---

## 9. Application Sitemap

### 9.1 Admin Sitemap

| Menu | Submenu |
|---|---|
| Dashboard | Overview |
| Members | List, Detail, Create, Archive |
| Membership | Plans, Membership Records, Renewal |
| Payments | Transactions, Pending, History |
| Training | Programs, Exercise Library, Assignments |
| Attendance | Check-in, Attendance History |
| Analytics | Members, Revenue, Attendance, Training |
| Notifications | Notification Center |
| Settings | Users, Roles, General Settings |

### 9.2 Trainer Sitemap

| Menu | Submenu |
|---|---|
| Dashboard | Overview |
| Members | Assigned Members |
| Programs | Program Builder |
| Assignments | Program Assignment |
| Performance | Workout History, Progress |
| Feedback | Member Feedback |

### 9.3 Member Sitemap

| Menu | Submenu |
|---|---|
| Home | Overview |
| Workout | Current Program, Today's Workout |
| Training History | Sessions |
| Progress | Strength, Volume, PR |
| Membership | Current Membership, Payment History |
| Profile | Personal Information |

---

## 10. Technical Requirements

### 10.1 Recommended Architecture

```mermaid
flowchart TD
    A[Web Browser / Mobile Browser] --> B[Vue.js Frontend]
    B --> C[Express.js Backend]
    C --> D[(PostgreSQL)]
    C --> E[Redis]
    C --> F[Object Storage]
    E --> G[Queue Worker]
    G --> H[Notification Services]
```

### 10.2 Technology Stack

| Layer | Technology | Purpose |
|---|---|---|
| Frontend | Vue.js (Vue 3) | Web UI |
| Frontend Build Tool | Vite | Development and build |
| Language | TypeScript | Frontend and backend development |
| UI | Tailwind CSS | Styling |
| UI Components | shadcn-vue | Component system |
| State Management | Pinia | Client state |
| Routing | Vue Router | Client-side routing |
| HTTP Client | Axios | API communication |
| Icons | Lucide (lucide-vue-next) | Icons |
| Charts | ApexCharts (vue3-apexcharts) | Analytics |
| Backend | Express.js (Node.js) | REST API |
| ORM | Prisma | Database access and migrations |
| Database | PostgreSQL | Database |
| Cache | Redis | Cache and queue |
| Authentication | JWT (jsonwebtoken) + Passport.js | Token-based API authentication |
| API Documentation | OpenAPI | API specification |
| Storage | S3-compatible / Local | Media storage |
| Deployment | Docker | Containerization |
| Web Server | Nginx | Reverse proxy |
| CI/CD | GitHub Actions | Automation |

### 10.3 Backend Architecture

Use a modular monolith.

```text
forge-backend/
├── src/
│   ├── modules/
│   │   ├── auth/
│   │   ├── users/
│   │   ├── members/
│   │   ├── membership/
│   │   ├── payments/
│   │   ├── exercises/
│   │   ├── programs/
│   │   ├── workout-sessions/
│   │   ├── progression/
│   │   ├── attendance/
│   │   ├── analytics/
│   │   └── notifications/
│   ├── middleware/
│   │   ├── auth.ts
│   │   ├── authorize.ts
│   │   └── error-handler.ts
│   ├── services/
│   ├── utils/
│   ├── config/
│   ├── routes/
│   │   └── api.ts
│   ├── app.ts
│   └── server.ts
├── prisma/
│   ├── schema.prisma
│   ├── migrations/
│   └── seed.ts
├── tests/
└── package.json
```

This is an organizational approach, not a requirement to create every module as a separate package. Express's normal routing, middleware, controllers, services, and Prisma models remain applicable.

### 10.4 Frontend Architecture

```text
forge-frontend/
├── src/
│   ├── assets/
│   ├── components/
│   │   ├── ui/
│   │   ├── layout/
│   │   ├── dashboard/
│   │   └── workout/
│   ├── modules/
│   │   ├── auth/
│   │   ├── members/
│   │   ├── membership/
│   │   ├── payments/
│   │   ├── exercises/
│   │   ├── programs/
│   │   ├── sessions/
│   │   ├── progression/
│   │   └── analytics/
│   ├── composables/
│   ├── router/
│   ├── stores/
│   ├── types/
│   ├── services/
│   ├── App.vue
│   └── main.ts
├── public/
└── vite.config.ts
```

### 10.5 Database Design Principles

- Relational database.
- Foreign key constraints.
- Proper indexing.
- Unique identifiers.
- Audit history for critical changes.
- Soft delete where appropriate.
- Transaction management.
- Workout program versioning.
- Separate membership and payment records.
- Separate workout plan and actual workout logs.
- Separate user account and member profile.
- Timestamps.
- Avoid overwriting historical performance.

---

## 11. Non-Functional Requirements (NFR)

### 11.1 Performance

| ID | Requirement | Target |
|---|---|---|
| NFR-P-001 | Standard page load | < 3 seconds |
| NFR-P-002 | API response time | < 500 ms for common queries |
| NFR-P-003 | Dashboard query | < 3 seconds |
| NFR-P-004 | Workout logging response | < 1 second under normal conditions |
| NFR-P-005 | Pagination | Required for large datasets |

Targets are initial goals under normal conditions, not guaranteed SLAs. Validate through performance testing.

### 11.2 Security

| ID | Requirement |
|---|---|
| NFR-S-001 | HTTPS in production |
| NFR-S-002 | Secure password hashing |
| NFR-S-003 | Backend authorization on protected endpoints |
| NFR-S-004 | Input validation |
| NFR-S-005 | SQL injection protection |
| NFR-S-006 | XSS protection |
| NFR-S-007 | CSRF protection when cookie-based authentication is used |
| NFR-S-008 | Rate limiting |
| NFR-S-009 | Audit logging |
| NFR-S-010 | Secure password reset |
| NFR-S-011 | Database backups |
| NFR-S-012 | No plaintext storage of sensitive information |
| NFR-S-013 | Access control for member data and body metrics |

### 11.3 Availability & Reliability

- Initial aspirational availability target: 99% monthly.
- Automated database backup.
- Recovery procedure.
- Error logging.
- Monitoring.
- Queue retry.
- Transaction integrity.
- Database migration management.

### 11.4 Scalability

FORGE should be capable of evolving to support:

- One gym initially.
- 1,000+ members.
- Multiple trainers.
- Multiple locations in a later phase.
- Increasing workout logs.
- Large exercise libraries.

Multi-gym tenancy is out of MVP scope. If FORGE is intended to become SaaS, tenant isolation should be designed from the beginning. Do not add a `gym_id` field without designing isolation, authorization, and data ownership.

### 11.5 Usability

- Responsive design.
- Mobile-first member interface.
- Accessible forms.
- Consistent design system.
- Clear statuses.
- Minimal steps for workout logging.
- Consistent navigation.
- Loading, error, empty, and success states.

---

## 12. Key Product Metrics

| KPI | Measurement | Initial Target |
|---|---|---|
| Member registration | Registrations per month | Track |
| Membership renewal | Renewals / eligible memberships | ≥ 60% |
| Workout adherence | Completed / planned sessions | ≥ 70% |
| Member retention | Members retained per period | Track |
| Workout logging adoption | Members logging workouts | ≥ 70% of active members |
| Membership data completeness | Complete member profiles | ≥ 90% |
| Payment records completeness | Recorded transactions | 100% |
| Workout completion | Sessions completed | Track |
| PR tracking | PR events recorded | Track |

These are initial product validation targets, not industry benchmarks. Evaluate them after real usage data becomes available.

### 12.1 North Star Metric

**Weekly Active Training Members**

The number of members who complete and record at least one valid workout session in a week.

This metric is more relevant than account count alone, measures core usage, connects the product to training engagement, and can be developed into retention metrics.

---

## 13. MVP Acceptance Criteria

### Authentication

- [ ] Users can log in.
- [ ] Users can log out.
- [ ] Users can reset passwords.
- [ ] Role permissions work.
- [ ] Users cannot access unauthorized routes or APIs.

### Member Management

- [ ] Admin can create members.
- [ ] Admin can edit members.
- [ ] Admin can search members.
- [ ] Admin can view member details.
- [ ] Admin can archive members.
- [ ] Members can only access permitted personal data.

### Membership

- [ ] Admin can create membership packages.
- [ ] Admin can assign membership.
- [ ] Membership has start and end dates.
- [ ] Membership has a status.
- [ ] Membership renewal works.
- [ ] Membership history is available.
- [ ] Expired memberships can be identified.

### Payment

- [ ] Admin can record payments.
- [ ] Payments are linked to memberships.
- [ ] Payment history is available.
- [ ] Payment status updates require authorization.
- [ ] Payments can be filtered.

### Exercise Library

- [ ] Admin/trainer can create exercises.
- [ ] Exercises can be categorized.
- [ ] Exercises can be searched.
- [ ] Exercises can be used in programs.

### Workout Program

- [ ] Trainer can create programs.
- [ ] Trainer can create training days.
- [ ] Trainer can add exercises.
- [ ] Trainer can configure sets, reps, rest, and targets.
- [ ] Trainer can assign programs to members.
- [ ] Members can view active programs.

### Workout Session

- [ ] Members can start workouts.
- [ ] Members can record sets.
- [ ] Members can record weight and reps.
- [ ] Workout sessions can be completed.
- [ ] Workout history is saved.
- [ ] Members can view previous performance.
- [ ] Interrupted sessions can be resumed.

### Progressive Overload

- [ ] System compares exercise performance.
- [ ] System calculates total volume.
- [ ] System displays progression history.
- [ ] System detects PRs.
- [ ] System produces progression suggestions.
- [ ] System does not automatically increase weight without clear rules and validation.
- [ ] Members or trainers can view suggestion rationale.

---

## 14. Out of Scope — MVP

| Feature | Reason |
|---|---|
| AI Fitness Coach | Not required to validate core product |
| Nutrition Tracking | Separate domain |
| Automatic Payment Gateway | Manual tracking sufficient initially |
| QR Check-in | Can be added after core workflow |
| WhatsApp Automation | Requires integration |
| Multi-gym Tenant | Not initially required |
| Advanced BI | Requires historical data |
| Wearable Integration | External integration complexity |
| Smart Equipment Integration | Hardware dependency |
| Video Coaching | Media infrastructure |
| Marketplace | Outside core scope |
| Automated Medical Advice | Not product objective |

> The largest project risk is not lack of features. It is adding too many features before workout logging and progression are genuinely usable.

---

## 15. Risks & Mitigation

| Risk | Impact | Mitigation |
|---|---|---|
| Overengineering | Slow development | Modular monolith |
| Complex workout logging | Low adoption | Mobile-first UX |
| Inaccurate progression | Injury risk / poor recommendations | Conservative logic and trainer oversight |
| Data inconsistency | Incorrect analytics | Constraints and transaction management |
| Unauthorized access | Data breach | RBAC, policies, security tests |
| Program template changes | Historical data changes | Versioning / snapshots |
| Membership confusion | Incorrect expiration | Lifecycle rules |
| Loss of workout data | User dissatisfaction | Autosave and backup |
| Feature creep | Delayed MVP | Strict P0 scope |
| Poor retention | Low product usage | Measure training engagement |

---

## 16. Product Development Roadmap

### Phase 1 — Foundation

- Authentication.
- RBAC.
- Dashboard skeleton.
- Database architecture.
- Design system.
- User management.

### Phase 2 — Gym Operations

- Member management.
- Membership plans.
- Membership lifecycle.
- Payment records.
- Basic reporting.

### Phase 3 — Training

- Exercise library.
- Program builder.
- Program assignment.
- Trainer management.

### Phase 4 — Performance

- Workout session.
- Set logging.
- Workout history.
- Mobile-first session UX.

### Phase 5 — Progression

- Double progression.
- Volume tracking.
- PR detection.
- Estimated 1RM.
- Analytics.

### Phase 6 — Enhancement

- QR check-in.
- Notifications.
- PWA.
- Body metrics.
- Advanced analytics.

This is a suggested sequence, not a fixed calendar commitment.

---

## 17. Initial Design Direction

### 17.1 Brand Attributes

- **Strong:** Strength, discipline, consistency.
- **Technical:** Data-driven progression.
- **Minimal:** Simple and focused UI.
- **Premium:** High-quality digital experience.
- **Progressive:** Constant improvement.

### 17.2 Color Palette

| Color | Hex | Usage |
|---|---|---|
| Forge Black | `#171717` | Main brand |
| Steel Gray | `#27272A` | Sidebar / dark surface |
| Forge Teal | `#0D9488` | Primary accent |
| Slate | `#64748B` | Secondary |
| Light Gray | `#F3F4F6` | Background |
| White | `#FFFFFF` | Surface |
| Success | `#22C55E` | Status |
| Warning | `#F59E0B` | Status |

### 17.3 Typography

- Headings: Manrope or Inter.
- Body: Inter.
- Data: Inter with tabular numbers.

### 17.4 Design Style

- Dark sidebar.
- Light primary workspace.
- Teal accent.
- Rounded cards.
- Minimal shadows.
- Clean charts.
- Dense but readable tables.
- Mobile workout interface.

---

## 18. Final Product Definition

**FORGE — Built Through Progress.**

FORGE is a gym management and fitness performance platform designed to manage membership operations, structured training programs, workout sessions, and measurable strength progression.

### Core Product Pillars

1. **Membership Management:** Member lifecycle and gym operations.
2. **Workout Programming:** Structured and personalized training.
3. **Workout Tracking:** Actual training performance.
4. **Progressive Overload:** Data-driven progression.
5. **Analytics:** Operational and performance insights.

### Initial Development Priorities

1. Authentication & Role Management.
2. Membership Management.
3. Payment Management.
4. Exercise Library.
5. Workout Program Builder.
6. Workout Session Tracking.
7. Progressive Overload Engine.
8. Analytics & Enhancement.

---

## 19. Next Deliverable: FORGE System Blueprint

This PRD is the baseline product specification. The next deliverable should translate requirements into a concrete system blueprint:

- Detailed database ERD.
- Database tables, columns, indexes, and constraints.
- Backend module architecture.
- API endpoint specification.
- RBAC permission mapping.
- Frontend sitemap and wireframes.
- Implementation sequence and technical backlog.

> **Document:** FORGE PRD v1.0 — Baseline specification. Requirements changes during development should be tracked as revisions rather than silently expanding MVP scope.
