import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateSync } from 'node:zlib';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const iconsDir = path.resolve(__dirname, '../public/icons');
mkdirSync(iconsDir, { recursive: true });

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) {
    c ^= buf[i];
    for (let k = 0; k < 8; k += 1) {
      c = (c >>> 1) ^ (c & 1 ? 0xedb88320 : 0);
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function renderCueCardPng(size) {
  const raw = Buffer.alloc(size * (1 + size * 4));
  const bg = [11, 17, 32, 255]; // #0b1120
  const cardFill = [15, 23, 42, 255]; // #0f172a
  const bands = [
    { y0: 0.19, y1: 0.37, border: [52, 211, 153, 255] }, // Emerald (Travel)
    { y0: 0.42, y1: 0.6, border: [251, 191, 36, 255] }, // Amber (Kitchen)
    { y0: 0.65, y1: 0.83, border: [129, 140, 248, 255] }, // Indigo (Receipt)
  ];

  const cornerR = size * 0.2;
  const stroke = Math.max(1, Math.round(size * 0.055));

  for (let y = 0; y < size; y += 1) {
    const rowStart = y * (1 + size * 4);
    raw[rowStart] = 0; // filter none
    for (let x = 0; x < size; x += 1) {
      // Rounded square mask
      const dx = x < cornerR ? cornerR - x : x > size - 1 - cornerR ? x - (size - 1 - cornerR) : 0;
      const dy = y < cornerR ? cornerR - y : y > size - 1 - cornerR ? y - (size - 1 - cornerR) : 0;
      const inOuter = dx * dx + dy * dy <= cornerR * cornerR;

      let rgba = inOuter ? bg : [0, 0, 0, 0];

      if (inOuter) {
        const nx = x / size;
        const ny = y / size;
        if (nx >= 0.16 && nx <= 0.84) {
          for (const b of bands) {
            if (ny >= b.y0 && ny <= b.y1) {
              const px0 = Math.round(0.16 * size);
              const px1 = Math.round(0.84 * size);
              const py0 = Math.round(b.y0 * size);
              const py1 = Math.round(b.y1 * size);
              const onBorder =
                x - px0 < stroke || px1 - x < stroke || y - py0 < stroke || py1 - y < stroke;
              rgba = onBorder ? b.border : cardFill;
              break;
            }
          }
        }
      }

      const off = rowStart + 1 + x * 4;
      raw[off] = rgba[0];
      raw[off + 1] = rgba[1];
      raw[off + 2] = rgba[2];
      raw[off + 3] = rgba[3];
    }
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  return Buffer.concat([
    signature,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', deflateSync(raw)),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

for (const size of [16, 32, 48, 128, 192, 512]) {
  writeFileSync(path.join(iconsDir, `icon-${size}.png`), renderCueCardPng(size));
}
console.log('Generated PNG icons in', iconsDir);
