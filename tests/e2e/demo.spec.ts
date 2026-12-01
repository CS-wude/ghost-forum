import { test, expect } from "@playwright/test";
test("translator preserves whitespace and emoji and exposes validation errors", async ({
  page,
}) => {
  await page.goto("/#/translator");
  await page.getByLabel("待转换内容").fill(" 你好\n👻 ");
  await page.getByRole("button", { name: "翻译成鬼语", exact: true }).click();
  const encoded = await page.getByLabel("转换结果").inputValue();
  expect(encoded).toMatch(/^[Oo ]+$/);
  await page.getByLabel("待转换内容").fill(encoded);
  await page.getByRole("button", { name: "还原成人话", exact: true }).click();
  await expect(page.getByLabel("转换结果")).toHaveValue(" 你好\n👻 ");
  await page.getByLabel("待转换内容").fill("invalid");
  await page.getByRole("button", { name: "还原成人话", exact: true }).click();
  await expect(page.getByRole("alert")).toBeVisible();
});
test("demo is explicit and lets user publish, comment and reload", async ({
  page,
}) => {
  await page.goto("/");
  await expect(
    page.getByText("演示模式", { exact: false }).first(),
  ).toBeVisible();
  await page.getByRole("button", { name: "体验身份" }).click();
  await page.getByRole("link", { name: "写一封来信" }).first().click();
  await page.getByLabel("标题", { exact: true }).fill("今晚的月亮");
  await page.getByLabel("正文", { exact: true }).fill("你好，彼岸\n👻");
  await page.getByRole("button", { name: "发布来信", exact: true }).click();
  await expect(page).toHaveURL(/#\/post\//);
  await page.getByRole("button", { name: "人话", exact: true }).first().click();
  await expect(page.getByText("今晚的月亮", { exact: true })).toBeVisible();
  await page.getByLabel("评论内容").fill("收到你的来信");
  await page.getByRole("button", { name: "发送回应", exact: true }).click();
  await page.reload();
  await expect(page.getByText("今晚的月亮", { exact: true })).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});
test("feed works on narrow screens and direct hash navigation", async ({
  page,
}) => {
  await page.goto("/#/");
  await expect(
    page.getByRole("heading", { name: "来自彼岸的新消息" }),
  ).toBeVisible();
  await page.getByRole("link", { name: "翻译器", exact: true }).first().click();
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "把心事，译给彼岸。" }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});
