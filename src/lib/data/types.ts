/** Shared types for the data layer */

export interface Field {
    id: string;
    name: string;
    birds: number;
    avgAge: number;
    breed: string;
    source: string;
    createdAt: number;   // Unix ms
    updatedAt: number;   // Unix ms
}

/** Data required to create a new field (id and timestamps are auto-generated) */
export type CreateFieldData = Omit<Field, "id" | "createdAt" | "updatedAt">;

/** Partial update — every field except id is optional */
export type UpdateFieldData = Partial<CreateFieldData>;
