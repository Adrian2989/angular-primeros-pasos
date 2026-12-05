import { hasFractionalPowerInput } from './character-validation';

describe('Exact fractional power detection', () => {
  it('detects fractions hidden by floating point rounding or underflow', () => {
    for (const text of ['9007199254740990.1', '9007199254740991.1', '1.00000000000000001',
      '1000.00000000000001', '90071992547409911e-1', '1e-324', '1e-999999999999999999999']) {
      expect(Number.isInteger(Number(text))).withContext(text).toBeTrue();
      expect(hasFractionalPowerInput(text)).withContext(text).toBeTrue();
    }
  });

  it('preserves exact integer forms, including zero, trailing fractional zeros and scientific notation', () => {
    for (const text of ['0', '-0', '0000', '0.000e-999999999999999999999', '9007199254740991',
      '9007199254740991.000', '90071992547409910e-1', '100e-2', '1.0e1', '0001.000', '.0']) {
      expect(hasFractionalPowerInput(text)).withContext(text).toBeFalse();
    }
  });

  it('detects ordinary fractions and exact exponents without treating syntax validation as fraction detection', () => {
    for (const text of ['0.5', '.5', '-0.5', '1.01e1', '123e-1', '0.000001']) {
      expect(hasFractionalPowerInput(text)).withContext(text).toBeTrue();
    }
    for (const text of ['', '-', 'not a number', 'Infinity', '1e', '1,5', '1.2.3']) {
      expect(hasFractionalPowerInput(text)).withContext(text).toBeFalse();
    }
  });
});
