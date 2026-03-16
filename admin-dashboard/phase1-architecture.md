# Admin Dashboard - Phase 1 Architecture & Design Document

## 1. Executive Summary

This document outlines Phase 1 planning for a new Admin Dashboard to monitor and control the existing chicken-farm application. The current app uses permissive mock authentication and open Firestore rules that must be hardened before any admin capabilities are introduced. The admin dashboard will be a separate React + TypeScript + Vite application with enterprise-grade sharp-edge visual styling, maintaining brand color consistency with the main app.

**Key Decisions:**
- Separate admin dashboard app (not embedded) for security isolation
- Role-based access control (RBAC) with 4 tiers: owner, admin, supervisor, worker
- Firestore rules redesigned as deny-by-default with custom claims + membership docs
- Cloud Functions for all privileged operations (user management, role changes)
- Audit logging required for all admin actions and security events

---

## 2. Current-State Findings

### 2.1 Authentication (Critical Risk)

**File:** [`src/lib/data/auth.ts`](src/lib/data/auth.ts:1)

```typescript
// Lines 10-14: Hardcoded mock credentials
export const MOCK_USER_ID = "demo_user_001";
export const MOCK_FARM_ID = "farm_001";

// Lines 21-23, 29-31: No real auth integration
export function getCurrentUserId(): string {
    return MOCK_USER_ID;
}
```

**Risk Assessment:**
- **CRITICAL:** Any user with the app can access any farm data by modifying localStorage or URL parameters
- No session management, token refresh, or sign-out capability
- No identity verification for data mutations

### 2.2 Firestore Security (Critical Risk)

**File:** [`firestore.rules`](firestore.rules:1)

```javascript
// Lines 7-14: Open access for all paths
match /users/{userId}/farms/{farmId}/{collection}/{docId} {
  allow read, write: if true;  // CRITICAL: No authentication check
}
match /users/{userId}/farms/{farmId} {
  allow read, write: if true;  // CRITICAL: No authentication check
}
```

**Risk Assessment:**
- **CRITICAL:** Complete data exposure to any client with project ID
- No multi-tenant isolation
- No rate limiting or abuse prevention
- Commented "real auth" rules (lines 17-20) show intent but are not active

### 2.3 Data Model Analysis

**Current Path Convention:** `users/{userId}/farms/{farmId}/{collection}/{docId}`

| Collection | Purpose | File Reference |
|------------|---------|----------------|
| `fields` | Chicken houses/fields | [`src/lib/data/fields.ts:19-21`](src/lib/data/fields.ts:19) |
| `feedRecords` | Daily feeding logs | [`src/lib/data/feeding.ts:32-34`](src/lib/data/feeding.ts:32) |
| `vaccinationSchedules` | Vaccine schedules | [`src/lib/data/vaccines.ts:54-56`](src/lib/data/vaccines.ts:54) |
| `medicalRecords` | Treatment records | [`src/lib/data/vaccines.ts:62-64`](src/lib/data/vaccines.ts:62) |
| `lossRecords` | Mortality tracking | [`src/lib/data/losses.ts:83-85`](src/lib/data/losses.ts:83) |
| `sales` | Sales transactions | [`src/lib/data/sales.ts:39-41`](src/lib/data/sales.ts:39) |
| `financeTransactions` | Financial records | [`src/lib/data/finance.ts` inferred] |
| `inventoryItems` | Warehouse stock | [`src/lib/data/warehouse.ts:88-90`](src/lib/data/warehouse.ts:88) |
| `stockMovements` | Inventory changes | [`src/lib/data/warehouse.ts:96-98`](src/lib/data/warehouse.ts:96) |

**Multi-Tenant Implications:**
- Current design assumes one user = one farm owner
- No concept of farm membership or shared access
- User ID acts as both identity and authorization boundary
- Farm ID is arbitrary string with no validation

### 2.4 Color Token Analysis

**File:** [`src/index.css`](src/index.css:1)

| Token | Value | Usage |
|-------|-------|-------|
| `--color-background` | `#0B0C0E` | Page background |
| `--color-surface` | `#14181D` | Cards, panels |
| `--color-surfaceElevated` | `#1A1F25` | Elevated surfaces |
| `--color-border` | `#232A31` | Borders, dividers |
| `--color-text-primary` | `#F2F4F7` | Primary text |
| `--color-text-secondary` | `#C5CBD3` | Secondary text |
| `--color-text-muted` | `#7A8494` | Muted/helper text |
| `--color-accent` | `#F28B1A` | Primary accent (orange) |
| `--color-accent-hover` | `#E07A10` | Hover state |
| `--color-accent-soft` | `rgba(242,139,26,0.10)` | Subtle backgrounds |
| `--color-accent-glow` | `rgba(242,139,26,0.35)` | Focus rings, glows |
| `--color-success` | `#26C281` | Success states |
| `--color-warning` | `#F4B740` | Warning states |
| `--color-danger` | `#F05454` | Error/danger states |
| `--color-info` | `#5B9CF6` | Info states |

**Current Border Radius Usage:**
- Cards: `14px` ([`NavGrid.tsx:38`](src/components/launcher/NavGrid.tsx:38))
- Buttons: `10px` ([`AppLauncher.tsx:29`](src/components/launcher/AppLauncher.tsx:29))
- Icons: `12px` ([`NavGrid.tsx:58`](src/components/launcher/NavGrid.tsx:58))
- Select inputs: `12px` ([`src/index.css:99`](src/index.css:99))
- Scrollbar thumb: `99px` (full round - keep for usability)

### 2.5 Existing Indexes

**File:** [`firestore.indexes.json`](firestore.indexes.json:1)

Current indexes support:
- `inventoryItems`: type + updatedAt (desc)
- `stockMovements`: itemId + createdAt (desc)
- `lossRecords`: cycleId + date (desc)
- `financeTransactions`: cycleId + date (desc)

---

## 3. Target Architecture

### 3.1 System Boundaries

