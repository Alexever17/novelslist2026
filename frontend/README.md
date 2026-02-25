# Novelslist Frontend

Frontend for the rebuilt novels tracker app.

## Environment

Create `.env` from `.env.example` if you need a custom API URL:

```bash
VITE_API_URL=http://localhost:4000
```

## Scripts

```bash
npm run dev
npm run build
npm run lint
```

## Features

- Public library page with newest-carousel and sortable/filterable novel table
- Full novel detail modal (review, ranking, metadata, and external link)
- Login/register page
- Protected admin page to create, edit, and delete novels
- Admin import/export tools for JSON migration and backups
- Image support via external URL or direct upload
