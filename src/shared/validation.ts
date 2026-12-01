export class AppError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
  ) {
    super(message);
  }
}
export function text(value: unknown, max: number, label = "内容"): string {
  if (typeof value !== "string" || !value.trim())
    throw new AppError(400, "INVALID_INPUT", `${label}不能为空`);
  if ([...value].length > max)
    throw new AppError(400, "INVALID_INPUT", `${label}最多 ${max} 个字符`);
  if (
    [...value].some((c) => {
      const n = c.codePointAt(0)!;
      return n >= 0xd800 && n <= 0xdfff;
    })
  )
    throw new AppError(400, "INVALID_INPUT", "文字包含无效 Unicode 字符");
  return value;
}
export function id(value: unknown): string {
  if (typeof value !== "string" || !/^[a-zA-Z0-9_-]{1,80}$/.test(value))
    throw new AppError(400, "INVALID_INPUT", "标识无效");
  return value;
}
