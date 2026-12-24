import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const directory = dirname(fileURLToPath(import.meta.url));
const stage = resolve(directory, process.argv[2] ?? '../upstream/code-oss');
const require = createRequire(import.meta.url);
const { createCanvas, loadImage } = require(join(stage,
	'node_modules/.pnpm/@napi-rs+canvas@0.1.100/node_modules/@napi-rs/canvas'));

const background = '#0C1017';
const sizes = [16, 24, 32, 48, 64, 128, 256];
const assets = ['symbol', 'horizontal', 'vertical'];
const images = new Map();
for (const name of assets) {
	const svg = await readFile(join(directory, 'crystal-' + name + '.svg'), 'utf8');
	const [, width, height] = svg.match(/viewBox="0 0 (\d+) (\d+)"/);
	const sized = svg.replace('<svg ', '<svg width="' + width + '" height="' + height + '" ');
	images.set(name, await loadImage(Buffer.from(sized)));
}

function draw(name, width, height, color, scale = 1) {
	const image = images.get(name);
	const canvas = createCanvas(width, height);
	const context = canvas.getContext('2d');
	if (color) {
		context.fillStyle = color;
		context.fillRect(0, 0, width, height);
	}
	const ratio = scale * Math.min(width / image.width, height / image.height);
	const w = image.width * ratio;
	const h = image.height * ratio;
	context.imageSmoothingQuality = 'high';
	context.drawImage(image, (width - w) / 2, (height - h) / 2, w, h);
	return canvas;
}

function bmp(canvas) {
	const { width, height } = canvas;
	const rgba = canvas.getContext('2d').getImageData(0, 0, width, height).data;
	const stride = (width * 3 + 3) & ~3;
	const file = Buffer.alloc(54 + stride * height);
	file.write('BM');
	file.writeUInt32LE(file.length, 2);
	file.writeUInt32LE(54, 10);
	file.writeUInt32LE(40, 14);
	file.writeInt32LE(width, 18);
	file.writeInt32LE(height, 22);
	file.writeUInt16LE(1, 26);
	file.writeUInt16LE(24, 28);
	file.writeUInt32LE(stride * height, 34);
	for (let y = 0; y < height; y++) {
		for (let x = 0; x < width; x++) {
			const src = (y * width + x) * 4;
			const dest = 54 + (height - y - 1) * stride + x * 3;
			file.set([rgba[src + 2], rgba[src + 1], rgba[src]], dest);
		}
	}
	return file;
}

if (process.argv.includes('--stage-installer')) {
	const template = [[100, 164, 314, 55, 55], [125, 192, 386, 64, 68], [150, 246, 459, 83, 80],
		[175, 273, 556, 92, 97], [200, 328, 604, 110, 106], [225, 355, 700, 119, 123], [250, 410, 797, 138, 140]];
	for (const [dpi, width, height, smallWidth, smallHeight] of template) {
		await writeFile(join(stage, 'resources/win32', 'inno-big-' + dpi + '.bmp'),
			bmp(draw('horizontal', width, height, background, .89)));
		await writeFile(join(stage, 'resources/win32', 'inno-small-' + dpi + '.bmp'),
			bmp(draw('symbol', smallWidth, smallHeight, background, .82)));
	}
	for (const size of [70, 150]) {
		await writeFile(join(stage, 'resources/win32', 'code_' + size + 'x' + size + '.png'),
			draw('symbol', size, size).toBuffer('image/png'));
	}
} else {
	for (const name of assets) {
		const image = images.get(name);
		await writeFile(join(directory, 'crystal-' + name + '.png'),
			draw(name, image.width, image.height).toBuffer('image/png'));
	}
	for (const name of ['horizontal', 'vertical']) {
		const image = images.get(name);
		const padding = name === 'horizontal' ? 50 : 28;
		await writeFile(join(directory, 'crystal-' + name + '-dark.png'),
			draw(name, image.width + padding * 2, image.height + padding * 2, background, .89).toBuffer('image/png'));
	}
	const frames = sizes.map(size => draw('symbol', size, size).toBuffer('image/png'));
	const header = Buffer.alloc(6 + 16 * frames.length);
	header.writeUInt16LE(1, 2);
	header.writeUInt16LE(frames.length, 4);
	let offset = header.length;
	for (const [index, frame] of frames.entries()) {
		const row = 6 + index * 16;
		header[row] = header[row + 1] = sizes[index] % 256;
		header.writeUInt16LE(1, row + 4);
		header.writeUInt16LE(32, row + 6);
		header.writeUInt32LE(frame.length, row + 8);
		header.writeUInt32LE(offset, row + 12);
		offset += frame.length;
	}
	await writeFile(join(directory, 'crystal.ico'), Buffer.concat([header, ...frames]));
	const grid = createCanvas(800, 362);
	const context = grid.getContext('2d');
	context.fillStyle = background;
	context.fillRect(0, 0, grid.width, grid.height);
	context.fillStyle = '#ECEDF2';
	context.font = '600 17px Segoe UI';
	context.fillText('Crystal · Windows icon frames at native size', 22, 30);
	context.font = '14px Segoe UI';
	let x = 22;
	for (const [index, size] of sizes.entries()) {
		const width = Math.max(52, size + 14);
		const image = await loadImage(frames[index]);
		context.drawImage(image, x + Math.floor((width - size) / 2), 54 + Math.floor((256 - size) / 2));
		context.fillText(size + ' px', x + 5, 334);
		x += width;
	}
	const output = resolve(directory, '../evidence/m1');
	await mkdir(output, { recursive: true });
	await writeFile(join(output, 'icon-grid.png'), grid.toBuffer('image/png'));
}
