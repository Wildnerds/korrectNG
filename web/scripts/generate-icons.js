const sharp = require('sharp');
const fs = require('fs');
const path = require('path');

const sizes = [16, 32, 48, 72, 96, 128, 144, 152, 192, 384, 512];
const iconDir = path.join(__dirname, '../public/icons');
const sourcePath = path.join(__dirname, '../public/images/korrectng-logo.png');

// Create icons directory if it doesn't exist
if (!fs.existsSync(iconDir)) {
  fs.mkdirSync(iconDir, { recursive: true });
}

async function renderIcon(size) {
  return sharp(sourcePath)
    .resize(size, size, { fit: 'cover', position: 'centre' })
    .png()
    .toBuffer();
}

function createIco(images) {
  const directorySize = 6 + images.length * 16;
  const directory = Buffer.alloc(directorySize);
  directory.writeUInt16LE(0, 0);
  directory.writeUInt16LE(1, 2);
  directory.writeUInt16LE(images.length, 4);

  let imageOffset = directorySize;
  images.forEach(({ size, buffer }, index) => {
    const entryOffset = 6 + index * 16;
    directory.writeUInt8(size === 256 ? 0 : size, entryOffset);
    directory.writeUInt8(size === 256 ? 0 : size, entryOffset + 1);
    directory.writeUInt8(0, entryOffset + 2);
    directory.writeUInt8(0, entryOffset + 3);
    directory.writeUInt16LE(1, entryOffset + 4);
    directory.writeUInt16LE(32, entryOffset + 6);
    directory.writeUInt32LE(buffer.length, entryOffset + 8);
    directory.writeUInt32LE(imageOffset, entryOffset + 12);
    imageOffset += buffer.length;
  });

  return Buffer.concat([directory, ...images.map(({ buffer }) => buffer)]);
}

async function generateIcons() {
  console.log('Generating PWA icons...');

  if (!fs.existsSync(sourcePath)) {
    throw new Error(`Logo source image not found: ${sourcePath}`);
  }

  for (const size of sizes) {
    const outputPath = path.join(iconDir, `icon-${size}x${size}.png`);

    await sharp(sourcePath)
      .resize(size, size, { fit: 'cover', position: 'centre' })
      .png()
      .toFile(outputPath);

    console.log(`  Created: icon-${size}x${size}.png`);
  }

  // Also create apple-touch-icon
  await sharp(sourcePath)
    .resize(180, 180, { fit: 'cover', position: 'centre' })
    .png()
    .toFile(path.join(__dirname, '../public/apple-touch-icon.png'));
  console.log('  Created: apple-touch-icon.png');

  const faviconImages = await Promise.all([16, 32, 48].map(async (size) => ({
    size,
    buffer: await renderIcon(size),
  })));
  fs.writeFileSync(path.join(__dirname, '../public/favicon.ico'), createIco(faviconImages));
  console.log('  Created: favicon.ico');

  console.log('\nDone! Icons generated successfully.');
}

generateIcons().catch(console.error);
