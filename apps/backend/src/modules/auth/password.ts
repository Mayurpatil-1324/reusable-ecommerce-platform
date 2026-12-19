import argon2 from 'argon2';

const ARGON2ID_OPTIONS: argon2.HashOptions & { raw: false } = {
  type: argon2.argon2id as 2,
  memoryCost: 19_456, // OWASP minimum recommendation (19 MiB)
  timeCost: 2,
  parallelism: 1,
  raw: false,
};

export async function hashPassword(plainPassword: string): Promise<string> {
  return argon2.hash(plainPassword, ARGON2ID_OPTIONS);
}

export async function verifyPassword(passwordHash: string, plainPassword: string): Promise<boolean> {
  try {
    return await argon2.verify(passwordHash, plainPassword);
  } catch {
    return false;
  }
}
