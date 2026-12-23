import { expect, test } from "@playwright/test";

test.describe("Homepage, Navigation & Tools Hub", () => {
  test("homepage loads cleanly with no console errors and interactive controls", async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") {
        consoleErrors.push(msg.text());
      }
    });

    await page.goto("/");

    // Main heading & input present
    await expect(page.locator("h1")).toBeVisible();
    await expect(page.getByRole("searchbox").first()).toBeVisible();

    // Header navigation links visible on desktop
    const nav = page.getByRole("navigation", { name: "Main navigation" });
    await expect(nav.getByRole("link", { name: /^Home$/i })).toBeVisible();
    await expect(nav.getByRole("link", { name: /^Saved/i })).toBeVisible();

    // Tools dropdown opens and closes with Escape
    const toolsBtn = nav.getByRole("button", { name: /Tools/i });
    await toolsBtn.click();
    await expect(toolsBtn).toHaveAttribute("aria-expanded", "true");
    await expect(page.locator("#tools-dropdown-menu")).toBeVisible();
    await expect(
      page.locator("#tools-dropdown-menu").getByRole("link", {
        name: /PDF Signer/i,
      }),
    ).toBeVisible();
    const buyMeAMaltDropdownLink = page
      .locator("#tools-dropdown-menu")
      .getByRole("link", { name: /Buy Me a Malt/i });
    await expect(buyMeAMaltDropdownLink).toBeVisible();
    await expect(buyMeAMaltDropdownLink).toHaveAttribute(
      "href",
      "https://buymeamalt.com/",
    );
    await expect(buyMeAMaltDropdownLink).toHaveAttribute("target", "_blank");

    await page.keyboard.press("Escape");
    await expect(toolsBtn).toHaveAttribute("aria-expanded", "false");

    // No unexpected JS console errors (filter out expected network errors if offline/third-party)
    const fatalErrors = consoleErrors.filter(
      (err) => !err.includes("vercel-insights") && !err.includes("gtag"),
    );
    expect(fatalErrors).toEqual([]);
  });

  test("mobile navigation drawer opens and closes cleanly", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");

    const openBtn = page.getByRole("button", { name: /Open menu/i });
    await expect(openBtn).toBeVisible();
    await openBtn.click();

    const mobileMenu = page.locator("#mobile-menu");
    await expect(mobileMenu).toHaveAttribute("aria-hidden", "false");
    await expect(mobileMenu.getByRole("link", { name: /^Saved/i })).toBeVisible();

    await page.keyboard.press("Escape");
    await expect(mobileMenu).toHaveAttribute("aria-hidden", "true");
  });

  test("/tools hub supports search and category filtering", async ({ page }) => {
    await page.goto("/tools");

    await expect(page.locator("h1")).toBeVisible();

    // Search filters tools live (including external Buy Me a Malt tool)
    const searchInput = page.getByRole("searchbox").or(
      page.getByPlaceholder(/Search tools/i),
    );
    await searchInput.fill("Malt");
    const maltCard = page.getByRole("link", { name: /Buy Me a Malt/i }).first();
    await expect(maltCard).toBeVisible();
    await expect(maltCard).toHaveAttribute("href", "https://buymeamalt.com/");
    await expect(maltCard).toHaveAttribute("target", "_blank");
    await expect(maltCard).toHaveAttribute("rel", /noopener/);

    await searchInput.fill("PDF");
    await expect(
      page.getByRole("link", { name: /PDF Signer/i }).first(),
    ).toBeVisible();

    // Clear search and test category pill filter
    await searchInput.fill("");
    const devCategory = page
      .getByRole("button", { name: /Developer/i })
      .first();
    if (await devCategory.isVisible()) {
      await devCategory.click();
      await expect(
        page.getByRole("link", { name: /JSON Formatter/i }).first(),
      ).toBeVisible();
    }
  });
});