```
+-----------------------------------------------------------------------------+
|                              CLIENT LAYER                                    |
+-----------------------------+-----------------------------------------------+
|     Main Farm App           |         Admin Dashboard App                   |
|  (React + Vite + Firebase)  |    (React + TS + Vite + Firebase)             |
|                             |                                               |
|  - Worker operations        |  - User/role management                       |
|  - Data entry               |  - Cross-farm monitoring                      |
|  - Field-level views        |  - Audit log viewing                          |
|  - Offline support          |  - Alert management                           |
+-------------+---------------+-----------------------+-----------------------+
              |                                       |
              +---------------+-----------------------+
                              |
+-----------------------------v-----------------------------------------------+
|                         FIREBASE SERVICES                                    |
+-----------------+-----------------+-----------------+-----------------------+
|  Authentication |   Firestore     | Cloud Functions |   Cloud Logging       |
|                 |                 |                 |                       |
|  - Custom       |  - Data storage |  - Privileged   |  - Audit logs         |
|    claims       |  - Rules        |    operations   |  - Error telemetry    |
|  - Token        |  - Real-time    │  - Role mgmt    │  - Security events    │
|    refresh      │    sync         │  - User invite  │                       │
+-----------------+-----------------+-----------------+-----------------------+
```

### 3.2 Auth/Session Flow

```
+--------------+     +--------------+     +--------------+     +--------------+
|   Sign In    |---->|  Firebase    |---->|  Custom      |---->|  Firestore   |
|   (Email/    |     |  Auth        |     |  Claims      |     |  Membership  |
|   Password)  |     |  Verification|     |  (roles)     |     |  Lookup      |
+--------------+     +--------------+     +--------------+     +------+-------+
                                                                       |
+----------------------------------------------------------------------+
|
v
+--------------+     +--------------+     +--------------+
|  Token       |---->|  App Route   |---->|  Feature     |
|  Validated   |     |  Guard       |     |  Access      |
|  (ID +       |     |  (role check)|     |  (UI + data) |
|   Claims)    |     |              |     |              |
+--------------+     +--------------+     +--------------+
```

**Token Structure:**
```javascript
{
  "uid": "firebase_auth_uid",
  "email": "user@farm.com",
  "customClaims": {
    "farms": {
      "farm_001": { "role": "owner" },
      "farm_002": { "role": "admin" }
    }
  }
}
```

**Claim Size Note:** Firebase custom claims are limited to 1000 bytes. For users with many farm memberships, the claims object may exceed this limit. In such cases:
1. Store only active/most-recent farms in claims (up to ~20 farms)
2. Query `farmMemberships` collection for complete membership list
3. Cloud Functions always verify against `farmMemberships` for critical operations

### 3.3 Data Flow: Monitoring vs Privileged Actions

**Monitoring Flow (Read-Only Dashboard Data):**
```
Admin Dashboard --> Firestore Rules --> Membership Check --> Data
     |                    |                    |
     |                    |                    |-> User has role on farm?
     |                    |-> Deny by default, allow if claim matches
     |-> Subscribe to collections with farmId filter
```

**Privileged Action Flow (User Management, Role Changes):**
```
Admin Dashboard --> Cloud Function --> Auth Check --> Validation --> Execution
      |                    |               |               |            |
      |                    |               |               |            |-> Update auth/DB
      |                    |               |               |-> Business rules
      |                    |               |-> Caller has admin/owner role?
      |                    |-> Callable function with auth context
      |-> Call function with target user data
```

---

## 4. Firestore Target Schema

### 4.1 New Collections for Admin/Auth

| Collection | Path | Purpose |
|------------|------|---------|
| `farms` | `/farms/{farmId}` | Farm metadata (was implicit) |
| `farmMemberships` | `/farmMemberships/{membershipId}` | User-farm-role associations |
| `userProfiles` | `/userProfiles/{userId}` | Extended user data |
| `auditLogs` | `/auditLogs/{logId}` | Immutable action log |
| `systemAlerts` | `/systemAlerts/{alertId}` | Cross-farm alert configuration |

### 4.2 Farm Document Schema

```typescript
interface Farm {
  id: string;
  name: string;                    // Display name
  ownerId: string;                 // Firebase Auth UID of owner
  timezone: string;                // "Asia/Baghdad" for KPI correctness
  createdAt: Timestamp;
  updatedAt: Timestamp;
  settings: {
    alertThresholds: {
      mortalityPercent: number;    // Default: 1.5
      lowStockQuantity: number;    // Default: 10
    };
    kpiDayBoundary: string;        // "00:00" local time
  };
  status: "active" | "suspended" | "archived";
}
```

### 4.3 Farm Membership Schema

```typescript
interface FarmMembership {
  id: string;                      // Composite: {farmId}_{userId}
  farmId: string;
  userId: string;
  role: "owner" | "admin" | "supervisor" | "worker";
  invitedBy: string;               // User ID who sent invite
  invitedAt: Timestamp;
  acceptedAt: Timestamp | null;
  status: "pending" | "active" | "suspended" | "removed";
  permissions: string[];           // Explicit permission grants (optional)
}
```

### 4.4 User Profile Schema

```typescript
interface UserProfile {
  uid: string;                     // Firebase Auth UID
  email: string;
  displayName: string;
  phoneNumber?: string;
  preferredLanguage: "ar" | "en";  // RTL considerations
  createdAt: Timestamp;
  lastLoginAt: Timestamp;
  // Denormalized for quick access
  farms: {
    farmId: string;
    role: string;
    name: string;                  // Farm name (denormalized)
  }[];
}
```

### 4.5 Audit Log Schema

```typescript
interface AuditLog {
  id: string;                      // Auto-generated
  timestamp: Timestamp;
  actorUid: string;                // Who performed action
  actorEmail: string;              // Denormalized for display
  actorRole: string;               // Role at time of action
  action: string;                  // "user.invite", "role.change", etc.
  resourceType: string;            // "user", "farm", "role"
  resourceId: string;
  farmId: string;                  // Context farm
  details: Record<string, unknown>; // Action-specific data
  ipAddress?: string;              // From Cloud Function context
  userAgent?: string;
  success: boolean;
  errorMessage?: string;
}
```

### 4.6 Compatibility Mapping

| Current Path | New Path | Migration |
|--------------|----------|-----------|
| `/users/{userId}/farms/{farmId}` | `/farms/{farmId}` | Move farm docs, keep old as readonly |
| `/users/{userId}/farms/{farmId}/fields` | `/farms/{farmId}/fields` | Subcollection stays |
| `/users/{userId}/farms/{farmId}/feedRecords` | `/farms/{farmId}/feedRecords` | Subcollection stays |
| `/users/{userId}/farms/{farmId}/lossRecords` | `/farms/{farmId}/lossRecords` | Subcollection stays |
| `/users/{userId}/farms/{farmId}/sales` | `/farms/{farmId}/sales` | Subcollection stays |
| `/users/{userId}/farms/{farmId}/inventoryItems` | `/farms/{farmId}/inventoryItems` | Subcollection stays |
| `/users/{userId}/farms/{farmId}/stockMovements` | `/farms/{farmId}/stockMovements` | Subcollection stays |
| `/users/{userId}/farms/{farmId}/vaccinationSchedules` | `/farms/{farmId}/vaccinationSchedules` | Subcollection stays |
| `/users/{userId}/farms/{farmId}/medicalRecords` | `/farms/{farmId}/medicalRecords` | Subcollection stays |
| `/users/{userId}/farms/{farmId}/financeTransactions` | `/farms/{farmId}/financeTransactions` | Subcollection stays |

