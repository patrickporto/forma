"""Bounded attachment extraction. Never unpack archives or execute formulas."""
import csv
import io
import json
import posixpath
import re
import resource
import select
import struct
import tempfile
import subprocess
import sys
import zipfile
from pathlib import Path
from xml.etree import ElementTree

resource.setrlimit(resource.RLIMIT_CPU, (45, 180))
resource.setrlimit(resource.RLIMIT_AS, (768 << 20, resource.getrlimit(resource.RLIMIT_AS)[1]))
ext = sys.argv[1]
data = sys.stdin.buffer.read()
lines = []
size = 0


def emit(line):
    global size
    size += len(line) + 1
    if size > 5_000_001:
        sys.exit(4)
    lines.append(line)


def record(value, path):
    if isinstance(value, dict) and value:
        for key, item in value.items():
            record(item, path + ('.' + key if key.isidentifier() else '[' + json.dumps(key) + ']'))
    elif isinstance(value, list) and value:
        for i, item in enumerate(value):
            record(item, f'{path}[{i}]')
    else:
        emit(path + ' = ' + json.dumps(value, ensure_ascii=False))


def table(rows):
    header = None
    for number, values in rows:
        cells = {k: ' '.join(v.split()) for k, v in values.items() if v.strip()}
        if not cells:
            continue
        if header is None:
            header = cells
            emit('Row %s · ' % number + ' · '.join(f'{k}: {v}' for k, v in cells.items()))
        else:
            emit('Row %s · ' % number + ' · '.join(
                f'{header.get(k, k)}: {v}' for k, v in cells.items()))


def document(name):
    raw = archive.read(name)
    if b'<!DOCTYPE' in raw.upper() or b'\0' in raw:
        sys.exit(2)
    root = ElementTree.fromstring(raw)
    for node in root.iter():
        node.tag = node.tag.split('}')[-1]
    return root


def sheet_rows(root, strings):
    for i, row in enumerate(root.iter('row'), 1):
        cells = {}
        for j, cell in enumerate(row.findall('c')):
            key = re.sub(r'\d+$', '', cell.get('r', '')) or str(j + 1)
            value = cell.findtext('v', '')
            if cell.get('t') == 's':
                value = strings[int(value)]
            elif cell.get('t') == 'inlineStr':
                value = ''.join(t.text or '' for t in cell.iter('t'))
            elif not value and cell.find('f') is not None:
                value = '=' + cell.findtext('f')
            cells[key] = value
        yield row.get('r', str(i)), cells


def office(node):
    if node.tag in ('tbl', 'table'):
        table((i, {str(j): ''.join(c.itertext()) for j, c in enumerate(row, 1)
                   if c.tag in ('tc', 'table-cell')})
              for i, row in enumerate((r for r in node.iter() if r.tag in ('tr', 'table-row')), 1))
    elif node.tag in ('p', 'h'):
        style = node.find('pPr/pStyle')
        heading = re.search(r'heading\s*([1-6])', str(style.attrib), re.I) if style is not None else None
        prefix = '#' * int(heading[1]) + ' ' if heading else '## ' if node.tag == 'h' else ''
        emit(prefix + ''.join(node.itertext()))
    else:
        for child in node:
            office(child)


def wasm_limits():
    hard = resource.getrlimit(resource.RLIMIT_AS)[1]
    resource.setrlimit(resource.RLIMIT_AS, (hard, hard))
    resource.setrlimit(resource.RLIMIT_CPU, (180, 180))


