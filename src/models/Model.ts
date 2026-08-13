import { Schema, model, Types } from 'mongoose'

export const MODEL_TASKS = ['chat', 'code', 'reasoning', 'summarization', 'translation'] as const
export type ModelTask = (typeof MODEL_TASKS)[number]

export interface ModelDoc {
  _id: Types.ObjectId
  name: string
  backend: string
  tasks: ModelTask[]
  status: 'active' | 'staging' | 'inactive'
  context: string
  isCloud: boolean
  encryptedApiKey: string | null
  allowedRoles: string[]
  createdAt: Date
  updatedAt: Date
}

const modelSchema = new Schema<ModelDoc>(
  {
    name: { type: String, required: true, trim: true, unique: true },
    backend: { type: String, required: true },
    tasks: { type: [String], enum: MODEL_TASKS, default: ['chat'] },
    status: { type: String, enum: ['active', 'staging', 'inactive'], default: 'staging' },
    context: { type: String, default: '8k' },
    isCloud: { type: Boolean, default: false },
    encryptedApiKey: { type: String, default: null },
    allowedRoles: { type: [String], default: [] },
  },
  { timestamps: true },
)

export const AiModel = model<ModelDoc>('Model', modelSchema)
