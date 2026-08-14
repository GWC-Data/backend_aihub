import express from 'express'
import cors from 'cors'
import cookieParser from 'cookie-parser'
import swaggerUi from 'swagger-ui-express'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import YAML from 'yaml'
import { env } from './config/env.js'
import { connectDb } from './config/db.js'
import { authRouter } from './routes/auth.routes.js'
import { userRouter } from './routes/user.routes.js'
import { apiKeyRouter } from './routes/apiKey.routes.js'
import { permissionRouter } from './routes/permission.routes.js'
import { modelRouter } from './routes/model.routes.js'
import { auditLogRouter } from './routes/auditLog.routes.js'
import { roleRouter } from './routes/role.routes.js'
import { databaseRouter } from './routes/database.routes.js'

const app = express()

app.use(cors({ origin: env.clientOrigin, credentials: true }))
app.use(express.json())
app.use(cookieParser())

app.get('/api/health', (_req, res) => res.json({ ok: true }))

// openapi.yaml sits at the package root — a sibling of both src/ (dev, via tsx) and
// dist/ (production, via tsc build), so going up one directory from this file resolves
// correctly in both cases.
const openApiDocument = YAML.parse(
  readFileSync(join(dirname(fileURLToPath(import.meta.url)), '../openapi.yaml'), 'utf8'),
)
app.use('/api/docs', swaggerUi.serve, swaggerUi.setup(openApiDocument))

app.use('/api/auth', authRouter)
app.use('/api/users', userRouter)
app.use('/api/api-keys', apiKeyRouter)
app.use('/api/permissions', permissionRouter)
app.use('/api/models', modelRouter)
app.use('/api/audit-log', auditLogRouter)
app.use('/api/roles', roleRouter)
app.use('/api/database', databaseRouter)

app.use((_req, res) => res.status(404).json({ error: 'Not found' }))

async function start() {
  await connectDb()
  app.listen(env.port, () => console.log(`Server listening on http://localhost:${env.port}`))
}

start().catch((err) => {
  console.error('Failed to start server', err)
  process.exit(1)
})