**Key Change:** Remove `users/{userId}` prefix from farm paths. Farms become top-level with membership-based access.

### 4.7 Required Indexes

```json
{
  "indexes": [
    {
      "collectionGroup": "farmMemberships",
      "queryScope": "COLLECTION",
      "fields": [
        { "fieldPath": "userId", "order": "ASCENDING" },
        { "fieldPath": "status", "order": "ASCENDING" }
      ]
    },
    {
      "collectionGroup": "farmMemberships",
      "queryScope": "COLLECTION",
      "fields": [
        { "fieldPath": "farmId", "order": "ASCENDING" },
        { "fieldPath": "status", "order": "ASCENDING" }
      ]
    },
    {
      "collectionGroup": "auditLogs",
      "queryScope": "COLLECTION",
      "fields": [
        { "fieldPath": "farmId", "order": "ASCENDING" },
        { "fieldPath": "timestamp", "order": "DESCENDING" }
      ]
    },
    {
      "collectionGroup": "auditLogs",
      "queryScope": "COLLECTION",
      "fields": [
        { "fieldPath": "actorUid", "order": "ASCENDING" },
        { "fieldPath": "timestamp", "order": "DESCENDING" }
      ]
    }
  ]
}
```

---

## 5. RBAC Matrix

### 5.1 Role Definitions

| Role | Description | Scope |
|------|-------------|-------|
| **Owner** | Farm owner, full control | Single farm, can transfer ownership |
| **Admin** | Farm administrator | Single or multiple farms (if supervisor) |
| **Supervisor** | Cross-farm oversight | Multiple farms, read-only or limited write |
| **Worker** | Field operator | Single farm, data entry only |

### 5.2 Permission Matrix

| Domain | Action | Owner | Admin | Supervisor | Worker |
|--------|--------|-------|-------|------------|--------|
| **Users** | View farm members | ALLOW | ALLOW | ALLOW | DENY |
| | Invite user | ALLOW | ALLOW | DENY | DENY |
| | Remove user | ALLOW | ALLOW | DENY | DENY |
| | Change role (up) | ALLOW | DENY | DENY | DENY |
| | Change role (down) | ALLOW | ALLOW | DENY | DENY |
| | Edit own profile | ALLOW | ALLOW | ALLOW | ALLOW |
| **Farms** | View farm details | ALLOW | ALLOW | ALLOW | ALLOW |
| | Edit farm settings | ALLOW | ALLOW | DENY | DENY |
| | Archive farm | ALLOW | DENY | DENY | DENY |
| | Transfer ownership | ALLOW | DENY | DENY | DENY |
| | View cross-farm data | ALLOW | ALLOW | ALLOW | DENY |
| **Alerts** | View alerts | ALLOW | ALLOW | ALLOW | ALLOW |
| | Configure thresholds | ALLOW | ALLOW | DENY | DENY |
| | Acknowledge alerts | ALLOW | ALLOW | ALLOW | DENY |
| | Delete alert history | ALLOW | DENY | DENY | DENY |
| **Finance** | View all transactions | ALLOW | ALLOW | ALLOW | DENY |
| | Create transaction | ALLOW | ALLOW | DENY | DENY |
| | Edit transaction | ALLOW | ALLOW | DENY | DENY |
| | Delete transaction | ALLOW | ALLOW | DENY | DENY |
| | View reports | ALLOW | ALLOW | ALLOW | DENY |
| **Inventory** | View stock | ALLOW | ALLOW | ALLOW | ALLOW |
| | Add stock movement | ALLOW | ALLOW | ALLOW | ALLOW |
| | Edit item details | ALLOW | ALLOW | DENY | DENY |
| | Delete items | ALLOW | ALLOW | DENY | DENY |
| **Reports** | View all reports | ALLOW | ALLOW | ALLOW | DENY |
| | Export data | ALLOW | ALLOW | ALLOW | DENY |
| | Schedule reports | ALLOW | ALLOW | DENY | DENY |

### 5.3 Privilege Escalation Prevention Rules

1. **No Self-Elevation:** Users cannot modify their own role to a higher level
2. **Role Ceiling:** Admins cannot assign roles higher than their own
3. **Owner Transfer Requires Confirmation:** Ownership transfer requires explicit confirmation from both parties
4. **Audit Trail:** All role changes logged with before/after state
5. **Cooldown Period:** Role changes have 24-hour cooldown to prevent rapid escalation attempts
6. **Two-Person Rule:** Owner role changes require existing owner + admin confirmation (configurable)

---

## 6. Security Design

### 6.1 Role Truth Source

**Primary Source:** Firebase Auth Custom Claims
- Fast verification in Firestore rules
- Available in ID tokens without extra lookups
- Limited to 1000 bytes (sufficient for our use case)

**Secondary Source:** Firestore `farmMemberships` collection
- Detailed membership records
- Historical tracking
- Used for complex queries and admin operations

**Synchronization Strategy:**
```
Cloud Function (onMembershipChange)
    |
    |-- Update Firestore membership doc
    |
    |-- Update Auth custom claims (via Admin SDK)
            |
            |-- Force token refresh on next request
```

### 6.2 Firestore Rules Strategy (Deny by Default)

