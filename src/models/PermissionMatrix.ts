import { Schema, model } from 'mongoose'

export const PERMISSION_ACTIONS = [
  'viewAdminPortal',
  'manageUsers',
  'manageApiKeys',
  'managePermissions',
  'manageModels',
  'viewAuditLog',
  'viewDatabase',
] as const
export type PermissionAction = (typeof PERMISSION_ACTIONS)[number]

export type PermissionRow = Record<PermissionAction, boolean>

export interface PermissionMatrixDoc {
  singleton: 'default'
  matrix: Map<string, PermissionRow>
}

const permissionRowSchema = new Schema<PermissionRow>(
  {
    viewAdminPortal: { type: Boolean, default: false },
    manageUsers: { type: Boolean, default: false },
    manageApiKeys: { type: Boolean, default: false },
    managePermissions: { type: Boolean, default: false },
    manageModels: { type: Boolean, default: false },
    viewAuditLog: { type: Boolean, default: false },
    viewDatabase: { type: Boolean, default: false },
  },
  { _id: false },
)

const permissionMatrixSchema = new Schema<PermissionMatrixDoc>({
  singleton: { type: String, default: 'default', unique: true },
  matrix: {
    type: Map,
    of: permissionRowSchema,
  },
})

export const PermissionMatrix = model<PermissionMatrixDoc>('PermissionMatrix', permissionMatrixSchema)

export function emptyPermissionRow(): PermissionRow {
  return {
    viewAdminPortal: false,
    manageUsers: false,
    manageApiKeys: false,
    managePermissions: false,
    manageModels: false,
    viewAuditLog: false,
    viewDatabase: false,
  }
}
