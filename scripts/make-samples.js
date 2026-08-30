#!/usr/bin/env node
'use strict';

/**
 * make-samples.js — dev tool. Generates a few short, distinct WAV chimes into
 * ./sounds so the project ships with working sample sounds (no binary downloads,
 * no runtime dependency). Re-run to regenerate.
 *
 *   node scripts/make-samples.js
 */

const fs = require('node:fs');
const path = require('node:path');

const SAMPLE_RATE = 44100;

// A tone is a list of segments: { freq, ms }. freq 0 = silence.
const SAMPLES = {
  // rising two-note "ding-dong up"
  chime: [{ freq: 880, ms: 140 }, { freq: 1318, ms: 260 }],
  // short mid blip
  blip: [{ freq: 660, ms: 160 }],
  // low double knock
  knock: [{ freq: 240, ms: 90 }, { freq: 0, ms: 60 }, { freq: 240, ms: 110 }],
  // playful rising chirp (stepped)
  chirp: [{ freq: 700, ms: 70 }, { freq: 1000, ms: 70 }, { freq: 1500, ms: 120 }],
};

function renderPCM(segments) {
  const total = segments.reduce((n, s) => n + Math.round((s.ms / 1000) * SAMPLE_RATE), 0);
  const buf = Buffer.alloc(total * 2); // 16-bit mono
  let i = 0;
  for (const seg of segments) {
    const n = Math.round((seg.ms / 1000) * SAMPLE_RATE);
    for (let j = 0; j < n; j++, i++) {
      // short attack/decay envelope to avoid clicks
      const env = Math.min(1, j / 400) * Math.min(1, (n - j) / 800);
      const sample = seg.freq === 0 ? 0 : Math.sin((2 * Math.PI * seg.freq * j) / SAMPLE_RATE);
      const val = Math.round(sample * env * 0.6 * 32767);
      buf.writeInt16LE(val, i * 2);
    }
  }
  return buf;
}

function wavFile(pcm) {
  const header = Buffer.alloc(44);
  header.write('RIFF', 0);
  header.writeUInt32LE(36 + pcm.length, 4);
  header.write('WAVE', 8);
  header.write('fmt ', 12);
  header.writeUInt32LE(16, 16); // fmt chunk size
  header.writeUInt16LE(1, 20); // PCM
  header.writeUInt16LE(1, 22); // mono
  header.writeUInt32LE(SAMPLE_RATE, 24);
  header.writeUInt32LE(SAMPLE_RATE * 2, 28); // byte rate
  header.writeUInt16LE(2, 32); // block align
  header.writeUInt16LE(16, 34); // bits per sample
  header.write('data', 36);
  header.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([header, pcm]);
}

const outDir = path.join(__dirname, '..', 'sounds');
fs.mkdirSync(outDir, { recursive: true });
for (const [name, segments] of Object.entries(SAMPLES)) {
  const file = path.join(outDir, `${name}.wav`);
  fs.writeFileSync(file, wavFile(renderPCM(segments)));
  console.log(`wrote ${path.relative(process.cwd(), file)}`);
}
