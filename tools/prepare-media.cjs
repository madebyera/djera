const { spawn, spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const kit = process.env.DJ_MEDIA_TOOLS || path.join(os.tmpdir(), 'dj-era-tools', 'node_modules');
const sharp = require(path.join(kit, 'sharp'));
const decode = require(path.join(kit, 'heic-decode'));
const ffmpeg = path.join(kit, '@ffmpeg-installer', 'win32-x64', 'ffmpeg.exe');

const folders = {
  index: 'General',
  qyzyljar: 'QYZYLJAR MUSIC FEST',
  otbasy: 'OTBASY ASTANA FEST',
  samgau: 'SAMGAU',
  events: 'EVENTS',
  clubs: 'CLUBS',
  about: 'ABOUT ME',
  telegram: 'Telegram',
};
const heroFilename = 'IMG_3218.MP4';
const heroSource = path.join(folders.index, heroFilename);
const photos = /\.(avif|gif|heic|heif|jpeg|jpg|png|tiff?|webp)$/i;
const movies = /\.(m4v|mkv|mov|mp4|webm)$/i;
const natural = new Intl.Collator('en', { numeric: true, sensitivity: 'base' });
const force = process.argv.includes('--rebuild');

function inventory(folder, relative = '') {
  return fs.readdirSync(path.join(folder, relative), { withFileTypes: true }).flatMap(entry => {
    const name = relative ? relative + '/' + entry.name : entry.name;
    if (entry.isDirectory()) return inventory(folder, name);
    return entry.isFile() && (photos.test(name) || movies.test(name)) ? [name] : [];
  });
}

function encode(args) {
  return new Promise((resolve, reject) => {
    const process = spawn(ffmpeg, ['-nostdin', '-hide_banner', '-loglevel', 'error', ...args], { windowsHide: true });
    let errors = '';
    process.stderr.on('data', chunk => { errors += chunk; });
    process.on('error', reject);
    process.on('close', code => code === 0 ? resolve() : reject(new Error(errors || 'FFmpeg exited with ' + code)));
  });
}

function videoSize(file) {
  const info = spawnSync(ffmpeg, ['-hide_banner', '-i', file], { encoding: 'utf8', windowsHide: true }).stderr;
  const size = info?.match(/Video:[^\r\n]*?\b(\d{2,5})x(\d{2,5})\b/);
  if (!size) throw new Error('Cannot determine video dimensions for ' + file);
  return { width: Number(size[1]), height: Number(size[2]) };
}

async function webPhoto(input, output) {
  let image = sharp(input).rotate();
  if (/\.hei[cf]$/i.test(input)) {
    const { data, width, height } = await decode({ buffer: fs.readFileSync(input) });
    image = sharp(data, { raw: { width, height, channels: 4 } });
  }
  await image.resize(1700, 1700, { fit: 'inside', withoutEnlargement: true }).webp({ quality: 85 }).toFile(output);
}

async function webVideo(input, output, { hero = false, telegram = false } = {}) {
  const size = hero ? 2560 : telegram ? 1920 : 1080;
  const maxRate = hero ? '10500k' : telegram ? '4100k' : '1800k';
  // Keep the existing edit that omits outdated pricing from the Telegram screen recording.
  const trim = telegram ? "select='not(between(t,13.0,14.24))',setpts=N/FRAME_RATE/TB," : '';
  await encode(['-y', '-threads', '4', '-filter_threads', '2',
    ...(hero ? ['-ss', '0.55'] : []), '-i', input, ...(hero ? ['-t', '8.3'] : []),
    '-map', '0:v:0', ...(hero || telegram ? ['-an'] : ['-map', '0:a:0?', '-c:a', 'aac', '-b:a', '96k']),
    '-vf', trim + "scale='trunc(iw*min(1," + size + "/max(iw,ih))/2)*2':'trunc(ih*min(1," + size + "/max(iw,ih))/2)*2',setsar=1,fps=" + (hero ? '60' : '30'),
    '-c:v', 'libx264', '-preset', hero ? 'fast' : 'veryfast', '-threads', '4', '-crf', hero ? '18' : telegram ? '19' : '24',
    '-maxrate', maxRate, '-bufsize', maxRate, '-pix_fmt', 'yuv420p', '-write_tmcd', '0',
    '-movflags', '+faststart', output]);
}

function upToDate(source, output) {
  const result = fs.statSync(output, { throwIfNoEntry: false });
  return !force && result?.size > 0 && result.mtimeMs >= fs.statSync(source).mtimeMs;
}

async function prepareAsset(page, folder, source) {
  const kind = movies.test(source) ? 'video' : 'photo';
  const file = 'gallery/' + page + '/' + source + (kind === 'video' ? '.mp4' : '.webp');
  const output = path.join('assets', file);
  const original = path.join(folder, source);
  // The performance clip moved to General, but is still part of the festival gallery.
  const input = page === 'qyzyljar' && source === heroFilename && !fs.existsSync(original) ? heroSource : original;
  if (!upToDate(input, output)) {
    fs.mkdirSync(path.dirname(output), { recursive: true });
    const temporary = output.replace(/(\.[^.]+)$/, '.pending$1');
    try {
      if (kind === 'photo') await webPhoto(input, temporary);
      else await webVideo(input, temporary, { telegram: page === 'telegram' && source === 'IMG_4749.MP4' });
      fs.renameSync(temporary, output);
    } finally {
      if (fs.existsSync(temporary)) fs.unlinkSync(temporary);
    }
  }
  const { width, height } = kind === 'photo' ? await sharp(output).metadata() : videoSize(output);
  console.log(page + ': ' + source);
  return { source, kind, file, width, height };
}

async function prepareHero(rebuild = false) {
  const output = 'assets/hero.mp4';
  if (!rebuild && upToDate(heroSource, output)) return;
  const temporary = 'assets/hero.pending.mp4';
  try {
    await webVideo(heroSource, temporary, { hero: true });
    fs.renameSync(temporary, output);
  } finally {
    fs.rmSync(temporary, { force: true });
  }
}

async function prepareBranding() {
  await prepareHero();
  for (const [file, name, value] of [['1.png', 'dark', 0], ['2.png', 'light', 255]]) {
    const input = path.join('logos', file);
    const output = 'assets/logo-' + name + '.png';
    if (upToDate(input, output)) continue;
    const { data, info } = await sharp(input).resize(1000).removeAlpha().raw().toBuffer({ resolveWithObject: true });
    const rgba = Buffer.alloc(info.width * info.height * 4, value);
    for (let i = 0; i < rgba.length / 4; i++) {
      const level = data[i * 3];
      rgba[i * 4 + 3] = value ? level : 255 - level;
    }
    await sharp(rgba, { raw: { width: info.width, height: info.height, channels: 4 } })
      .trim({ background: 'transparent', threshold: 6 }).png().toFile(output);
  }
}

async function prepare() {
  const gallery = Object.fromEntries(Object.keys(folders).map(page => [page, []]));
  const jobs = Object.entries(folders).flatMap(([page, folder]) => {
    const sources = inventory(folder);
    if (page === 'qyzyljar' && !sources.includes(heroFilename)) sources.push(heroFilename);
    // General's hero appears on the homepage as the background.
    return sources.filter(source => page !== 'index' || source !== heroFilename)
      .sort(natural.compare).map(source => ({ page, folder, source }));
  });
  let cursor = 0;
  await Promise.all(Array.from({ length: 3 }, async () => {
    while (cursor < jobs.length) {
      const { page, folder, source } = jobs[cursor++];
      gallery[page].push(await prepareAsset(page, folder, source));
    }
  }));
  for (const items of Object.values(gallery)) items.sort((left, right) => natural.compare(left.source, right.source));
  await prepareBranding();
  const brand = {};
  for (const file of ['logo-dark.png', 'logo-light.png']) {
    const { width, height } = await sharp(path.join('assets', file)).metadata();
    brand[file] = { file, width, height };
  }
  fs.writeFileSync('tools/media-sizes.json', JSON.stringify({ gallery, brand }, null, 2) + '\n');
}

const task = process.argv.includes('--hero-only') ? prepareHero(true) : prepare();
task.catch(error => { console.error(error); process.exitCode = 1; });
