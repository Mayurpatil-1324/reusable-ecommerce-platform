import { Types } from 'mongoose';
import type { PermissionKey, UserRole } from '@platform/shared-types';
import { SessionModel } from '../../db/models/session.model.js';
import { UserModel } from '../../db/models/user.model.js';
import { AppError } from '../../errors/app-error.js';
import type { AuthenticatedContext } from '../../types/express.js';
import { getEffectivePermissions } from '../users/permissions.js';
import type { LoginInput, RegisterInput } from './auth.schemas.js';
import { hashPassword, verifyPassword } from './password.js';
import { generateCsrfToken, generateOpaqueToken, hashToken } from './tokens.js';

export interface StoredUser {
  id: string;
  email: string;
  passwordHash: string;
  firstName: string;
  lastName: string;
  phone?: string;
  role: UserRole;
  extraPermissions: PermissionKey[];
  emailVerified: boolean;
  isActive: boolean;
}

export interface StoredSession {
  id: string;
  userId: string;
  tokenHash: string;
  csrfToken: string;
  userAgent?: string;
  ipAddress?: string;
  expiresAt: Date;
  lastActiveAt: Date;
  revokedAt?: Date;
}

export interface SafeUserDTO {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  phone?: string;
  role: UserRole;
  permissions: PermissionKey[];
  emailVerified: boolean;
}

export interface AuthUserRepository {
  findByEmailWithPassword(email: string): Promise<StoredUser | null>;
  findById(id: string): Promise<StoredUser | null>;
  create(input: Omit<StoredUser, 'id'>): Promise<StoredUser>;
  markLogin(userId: string, at: Date): Promise<void>;
}

export interface AuthSessionRepository {
  create(input: Omit<StoredSession, 'id'>): Promise<StoredSession>;
  findActiveByTokenHash(tokenHash: string, now: Date): Promise<StoredSession | null>;
  revokeByTokenHash(tokenHash: string, revokedAt: Date): Promise<void>;
  touch(sessionId: string, at: Date): Promise<void>;
}

export function toSafeUserDTO(user: StoredUser): SafeUserDTO {
  return {
    id: user.id,
    email: user.email,
    firstName: user.firstName,
    lastName: user.lastName,
    ...(user.phone ? { phone: user.phone } : {}),
    role: user.role,
    permissions: getEffectivePermissions(user.role, user.extraPermissions),
    emailVerified: user.emailVerified,
  };
}

export const mongooseAuthUserRepository: AuthUserRepository = {
  async findByEmailWithPassword(email) {
    const doc = await UserModel.findOne({ email }).select('+passwordHash').lean();
    if (!doc) return null;
    return {
      id: String(doc._id),
      email: doc.email,
      passwordHash: doc.passwordHash,
      firstName: doc.firstName,
      lastName: doc.lastName,
      phone: doc.phone,
      role: doc.role,
      extraPermissions: doc.extraPermissions ?? [],
      emailVerified: doc.emailVerified,
      isActive: doc.isActive,
    };
  },

  async findById(id) {
    if (!Types.ObjectId.isValid(id)) return null;
    const doc = await UserModel.findById(id).lean();
    if (!doc) return null;
    return {
      id: String(doc._id),
      email: doc.email,
      passwordHash: '',
      firstName: doc.firstName,
      lastName: doc.lastName,
      phone: doc.phone,
      role: doc.role,
      extraPermissions: doc.extraPermissions ?? [],
      emailVerified: doc.emailVerified,
      isActive: doc.isActive,
    };
  },

  async create(input) {
    const doc = await UserModel.create(input);
    return {
      id: String(doc._id),
      email: doc.email,
      passwordHash: doc.passwordHash,
      firstName: doc.firstName,
      lastName: doc.lastName,
      phone: doc.phone,
      role: doc.role,
      extraPermissions: doc.extraPermissions ?? [],
      emailVerified: doc.emailVerified,
      isActive: doc.isActive,
    };
  },

  async markLogin(userId, at) {
    await UserModel.updateOne({ _id: userId }, { $set: { lastLoginAt: at } });
  },
};

