import { Router } from 'express'
import mongoose from 'mongoose'
import { requireAuth } from '../middleware/auth.js'
import { requirePermission } from '../middleware/requirePermission.js'
import { parsePagination } from '../utils/pagination.js'

export const databaseRouter = Router()

databaseRouter.use(requireAuth, requirePermission('viewDatabase'))

function getDb() {
  const db = mongoose.connection.db
  if (!db) throw new Error('Database not connected')
  return db
}

/** Documents are schemaless, so field types are inferred from sampled values rather than declared. */
function inferType(value: unknown): string {
  if (value === null) return 'null'
  if (Array.isArray(value)) return 'array'
  if (value instanceof mongoose.Types.ObjectId) return 'ObjectId'
  if (value instanceof Date) return 'date'
  return typeof value
}

async function findTable(name: string) {
  const db = getDb()
  const collections = await db.listCollections({ name }).toArray()
  return collections.length > 0 ? db.collection(name) : null
}

databaseRouter.get('/tables', async (req, res) => {
  const { limit, offset } = parsePagination(req)
  const db = getDb()
  const collections = await db.listCollections().toArray()
  // MongoDB's own bookkeeping collections aren't part of the application's data model.
  const names = collections
    .map((c) => c.name)
    .filter((name) => !name.startsWith('system.'))
    .sort()

  res.json({
    tables: names.slice(offset, offset + limit),
    total: names.length,
    limit,
    offset,
  })
})

databaseRouter.get('/tables/:tableName/data', async (req, res) => {
  const { tableName } = req.params
  const table = await findTable(tableName)
  if (!table) return res.status(404).json({ error: `Table "${tableName}" not found` })

  const { limit, offset } = parsePagination(req)
  const [rows, total] = await Promise.all([
    table.find({}).skip(offset).limit(limit).toArray(),
    table.countDocuments(),
  ])

  res.json({ rows, total, limit, offset })
})

databaseRouter.get('/tables/:tableName/schema', async (req, res) => {
  const { tableName } = req.params
  const table = await findTable(tableName)
  if (!table) return res.status(404).json({ error: `Table "${tableName}" not found` })

  const { limit, offset } = parsePagination(req)
  const [sample, total] = await Promise.all([
    table.find({}).skip(offset).limit(limit).toArray(),
    table.countDocuments(),
  ])

  const fieldTypes = new Map<string, Set<string>>()
  for (const doc of sample) {
    for (const [key, value] of Object.entries(doc)) {
      const types = fieldTypes.get(key) ?? new Set<string>()
      types.add(inferType(value))
      fieldTypes.set(key, types)
    }
  }

  const fields = Array.from(fieldTypes.entries()).map(([field, types]) => ({
    field,
    types: Array.from(types),
  }))

  res.json({ fields, sampledDocuments: sample.length, total, limit, offset })
})
