import bcrypt from 'bcryptjs'
import { env } from './config/env.js'
import { connectDb } from './config/db.js'
import { User } from './models/User.js'
import { Role } from './models/Role.js'
import { ApiKey } from './models/ApiKey.js'
import { PermissionMatrix, emptyPermissionRow, type PermissionRow } from './models/PermissionMatrix.js'
import { AiModel } from './models/Model.js'
import { AuditLog } from './models/AuditLog.js'
import { encryptSecret, maskSecret } from './utils/crypto.js'
import { runMigrations } from './utils/migrationRunner.js'
import mongoose from 'mongoose'

interface DemoUser {
  name: string
  email: string
  password: string
  role: string
  department: string
  status?: 'active' | 'inactive'
}

const DEMO_USERS: DemoUser[] = [
  { name: 'Aiko Kobayashi', email: 'aiko@company.com', password: 'ChangeMe123!', role: 'admin', department: 'Platform' },
  { name: 'Rafael Mendes', email: 'rafael@company.com', password: 'ChangeMe123!', role: 'developer', department: 'Engineering' },
  { name: 'Sana Nakamura', email: 'sana@company.com', password: 'ChangeMe123!', role: 'analyst', department: 'Finance' },
  { name: 'Jonas Dupree', email: 'jonas@company.com', password: 'ChangeMe123!', role: 'viewer', department: 'Legal', status: 'inactive' },
  { name: 'Priya Lall', email: 'priya@company.com', password: 'ChangeMe123!', role: 'developer', department: 'Engineering' },
]

/**
 * Re-syncs the hardcoded super admin's credentials from .env on every run — this is
 * intentional and NOT a tracked migration, since it's the documented way to rotate that
 * account's password (the UI blocks editing it directly).
 */
async function syncSuperAdmin() {
  const passwordHash = await bcrypt.hash(env.superAdminPassword, 10)
  await User.findOneAndUpdate(
    { email: env.superAdminEmail },
    {
      name: 'Super Administrator',
      email: env.superAdminEmail,
      passwordHash,
      role: 'admin',
      department: 'Platform',
      status: 'active',
      isSystemAdmin: true,
    },
    { upsert: true },
  )
}

async function seedRoles() {
  await Role.insertMany([
    { key: 'viewer', label: 'Viewer' },
    { key: 'analyst', label: 'Analyst' },
    { key: 'developer', label: 'Developer' },
    { key: 'admin', label: 'Admin' },
  ])
}

async function seedDemoUsers() {
  for (const u of DEMO_USERS) {
    const passwordHash = await bcrypt.hash(u.password, 10)
    await User.create({
      name: u.name,
      email: u.email,
      passwordHash,
      role: u.role,
      department: u.department,
      status: u.status ?? 'active',
      isSystemAdmin: false,
    })
  }
}

async function seedDemoApiKeys() {
  async function createKey(label: string, ownerEmail: string, llmName: string, demoKey: string, status: 'active' | 'revoked') {
    const owner = await User.findOne({ email: ownerEmail })
    if (!owner) return
    await ApiKey.create({
      label,
      llmName,
      masked: maskSecret(demoKey),
      encryptedKey: encryptSecret(demoKey),
      owner: owner._id,
      status,
    })
  }

  await createKey('Legacy POC key', 'aiko@company.com', 'claude-sonnet-5', 'sk-ant-api03-demo-legacy-poc-key-rotate-me', 'active')
  await createKey('dev laptop key', 'rafael@company.com', 'llama3.2:3b', 'ollama-local-demo-dev-laptop-key', 'active')
  await createKey('analyst key', 'sana@company.com', 'claude-sonnet-5', 'sk-ant-api03-demo-analyst-key-rotate-me', 'active')
  await createKey('ci pipeline key', 'priya@company.com', 'mixtral:8x7b', 'ollama-local-demo-ci-pipeline-key', 'active')
  await createKey('revoked legacy key', 'jonas@company.com', 'claude-haiku-4-5', 'sk-ant-api03-demo-revoked-legacy-key', 'revoked')
}

async function seedPermissionMatrixDefaults() {
  const matrix: Record<string, PermissionRow> = {
    viewer: emptyPermissionRow(),
    analyst: emptyPermissionRow(),
    developer: { ...emptyPermissionRow(), manageApiKeys: true },
    admin: {
      viewAdminPortal: true,
      manageUsers: true,
      manageApiKeys: true,
      managePermissions: true,
      manageModels: true,
      viewAuditLog: true,
      viewDatabase: true,
    },
  }
  await PermissionMatrix.create({ singleton: 'default', matrix })
}

