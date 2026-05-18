# Content Pool Task Board Integration

This document describes how to extend XHS Workbench into a separate content pool and task board system.

The recommended architecture is to keep this workbench as the content production source and build a separate backend for user accounts, assignment state, publication proof, and review.

## Current Workbench Responsibilities

XHS Workbench can:

1. Generate multiple topics from a seed keyword.
2. Generate one XHS-style post package for each topic.
3. Generate title candidates, selected title, body, hashtags, cover text, visual style, image plan, and image prompts.
4. Generate 3:4 images via an OpenAI-compatible Images API.
5. Save each post package to disk and create ZIP downloads.

Generated data is stored under:

```text
data/jobs/<job-id>/
  job.json
  topics.json
  posts/
    <post-id>/
      meta.json
      post.md
      publish.txt
      images/
      <post-id>.zip
  <job-id>.zip
```

Only jobs with `status === "done"` and posts with usable text or generated images should be imported into a public content pool.

## Post Shape

A generated post usually contains:

```json
{
  "id": "01-example-post",
  "index": 0,
  "status": "images_done",
  "contentMode": "operational",
  "topic": {
    "topic": "Topic sentence",
    "pillar": "新手入门",
    "audience": "Target audience",
    "angle": "Content angle",
    "why": "Why it is useful",
    "risk": "Compliance notes",
    "suggestedMode": "operational",
    "contentShape": "新手流程",
    "selectionScore": 88
  },
  "visualStyle": {
    "templateId": "process-map",
    "styleName": "流程地图风",
    "palette": "Warm white, light blue, brand accent",
    "layout": "Step numbers + path arrows",
    "elements": ["Number dots", "Path arrows"],
    "avoid": ["Real maps", "Third-party logos"]
  },
  "titleCandidates": [],
  "selectedTitle": "Selected title",
  "coverText": "Cover text",
  "body": "Post body",
  "hashtags": ["#tag"],
  "imagePlan": [
    {
      "slot": "01-cover",
      "type": "cover",
      "text": "Text rendered on image",
      "prompt": "Internal image-generation prompt"
    }
  ],
  "images": [
    {
      "slot": "01-cover",
      "fileName": "01-cover.png",
      "mimeType": "image/png",
      "status": "done"
    }
  ]
}
```

For an end-user task board, expose only:

- title
- body
- hashtags
- images
- optional publishing note

Do not expose:

- internal prompts
- model logs
- API configuration
- brand knowledge base
- private compliance notes

## Recommended Architecture

```text
XHS Workbench
  content generation, local review, ZIP export
        |
        | import done posts
        v
Task Board Backend
  content pool, users, assignment locks, publication proof
        |
        v
Mini app / web app
  user registration, task pickup, image save, proof upload
```

The task board should not directly read private local files from a user's machine in production. Import post packages into a real backend and copy images to public HTTPS object storage.

## Suggested Tables

### `users`

```text
id
external_id
nickname
avatar_url
status
created_at
updated_at
```

### `works`

One work is one generated post package.

```text
id
source_job_id
source_post_id
source_created_at
title
cover_text
body
hashtags_json
publish_note
pillar
content_mode
content_shape
visual_template_id
region
topic_json
visual_style_json
quality_json
status
assigned_user_id
assigned_task_id
assigned_at
used_at
released_at
created_at
updated_at
```

Suggested `works.status`:

- `available`
- `assigned`
- `submitted`
- `completed`
- `disabled`

### `work_images`

```text
id
work_id
slot
type
sort_order
file_name
url
width
height
mime_type
created_at
```

### `tasks`

```text
id
user_id
work_id
status
assigned_at
cancelled_at
submitted_at
completed_at
published_url
screenshot_urls_json
cancel_reason
review_note
created_at
updated_at
```

Suggested `tasks.status`:

- `assigned`
- `cancelled`
- `submitted`
- `completed`
- `rejected`

### `assignment_logs`

```text
id
work_id
user_id
task_id
action
from_status
to_status
note
created_at
```

## Assignment Rules

Assignment must be atomic. Two users must never receive the same work.

Recommended flow:

1. User selects a content type.
2. Backend opens a database transaction.
3. Backend queries one matching `available` work and locks it.
4. Backend creates a task.
5. Backend updates the work to `assigned`.
6. Backend commits the transaction.
7. API returns the task detail.

PostgreSQL example:

```sql
SELECT *
FROM works
WHERE status = 'available'
  AND pillar = $1
ORDER BY created_at ASC
FOR UPDATE SKIP LOCKED
LIMIT 1;
```

## Cancel Rules

If a user cancels before submitting publication proof:

1. Mark task as `cancelled`.
2. Mark work as `available`.
3. Clear `assigned_user_id`, `assigned_task_id`, and `assigned_at`.
4. Write an assignment log.

Do not allow ordinary cancellation after publication proof has been submitted.

## Submission Rules

After publishing, users should submit:

- published post URL
- at least one screenshot

Suggested flow:

1. User submits URL and screenshots.
2. Task becomes `submitted`.
3. Work becomes `submitted`.
4. Admin reviews.
5. If approved, task and work become `completed`.
6. Completed works are never assigned again.

For a minimal MVP, submitted tasks can be auto-completed, but keeping `submitted` makes future review easier.

## Import Strategy

First version:

```bash
node scripts/import-from-workbench.js /path/to/xhs-workbench/data/jobs
```

Import logic:

1. Traverse `data/jobs/*/job.json`.
2. Keep only `job.status === "done"`.
3. Keep posts that are not failed and have body or generated images.
4. Use `source_job_id + source_post_id` for idempotency.
5. Upload or copy images to HTTPS-accessible storage.
6. Create or update `works` and `work_images`.

Later, the workbench can expose a read-only export endpoint:

```http
GET /api/pool/export
Authorization: Bearer <EXPORT_TOKEN>
```

## MVP Scope

Recommended first version:

1. Backend database.
2. Import script from `data/jobs`.
3. Image sync to object storage or a public static directory.
4. User login.
5. Content type selection.
6. Assign one work.
7. Show title, body, hashtags, and images.
8. Copy text and save images.
9. Cancel task and release work.
10. Submit published URL and screenshots.
11. Simple admin page for submissions.

