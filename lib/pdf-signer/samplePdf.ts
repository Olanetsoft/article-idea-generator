/**
 * Generates a realistic 1-page sample agreement PDF completely client-side
 * so first-time users can test PDF Signer immediately without uploading a file.
 */
export async function createSampleAgreementPdf(): Promise<File> {
  const { PDFDocument, StandardFonts, rgb } = await import("pdf-lib");

  const pdfDoc = await PDFDocument.create();
  const page = pdfDoc.addPage([612, 792]); // US Letter
  const { height } = page.getSize();

  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  const inkDark = rgb(0.08, 0.1, 0.16);
  const inkMuted = rgb(0.36, 0.4, 0.48);
  const accentViolet = rgb(0.43, 0.16, 0.85);
  const lineGray = rgb(0.82, 0.85, 0.9);

  // Top accent bar
  page.drawRectangle({
    x: 0,
    y: height - 10,
    width: 612,
    height: 10,
    color: accentViolet,
  });

  // Header
  page.drawText("SAMPLE DOCUMENT — FOR TESTING ONLY", {
    x: 56,
    y: height - 56,
    size: 9,
    font: fontBold,
    color: accentViolet,
  });

  page.drawText("Freelance Content & Editorial Agreement", {
    x: 56,
    y: height - 86,
    size: 22,
    font: fontBold,
    color: inkDark,
  });

  page.drawText("Document ID: AIG-SAMPLE-001", {
    x: 56,
    y: height - 108,
    size: 10,
    font: fontRegular,
    color: inkMuted,
  });

  page.drawLine({
    start: { x: 56, y: height - 124 },
    end: { x: 556, y: height - 124 },
    thickness: 1,
    color: lineGray,
  });

  // Body paragraphs
  const sections = [
    {
      heading: "1. Scope of Services",
      lines: [
        "The Creator agrees to draft, edit, and deliver original technical articles and",
        "supporting visual assets as agreed upon by both parties. All deliverables will",
        "be reviewed prior to publication and provided in Markdown or web-ready format.",
      ],
    },
    {
      heading: "2. Timeline & Review",
      lines: [
        "Drafts will be shared within five (5) business days of topic confirmation.",
        "Feedback and minor revisions will be completed promptly to meet the target",
        "publishing schedule.",
      ],
    },
    {
      heading: "3. Privacy & Browser-Local Signing",
      lines: [
        "This sample PDF was generated directly inside your browser so you can try",
        "drawing or typing a signature, adding a date stamp, placing text fields, and",
        "downloading the signed document without uploading any personal files.",
      ],
    },
  ];

  let y = height - 160;
  for (const section of sections) {
    page.drawText(section.heading, {
      x: 56,
      y,
      size: 13,
      font: fontBold,
      color: inkDark,
    });
    y -= 20;
    for (const line of section.lines) {
      page.drawText(line, {
        x: 56,
        y,
        size: 11,
        font: fontRegular,
        color: inkMuted,
      });
      y -= 17;
    }
    y -= 18;
  }

  // Signature box
  const boxY = 170;
  page.drawRectangle({
    x: 56,
    y: boxY,
    width: 500,
    height: 155,
    borderColor: lineGray,
    borderWidth: 1.2,
    color: rgb(0.985, 0.985, 0.995),
  });

  page.drawText("SIGN BELOW TO TEST PDF SIGNER", {
    x: 76,
    y: boxY + 130,
    size: 9,
    font: fontBold,
    color: accentViolet,
  });

  // Signature line
  page.drawLine({
    start: { x: 76, y: boxY + 52 },
    end: { x: 336, y: boxY + 52 },
    thickness: 1,
    color: inkMuted,
  });
  page.drawText("Authorized Signature", {
    x: 76,
    y: boxY + 34,
    size: 10,
    font: fontRegular,
    color: inkMuted,
  });

  // Date line
  page.drawLine({
    start: { x: 368, y: boxY + 52 },
    end: { x: 536, y: boxY + 52 },
    thickness: 1,
    color: inkMuted,
  });
  page.drawText("Date Signed", {
    x: 368,
    y: boxY + 34,
    size: 10,
    font: fontRegular,
    color: inkMuted,
  });

  // Footer
  page.drawText("Generated locally by Article Idea Generator — articleideagenerator.com/tools/pdf-signer", {
    x: 56,
    y: 48,
    size: 9,
    font: fontRegular,
    color: inkMuted,
  });

  const pdfBytes = await pdfDoc.save();
  const safeBytes = new Uint8Array(pdfBytes);
  return new File([safeBytes], "sample-agreement.pdf", {
    type: "application/pdf",
  });
}