```javascript
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    // Default deny
    match /{document=**} {
      allow read, write: if false;
    }

    // Helper functions
    function isAuthenticated() {
      return request.auth != null;
    }

    function getUserRole(farmId) {
      return request.auth.token.farms[farmId].role;
    }

    function hasRole(farmId, roles) {
      return isAuthenticated() && 
             request.auth.token.farms[farmId] != null &&
             request.auth.token.farms[farmId].role in roles;
    }

    function isOwner(farmId) {
      return hasRole(farmId, ["owner"]);
    }

    function isAdminOrHigher(farmId) {
      return hasRole(farmId, ["owner", "admin"]);
    }

    function isSupervisorOrHigher(farmId) {
      return hasRole(farmId, ["owner", "admin", "supervisor"]);
    }

    function isMember(farmId) {
      return isAuthenticated() && request.auth.token.farms[farmId] != null;
    }

    // Farm metadata - read by members, write by admin+
    // Farm creation is function-mediated only (no direct client create)
    match /farms/{farmId} {
      allow read: if isMember(farmId);
      allow create: if false; // Cloud Functions only - ensures audit logging
      allow update: if isAdminOrHigher(farmId);
      allow delete: if isOwner(farmId);
    }

    // Fields - read by all members, write by worker+
    match /farms/{farmId}/fields/{fieldId} {
      allow read: if isMember(farmId);
      allow create, update, delete: if hasRole(farmId, ["owner", "admin", "worker"]);
    }

    // Feed records - read by all members, write by worker+
    match /farms/{farmId}/feedRecords/{recordId} {
      allow read: if isMember(farmId);
      allow create, update, delete: if hasRole(farmId, ["owner", "admin", "worker"]);
    }

    // Loss records - read by supervisor+, write by worker+
    match /farms/{farmId}/lossRecords/{recordId} {
      allow read: if isSupervisorOrHigher(farmId);
      allow create, update: if hasRole(farmId, ["owner", "admin", "worker"]);
      allow delete: if isAdminOrHigher(farmId);
    }

    // Vaccination schedules - read by all members, write by worker+
    match /farms/{farmId}/vaccinationSchedules/{scheduleId} {
      allow read: if isMember(farmId);
      allow create, update, delete: if hasRole(farmId, ["owner", "admin", "worker"]);
    }

    // Medical records - read by supervisor+, write by worker+
    match /farms/{farmId}/medicalRecords/{recordId} {
      allow read: if isSupervisorOrHigher(farmId);
      allow create, update: if hasRole(farmId, ["owner", "admin", "worker"]);
      allow delete: if isAdminOrHigher(farmId);
    }

    // Sales - read by supervisor+, write by admin+
    match /farms/{farmId}/sales/{saleId} {
      allow read: if isSupervisorOrHigher(farmId);
      allow create, update, delete: if isAdminOrHigher(farmId);
    }

    // Finance transactions - read by supervisor+, write by admin+
    match /farms/{farmId}/financeTransactions/{transactionId} {
      allow read: if isSupervisorOrHigher(farmId);
      allow create, update, delete: if isAdminOrHigher(farmId);
    }

    // Inventory items - read by all members, write by worker+
    match /farms/{farmId}/inventoryItems/{itemId} {
      allow read: if isMember(farmId);
      allow create, update, delete: if hasRole(farmId, ["owner", "admin", "worker"]);
    }

    // Stock movements - read by all members, write by worker+
    match /farms/{farmId}/stockMovements/{movementId} {
      allow read: if isMember(farmId);
      allow create: if hasRole(farmId, ["owner", "admin", "worker"]);
      allow update, delete: if isAdminOrHigher(farmId);
    }

    // Memberships - system managed only (Cloud Functions)
    match /farmMemberships/{membershipId} {
      allow read: if isAuthenticated() && 
        (resource.data.userId == request.auth.uid || 
         isAdminOrHigher(resource.data.farmId));
      allow create, update, delete: if false; // Cloud Functions only
    }

    // User profiles
    // - Users can read/write own profile
    // - Admin+ can read profiles of farm members via Cloud Function (not direct rules)
    match /userProfiles/{userId} {
      allow read, write: if isAuthenticated() && request.auth.uid == userId;
    }

    // Audit logs - read-only for admin+, system writes only
    match /auditLogs/{logId} {
      allow read: if isAuthenticated() && 
        isAdminOrHigher(resource.data.farmId);
      allow create, update, delete: if false; // Cloud Functions / Admin SDK only
    }
  }
}
```

### 6.3 Function-Level Authorization

All Cloud Functions validate:
1. **Authentication:** Valid Firebase ID token
2. **Authorization:** Caller has required role for target resource
3. **Validation:** Input passes schema validation
4. **Rate Limiting:** Per-user rate limits applied
5. **Audit:** Action logged before execution

### 6.4 Audit Logging Requirements

**Required Events:**
| Event | Severity | Retention |
|-------|----------|-----------|
| User invited | INFO | 7 years |
| Role changed | WARNING | 7 years |
| User removed | WARNING | 7 years |
| Ownership transferred | CRITICAL | 7 years |
| Failed auth attempt | WARNING | 90 days |
| Permission denied | WARNING | 90 days |
| Data export | INFO | 7 years |
| Settings changed | INFO | 3 years |
| Alert threshold changed | INFO | 3 years |

**Log Format:**
```json
{
  "timestamp": "2026-02-14T06:40:27Z",
  "severity": "WARNING",
  "actor": {
    "uid": "abc123",
    "email": "admin@farm.com",
    "role": "admin",
    "ip": "192.168.1.1"
  },
  "action": "role.change",
  "target": {
    "type": "user",
    "id": "xyz789",
    "email": "worker@farm.com"
  },
  "context": {
    "farmId": "farm_001",
    "oldRole": "worker",
    "newRole": "supervisor"
  },
  "result": "success"
}
```

---

## 7. Cloud Functions Contract Design

### 7.1 User Management Functions

#### `inviteUser`
**Purpose:** Invite a new user to a farm

**Input Schema:**
```typescript
interface InviteUserInput {
  email: string;           // Valid email format
  farmId: string;          // Target farm
  role: "admin" | "supervisor" | "worker";  // Cannot invite owner
  displayName?: string;    // Optional initial name
}
```

**Output Schema:**
```typescript
interface InviteUserOutput {
  success: boolean;
  invitationId: string;
  inviteLink?: string;     // If email not in system
  message: string;
}
```

**Auth Check:** Caller must be owner or admin of target farm
**Audit Event:** `user.invite` with target email and role

---

#### `acceptInvitation`
**Purpose:** Accept a pending farm invitation

**Input Schema:**
```typescript
interface AcceptInvitationInput {
  invitationId: string;
  displayName?: string;
}
```

**Output Schema:**
```typescript
interface AcceptInvitationOutput {
  success: boolean;
  farmId: string;
  role: string;
}
```

**Auth Check:** Caller must match invitation email
**Audit Event:** `user.invite_accepted`

---

#### `changeUserRole`
**Purpose:** Change a user's role on a farm

**Input Schema:**
```typescript
interface ChangeUserRoleInput {
  targetUserId: string;
  farmId: string;
  newRole: "admin" | "supervisor" | "worker";
  reason?: string;         // Required for downgrades
}
```

