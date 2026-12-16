import { expect, test } from "@playwright/test";

test.describe("Mobile Responsiveness & Button Alignment (375px)", () => {
  test.use({ viewport: { width: 375, height: 812 } });

  test("homepage title cards and abstract action bars are cleanly aligned with visible labels on mobile", async ({
    page,
  }) => {
    await page.route("**/api/generate", async (route) => {
      const postData = route.request().postDataJSON?.() || {};
      const prompt = String(postData.prompt || "");
      if (prompt.toLowerCase().includes("abstract")) {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            choices: [
              {
                message: {
                  content:
                    "Building mobile-first creator tools means every action button is clearly labeled, evenly aligned, and comfortable to tap.\n\nIn this guide, you will learn how symmetric action grids eliminate orphan buttons and horizontal overflow on small screens.",
                },
              },
            ],
          }),
        });
      } else {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            choices: [
              {
                message: {
                  content:
                    "TITLES:\n1. Mastering Responsive Next.js Layouts on Mobile Devices\n2. 7 Practical UI Patterns for Clean Mobile Action Bars\n\nKEYWORDS: responsive design, mobile ux, next.js, playwright",
                },
              },
            ],
          }),
        });
      }
    });

    await page.goto("/");

    // Dismiss cookie banner if shown
    const acceptCookies = page.getByRole("button", { name: /Accept All/i });
    if (await acceptCookies.isVisible().catch(() => false)) {
      await acceptCookies.click();
    }

    // Generate titles (also regression-tests ErrorBoundary key={router.pathname} shallow URL sync)
    await page.getByRole("searchbox").fill("Next.js mobile");
    await page.getByRole("button", { name: "Generate article titles" }).click();

    await expect(
      page.getByText("Mastering Responsive Next.js Layouts on Mobile Devices"),
    ).toBeVisible();
    await expect(page).toHaveURL(/\?topic=Next\.js/);

    // Verify all 6 actions on the first card are visible, touch-sized, and inside 375px viewport
    const firstCardWriteAbstract = page.getByRole("button", {
      name: /Generate abstract for Mastering Responsive/i,
    });
    const firstCardCopy = page.getByRole("button", { name: /^Copy$/i }).first();
    const firstCardSave = page.getByRole("button", { name: /^Save$/i }).first();
    const firstCardShare = page
      .getByRole("button", { name: /Share title/i })
      .first();

    for (const btn of [
      firstCardWriteAbstract,
      firstCardCopy,
      firstCardSave,
      firstCardShare,
    ]) {
      await expect(btn).toBeVisible();
      const box = await btn.boundingBox();
      expect(box).toBeTruthy();
      if (box) {
        expect(box.height).toBeGreaterThanOrEqual(40);
        expect(box.width).toBeGreaterThanOrEqual(120);
        expect(box.x + box.width).toBeLessThanOrEqual(375);
      }
    }

    // Verify Row 1 (Write Abstract + Copy) and Row 2 (Save + Share) share matching Y coordinates (aligned pairs!)
    const abstractBox = await firstCardWriteAbstract.boundingBox();
    const copyBox = await firstCardCopy.boundingBox();
    const saveBox = await firstCardSave.boundingBox();
    const shareBox = await firstCardShare.boundingBox();
    expect(abstractBox && copyBox && saveBox && shareBox).toBeTruthy();
    if (abstractBox && copyBox && saveBox && shareBox) {
      expect(Math.abs(abstractBox.y - copyBox.y)).toBeLessThanOrEqual(2);
      expect(Math.abs(saveBox.y - shareBox.y)).toBeLessThanOrEqual(2);
    }

    // Verify Share dropdown stays cleanly inside the 375px viewport
    await firstCardShare.click();
    const twitterBtn = page.getByRole("button", { name: /Twitter/i }).first();
    await expect(twitterBtn).toBeVisible();
    const twitterBox = await twitterBtn.boundingBox();
    expect(twitterBox).toBeTruthy();
    if (twitterBox) {
      expect(twitterBox.x).toBeGreaterThanOrEqual(0);
      expect(twitterBox.x + twitterBox.width).toBeLessThanOrEqual(375);
    }
    await page.keyboard.press("Escape");

    // Generate Abstract and verify labeled mobile action buttons (no cryptic icon-only row)
    await firstCardWriteAbstract.click();
    await expect(
      page.getByText(/Building mobile-first creator tools/i),
    ).toBeVisible();

    const copyMdBtn = page.getByRole("button", { name: "Copy as Markdown" });
    const regenerateBtn = page.getByRole("button", { name: /^Regenerate$/i });
    await expect(copyMdBtn).toContainText("Copy MD");
    await expect(regenerateBtn).toContainText("Regenerate");

    const regenBox = await regenerateBtn.boundingBox();
    expect(regenBox).toBeTruthy();
    if (regenBox) {
      // Spans full 2-column width on mobile (no lone small orphan square)
      expect(regenBox.width).toBeGreaterThanOrEqual(260);
      expect(regenBox.height).toBeGreaterThanOrEqual(40);
    }

    // Zero horizontal overflow on the entire page with results + abstract open
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
  });

  test("core tools and Saved Workspace render cleanly with zero horizontal overflow on 375px mobile", async ({
    page,
  }) => {
    const routes = [
      "/tools",
      "/dashboard/saved",
      "/tools/cover-image-generator?title=Mobile+Test",
      "/tools/pdf-signer",
      "/tools/title-case?text=mobile+test",
      "/tools/word-counter?text=mobile+test",
      "/tools/json-formatter",
      "/tools/qr-code-generator",
      "/tools/url-shortener",
      "/tools/background-remover",
    ];

    for (const route of routes) {
      await page.goto(route);
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      );
      expect(
        overflow,
        `Unexpected horizontal overflow (${overflow}px) on ${route}`,
      ).toBeLessThanOrEqual(0);
    }

    // Cover Image tabs show visible text labels on mobile
    await page.goto("/tools/cover-image-generator");
    await expect(page.getByRole("tab", { name: /^Content$/i })).toContainText(
      "Content",
    );
    await expect(page.getByRole("tab", { name: /^Export$/i })).toContainText(
      "Export",
    );

    // Saved Workspace does not show the overlapping mobile floating New Link FAB
    await page.goto("/dashboard/saved");
    const newLinkFab = page.getByRole("link", { name: /New Link/i });
    await expect(newLinkFab).toBeHidden();
  });
});
