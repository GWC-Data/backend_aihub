import { Schema, model, Types } from 'mongoose'

export interface RoleDoc {
  _id: Types.ObjectId
  key: string
  label: string
  createdAt: Date
  updatedAt: Date
}

const roleSchema = new Schema<RoleDoc>(
  {
    key: { type: String, required: true, unique: true, lowercase: true, trim: true },
    label: { type: String, required: true, trim: true },
  },
  { timestamps: true },
)

export const Role = model<RoleDoc>('Role', roleSchema)