**Output Schema:**
```typescript
interface ChangeUserRoleOutput {
  success: boolean;
  previousRole: string;
  newRole: string;
  effectiveAt: Timestamp;
}
```

**Auth Check:** 
- Caller must be owner (to assign admin) OR admin (to assign supervisor/worker)
- Cannot change own role
- Cannot change owner's role

**Audit Event:** `role.change` with before/after roles and reason

---

#### `removeUserFromFarm`
**Purpose:** Remove a user from a farm

**Input Schema:**
```typescript
interface RemoveUserInput {
  targetUserId: string;
  farmId: string;
  reason: string;          // Required
}
```

**Output Schema:**
```typescript
interface RemoveUserOutput {
  success: boolean;
  removedAt: Timestamp;
}
```

**Auth Check:** Owner can remove anyone; Admin can remove supervisors/workers
**Audit Event:** `user.removed`

---

#### `transferOwnership`
**Purpose:** Transfer farm ownership to another member

**Input Schema:**
```typescript
interface TransferOwnershipInput {
  newOwnerId: string;
  farmId: string;
  confirmationCode: string; // From email/SMS verification
}
```

**Output Schema:**
```typescript
interface TransferOwnershipOutput {
  success: boolean;
  previousOwnerId: string;
  newOwnerId: string;
  transferredAt: Timestamp;
}
```

**Auth Check:** Must be current owner + valid confirmation code
**Audit Event:** `farm.ownership_transferred` (CRITICAL severity)

---

#### `getUserProfiles`
**Purpose:** Query user profiles for farm members (admin dashboard use)

**Input Schema:**
```typescript
interface GetUserProfilesInput {
  farmId: string;
  role?: "owner" | "admin" | "supervisor" | "worker";
  status?: "active" | "pending" | "suspended";
  limit?: number;          // Default: 50, Max: 100
  cursor?: string;         // Pagination cursor
}
```

**Output Schema:**
```typescript
interface GetUserProfilesOutput {
  profiles: {
    uid: string;
    email: string;
    displayName: string;
    role: string;
    status: string;
    joinedAt: Timestamp;
  }[];
  nextCursor?: string;
  totalCount: number;
}
```

**Auth Check:** Admin or higher for target farm
**Audit Event:** `user.profiles_queried`

---

### 7.2 Farm Management Functions

#### `createFarm`
**Purpose:** Create a new farm (becomes owner)

**Input Schema:**
```typescript
interface CreateFarmInput {
  name: string;
  timezone: string;        // Default: Asia/Baghdad
  settings?: FarmSettings;
}
```

**Output Schema:**
```typescript
interface CreateFarmOutput {
  success: boolean;
  farmId: string;
}
```

**Auth Check:** Any authenticated user (creates farm as owner)
**Audit Event:** `farm.created`

---



#### `updateFarmSettings`
**Purpose:** Update farm configuration

**Input Schema:**
```typescript
interface UpdateFarmSettingsInput {
  farmId: string;
  settings: Partial<FarmSettings>;
}
```

**Output Schema:**
```typescript
interface UpdateFarmSettingsOutput {
  success: boolean;
  updatedFields: string[];
}
```

**Auth Check:** Owner or admin
**Audit Event:** `farm.settings_updated`

---

### 7.3 Audit Functions

#### `queryAuditLogs`
**Purpose:** Query audit logs with filtering

**Input Schema:**
```typescript
interface QueryAuditLogsInput {
  farmId: string;
  startDate?: Timestamp;
  endDate?: Timestamp;
  actorUid?: string;
  action?: string;
  limit?: number;          // Max 1000
  cursor?: string;         // Pagination
}
```

**Output Schema:**
```typescript
interface QueryAuditLogsOutput {
  logs: AuditLog[];
  nextCursor?: string;
  totalCount: number;
}
```

**Auth Check:** Admin or higher for farm
**Audit Event:** `audit.query` (meta-audit)

---

### 7.4 Cross-Farm Monitoring Functions

#### `getCrossFarmKPIs`
**Purpose:** Get aggregated KPIs across multiple farms (for supervisors)

**Input Schema:**
```typescript
interface GetCrossFarmKPIsInput {
  farmIds?: string[];      // If empty, uses caller's accessible farms
  dateRange: {
    start: string;         // YYYY-MM-DD
    end: string;
  };
}
```

**Output Schema:**
```typescript
interface GetCrossFarmKPIsOutput {
  farms: {
    farmId: string;
    name: string;
    totalBirds: number;
    mortalityRate: number;
    feedConsumption: number;
    activeAlerts: number;
  }[];
  aggregated: {
    totalBirds: number;
    avgMortalityRate: number;
    totalFeedConsumption: number;
    totalActiveAlerts: number;
  };
}
```

**Auth Check:** Caller must have supervisor+ role on all requested farms
**Audit Event:** `kpi.cross_farm_query`

---

## 8. Visual System Specification for Admin Dashboard

### 8.1 Token Table

| Token | Value | Usage |
|-------|-------|-------|
| **Colors** |||
| `--admin-bg-primary` | `#0B0C0E` | Page background (same as main app) |
| `--admin-bg-surface` | `#14181D` | Cards, panels (same as main app) |
| `--admin-bg-elevated` | `#1A1F25` | Elevated surfaces, modals |
| `--admin-bg-input` | `#0F1215` | Form inputs (darker for contrast) |
| `--admin-border-default` | `#232A31` | Default borders |
| `--admin-border-hover` | `#3A4552` | Hover state borders |
| `--admin-border-focus` | `#F28B1A` | Focus rings (accent) |
| `--admin-text-primary` | `#F2F4F7` | Primary text |
| `--admin-text-secondary` | `#C5CBD3` | Secondary text |
| `--admin-text-muted` | `#7A8494` | Muted text |
| `--admin-accent` | `#F28B1A` | Primary accent |
| `--admin-accent-hover` | `#E07A10` | Accent hover |
| `--admin-accent-soft` | `rgba(242,139,26,0.10)` | Subtle accent bg |
| `--admin-success` | `#26C281` | Success |
| `--admin-warning` | `#F4B740` | Warning |
| `--admin-danger` | `#F05454` | Danger/error |
| `--admin-info` | `#5B9CF6` | Info |
| **Spacing** |||
| `--admin-space-xs` | `4px` | Tight spacing |
| `--admin-space-sm` | `8px` | Small spacing |
| `--admin-space-md` | `16px` | Default spacing |
| `--admin-space-lg` | `24px` | Large spacing |
| `--admin-space-xl` | `32px` | Section spacing |
| `--admin-space-2xl` | `48px` | Page padding |
| **Radii (Sharp Edge System)** |||
| `--admin-radius-none` | `0px` | Tables, data grids |
| `--admin-radius-sm` | `4px` | Buttons, tags |
| `--admin-radius-md` | `6px` | Inputs, small cards |
| `--admin-radius-lg` | `8px` | Cards, modals |
| `--admin-radius-xl` | `12px` | Large modals, toasts |
| **Shadows** |||
| `--admin-shadow-sm` | `0 1px 2px rgba(0,0,0,0.3)` | Subtle elevation |
| `--admin-shadow-md` | `0 4px 12px rgba(0,0,0,0.4)` | Cards |
| `--admin-shadow-lg` | `0 8px 24px rgba(0,0,0,0.5)` | Modals, dropdowns |
| `--admin-shadow-glow` | `0 0 20px rgba(242,139,26,0.15)` | Accent glow |
| **Borders** |||
| `--admin-border-width` | `1px` | Default border |
| `--admin-border-width-heavy` | `2px` | Active states, errors |

