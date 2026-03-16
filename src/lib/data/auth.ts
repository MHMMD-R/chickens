export interface AuthState {
    user: unknown | null;
    claims: unknown | null;
    activeFarmId: string | null;
    loading: boolean;
}

const ACTIVE_FARM_KEY = "chickens_active_farm_id";
const MVP_USER_ID = "mvp_user";
const DEFAULT_FARM_ID = "farm_001";

let currentAuthState: AuthState = {
    user: { uid: MVP_USER_ID },
    claims: { farms: { [DEFAULT_FARM_ID]: { status: 'active', app: true } } },
    activeFarmId: localStorage.getItem(ACTIVE_FARM_KEY) || DEFAULT_FARM_ID,
    loading: false
};

// Ensure default in localStorage
if (!localStorage.getItem(ACTIVE_FARM_KEY)) {
    localStorage.setItem(ACTIVE_FARM_KEY, DEFAULT_FARM_ID);
}

export function getCurrentUserId(): string {
    return MVP_USER_ID;
}

export function getCurrentFarmId(): string {
    if (!currentAuthState.activeFarmId) {
        return DEFAULT_FARM_ID;
    }
    return currentAuthState.activeFarmId!;
}

export function setCurrentFarmId(farmId: string): void {
    currentAuthState.activeFarmId = farmId;
    localStorage.setItem(ACTIVE_FARM_KEY, farmId);
    notifyStore();
}

const listeners = new Set<(state: AuthState) => void>();

function notifyStore() {
    listeners.forEach(l => l({ ...currentAuthState }));
}

export function subscribeAuthState(listener: (state: AuthState) => void): () => void {
    listeners.add(listener);
    listener({ ...currentAuthState });
    return () => listeners.delete(listener);
}

export async function signIn(email: string, password: string): Promise<void> {
    void email;
    void password;
    return Promise.resolve();
}

export async function signOutCurrentUser(): Promise<void> {
    return Promise.resolve();
}