def pdf():
    if b'%PDF-' not in data[:1024]:
        sys.exit(2)
    # Reuse one anonymous file for random page access without copying the whole
    # PDF into a new pipe for every rasterization.
    with tempfile.TemporaryFile() as source:
        source.write(data)
        source.seek(0)
        raw = subprocess.check_output(['pdftotext', '-layout', '-enc', 'UTF-8', '-', '-'],
                                      stdin=source, stderr=subprocess.DEVNULL, timeout=35)
        pages = raw.decode().removesuffix('\f').split('\f')
        count = sum(not p.strip() for p in pages)
        if count > 100:
            sys.exit(6)
        worker = None
        current = 0
        try:
            for i, page in enumerate(pages, 1):
                label = f'# Page {i}'
                if not page.strip():
                    current += 1
                    print(f'OCR {current}/{count}', file=sys.stderr, flush=True)
                    if worker is None:
                        worker = subprocess.Popen([sys.argv[2], str(Path(__file__).with_name('ocr.ts'))],
                                                  stdin=subprocess.PIPE, stdout=subprocess.PIPE,
                                                  preexec_fn=wasm_limits)
                    source.seek(0)
                    png = subprocess.check_output(['pdftoppm', '-f', str(i), '-l', str(i),
                                                   '-scale-to', '1800', '-singlefile', '-png', '-'],
                                                  stdin=source, timeout=12)
                    worker.stdin.write(struct.pack('>I', len(png)))
                    worker.stdin.write(png)
                    worker.stdin.flush()
                    if not select.select([worker.stdout], [], [], 20)[0]:
                        sys.exit(7)
                    page = json.loads(worker.stdout.readline())
                    label += ' (OCR)'
                if page.strip():
                    emit(label + '\n' + page.strip())
        finally:
            if worker:
                worker.kill()
                worker.wait()


if ext == 'pdf':
    try:
        pdf()
    except FileNotFoundError:
        sys.exit(5)
    except subprocess.TimeoutExpired:
        sys.exit(7)
elif ext in ('docx', 'odt', 'pptx', 'xlsx'):
    with zipfile.ZipFile(io.BytesIO(data)) as archive:
        if sum(i.file_size for i in archive.infolist()) > 64 << 20:
            sys.exit(2)
        if ext == 'xlsx':
            shared = 'xl/sharedStrings.xml'
            strings = [''.join(si.itertext()) for si in document(shared)] if shared in archive.namelist() else []
            targets = {r.get('Id'): r.get('Target') for r in document('xl/_rels/workbook.xml.rels')}
            for sheet in document('xl/workbook.xml').iter('sheet'):
                rid = next(v for k, v in sheet.attrib.items() if k.endswith('}id'))
                name = posixpath.normpath(posixpath.join('xl', targets[rid])).lstrip('/')
                if name.startswith('xl/worksheets/'):
                    start = len(lines)
                    emit('# Sheet ' + sheet.get('name'))
                    table(sheet_rows(document(name), strings))
                    if len(lines) == start + 1:
                        lines.pop()
        elif ext == 'pptx':
            names = sorted((n for n in archive.namelist() if re.fullmatch(r'ppt/slides/slide\d+\.xml', n)),
                           key=lambda n: int(re.search(r'\d+', n)[0]))
            for i, name in enumerate(names, 1):
                if len(names) > 1:
                    emit(f'# Slide {i}')
                office(document(name))
        else:
            office(document('word/document.xml' if ext == 'docx' else 'content.xml'))
else:
    text = data.decode('utf-8-sig')
    if ext in ('csv', 'tsv'):
        delimiter = '\t'
        if ext == 'csv':
            try:
                delimiter = csv.Sniffer().sniff(text[:8192], delimiters=',;\t|').delimiter
            except csv.Error:
                delimiter = ','
        table((i, {str(j): v for j, v in enumerate(row, 1)}) for i, row in
              enumerate(csv.reader(io.StringIO(text), delimiter=delimiter), 1))
    elif ext == 'json':
        record(json.loads(text), '$')
    elif ext == 'jsonl':
        for i, line in enumerate(text.splitlines(), 1):
            if line.strip():
                record(json.loads(line), f'Line {i} $')
    else:
        emit(text.strip())
text = '\n'.join(lines).strip()
if '\x00' in text:
    sys.exit(2)
if not text:
    sys.exit(3)
sys.stdout.buffer.write(text.encode())
