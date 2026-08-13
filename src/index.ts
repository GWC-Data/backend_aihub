import express from 'express'
import cors from 'cors'
import cookieParser from 'cookie-parser'
import { env } from './config/env.js'
import { connectDb } from './config/db.js'
import { authRouter } from './routes/auth.routes.js'
import { userRouter } from './routes/user.routes.js'
import { apiKeyRouter } from './routes/apiKey.routes.js'
import { permissionRouter } from './routes/permission.routes.js'
import { modelRouter } from './routes/model.routes.js'
import { auditLogRouter } from './routes/auditLog.routes.js'
import { roleRouter } from './routes/role.routes.js'

const app = express()

app.use(cors({ origin: env.clientOrigin, credentials: true }))
app.use(express.json())
app.use(cookieParser())

app.get('/api/health', (_req, res) => res.json({ ok: true }))

app.use('/api/auth', authRouter)
app.use('/api/users', userRouter)
app.use('/api/api-keys', apiKeyRouter)
app.use('/api/permissions', permissionRouter)
app.use('/api/models', modelRouter)
app.use('/api/audit-log', auditLogRouter)
app.use('/api/roles', roleRouter)

app.use((_req, res) => res.status(404).json({ error: 'Not found' }))

async function start() {
  await connectDb()
  app.listen(env.port, () => console.log(`Server listening on http://localhost:${env.port}`))
}

start().catch((err) => {
  console.error('Failed to start server', err)
  process.exit(1)
})