export const mongooseAuthSessionRepository: AuthSessionRepository = {
  async create(input) {
    const doc = await SessionModel.create({
      ...input,
      userId: new Types.ObjectId(input.userId),
    });
    return {
      id: String(doc._id),
      userId: String(doc.userId),
      tokenHash: doc.tokenHash,
      csrfToken: doc.csrfToken,
      userAgent: doc.userAgent,
      ipAddress: doc.ipAddress,
      expiresAt: doc.expiresAt,
      lastActiveAt: doc.lastActiveAt,
      revokedAt: doc.revokedAt,
    };
  },

  async findActiveByTokenHash(tokenHash, now) {
    const doc = await SessionModel.findOne({
      tokenHash,
      revokedAt: { $exists: false },
      expiresAt: { $gt: now },
    })
      .select('+tokenHash')
      .lean();
    if (!doc) return null;
    return {
      id: String(doc._id),
      userId: String(doc.userId),
      tokenHash: doc.tokenHash,
      csrfToken: doc.csrfToken,
      userAgent: doc.userAgent,
      ipAddress: doc.ipAddress,
      expiresAt: doc.expiresAt,
      lastActiveAt: doc.lastActiveAt,
      revokedAt: doc.revokedAt,
    };
  },

  async revokeByTokenHash(tokenHash, revokedAt) {
    await SessionModel.updateOne({ tokenHash }, { $set: { revokedAt } });
  },

  async touch(sessionId, at) {
    await SessionModel.updateOne({ _id: sessionId }, { $set: { lastActiveAt: at } });
  },
};

export interface AuthServiceDeps {
  users: AuthUserRepository;
  sessions: AuthSessionRepository;
  sessionTtlHours: number;
}

export interface SessionMetaInput {
  userAgent?: string;
  ipAddress?: string;
}

export interface AuthResult {
  user: SafeUserDTO;
  rawSessionToken: string;
  csrfToken: string;
  expiresAt: Date;
}

export function createAuthService(deps: AuthServiceDeps) {
  async function issueSession(user: StoredUser, meta: SessionMetaInput): Promise<AuthResult> {
    const rawSessionToken = generateOpaqueToken();
    const tokenHash = hashToken(rawSessionToken);
    const csrfToken = generateCsrfToken();
    const now = new Date();
    const expiresAt = new Date(now.getTime() + deps.sessionTtlHours * 60 * 60 * 1000);

    await deps.sessions.create({
      userId: user.id,
      tokenHash,
      csrfToken,
      userAgent: meta.userAgent,
      ipAddress: meta.ipAddress,
      lastActiveAt: now,
      expiresAt,
    });

    await deps.users.markLogin(user.id, now);

    return {
      user: toSafeUserDTO(user),
      rawSessionToken,
      csrfToken,
      expiresAt,
    };
  }

  return {
    async register(input: RegisterInput, meta: SessionMetaInput): Promise<AuthResult> {
      const existing = await deps.users.findByEmailWithPassword(input.email);
      if (existing) {
        throw AppError.conflict('An account with this email already exists');
      }

      const passwordHash = await hashPassword(input.password);
      const user = await deps.users.create({
        email: input.email,
        passwordHash,
        firstName: input.firstName,
        lastName: input.lastName,
        phone: input.phone,
        role: 'customer', // Always assign lowest privilege on self-registration
        extraPermissions: [],
        emailVerified: false,
        isActive: true,
      });

      return issueSession(user, meta);
    },

    async login(input: LoginInput, meta: SessionMetaInput): Promise<AuthResult> {
      const user = await deps.users.findByEmailWithPassword(input.email);
      if (!user || !user.isActive) {
        throw AppError.unauthenticated('Invalid email or password');
      }

      const valid = await verifyPassword(user.passwordHash, input.password);
      if (!valid) {
        throw AppError.unauthenticated('Invalid email or password');
      }

      return issueSession(user, meta);
    },

    async logout(rawSessionToken: string | undefined): Promise<void> {
      if (!rawSessionToken) return;
      const tokenHash = hashToken(rawSessionToken);
      await deps.sessions.revokeByTokenHash(tokenHash, new Date());
    },

    async resolveSession(rawSessionToken: string): Promise<AuthenticatedContext | null> {
      const tokenHash = hashToken(rawSessionToken);
      const now = new Date();
      const session = await deps.sessions.findActiveByTokenHash(tokenHash, now);
      if (!session || session.revokedAt) return null;

      const user = await deps.users.findById(session.userId);
      if (!user || !user.isActive) return null;

      await deps.sessions.touch(session.id, now);

      return {
        sessionId: session.id,
        userId: user.id,
        email: user.email,
        role: user.role,
        permissions: getEffectivePermissions(user.role, user.extraPermissions),
        csrfToken: session.csrfToken,
      };
    },
  };
}

export type AuthService = ReturnType<typeof createAuthService>;
