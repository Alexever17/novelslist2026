# Novelslist Backend

Node.js backend API with file-based persistence.

## Environment

Copy `.env.example` to `.env` and customize values if needed.

Upload-related optional env vars:
- `MAX_BODY_MB` (default `20`) - max JSON request body size accepted by backend
- `MAX_IMAGE_MB` (default `10`) - max decoded uploaded image size

## Scripts

```bash
npm run dev
npm run start
```

## API Overview

- `POST /api/auth/register` (first account only)
- `POST /api/auth/login`
- `GET /api/auth/me`
- `POST /api/contact`
- `GET /api/novels`
- `GET /api/novels/export` (auth required)
- `POST /api/novels/import` (auth required)
- `GET /api/novels/:id`
- `POST /api/novels` (auth required)
- `PUT /api/novels/:id` (auth required)
- `DELETE /api/novels/:id` (auth required)
- `GET /uploads/:fileName` (uploaded images)

## Contact Email Delivery (Optional)

The contact endpoint always stores submissions in `data/contact-submissions.json`.

To also send each submission by email, configure:

- `CONTACT_EMAIL_FROM`
- `CONTACT_EMAIL_TO` (one or more recipients, comma-separated)
- `RESEND_API_KEY`
- `RESEND_API_URL` (optional, defaults to `https://api.resend.com/emails`)

## Import Notes

- Import body may be:
  - a JSON array of entries, or
  - an object with `entries` or `novels` array
- Optional `mode`:
  - `append` (default)
  - `replace` (replaces existing DB entries)
