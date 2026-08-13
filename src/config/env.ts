import 'dotenv/config'

function required(name: string): string {
  const value = process.env[name]
  if (!value) throw new Error(`Missing required environment variable: ${name}`)
  return value
}

export const env = {
  mongodbUri: required('MONGODB_URI'),
  jwtSecret: required('JWT_SECRET'),
  port: Number(process.env.PORT ?? 4000),
  clientOrigin: process.env.CLIENT_ORIGIN ?? 'http://localhost:5173',
  nodeEnv: process.env.NODE_ENV ?? 'development',
  superAdminEmail: required('SUPER_ADMIN_EMAIL'),
  superAdminPassword: required('SUPER_ADMIN_PASSWORD'),
  encryptionKey: required('ENCRYPTION_KEY'),
}
