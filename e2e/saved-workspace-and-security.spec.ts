import { expect, test } from "@playwright/test";

test.describe("Saved Workspace & API Security", () => {
  test("Saved Workspace displays saved cover preset, filters, restores via ?preset=, exports JSON, and clears", async ({
    page,
  }) => {
    // Seed a saved cover preset through the real UI flow
    const title = "Building Resilient APIs with Next.js";
    await page.goto(
      `/tools/cover-image-generator?title=${encodeURIComponent(title)}`,
    );
    await page.getByRole("tab", { name: /^Export$/i }).click();
    await page.getByRole("button", { name: /Save Settings/i }).click();
    await expect(
      page.getByRole("link", { name: /Saved 1/i }),
    ).toBeVisible();

    // Navigate to Saved Workspace
    await page.goto("/dashboard/saved");
    await expect(
      page.getByRole("heading", { name: /Saved Workspace/i }),
    ).toBeVisible();
    await expect(page.getByText(title).first()).toBeVisible();

    // Filter using WAI-ARIA tabs
    const coversTab = page.getByRole("tab", { name: /Cover Presets/i });
    await coversTab.click();
    await expect(coversTab).toHaveAttribute("aria-selected", "true");
    await expect(page.getByText(title).first()).toBeVisible();

    // Export JSON produces a valid workspace JSON file
    const downloadPromise = page.waitForEvent("download");
    await page.getByRole("button", { name: /Export JSON/i }).click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toMatch(
      /^article-idea-workspace-.*\.json$/,
    );

    // Open in Editor restores the preset via ?preset=<id>
    await page.getByRole("link", { name: /Open in Editor/i }).first().click();
    await expect(page).toHaveURL(/\/tools\/cover-image-generator\?preset=/);
    await expect(
      page.getByPlaceholder("Your Amazing Article Title"),
    ).toHaveValue(title);

    // Go back and Clear All via confirmation modal
    await page.goto("/dashboard/saved");
    await page.getByRole("button", { name: /Clear All/i }).click();
    const confirmDialog = page.getByRole("dialog", {
      name: /Clear Saved Workspace/i,
    });
    await expect(confirmDialog).toBeVisible();
    await confirmDialog.getByRole("button", { name: /Clear All/i }).click();

    await expect(
      page.getByRole("heading", { name: /Your saved workspace is empty/i }),
    ).toBeVisible();
  });

  test("API security boundaries hold", async ({ request }) => {
    // Dead legacy proxy endpoint must remain removed
    const legacy = await request.get("/api/request");
    expect(legacy.status()).toBe(404);

    // Unauthenticated private URLs endpoint must reject with 401
    const urls = await request.get("/api/urls");
    expect(urls.status()).toBe(401);

    // Generate endpoint must reject non-POST requests with 405
    const generateGet = await request.get("/api/generate");
    expect(generateGet.status()).toBe(405);

    // Auth callback must not open-redirect to protocol-relative or backslash URLs
    const authRes = await request.get("/api/auth/callback?next=/%5cevil.com", {
      maxRedirects: 0,
    });
    const location = authRes.headers()["location"] || "";
    expect(location).not.toContain("evil.com");
  });
});
