# CareerOS Database Documentation

## Architecture Rule
- **Authoritative Mongoose models** live in `backend/src/models/` (single source of truth — do not duplicate schemas here).
- This `database/` folder stores **documentation, ER diagrams, index specifications, and reference-only seed scripts**.

## Planned Collections
| Collection | Owner / Scope | Purpose |
|---|---|---|
| `users` | Global (unique `email`) | Auth credentials (bcrypt hash), role (`student` \| `admin`), email verification & reset tokens |
| `profiles` | `userId` (1:1) | Confirmed onboarding career profile |
| `careerpaths` | Public catalog (Admin-managed) | Roles explored in Career Explorer |
| `specialisations` | `careerPathId` | Specialisations per career path |
| `enrollments` | `userId` + `careerPathId` | Enrolled roles and progress status |
| `assignments` | `careerPathId` / `enrollmentId` | Role-specific Job Simulator tasks |
| `submissions` | `userId` + `assignmentId` | Submitted work & evidence |
| `evaluations` | `submissionId` | Rubric-based feedback & skill gaps |
| `speakingsessions` | `userId` | SpeakFlow transcripts, analysis & progress |
| `repositories` | `userId` | Submitted GitHub repository metadata |
| `repositoryanalyses` | `repositoryId` | File manifest, explanation, diagrams & slide deck |
| `applications` | `userId` | Application Tracker stages, deadlines & notes |
| `notifications` | `userId` | User notifications & reminders |
| `progress` | `userId` | Aggregated learning & skill metrics |

