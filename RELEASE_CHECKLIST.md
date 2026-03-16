# Release Checklist - Admin Dashboard

## 1. Pre-Deployment Checks

### Environment
- [ ] **Config**: Ensure `.env` or Firebase Config has correct `PROJECT_ID` (`chick-6e31a`).
- [ ] **Secrets**: Verify `GOOGLE_APPLICATION_CREDENTIALS` (if needed for local scripts) or Firebase CLI login.
- [ ] **Clean Build**:
  ```bash
  cd functions && npm install && npm run build
  cd ../admin-dashboard/web && npm install && npm run build
  ```

### Data & Security
- [ ] **Rules**: Verify `firestore.rules` matches the latest RBAC requirements.
- [ ] **Indexes**: Ensure `firestore.indexes.json` is deployed to avoid "Index Missing" errors on new queries.
  ```bash
  firebase deploy --only firestore:indexes
  ```
- [ ] **Seeding** (Optional/staging only):
  ```bash
  cd functions
  npm run seed -- --dry-run
  # If verified:
  # npm run seed
  ```

## 2. Deployment Sequence

To avoid downtime or permission errors, follow this order:

1.  **Database Config**:
    ```bash
    firebase deploy --only firestore:rules,firestore:indexes
    ```
    *Why*: Ensures security guardrails and query performance are in place before code hits.

2.  **Cloud Functions**:
    ```bash
    firebase deploy --only functions
    ```
    *Why*: Deploys backend logic (users, alerts actions) that the frontend might depend on.

3.  **Authentication (if applicable)**:
    - Ensure "Email/Password" provider is enabled in Firebase Console.
    - Ensure custom claims are propagated if changed.

4.  **Frontend (Web)**:
    ```bash
    cd admin-dashboard/web
    npm run build
    firebase deploy --only hosting
    ```

## 3. Post-Deployment Verification

- [ ] **Login**: Log in as an Admin.
- [ ] **Dashboard**: Verify "Total Birds" and "Active Farms" widgets load without error (0 is fine/expected if empty).
- [ ] **Users**: Navigate to `/app/users`. Verify list loads. Invite a test user.
- [ ] **Audit**: Perform an action (e.g., acknowledge alert) and verify it appears in `/app/audit`.
- [ ] **Alerts**: Acknowledge an alert and verify status change.

## 4. Rollback Plan

If a critical bug is found:
1.  **Frontend**: Revert to previous Hosting version via Firebase Console.
    - Console -> Hosting -> Dashboard -> "Rollback" on previous release.
2.  **Functions**: Redeploy previous known-good git commit.
    ```bash
    git checkout <previous-tag>
    cd functions && npm run deploy
    ```
3.  **Data Corruption**: If seed/migration corrupted data, restore from Google Cloud Backup (if enabled).
