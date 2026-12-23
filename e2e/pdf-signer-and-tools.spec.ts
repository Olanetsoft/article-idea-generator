import { expect, test } from "@playwright/test";
import fs from "fs";

test.describe("PDF Signer, QR Code & URL Shortener", () => {
  test("PDF Signer loads Sample PDF, places typed signature, and downloads valid PDF", async ({
    page,
  }) => {
    await page.goto("/tools/pdf-signer");

    // Load the built-in sample PDF
    const trySampleBtn = page.getByRole("button", { name: /Try Sample PDF/i });
    await expect(trySampleBtn).toBeVisible();
    await trySampleBtn.click();

    // Wait for PDF canvas to render inside the viewer
    const pdfCanvas = page.locator("canvas").first();
    await expect(pdfCanvas).toBeVisible({ timeout: 20_000 });

    // Open Create Signature modal
    await page
      .getByRole("button", { name: /Create Signature/i })
      .first()
      .click();

    const dialog = page.getByRole("dialog", { name: "Create Signature" });
    await expect(dialog).toBeVisible();

    // Transparent background must be enabled by default
    const transparentBtn = dialog.getByRole("button", { name: /^Transparent$/i });
    const whiteBtn = dialog.getByRole("button", { name: /^White$/i });
    await expect(transparentBtn).toHaveAttribute("aria-pressed", "true");
    await expect(whiteBtn).toHaveAttribute("aria-pressed", "false");

    // Switch to Type tab, type name, and create signature
    await dialog.getByRole("button", { name: /Type/i }).click();
    await dialog.getByPlaceholder(/Enter your name|John Doe/i).fill("Alex Rivera");
    await dialog
      .getByRole("button", { name: /Create Signature/i })
      .click();

    await expect(dialog).toBeHidden();

    // Verify the generated signature PNG actually has a transparent corner pixel (alpha === 0)
    const sigImg = page.getByAltText("Your signature");
    await expect(sigImg).toBeVisible();
    const cornerAlpha = await sigImg.evaluate(async (img: HTMLImageElement) => {
      if (!img.complete) {
        await new Promise((r) => (img.onload = r));
      }
      const c = document.createElement("canvas");
      c.width = img.naturalWidth || 400;
      c.height = img.naturalHeight || 150;
      const ctx = c.getContext("2d");
      if (!ctx) return -1;
      ctx.drawImage(img, 0, 0);
      return ctx.getImageData(0, 0, 1, 1).data[3];
    });
    expect(cornerAlpha).toBe(0);

    // Dismiss cookie banner if visible so it doesn't cover the PDF page
    const acceptCookies = page.getByRole("button", { name: /Accept All/i });
    if (await acceptCookies.isVisible()) {
      await acceptCookies.click();
    }

    // Click inside the rendered PDF canvas to place the signature
    await pdfCanvas.scrollIntoViewIfNeeded();
    await pdfCanvas.click({ position: { x: 180, y: 120 } });

    // Download Signed PDF button should now be enabled
    const downloadBtn = page
      .getByRole("button", { name: /Download Signed PDF/i })
      .first();
    await expect(downloadBtn).toBeEnabled({ timeout: 10_000 });

    const downloadPromise = page.waitForEvent("download");
    await downloadBtn.click();
    const download = await downloadPromise;

    expect(download.suggestedFilename().toLowerCase()).toMatch(/\.pdf$/);
    const filePath = await download.path();
    expect(filePath).toBeTruthy();
    if (filePath) {
      const buf = fs.readFileSync(filePath);
      expect(buf.byteLength).toBeGreaterThan(1_000);
      // Verify valid PDF magic header
      expect(buf.subarray(0, 5).toString("utf8")).toBe("%PDF-");
    }
  });

  test("QR Code Generator supports WAI-ARIA keyboard tab navigation", async ({
    page,
  }) => {
    await page.goto("/tools/qr-code-generator");

    const tablist = page.getByRole("tablist").first();
    await expect(tablist).toBeVisible();

    const tabs = tablist.getByRole("tab");
    const firstTab = tabs.first();
    const secondTab = tabs.nth(1);

    await firstTab.focus();
    await expect(firstTab).toHaveAttribute("aria-selected", "true");

    await page.keyboard.press("ArrowRight");
    await expect(secondTab).toHaveAttribute("aria-selected", "true");
    await expect(secondTab).toBeFocused();
  });

  test("URL Shortener rejects unsafe javascript: protocol URLs", async ({
    page,
  }) => {
    await page.goto("/tools/url-shortener");

    const urlInput = page.getByPlaceholder("Paste your long URL here…");
    await urlInput.fill("javascript:alert(1)");
    await page.getByRole("button", { name: /Shorten URL/i }).click();

    await expect(
      page.getByText(/Please enter a valid URL/i),
    ).toBeVisible();
  });
});
