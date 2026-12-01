/** Independently implemented public ghost-v1 format. No upstream code copied. */
export type CodecMode = "ghost-v1" | "legacy-js";
export function encodeGhost(value: string): string {
  if ([...value].length > 5000) throw new Error("最多转换 5000 个字符");
  return [...value]
    .map((char) => {
      const cp = char.codePointAt(0)!;
      if (cp >= 0xd800 && cp <= 0xdfff)
        throw new Error("文字包含无效 Unicode 字符");
      return (cp ^ 96).toString(2).replaceAll("1", "O").replaceAll("0", "o");
    })
    .join(" ");
}
export function decodeGhost(
  value: string,
  mode: CodecMode = "ghost-v1",
): string {
  if (!value) return "";
  if (value.length > 110000 || !/^[Oo]+(?: [Oo]+)*$/.test(value))
    throw new Error("鬼语只能由 O、o 和单个分隔空格组成");
  const tokens = value.split(" ");
  if (tokens.length > (mode === "legacy-js" ? 10000 : 5000))
    throw new Error("鬼语内容过长");
  const decoded = tokens
    .map((token) => {
      if (token.length > 21 || (token.length > 1 && token[0] === "o"))
        throw new Error("鬼语编码单元无效");
      const cp =
        parseInt(token.replaceAll("O", "1").replaceAll("o", "0"), 2) ^ 96;
      if (mode === "legacy-js") {
        if (cp > 65535) throw new Error("旧版编码超出范围");
        return String.fromCharCode(cp);
      }
      if (cp > 0x10ffff || (cp >= 0xd800 && cp <= 0xdfff))
        throw new Error("鬼语不是有效 Unicode 编码");
      return String.fromCodePoint(cp);
    })
    .join("");
  // Legacy surrogate units must still form a valid Unicode string.
  if (
    [...decoded].some((c) => {
      const n = c.codePointAt(0)!;
      return n >= 0xd800 && n <= 0xdfff;
    })
  )
    throw new Error("旧版鬼语包含孤立代理项");
  return decoded;
}
