import { test, expect } from "@playwright/test";
test("two identities exchange real persistent letters through Workers and D1", async ({
  page,
  browser,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/");
  await expect(page.getByText("本地开发", { exact: false })).toBeVisible();
  await expect(page.getByText("演示模式", { exact: false })).toHaveCount(0);
  await page.getByLabel("测试身份").selectOption("alice");
  await expect(page.locator(".profile-link")).toContainText("月亮邮差");
  await page.getByRole("link", { name: "写一封来信" }).click();
  const title = "本地来信 " + Date.now();
  await page.getByLabel("标题", { exact: true }).fill(title);
  await page
    .getByLabel("正文", { exact: true })
    .fill("中文与 emoji 👻\n空格保留  完整");
  await page.getByRole("button", { name: "发布来信", exact: true }).click();
  await expect(page).toHaveURL(/#\/post\//);
  const postUrl = page.url();
  const other = await browser.newPage();
  await other.goto(postUrl);
  await other.getByLabel("测试身份").selectOption("bob");
  await other.getByRole("button", { name: "人话", exact: true }).click();
  await expect(other.getByRole("heading", { name: title })).toBeVisible();
  await expect(
    other.getByRole("link", { name: "编辑", exact: true }),
  ).toHaveCount(0);
  await other.getByLabel("评论内容").fill("Bob 已收到 👻");
  await other.getByRole("button", { name: "发送回应", exact: true }).click();
  await expect(other.getByText("Bob 已收到 👻", { exact: true })).toBeVisible();
  await page.reload();
  await page.getByRole("button", { name: "人话", exact: true }).click();
  await expect(page.getByText("Bob 已收到 👻", { exact: true })).toBeVisible();
  await page.getByLabel("测试身份").selectOption("alice");
  await expect(page.getByRole("heading", { name: title })).toBeVisible();
  expect(errors).toEqual([]);
  await other.close();
});