async function seedModelRegistry() {
  async function createModel(data: {
    name: string
    backend: string
    tasks: string[]
    status: 'active' | 'staging' | 'inactive'
    context: string
    isCloud: boolean
    apiKey?: string
  }) {
    await AiModel.create({
      name: data.name,
      backend: data.backend,
      tasks: data.tasks,
      status: data.status,
      context: data.context,
      isCloud: data.isCloud,
      encryptedApiKey: data.apiKey ? encryptSecret(data.apiKey) : null,
    })
  }

  await createModel({
    name: 'llama3.2:3b',
    backend: 'Ollama · CPU · On-prem',
    tasks: ['chat', 'code', 'reasoning', 'summarization', 'translation'],
    status: 'active',
    context: '8k',
    isCloud: false,
  })
  await createModel({
    name: 'mixtral:8x7b',
    backend: 'Ollama · GPU · On-prem',
    tasks: ['chat', 'reasoning'],
    status: 'staging',
    context: '32k',
    isCloud: false,
  })
  await createModel({
    name: 'claude-sonnet-5',
    backend: 'Anthropic API · Cloud',
    tasks: ['chat', 'code', 'reasoning', 'summarization', 'translation'],
    status: 'active',
    context: '200k',
    isCloud: true,
    apiKey: 'sk-ant-api03-demo-placeholder-rotate-me',
  })
  await createModel({
    name: 'claude-haiku-4-5',
    backend: 'Anthropic API · Cloud',
    tasks: ['chat', 'summarization', 'translation'],
    status: 'staging',
    context: '200k',
    isCloud: true,
    apiKey: 'sk-ant-api03-demo-placeholder-rotate-me',
  })
}

async function seedModelRoleEntitlements() {
  const entitlements: Record<string, string[]> = {
    'llama3.2:3b': [],
    'mixtral:8x7b': ['developer', 'admin'],
    'claude-sonnet-5': ['admin', 'developer', 'analyst'],
    'claude-haiku-4-5': ['admin'],
  }
  for (const [name, allowedRoles] of Object.entries(entitlements)) {
    await AiModel.updateOne({ name }, { $set: { allowedRoles } })
  }
}

async function backfillApiKeyLlmNames() {
  const backfills: Record<string, { llmName: string; demoKey: string }> = {
    'Legacy POC key': { llmName: 'claude-sonnet-5', demoKey: 'sk-ant-api03-demo-legacy-poc-key-rotate-me' },
    'dev laptop key': { llmName: 'llama3.2:3b', demoKey: 'ollama-local-demo-dev-laptop-key' },
    'analyst key': { llmName: 'claude-sonnet-5', demoKey: 'sk-ant-api03-demo-analyst-key-rotate-me' },
    'ci pipeline key': { llmName: 'mixtral:8x7b', demoKey: 'ollama-local-demo-ci-pipeline-key' },
    'revoked legacy key': { llmName: 'claude-haiku-4-5', demoKey: 'sk-ant-api03-demo-revoked-legacy-key' },
  }
  for (const [label, { llmName, demoKey }] of Object.entries(backfills)) {
    await ApiKey.updateMany(
      { label, llmName: { $exists: false } },
      { $set: { llmName, masked: maskSecret(demoKey), encryptedKey: encryptSecret(demoKey) }, $unset: { keyHash: '' } },
    )
  }
}

async function seedAuditLogSamples() {
  await AuditLog.insertMany([
    { event: 'request_received', actorEmail: 'rafael@company.com', layer: 'API Gateway', outcome: 'passed' },
    { event: 'security_block', actorEmail: 'jonas@company.com', layer: 'Security Layer', outcome: 'denied' },
    { event: 'policy_denied', actorEmail: 'sana@company.com', layer: 'Security Layer', outcome: 'denied' },
    { event: 'response_sent', actorEmail: 'aiko@company.com', layer: 'API Gateway', outcome: 'passed' },
  ])
}

async function run() {
  await connectDb()

  await syncSuperAdmin()

  await runMigrations([
    { name: '001_seed_roles', run: seedRoles },
    { name: '002_seed_demo_users', run: seedDemoUsers },
    { name: '003_seed_demo_api_keys', run: seedDemoApiKeys },
    { name: '004_seed_permission_matrix_defaults', run: seedPermissionMatrixDefaults },
    { name: '005_seed_model_registry', run: seedModelRegistry },
    { name: '006_seed_audit_log_samples', run: seedAuditLogSamples },
    { name: '007_seed_model_role_entitlements', run: seedModelRoleEntitlements },
    { name: '008_backfill_api_key_llm_names', run: backfillApiKeyLlmNames },
  ])

  console.log('Seed complete.')
  console.log(`Super admin login: ${env.superAdminEmail} / ${env.superAdminPassword}`)
  await mongoose.disconnect()
}

run().catch((err) => {
  console.error('Seed failed', err)
  process.exit(1)
})