### 8.2 Sharp Edge Geometry Rules

**Global Radius Scale:**
- **0px (none):** Data tables, list containers, sidebar navigation, stat cards
- **4px (sm):** Primary buttons, action buttons, status badges, tags
- **6px (md):** Form inputs, search fields, filter chips, small cards
- **8px (lg):** Content cards, panels, dialog containers
- **12px (xl):** Modals, drawers, toasts (largest, but still crisp)

**Comparison: Current App vs Admin Dashboard**

| Element | Current App | Admin Dashboard | Delta |
|---------|-------------|-----------------|-------|
| Cards | `14px` | `8px` | -43% |
| Buttons | `10px` | `4px` | -60% |
| Icon containers | `12px` | `6px` | -50% |
| Inputs | `12px` | `6px` | -50% |
| Modals | Not present | `12px` | New |
| Tables | N/A | `0px` | Sharp |

### 8.3 Component Style Rules

#### Cards
```css
.admin-card {
  background: var(--admin-bg-surface);
  border: 1px solid var(--admin-border-default);
  border-radius: 8px;  /* Sharp: was 14px */
  padding: 24px;
  box-shadow: var(--admin-shadow-md);
}

.admin-card:hover {
  border-color: var(--admin-border-hover);
}
```

#### Tables
```css
.admin-table {
  width: 100%;
  border-collapse: collapse;
  border-radius: 0;  /* Sharp edges */
  border: 1px solid var(--admin-border-default);
}

.admin-table th {
  background: var(--admin-bg-elevated);
  border-bottom: 2px solid var(--admin-border-default);
  padding: 12px 16px;
  text-align: right;  /* RTL */
  font-weight: 600;
  font-size: 13px;
  text-transform: uppercase;
  letter-spacing: 0.5px;
  color: var(--admin-text-muted);
}

.admin-table td {
  padding: 16px;
  border-bottom: 1px solid var(--admin-border-default);
}

.admin-table tr:hover td {
  background: rgba(255,255,255,0.02);
}
```

#### Buttons
```css
.admin-btn {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 10px 20px;
  border-radius: 4px;  /* Sharp: was 10px */
  font-weight: 600;
  font-size: 14px;
  transition: all 0.15s ease;
}

.admin-btn-primary {
  background: var(--admin-accent);
  color: white;
  border: none;
}

.admin-btn-primary:hover {
  background: var(--admin-accent-hover);
  box-shadow: var(--admin-shadow-glow);
}

.admin-btn-secondary {
  background: transparent;
  color: var(--admin-text-secondary);
  border: 1px solid var(--admin-border-default);
}

.admin-btn-danger {
  background: rgba(240, 84, 84, 0.1);
  color: var(--admin-danger);
  border: 1px solid rgba(240, 84, 84, 0.3);
}
```

#### Forms
```css
.admin-input {
  width: 100%;
  padding: 12px 16px;
  background: var(--admin-bg-input);
  border: 1px solid var(--admin-border-default);
  border-radius: 6px;  /* Sharp: was 12px */
  color: var(--admin-text-primary);
  font-size: 14px;
  transition: border-color 0.15s ease;
}

.admin-input:focus {
  outline: none;
  border-color: var(--admin-accent);
  box-shadow: 0 0 0 3px rgba(242, 139, 26, 0.15);
}

.admin-input::placeholder {
  color: var(--admin-text-muted);
}

.admin-label {
  display: block;
  margin-bottom: 8px;
  font-size: 13px;
  font-weight: 500;
  color: var(--admin-text-secondary);
}

.admin-hint {
  margin-top: 6px;
  font-size: 12px;
  color: var(--admin-text-muted);
}
```

#### Modals
```css
.admin-modal-overlay {
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.7);
  backdrop-filter: blur(4px);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px;
}

.admin-modal {
  background: var(--admin-bg-surface);
  border: 1px solid var(--admin-border-default);
  border-radius: 12px;  /* Largest radius, still crisp */
  box-shadow: var(--admin-shadow-lg);
  max-width: 560px;
  width: 100%;
}

.admin-modal-header {
  padding: 20px 24px;
  border-bottom: 1px solid var(--admin-border-default);
}

.admin-modal-body {
  padding: 24px;
}

.admin-modal-footer {
  padding: 16px 24px;
  border-top: 1px solid var(--admin-border-default);
  display: flex;
  justify-content: flex-end;
  gap: 12px;
}
```

### 8.4 RTL Considerations

**Assumption:** Admin dashboard must support Arabic (RTL) as primary language.

| Property | LTR | RTL |
|----------|-----|-----|
| Text align | `left` | `right` |
| Flex direction | `row` | `row-reverse` |
| Margin/Padding | `padding-left` | `padding-right` (logical props) |
| Icons in buttons | Left side | Right side |
| Table sort indicators | Right of header | Left of header |
| Modal close button | Top-right | Top-left |

**Implementation:**
```css
/* Use logical properties */
.admin-container {
  padding-inline: 24px;  /* Works for both LTR/RTL */
  text-align: start;     /* Respects direction */
}

/* Tailwind RTL plugin or CSS logical properties */
[dir="rtl"] .admin-icon-leading {
  margin-left: 8px;
  margin-right: 0;
}
```

---

## 9. Migration Plan: Mock Auth to Real Auth

### 9.1 Pre-Migration Checklist

- [ ] Firebase Auth enabled in project
- [ ] Email/password provider enabled
- [ ] Cloud Functions deployed with auth checks
- [ ] Firestore rules updated (test mode first)
- [ ] Admin dashboard scaffolding ready
- [ ] Backup strategy confirmed

