import { PermissionMatrix, emptyPermissionRow, type PermissionAction, type PermissionRow } from '../models/PermissionMatrix.js'
import { Role } from '../models/Role.js'

/** Fetches the permission matrix, adding a default (all-false) row for any role that doesn't have one yet. */
export async function getPermissionMatrix(): Promise<Map<string, PermissionRow>> {
  const doc = await PermissionMatrix.findOneAndUpdate({ singleton: 'default' }, {}, { upsert: true, new: true })
  const roles = await Role.find()

  let changed = false
  for (const role of roles) {
    if (!doc.matrix.has(role.key)) {
      doc.matrix.set(role.key, emptyPermissionRow())
      changed = true
    }
  }
  if (changed) await doc.save()

  return doc.matrix
}

export async function hasPermission(user: { isSystemAdmin: boolean; role: string }, action: PermissionAction): Promise<boolean> {
  if (user.isSystemAdmin) return true
  const matrix = await getPermissionMatrix()
  const row = matrix.get(user.role)
  return !!row?.[action]
}
