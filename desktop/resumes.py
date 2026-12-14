"""Local document interchange. No office automation, external URLs or macros."""
import base64
from io import BytesIO
import re
import subprocess
import sys
from pathlib import Path
from xml.etree import ElementTree as ET
from xml.sax.saxutils import escape
from zipfile import ZipFile, ZIP_DEFLATED

MAX_BYTES = 6 * 1024 * 1024
MAX_TEXT = 30000
WORD = "{http://schemas.openxmlformats.org/wordprocessingml/2006/main}"


def docx_text(blob):
    with ZipFile(BytesIO(blob)) as doc:
        if len(doc.infolist()) > 1500:
            raise ValueError("too large")
        info = doc.getinfo("word/document.xml")
        if info.file_size > 6_000_000:
            raise ValueError("too large")
        xml = doc.read(info)
        if b'<!DOCTYPE' in xml.replace(b'\x00', b'').upper():
            raise ValueError("unsupported XML")
        root = ET.fromstring(xml)
    parts = []
    for p in root.iter(WORD + "p"):
        parts.append("".join((n.text or '') if n.tag == WORD+'t' else ' ' if n.tag in
                             (WORD+'tab', WORD+'br') else '' for n in p.iter()).strip())
    return "\n".join(p for p in parts if p)


def pdf_text(blob):
    from pypdf import PdfReader
    reader = PdfReader(BytesIO(blob), strict=False)
    if reader.is_encrypted or len(reader.pages) > 15:
        raise ValueError("locked or too long")
    return "\n".join(page.extract_text() or "" for page in reader.pages)


def extract(kind, data):
    if kind not in ("pdf", "docx") or not isinstance(data, str):
        raise ValueError("unsupported type")
    blob = base64.b64decode(data, validate=True)
    if not 0 < len(blob) <= MAX_BYTES:
        raise ValueError("too large")
    try:
        executable = Path(sys.executable)
        if executable.name.lower() == "pythonw.exe":
            executable = executable.with_name("python.exe")
        run = subprocess.run([str(executable), "-I", "-B", str(Path(__file__).resolve()), kind],
                             input=blob, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL,
                             timeout=15, check=True, creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
        text = run.stdout.decode("utf-8").strip()
    except (subprocess.SubprocessError, UnicodeError) as exc:
        raise ValueError("unreadable file") from exc
    if not text or len(text) > MAX_TEXT:
        raise ValueError("missing or long text")
    return text


def to_word(text):
    """Write plain, editable Word paragraphs, with no active content."""
    if not isinstance(text, str) or not text.strip() or len(text) > MAX_TEXT:
        raise ValueError("invalid draft")
    text = re.sub(r"[\x00-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]", "", text)
    body = []
    for i, line in enumerate(text.splitlines()):
        header = (not i or (line.isupper() and len(line) < 55))
        size = 32 if not i else 23 if header else 21
        body.append('<w:p><w:pPr><w:spacing w:after="72"/></w:pPr><w:r><w:rPr>'
                    '<w:rFonts w:ascii="Calibri" w:hAnsi="Calibri"/>'
                    + ('<w:b/>' if header else '') + f'<w:sz w:val="{size}"/></w:rPr>'
                    '<w:t xml:space="preserve">' + escape(line) + '</w:t></w:r></w:p>')
    out = BytesIO()
    with ZipFile(out, "w", ZIP_DEFLATED) as doc:
        doc.writestr("[Content_Types].xml", '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
                     '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
                     '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>')
        doc.writestr("_rels/.rels", '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
                     '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>')
        doc.writestr("word/document.xml", '<w:document xmlns:w="'+WORD[1:-1]+'"><w:body>'+''.join(body)+
                     '<w:sectPr><w:pgSz w:w="12240" w:h="15840"/><w:pgMar w:left="1000" w:right="1000" w:top="850" w:bottom="850"/></w:sectPr></w:body></w:document>')
    return base64.b64encode(out.getvalue()).decode("ascii")


if __name__ == "__main__":
    data = sys.stdin.buffer.read(MAX_BYTES + 1)
    value = (pdf_text if sys.argv[1] == "pdf" else docx_text)(data)
    if len(value) > MAX_TEXT:
        sys.exit(2)
    sys.stdout.buffer.write(value.encode("utf-8"))
