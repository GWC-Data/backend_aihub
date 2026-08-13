import { Schema, model, Types } from 'mongoose'

export interface MigrationDoc {
  _id: Types.ObjectId
  name: string
  appliedAt: Date
}

const migrationSchema = new Schema<MigrationDoc>({
  name: { type: String, required: true, unique: true },
  appliedAt: { type: Date, default: () => new Date() },
})

export const Migration = model<MigrationDoc>('Migration', migrationSchema)
