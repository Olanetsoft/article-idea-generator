import { expect, test } from "@playwright/test";
import fs from "fs";

test.describe("Creator Workflow & Text/Image Tools", () => {
  test("Cover Image Generator prefills ?title=, saves preset to workspace, and downloads PNG", async ({
    page,
  }) => {
    const title = "Mastering Next.js 14 in Production";
    await page.goto(
      `/tools/cover-image-generator?title=${encodeURIComponent(title)}`,
    );

    const titleInput = page.getByPlaceholder("Your Amazing Article Title");
    await expect(titleInput).toHaveValue(title);

    // Switch to Export tab to save preset and download PNG
    await page.getByRole("tab", { name: /^Export$/i }).click();

    await page.getByRole("button", { name: /Save Settings/i }).click();
    await expect(
      page.getByRole("link", { name: /Saved 1/i }),
    ).toBeVisible();

    const downloadPromise = page.waitForEvent("download");
    await page
      .getByRole("button", { name: /^Download\b/i })
      .first()
      .click();
    const download = await downloadPromise;
    expect(download.suggestedFilename().toLowerCase()).toMatch(/\.png$/);
    const filePath = await download.path();
    expect(filePath).toBeTruthy();
    if (filePath) {
      const stat = fs.statSync(filePath);
      expect(stat.size).toBeGreaterThan(2_000);
    }
  });

  test("Title Case Converter prefills ?text= and converts accurately", async ({
    page,
  }) => {
    await page.goto(
      `/tools/title-case?text=${encodeURIComponent("building fast apis with nextjs and typescript")}`,
    );

    const textarea = page.getByPlaceholder(
      "Type or paste your text here to convert…",
    );
    await expect(textarea).toHaveValue(
      "building fast apis with nextjs and typescript",
    );

    // Check AP / Title Case output appears
    await expect(
      page.getByText("Building Fast Apis With Nextjs and Typescript").first(),
    ).toBeVisible();
  });

  test("Word Counter prefills ?text= and computes accurate counts", async ({
    page,
  }) => {
    const sample = "Article Idea Generator helps technical writers publish faster.";
    await page.goto(`/tools/word-counter?text=${encodeURIComponent(sample)}`);

    const textarea = page.getByPlaceholder(
      "Paste or type your text here to count words…",
    );
    await expect(textarea).toHaveValue(sample);

    // 8 words in sample sentence
    await expect(page.getByText("8", { exact: true }).first()).toBeVisible();
  });

  test("JSON Formatter loads sample JSON, formats, and validates", async ({
    page,
  }) => {
    await page.goto("/tools/json-formatter");

    const input = page.getByPlaceholder("Paste or type your JSON here…");
    await input.fill('{"name":"Article Idea Generator","tools":8,"free":true}');

    await page.getByRole("button", { name: /^Format$/i }).first().click();

    await expect(page.getByText("Valid JSON").first()).toBeVisible();
  });
});
