import { describe, it, expect } from 'vitest';
import {
  buildJob,
  aggregateResults,
  type TransformConfig,
} from '../src/transform/index.js';
import { DEFAULT_TARGETS } from '../src/transform/protocol.js';

const cfg: TransformConfig = {
  originalsDir: '/data/images_original',
  imagesDir: '/data/images',
  pythonPath: '/py/python',
  modelPath: '/py/model.task',
  pyDir: '/py',
  defaults: {
    width: 592,
    height: 476,
    format: 'jpeg',
    quality: 90,
    background: [255, 255, 255],
    targets: DEFAULT_TARGETS,
  },
};

describe('transform — buildJob', () => {
  it('applies defaults and wires the fixed in/out folders', () => {
    const job = buildJob(cfg, null, {});
    expect(job.inputDir).toBe('/data/images_original');
    expect(job.outputDir).toBe('/data/images');
    expect(job.files).toBeNull();
    expect(job.output).toEqual({
      width: 592,
      height: 476,
      format: 'jpeg',
      quality: 90,
      background: [255, 255, 255],
    });
    expect(job.targets).toEqual(DEFAULT_TARGETS);
    expect(job.modelPath).toBe('/py/model.task');
  });

  it('overrides output options and merges partial targets', () => {
    const job = buildJob(cfg, ['a.jpg'], {
      width: 300,
      format: 'png',
      targets: { headFrac: 0.5 },
    });
    expect(job.files).toEqual(['a.jpg']);
    expect(job.output.width).toBe(300);
    expect(job.output.height).toBe(476); // untouched default
    expect(job.output.format).toBe('png');
    expect(job.targets.headFrac).toBe(0.5); // overridden
    expect(job.targets.topMarginFrac).toBe(0.12); // kept from defaults
  });
});

describe('transform — aggregateResults', () => {
  it('splits ok and skipped and counts the total', () => {
    const result = aggregateResults([
      { file: 'a.jpg', status: 'ok' },
      { file: 'b.png', status: 'skipped', reason: 'no_face' },
      { file: 'c.jpg', status: 'ok' },
    ]);
    expect(result.total).toBe(3);
    expect(result.ok).toEqual(['a.jpg', 'c.jpg']);
    expect(result.skipped).toEqual([{ file: 'b.png', reason: 'no_face' }]);
  });

  it('defaults a reasonless skip to crop_failed', () => {
    const result = aggregateResults([{ file: 'x.jpg', status: 'skipped' }]);
    expect(result.skipped).toEqual([{ file: 'x.jpg', reason: 'crop_failed' }]);
  });
});