### 9.2 Rollout Stages

#### Stage 1: Data Migration (Week 1)
**Goal:** Prepare data structure without breaking existing app

**Actions:**
1. Create `farms` collection with existing farm data
2. Create `farmMemberships` for existing mock user
3. Backfill `userProfiles` for known users
4. Deploy Firestore rules in "compatibility mode"

**Compatibility Mode Rules:**
```javascript
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    // Default deny
    match /{document=**} {
      allow read, write: if false;
    }

    // Helper functions
    function isAuthenticated() {
      return request.auth != null;
    }

    function hasRole(farmId, roles) {
      return isAuthenticated() && 
             request.auth.token.farms[farmId] != null &&
             request.auth.token.farms[farmId].role in roles;
    }

    function isMember(farmId) {
      return isAuthenticated() && request.auth.token.farms[farmId] != null;
    }

    // LEGACY PATHS - Function-mediated migration only
    // Direct client access disabled; migration via Cloud Function with admin/supervisor checks
    match /users/{userId}/farms/{farmId} {
      allow read: if false;  // Function-mediated only
      allow write: if false; // Migration via Cloud Function only
    }
    
    match /users/{userId}/farms/{farmId}/{collection}/{docId} {
      allow read: if false;  // Function-mediated only
      allow write: if false; // Migration via Cloud Function only
    }

    // NEW PATHS - Full RBAC enforcement
    match /farms/{farmId} {
      allow read: if isMember(farmId);
      allow create: if false; // Cloud Functions only
      allow update: if hasRole(farmId, ["owner", "admin"]);
      allow delete: if hasRole(farmId, ["owner"]);
    }

    // Explicit collection rules (same as target rules)
    match /farms/{farmId}/fields/{fieldId} {
      allow read: if isMember(farmId);
      allow write: if hasRole(farmId, ["owner", "admin", "worker"]);
    }

    match /farms/{farmId}/feedRecords/{recordId} {
      allow read: if isMember(farmId);
      allow write: if hasRole(farmId, ["owner", "admin", "worker"]);
    }

    match /farms/{farmId}/lossRecords/{recordId} {
      allow read: if hasRole(farmId, ["owner", "admin", "supervisor"]);
      allow write: if hasRole(farmId, ["owner", "admin", "worker"]);
    }

    match /farms/{farmId}/sales/{saleId} {
      allow read: if hasRole(farmId, ["owner", "admin", "supervisor"]);
      allow write: if hasRole(farmId, ["owner", "admin"]);
    }

    match /farms/{farmId}/financeTransactions/{transactionId} {
      allow read: if hasRole(farmId, ["owner", "admin", "supervisor"]);
      allow write: if hasRole(farmId, ["owner", "admin"]);
    }

    match /farms/{farmId}/inventoryItems/{itemId} {
      allow read: if isMember(farmId);
      allow write: if hasRole(farmId, ["owner", "admin", "worker"]);
    }

    match /farms/{farmId}/stockMovements/{movementId} {
      allow read: if isMember(farmId);
      allow create: if hasRole(farmId, ["owner", "admin", "worker"]);
      allow update, delete: if hasRole(farmId, ["owner", "admin"]);
    }

    // System collections - Cloud Functions only
    match /farmMemberships/{membershipId} {
      allow read: if isAuthenticated();
      allow write: if false;
    }

    match /userProfiles/{userId} {
      allow read, write: if isAuthenticated() && request.auth.uid == userId;
    }

    match /auditLogs/{logId} {
      allow read: if false; // Function-mediated only
      allow write: if false;
    }
  }
}
```

**Migration Strategy:**
1. Deploy compatibility rules with authenticated-only access
2. Run Cloud Function to migrate data from old paths to new paths
3. Update client apps to use new paths
4. Verify all clients migrated
5. Remove legacy path rules
6. Deploy final deny-by-default rules

**Rollback:** Delete new collections, revert rules

---

#### Stage 2: Auth Integration (Week 2)
**Goal:** Enable real authentication alongside mock

**Actions:**
1. Add Firebase Auth UI to main app
2. Implement `getCurrentUserId()` to check `auth.currentUser` first
3. Add sign-in/sign-out flows
4. Create user profile on first sign-in
5. Deploy token refresh logic

**Code Change:**
```typescript
// src/lib/data/auth.ts
import { getAuth } from "firebase/auth";

export function getCurrentUserId(): string | null {
  const auth = getAuth();
  // Prefer real auth, fallback to mock for transition
  return auth.currentUser?.uid ?? MOCK_USER_ID;
}
```

**Rollback:** Revert auth.ts to return MOCK_USER_ID only

---

#### Stage 3: Role Assignment (Week 3)
**Goal:** Assign roles to existing users

**Actions:**
1. Owner invites admins via admin dashboard
2. Admins invite supervisors and workers
3. Users accept invitations
4. Custom claims synchronized
5. Update main app to check roles for sensitive operations

**Rollback:** Reset custom claims via Admin SDK script

---

#### Stage 4: Security Hardening (Week 4)
**Goal:** Remove permissive rules, enforce RBAC

**Actions:**
1. Deploy deny-by-default Firestore rules
2. Remove compatibility path rules
3. Enable App Check (optional)
4. Enable Firebase Authentication email enumeration protection
5. Final security audit

**Rollback:** Restore previous rules from version control

---

### 9.3 Data Backfill Requirements

| Source | Target | Transform | Volume Estimate |
|--------|--------|-----------|-----------------|
| `users/{userId}/farms/{farmId}` | `/farms/{farmId}` | Remove user prefix | 1 per user |
| Mock user ID | `userProfiles` | Create profile doc | 1 per user |
| Implicit ownership | `farmMemberships` | Create owner membership | 1 per farm |

**Backfill Script (Cloud Function):**
```typescript
// One-time migration function
export const migrateToNewSchema = functions.https.onCall(async (data, context) => {
  // Verify caller is project admin
  // Iterate users/{userId}/farms
  // Create farm doc at /farms/{farmId}
  // Create membership doc
  // Log all operations
});
```

---

## 10. Phase Roadmap

### Phase 1: Planning & Design (Current)
**Duration:** 2 weeks
**Entry Criteria:** Project approved, resources allocated
**Exit Criteria:** This document approved, open questions resolved

**Deliverables:**
- Architecture blueprint (this document)
- Firestore schema design
- RBAC matrix
- Security model
- Cloud Functions contracts
- Visual system spec
- Migration plan

---

