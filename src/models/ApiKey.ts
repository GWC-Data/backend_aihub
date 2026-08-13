import { Schema, model, Types } from 'mongoose'

export interface ApiKeyDoc {
  _id: Types.ObjectId
  label: string
  llmName: string
  masked: string
  encryptedKey: string
  owner: Types.ObjectId
  expiresAt: Date | null
  status: 'active' | 'revoked'
  createdAt: Date
  updatedAt: Date
}

const apiKeySchema = new Schema<ApiKeyDoc>(
  {
    label: { type: String, required: true, trim: true },
    llmName: { type: String, required: true, trim: true },
    masked: { type: String, required: true },
    encryptedKey: { type: String, required: true },
    owner: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    expiresAt: { type: Date, default: null },
    status: { type: String, enum: ['active', 'revoked'], default: 'active' },
  },
  { timestamps: true },
)

export const ApiKey = model<ApiKeyDoc>('ApiKey', apiKeySchema)
