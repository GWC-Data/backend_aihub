import { Schema, model, Types } from 'mongoose'

export interface AuditLogDoc {
  _id: Types.ObjectId
  event: string
  actorEmail: string
  layer: string
  outcome: 'passed' | 'denied' | 'error'
  createdAt: Date
}

const auditLogSchema = new Schema<AuditLogDoc>(
  {
    event: { type: String, required: true },
    actorEmail: { type: String, required: true },
    layer: { type: String, required: true },
    outcome: { type: String, enum: ['passed', 'denied', 'error'], default: 'passed' },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
)

export const AuditLog = model<AuditLogDoc>('AuditLog', auditLogSchema)

export async function recordAudit(entry: { event: string; actorEmail: string; layer: string; outcome?: AuditLogDoc['outcome'] }) {
  try {
    await AuditLog.create({ ...entry, outcome: entry.outcome ?? 'passed' })
  } catch (err) {
    console.error('Failed to write audit log entry', err)
  }
}
