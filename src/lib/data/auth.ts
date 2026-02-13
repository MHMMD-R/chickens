/**
 * Auth context — mock user for now.
 *
 * When real authentication is added, replace `getCurrentUserId()`
 * with `auth.currentUser?.uid` and nothing else changes.
 * All data service functions accept `userId` as a parameter,
 * so the switch is a one-line change at the call site.
 */

/** Mock user ID used until real auth is implemented */
export const MOCK_USER_ID = "demo_user_001";

/** Mock farm ID (single farm for now) */
export const MOCK_FARM_ID = "farm_001";

/**
 * Returns the current user ID.
 * Replace this body with `auth.currentUser?.uid ?? MOCK_USER_ID`
 * once Firebase Auth is enabled.
 */
export function getCurrentUserId(): string {
    return MOCK_USER_ID;
}

/**
 * Returns the current farm ID.
 * Replace with a selector/context value when multi-farm support ships.
 */
export function getCurrentFarmId(): string {
    return MOCK_FARM_ID;
}
