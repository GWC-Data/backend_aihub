import { Schema, model, Types } from 'mongoose'

export type Role = string

export interface UserDoc {
  _id: Types.ObjectId
  name: string
  email: string
  passwordHash: string
  role: Role
  department: string
  status: 'active' | 'inactive'
  isSystemAdmin: boolean
  createdAt: Date
  updatedAt: Date
}

const userSchema = new Schema<UserDoc>(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true },
    role: { type: String, lowercase: true, trim: true, default: 'viewer', required: true },
    department: { type: String, default: '—' },
    status: { type: String, enum: ['active', 'inactive'], default: 'active' },
    isSystemAdmin: { type: Boolean, default: false },
  },
  { timestamps: true },
)

export const User = model<UserDoc>('User', userSchema)