### Phase 2: Foundation & Auth
**Duration:** 4 weeks
**Entry Criteria:** Phase 1 approved, Firebase project ready
**Exit Criteria:** Real auth working, roles assigned, basic admin UI scaffolded

**Goals:**
1. Set up admin dashboard React + Vite project
2. Implement Firebase Auth integration
3. Deploy Cloud Functions for user management
4. Create Firestore collections (farms, memberships, profiles)
5. Migrate data to new schema
6. Build basic admin layout and navigation

**Key Risks:**
| Risk | Impact | Mitigation |
|------|--------|------------|
| Auth migration breaks existing app | High | Staged rollout, feature flags |
| Data loss during migration | Critical | Full backup, idempotent scripts |
| Performance issues with new schema | Medium | Load testing, index optimization |

---

### Phase 3: Admin Features
**Duration:** 6 weeks
**Entry Criteria:** Auth system stable, data migrated
**Exit Criteria:** All admin features functional, security audited

**Goals:**
1. User management UI (invite, remove, change roles)
2. Farm settings management
3. Cross-farm monitoring dashboard
4. Audit log viewer
5. Alert configuration
6. Data export functionality

**Key Risks:**
| Risk | Impact | Mitigation |
|------|--------|------------|
| Privilege escalation vulnerability | Critical | Security review, penetration testing |
| Audit log performance | Medium | Pagination, archiving strategy |
| Cross-farm data leakage | Critical | Strict auth checks, automated tests |

---

### Phase 4: Hardening & Launch
**Duration:** 3 weeks
**Entry Criteria:** Feature complete, internal testing done
**Exit Criteria:** Production ready, monitoring in place

**Goals:**
1. Security hardening (deny-by-default rules)
2. Performance optimization
3. Observability setup (logging, alerting)
4. Documentation
5. User training
6. Production launch

**Key Risks:**
| Risk | Impact | Mitigation |
|------|--------|------------|
| Production security incident | Critical | Gradual rollout, monitoring |
| User adoption issues | Medium | Training, feedback loops |

---

## 11. Open Questions

### Blocking Questions (Must resolve before Phase 2)

1. **Q:** What is the current user count and expected growth?
   **Why:** Affects Firestore pricing tier and indexing strategy

2. **Q:** Is there existing user data (emails, names) outside the mock auth?
   **Why:** Needed for migration planning and user communication

3. **Q:** What is the disaster recovery requirement for audit logs?
   **Why:** Affects retention policy and backup strategy

4. **Q:** Are there any compliance requirements (GDPR, local regulations)?
   **Why:** Affects data handling, retention, and deletion policies

5. **Q:** What is the budget for Firebase Blaze plan (Cloud Functions, Auth)?
   **Why:** Affects architecture decisions (e.g., function frequency)

### Non-Blocking Questions (Can resolve during Phase 2)

6. **Q:** Should the admin dashboard be deployed as separate Firebase Hosting site?
   **Why:** Affects deployment configuration, not architecture

7. **Q:** What is the preferred email provider for invitations?
   **Why:** Can use Firebase default initially, customize later

8. **Q:** Are there specific KPIs that need real-time vs daily aggregation?
   **Why:** Affects caching strategy, not core design

---

## 12. Go/No-Go Decision for Phase 2

### Criteria Checklist

| Criterion | Status | Notes |
|-----------|--------|-------|
| Architecture approved | ⏳ | Pending review |
| Security model reviewed | ⏳ | Pending security review |
| Open questions answered | ❌ | 5 blocking questions remain |
| Firebase project ready | ❌ | Need project setup confirmation |
| Development resources allocated | ⏳ | Assumption: resources available |
| Budget approved | ❌ | Need Firebase cost estimate |

### Recommendation: **CONDITIONAL NO-GO**

**Reasoning:**
While the technical architecture is sound and the migration path is clear, there are critical business and operational questions that must be resolved before implementation begins:

1. **Blocking Question #3 (Audit log DR)** affects infrastructure decisions
2. **Blocking Question #4 (Compliance)** may require architectural changes
3. **Budget confirmation** is required for Firebase Blaze plan commitment

### Required Actions to Proceed to Phase 2

1. Answer blocking questions 1-5
2. Confirm Firebase project setup and billing
3. Schedule security review of this document
4. Allocate specific development resources with timeline commitment

### Alternative: **Reduced Scope Go**

If full Phase 2 commitment is not possible, consider:
- **Phase 2a:** Admin dashboard UI scaffold only (no auth changes)
- **Phase 2b:** Firestore rules hardening only (no new features)

This allows incremental progress while resolving open questions.

---

## Appendix A: Timezone/Day-Boundary Policy

**Policy:** All KPI calculations use farm-local timezone with day boundary at 00:00 local time.

**Rationale:**
- Farm operations are physically local
- Daily reports must align with local business day
- Prevents confusion from UTC boundary crossing

**Implementation:**
```typescript
// Store farm timezone in farm document
const farmTimezone = "Asia/Baghdad";  // UTC+3

// Convert UTC timestamp to farm-local date
function toFarmLocalDate(timestamp: Timestamp, timezone: string): string {
  return timestamp.toDate().toLocaleDateString("en-CA", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  });  // Returns "YYYY-MM-DD"
}
```

**Edge Cases:**
- Farm timezone changes: Recalculate historical KPIs or accept inconsistency
- Daylight saving time: Use IANA timezone database (handled by `toLocaleDateString`)

---

## Appendix B: Minimum Observability Plan

### Required Monitoring

| Metric | Type | Alert Threshold |
|--------|------|-----------------|
| Failed auth attempts | Counter | > 10/minute |
| Permission denied errors | Counter | > 5/minute |
| Cloud Function errors | Counter | Any error |
| Firestore read latency | Histogram | p99 > 500ms |
| Audit log write failures | Counter | Any failure |

### Required Alerting

| Alert | Severity | Channel |
|-------|----------|---------|
| Privilege escalation attempt | P1 (Critical) | Email + SMS |
| Mass data export | P2 (High) | Email |
| Unusual login pattern | P2 (High) | Email |
| Function error rate spike | P2 (High) | Email |
| Audit log backlog | P3 (Medium) | Dashboard |

### Dashboard Requirements

1. **Security Dashboard:** Failed logins, permission denials, role changes
2. **Performance Dashboard:** Function latency, Firestore usage, error rates
3. **Business Dashboard:** Active users, farm health, alert counts

---

*Document Version: 1.0*
*Last Updated: 2026-02-14*
*Author: Principal Software Architect*
