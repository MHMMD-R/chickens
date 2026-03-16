import Database from "@tauri-apps/plugin-sql";

let db: Database | null = null;

export async function getLocalDb(): Promise<Database> {
    if (!db) {
        db = await Database.load("sqlite:chickens.db");
    }
    return db;
}

export async function initLocalDb() {
    const database = await getLocalDb();

    const queries = [
        `CREATE TABLE IF NOT EXISTS fields (
            id TEXT PRIMARY KEY,
            farm_id TEXT NOT NULL,
            data TEXT NOT NULL,
            created_at INTEGER NOT NULL,
            updated_at INTEGER NOT NULL,
            deleted INTEGER DEFAULT 0 NOT NULL
        )`,
        `CREATE TABLE IF NOT EXISTS feed_records (
            id TEXT PRIMARY KEY,
            farm_id TEXT NOT NULL,
            data TEXT NOT NULL,
            created_at INTEGER NOT NULL,
            updated_at INTEGER NOT NULL,
            deleted INTEGER DEFAULT 0 NOT NULL
        )`,
        `CREATE TABLE IF NOT EXISTS loss_records (
            id TEXT PRIMARY KEY,
            farm_id TEXT NOT NULL,
            data TEXT NOT NULL,
            created_at INTEGER NOT NULL,
            updated_at INTEGER NOT NULL,
            deleted INTEGER DEFAULT 0 NOT NULL
        )`,
        `CREATE TABLE IF NOT EXISTS sales (
            id TEXT PRIMARY KEY,
            farm_id TEXT NOT NULL,
            data TEXT NOT NULL,
            created_at INTEGER NOT NULL,
            updated_at INTEGER NOT NULL,
            deleted INTEGER DEFAULT 0 NOT NULL
        )`,
        `CREATE TABLE IF NOT EXISTS vaccination_schedules (
            id TEXT PRIMARY KEY,
            farm_id TEXT NOT NULL,
            data TEXT NOT NULL,
            created_at INTEGER NOT NULL,
            updated_at INTEGER NOT NULL,
            deleted INTEGER DEFAULT 0 NOT NULL
        )`,
        `CREATE TABLE IF NOT EXISTS medical_records (
            id TEXT PRIMARY KEY,
            farm_id TEXT NOT NULL,
            data TEXT NOT NULL,
            created_at INTEGER NOT NULL,
            updated_at INTEGER NOT NULL,
            deleted INTEGER DEFAULT 0 NOT NULL
        )`,
        `CREATE TABLE IF NOT EXISTS sync_queue (
            op_id TEXT PRIMARY KEY,
            farm_id TEXT NOT NULL,
            entity TEXT NOT NULL,
            action TEXT NOT NULL,
            doc_id TEXT NOT NULL,
            payload_json TEXT NOT NULL,
            updated_at INTEGER NOT NULL,
            attempts INTEGER DEFAULT 0 NOT NULL,
            status TEXT DEFAULT 'pending' NOT NULL,
            last_error TEXT
        )`
    ];

    for (const query of queries) {
        await database.execute(query);
    }

    console.log("[LocalDB] Tables initialized successfully");
}
