import jwt from 'jsonwebtoken'
import { env } from '../config/env.js'
import type { Role } from '../models/User.js'

export interface TokenPayload {
  sub: string
  email: string
  role: Role
  isSystemAdmin: boolean
}

export function signToken(payload: TokenPayload): string {
  return jwt.sign(payload, env.jwtSecret, { expiresIn: '8h' })
}

export function verifyToken(token: string): TokenPayload {
  return jwt.verify(token, env.jwtSecret) as TokenPayload
}
