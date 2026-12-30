import { prisma } from "@shop/db";
import type { LoginInput, RegisterInput } from "@shop/shared";
import { hashPassword, signSessionToken, verifyPassword } from "../lib/auth";

export class ServiceError extends Error {
  constructor(
    public status: 400 | 401 | 403 | 404 | 409 | 422,
    message: string
  ) {
    super(message);
  }
}

export async function registerUser(input: RegisterInput, clientIp?: string) {
  const existing = await prisma.user.findUnique({
    where: { email: input.email },
    select: { id: true },
  });

  if (existing) {
    throw new ServiceError(409, "该邮箱已注册，请直接登录");
  }

  const passwordHash = await hashPassword(input.password);
  const user = await prisma.user.create({
    data: {
      email: input.email,
      passwordHash,
      name: input.name || input.email.split("@")[0],
      lastLoginIp: clientIp ?? null,
    },
    select: {
      id: true,
      email: true,
      name: true,
      role: true,
      status: true,
      createdAt: true,
    },
  });

  const token = await signSessionToken({
    userId: user.id,
    email: user.email,
    role: user.role,
  });

  return { user, token };
}

export async function loginUser(input: LoginInput, clientIp?: string) {
  const user = await prisma.user.findUnique({
    where: { email: input.email },
  });

  if (!user) {
    throw new ServiceError(401, "邮箱或密码错误");
  }

  if (user.status === "BANNED") {
    throw new ServiceError(403, "账号已被停用，请联系客服");
  }

  const valid = await verifyPassword(input.password, user.passwordHash);
  if (!valid) {
    throw new ServiceError(401, "邮箱或密码错误");
  }

  await prisma.user.update({
    where: { id: user.id },
    data: { lastLoginIp: clientIp ?? null },
  });

  const token = await signSessionToken({
    userId: user.id,
    email: user.email,
    role: user.role,
  });

  return {
    user: {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      status: user.status,
      createdAt: user.createdAt,
    },
    token,
  };
}

export async function getUserProfile(userId: string) {
  return prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      email: true,
      name: true,
      role: true,
      status: true,
      createdAt: true,
    },
  });
}
