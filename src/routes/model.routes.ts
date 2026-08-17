import { Router } from 'express'
import { AiModel, MODEL_TASKS } from '../models/Model.js'
import { ApiKey } from '../models/ApiKey.js'
import { requireAuth } from '../middleware/auth.js'
import { requirePermission } from '../middleware/requirePermission.js'
import { encryptSecret } from '../utils/crypto.js'
import { recordAudit } from '../models/AuditLog.js'
import { parsePagination } from '../utils/pagination.js'

export const modelRouter = Router()

function toPublic(m: InstanceType<typeof AiModel>) {
  return {
    id: m.id,
    name: m.name,
    backend: m.backend,
    tasks: m.tasks,
    status: m.status,
    context: m.context,
    isCloud: m.isCloud,
    apiKeyMasked: m.encryptedApiKey ? '••••••••set••••••••' : null,
    allowedRoles: m.allowedRoles,
  }
}

modelRouter.get('/mine', requireAuth, async (req, res) => {
  // Admins get the full registry for convenience — everyone else only sees the LLMs
  // they actually hold an active API key for, not what their role would otherwise permit.
  if (req.user!.isSystemAdmin) {
    const models = await AiModel.find()
    return res.json({
      models: models.map((m) => ({ id: m.id, name: m.name, backend: m.backend, isCloud: m.isCloud, ready: m.status === 'active' })),
    })
  }

  const keys = await ApiKey.find({ owner: req.user!.sub, status: 'active' })
  const llmNames = [...new Set(keys.map((k) => k.llmName))]
  const models = await AiModel.find({ name: { $in: llmNames } })
  const byName = new Map(models.map((m) => [m.name, m]))

  res.json({
    models: llmNames.map((name) => {
      const m = byName.get(name)
      return m
        ? { id: m.id, name: m.name, backend: m.backend, isCloud: m.isCloud, ready: m.status === 'active' }
        : { id: name, name, backend: 'Unregistered', isCloud: false, ready: false }
    }),
  })
})

modelRouter.use(requireAuth, requirePermission('manageModels'))

modelRouter.get('/', async (req, res) => {
  const q = String(req.query.q ?? '').trim()
  const filter = q
    ? {
        $or: [
          { name: { $regex: q, $options: 'i' } },
          { backend: { $regex: q, $options: 'i' } },
          { tasks: { $regex: q, $options: 'i' } },
        ],
      }
    : {}

  const { limit, offset } = parsePagination(req)
  const [models, total] = await Promise.all([
    AiModel.find(filter).sort({ createdAt: -1 }).skip(offset).limit(limit),
    AiModel.countDocuments(filter),
  ])
  res.json({ models: models.map(toPublic), total, limit, offset })
})

modelRouter.post('/', async (req, res) => {
  const { name, backend, tasks, context, isCloud, apiKey, allowedRoles } = req.body ?? {}
  if (!name || !backend) return res.status(400).json({ error: 'name and backend are required' })
  if (tasks && !Array.isArray(tasks)) return res.status(400).json({ error: 'tasks must be an array' })
  if (tasks && tasks.some((t: string) => !MODEL_TASKS.includes(t as any))) {
    return res.status(400).json({ error: `tasks must be one of: ${MODEL_TASKS.join(', ')}` })
  }
  if (allowedRoles && !Array.isArray(allowedRoles)) return res.status(400).json({ error: 'allowedRoles must be an array' })
  if (isCloud && !apiKey) return res.status(400).json({ error: 'A provider API key is required for cloud models' })

  const existing = await AiModel.findOne({ name })
  if (existing) return res.status(409).json({ error: 'A model with this name already exists' })

  const aiModel = await AiModel.create({
    name,
    backend,
    tasks: tasks?.length ? tasks : ['chat'],
    context: context || '8k',
    isCloud: !!isCloud,
    encryptedApiKey: isCloud ? encryptSecret(apiKey) : null,
    allowedRoles: allowedRoles ?? [],
    status: 'staging',
  })

  await recordAudit({ event: 'model_registered', actorEmail: req.user!.email, layer: 'Model Registry' })
  res.status(201).json({ model: toPublic(aiModel) })
})

modelRouter.patch('/:id/status', async (req, res) => {
  const { status } = req.body ?? {}
  if (!['active', 'staging', 'inactive'].includes(status)) return res.status(400).json({ error: 'Invalid status' })

  const aiModel = await AiModel.findById(req.params.id)
  if (!aiModel) return res.status(404).json({ error: 'Model not found' })
  aiModel.status = status
  await aiModel.save()

  await recordAudit({ event: `model_set_${status}`, actorEmail: req.user!.email, layer: 'Model Registry' })
  res.json({ model: toPublic(aiModel) })
})

modelRouter.patch('/:id/api-key', async (req, res) => {
  const { apiKey } = req.body ?? {}
  if (!apiKey) return res.status(400).json({ error: 'apiKey is required' })

  const aiModel = await AiModel.findById(req.params.id)
  if (!aiModel) return res.status(404).json({ error: 'Model not found' })

  aiModel.encryptedApiKey = encryptSecret(apiKey)
  await aiModel.save()

  await recordAudit({ event: 'model_api_key_updated', actorEmail: req.user!.email, layer: 'Model Registry' })
  res.json({ model: toPublic(aiModel) })
})

modelRouter.patch('/:id/roles', async (req, res) => {
  const { allowedRoles } = req.body ?? {}
  if (!Array.isArray(allowedRoles) || allowedRoles.some((r) => typeof r !== 'string')) {
    return res.status(400).json({ error: 'allowedRoles must be an array of role keys' })
  }

  const aiModel = await AiModel.findById(req.params.id)
  if (!aiModel) return res.status(404).json({ error: 'Model not found' })

  aiModel.allowedRoles = allowedRoles
  await aiModel.save()

  await recordAudit({ event: 'model_roles_updated', actorEmail: req.user!.email, layer: 'Model Registry' })
  res.json({ model: toPublic(aiModel) })
})

modelRouter.delete('/:id', async (req, res) => {
  const aiModel = await AiModel.findByIdAndDelete(req.params.id)
  if (!aiModel) return res.status(404).json({ error: 'Model not found' })
  await recordAudit({ event: 'model_deleted', actorEmail: req.user!.email, layer: 'Model Registry' })
  res.json({ ok: true })
})

