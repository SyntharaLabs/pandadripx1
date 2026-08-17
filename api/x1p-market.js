'use strict';

const POOL = '2YxJ2gyBL96ucHbK52zCURuPcjkwZ6D4zzAy6ofxThML';
const X1P_MINT = '7nEco1MkUtvGPhPRB6VfZZ1Hb8WyTxi9pUNSQevQtu1g';
const XNT_MINT = 'So11111111111111111111111111111111111111112';
const API_URL = `https://x1.ninja/api/pools/${POOL}`;
const SOURCE_URL = `https://x1.ninja/pair/${POOL}`;

function positiveFinite(value, label) {
  const number = Number(value);
  if (!Number.isFinite(number) || number <= 0) throw new Error(`Invalid ${label}.`);
  return number;
}

module.exports = async function handler(_request, response) {
  try {
    const upstream = await fetch(API_URL, {
      headers: { Accept: 'application/json', 'User-Agent': 'Panda-Drip-X1P-Market/1.0' },
      signal: AbortSignal.timeout(8000),
    });
    if (!upstream.ok) throw new Error(`X1.Ninja returned HTTP ${upstream.status}.`);
    const payload = await upstream.json();
    const pool = payload && payload.pool;
    if (!pool || pool.address !== POOL
      || pool.baseToken?.address !== X1P_MINT || pool.baseToken?.symbol !== 'X1P'
      || pool.quoteToken?.address !== XNT_MINT || pool.quoteToken?.symbol !== 'XNT') {
      throw new Error('Pinned X1P/XNT pool identity did not match.');
    }
    const priceUsd = positiveFinite(pool.priceUsd, 'X1P USD price');
    const xntPerX1x = positiveFinite(pool.priceNative, 'X1P/XNT ratio');
    const change24h = Number(pool.priceChange24h);
    const updatedAt = new Date(pool.lastSyncedAt || payload.lastUpdated);
    if (!Number.isFinite(change24h) || Number.isNaN(updatedAt.getTime())) {
      throw new Error('Invalid market timestamp or change value.');
    }
    response.setHeader('Cache-Control', 's-maxage=30, stale-while-revalidate=120');
    response.status(200).json({
      priceUsd,
      xntPerX1x,
      x1pPerXnt: 1 / xntPerX1x,
      change24h,
      updatedAt: updatedAt.toISOString(),
      source: SOURCE_URL,
    });
  } catch (_error) {
    response.setHeader('Cache-Control', 'no-store');
    response.status(502).json({ error: 'Live X1P market data is unavailable.' });
  }
};
