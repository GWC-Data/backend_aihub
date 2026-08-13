import crypto from 'node:crypto'
import { env } from '../config/env.js'

const ALGORITHM = 'aes-256-gcm'

function getKey(): Buffer {
  const key = Buffer.from(env.encryptionKey, 'hex')
  if (key.length !== 32) throw new Error('ENCRYPTION_KEY must be a 32-byte (64 hex char) key')
  return key
}

/** Reversibly encrypts a secret (e.g. a provider API key) for storage. Format: iv:authTag:ciphertext, all hex. */
export function encryptSecret(plaintext: string): string {
  const iv = crypto.randomBytes(12)
  const cipher = crypto.createCipheriv(ALGORITHM, getKey(), iv)
  const ciphertext = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()])
  const authTag = cipher.getAuthTag()
  return `${iv.toString('hex')}:${authTag.toString('hex')}:${ciphertext.toString('hex')}`
}

export function decryptSecret(payload: string): string {
  const [ivHex, authTagHex, ciphertextHex] = payload.split(':')
  const decipher = crypto.createDecipheriv(ALGORITHM, getKey(), Buffer.from(ivHex, 'hex'))
  decipher.setAuthTag(Buffer.from(authTagHex, 'hex'))
  const plaintext = Buffer.concat([decipher.update(Buffer.from(ciphertextHex, 'hex')), decipher.final()])
  return plaintext.toString('utf8')
}

export function maskSecret(plaintext: string): string {
  return `${plaintext.slice(0, 10)}${'•'.repeat(8)}`
}
