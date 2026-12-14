"""Small synthetic, text-based PDF for package tests."""
def example():
    page = b"BT /F1 14 Tf 50 720 Td (Python SQL Analyst) Tj ET"
    objects = [b"<< /Type /Catalog /Pages 2 0 R >>",
               b"<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
               b"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>",
               b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
               b"<< /Length %d >>\nstream\n%s\nendstream" % (len(page), page)]
    blob = b"%PDF-1.4\n"
    offsets = []
    for i, obj in enumerate(objects, 1):
        offsets.append(len(blob))
        blob += b"%d 0 obj\n%s\nendobj\n" % (i, obj)
    start = len(blob)
    blob += b"xref\n0 6\n0000000000 65535 f \n"
    for offset in offsets:
        blob += b"%010d 00000 n \n" % offset
    return blob + b"trailer\n<< /Root 1 0 R /Size 6 >>\nstartxref\n%d\n%%%%EOF\n" % start
