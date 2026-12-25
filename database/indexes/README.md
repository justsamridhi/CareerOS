# Planned MongoDB Indexes

Create these indexes directly in the corresponding `backend/src/models/*.ts` schemas and verify them in Atlas before production deployment.

| Collection | Index Fields | Options | Reason |
|---|---|---|---|
| `users` | `{ email: 1 }` | `unique: true` | Prevent duplicate accounts (store normalized lowercase) |
| `profiles` | `{ userId: 1 }` | `unique: true` | Enforce one profile per user |
| `careerpaths` | `{ slug: 1 }` | `unique: true` | Fast role lookup by URL slug |
| `specialisations` | `{ careerPathId: 1, slug: 1 }` | `unique: true` | Prevent duplicate specialisations per role |
| `enrollments` | `{ userId: 1, careerPathId: 1 }` | `unique: true` | Prevent duplicate role enrollments |
| `assignments` | `{ careerPathId: 1, difficulty: 1 }` | index | Fast simulator task filtering |
| `submissions` | `{ userId: 1, assignmentId: 1, attempt: 1 }` | `unique: true` | Track ordered attempts cleanly |
| `evaluations` | `{ submissionId: 1 }` | `unique: true` | One canonical evaluation per submission |
| `speakingsessions` | `{ userId: 1, createdAt: -1 }` | index | Recent session history pagination |
| `repositories` | `{ userId: 1, repoUrl: 1 }` | `unique: true` | Avoid duplicate repo tracking per user |
| `repositoryanalyses` | `{ repositoryId: 1, createdAt: -1 }` | index | Fetch latest analysis per repo |
| `applications` | `{ userId: 1, stage: 1, deadline: 1 }` | index | Filter tracker by stage & upcoming deadlines |
| `notifications` | `{ userId: 1, read: 1, createdAt: -1 }` | index | Unread notifications feed |
| `progress` | `{ userId: 1 }` | `unique: true` | Fast dashboard summary lookup |

