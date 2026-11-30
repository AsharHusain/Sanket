import { describe, it, expect, vi } from 'vitest';
import { validate, extract, GREY_EXTRACTION } from '../server/extract.ts';

const good = () => ({ ...GREY_EXTRACTION('x'), triage: 'RED', confidence: 0.9 });

describe('validate', () => {
  it('accepts a full valid object', () => expect(validate(good())).not.toBeNull());
  it('rejects a missing key', () => {
    const { people: _p, ...rest } = good();
    expect(validate(rest)).toBeNull();
  });
  it('rejects a bad triage enum', () => expect(validate({ ...good(), triage: 'PURPLE' })).toBeNull());
  it('rejects confidence above 1', () => expect(validate({ ...good(), confidence: 1.5 })).toBeNull());
});

describe('extract', () => {
  it('falls back to grey after exactly 2 failed calls', async () => {
    const call = vi.fn().mockRejectedValue(new Error('boom'));
    expect(await extract('hello', 'victim', null, call)).toEqual(GREY_EXTRACTION('hello'));
    expect(call).toHaveBeenCalledTimes(2);
  });
  it('makes 1 call when the first answer is valid', async () => {
    const call = vi.fn().mockResolvedValue(good());
    expect((await extract('hello', 'victim', null, call)).triage).toBe('RED');
    expect(call).toHaveBeenCalledTimes(1);
  });
});

it('grey fallback keeps the caller language from speech-to-text', async () => {
  const call = async () => { throw new Error('down') }
  const x = await extract('madad', 'victim', 'hi', call)
  expect(x.triage).toBe('GREY')
  expect(x.language).toBe('hi')
})
