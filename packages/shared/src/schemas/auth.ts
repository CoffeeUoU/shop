import { z } from "zod";

export const registerSchema = z.object({
  email: z.string().trim().email("请输入有效的电子邮箱").toLowerCase(),
  password: z
    .string()
    .min(8, "密码长度至少 8 位")
    .max(72, "密码长度不能超过 72 位"),
  name: z.string().trim().min(1, "请输入昵称").max(50, "昵称不超过 50 字").optional(),
});

export type RegisterInput = z.infer<typeof registerSchema>;

export const loginSchema = z.object({
  email: z.string().trim().email("请输入有效的电子邮箱").toLowerCase(),
  password: z.string().min(1, "请输入密码").max(72),
});

export type LoginInput = z.infer<typeof loginSchema>;
