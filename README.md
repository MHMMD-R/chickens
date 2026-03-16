# Chickens Management System

A comprehensive poultry farm management solution featuring a mobile app for workers and an admin dashboard for owners/managers.

## Project Structure

- **`functions/`**: Cloud Functions for Firebase. Handles backend logic, user invites, role management, and RBAC enforcement.
- **`admin-dashboard/web/`**: React + TypeScript + Vite admin panel.
- **`app/`** (Root): React Native / Expo mobile app (not covered in this deployment guide).

## Quick Start (Admin Dashboard)

### Prerequisites
- Node.js v20+
- Firebase CLI (`npm install -g firebase-tools`)
- Google Cloud Project (`chick-6e31a`)

### Installation
```bash
# Backend
cd functions
npm install

# Frontend
cd ../admin-dashboard/web
npm install
```

### Local Development
```bash
# Run Frontend
cd admin-dashboard/web
npm run dev
```

## Deployment

Please refer to `RELEASE_CHECKLIST.md` for the detailed pre-flight check and deployment order.

**Summary:**
1. `firebase deploy --only firestore:rules,firestore:indexes`
2. `firebase deploy --only functions`
3. `cd admin-dashboard/web && npm run build && firebase deploy --only hosting`

## Security & Roles

- **Owner**: Full access to farm settings, members, and financial data.
- **Admin**: Can manage operations and members, but cannot delete the farm.
- **Supervisor**: Read-only access to sensitive data, write access to daily records.
- **Worker**: Write access to daily records only.

See `firestore.rules` for exact permission definitions.
