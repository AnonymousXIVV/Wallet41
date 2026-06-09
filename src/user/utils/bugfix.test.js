import { sumMonthlyFiatWithdrawalsUsd } from '../withdrawalUtils';
import { convertFxAmount } from '../fxUtils';
import { formatMarketPrice } from './formatMarketPrice';

describe('sumMonthlyFiatWithdrawalsUsd', () => {
  const ref = new Date('2026-05-15T12:00:00Z');

  it('counts USD withdrawals', () => {
    const txs = [{
      type: 'withdraw',
      status: 'pending',
      assetCode: 'USD',
      amountMinor: 10000,
      date: new Date('2026-05-10T00:00:00Z'),
    }];
    expect(sumMonthlyFiatWithdrawalsUsd(txs, ref)).toBe(100);
  });

  it('counts CARD withdrawals toward the same fiat cap', () => {
    const txs = [{
      type: 'withdrawal',
      status: 'approved',
      asset: 'CARD',
      amountMinor: 5000,
      createdAt: '2026-05-01T00:00:00Z',
    }];
    expect(sumMonthlyFiatWithdrawalsUsd(txs, ref)).toBe(50);
  });

  it('ignores crypto withdrawals', () => {
    const txs = [{
      type: 'withdraw',
      status: 'pending',
      assetCode: 'BTC',
      amountMinor: 100000000,
      date: new Date('2026-05-10T00:00:00Z'),
    }];
    expect(sumMonthlyFiatWithdrawalsUsd(txs, ref)).toBe(0);
  });
});

describe('convertFxAmount', () => {
  const rates = { USD: 1, EUR: 0.92, GBP: 0.79 };

  it('returns 0 for zero amount', () => {
    expect(convertFxAmount('0', 'USD', 'EUR', rates)).toBe(0);
  });

  it('returns null for empty input', () => {
    expect(convertFxAmount('', 'USD', 'EUR', rates)).toBeNull();
  });

  it('converts between currencies', () => {
    expect(convertFxAmount('100', 'USD', 'EUR', rates)).toBeCloseTo(92);
  });
});

describe('formatMarketPrice', () => {
  it('formats forex rates without a dollar sign', () => {
    expect(formatMarketPrice(0.85234, 'forex')).toBe('0.85234');
    expect(formatMarketPrice(1.2345, 'forex')).toBe('1.2345');
  });

  it('formats crypto with dollar sign', () => {
    expect(formatMarketPrice(42000, 'crypto')).toMatch(/^\$/);
  });
});
