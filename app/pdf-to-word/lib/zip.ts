type ZipFile = { name: string; data: Uint8Array };

const CRC_TABLE = Uint32Array.from({ length: 256 }, (_, index) => {
  let value = index;
  for (let bit = 0; bit < 8; bit++) {
    value = value & 1 ? (value >>> 1) ^ 0xedb88320 : value >>> 1;
  }
  return value;
});

function crc32(data: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < data.length; i++) {
    crc = (crc >>> 8) ^ CRC_TABLE[(crc ^ data[i]) & 255];
  }
  return (crc ^ 0xffffffff) >>> 0;
}

async function deflate(data: Uint8Array): Promise<Uint8Array | null> {
  try {
    const stream = new Blob([data as BlobPart])
      .stream()
      .pipeThrough(new CompressionStream("deflate-raw"));
    return new Uint8Array(await new Response(stream).arrayBuffer());
  } catch {
    // Older browsers store the files without compressing them.
    return null;
  }
}

function header(size: number, fields: [number, number, 2 | 4][]): Uint8Array {
  const bytes = new Uint8Array(size);
  const view = new DataView(bytes.buffer);
  for (const [offset, value, length] of fields) {
    if (length === 2) view.setUint16(offset, value, true);
    else view.setUint32(offset, value, true);
  }
  return bytes;
}

/** Packs files into a ZIP archive, which is what a DOCX file is. */
export async function createZip(files: ZipFile[]): Promise<Blob> {
  const parts: Uint8Array[] = [];
  const directory: Uint8Array[] = [];
  let offset = 0;

  for (const file of files) {
    const name = new TextEncoder().encode(file.name);
    const isPicture = /\.(png|jpe?g)$/.test(file.name);
    const packed = isPicture ? null : await deflate(file.data);
    const data = packed && packed.length < file.data.length ? packed : file.data;
    const method = data === packed ? 8 : 0;
    const crc = crc32(file.data);

    parts.push(
      header(30, [
        [0, 0x04034b50, 4], [4, 20, 2], [6, 0x0800, 2], [8, method, 2],
        [12, 0x21, 2], [14, crc, 4], [18, data.length, 4],
        [22, file.data.length, 4], [26, name.length, 2],
      ]),
      name,
      data
    );
    directory.push(
      header(46, [
        [0, 0x02014b50, 4], [4, 20, 2], [6, 20, 2], [8, 0x0800, 2],
        [10, method, 2], [14, 0x21, 2], [16, crc, 4], [20, data.length, 4],
        [24, file.data.length, 4], [28, name.length, 2], [42, offset, 4],
      ]),
      name
    );
    offset += 30 + name.length + data.length;
  }

  const directorySize = directory.reduce((sum, part) => sum + part.length, 0);
  const end = header(22, [
    [0, 0x06054b50, 4], [8, files.length, 2], [10, files.length, 2],
    [12, directorySize, 4], [16, offset, 4],
  ]);

  return new Blob([...parts, ...directory, end] as BlobPart[], {
    type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  });
}
