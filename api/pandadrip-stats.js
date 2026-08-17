'use strict';

const RPC_URL = 'https://rpc.mainnet.x1.xyz';
const PROGRAM_ID = 'Ads4aDZffD1y3CrJ3GkMMqkDpxedKyYe6Q52qvKiFTqx';
const POSITION_DISCRIMINATOR = 'VZMoMoKgZQb';
const POSITION_SPACE = 194;
const OWNER_OFFSET = 17;
const OWNER_LENGTH = 32;

module.exports = async function handler(request, response) {
  if (request.method && request.method !== 'GET') {
    response.setHeader('Allow', 'GET');
    return response.status(405).json({ error: 'Method not allowed.' });
  }

  try {
    const upstream = await fetch(RPC_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json', 'User-Agent': 'Panda-Drip-Stats/1.0' },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 1,
        method: 'getProgramAccounts',
        params: [PROGRAM_ID, {
          commitment: 'finalized',
          encoding: 'base64',
          dataSlice: { offset: OWNER_OFFSET, length: OWNER_LENGTH },
          filters: [
            { dataSize: POSITION_SPACE },
            { memcmp: { offset: 0, bytes: POSITION_DISCRIMINATOR } },
          ],
        }],
      }),
      signal: AbortSignal.timeout(8000),
    });
    if (!upstream.ok) throw new Error(`X1 RPC returned HTTP ${upstream.status}.`);
    const payload = await upstream.json();
    if (payload.error || !Array.isArray(payload.result)) throw new Error('X1 RPC returned an invalid position result.');
    if (payload.result.length > 1_000_000) throw new Error('Position count exceeds the dashboard safety limit.');

    const owners = payload.result.map(row => {
      const encoded = row && row.account && Array.isArray(row.account.data) ? row.account.data[0] : null;
      if (typeof encoded !== 'string') throw new Error('Position owner slice is missing.');
      const bytes = Buffer.from(encoded, 'base64');
      if (bytes.length !== OWNER_LENGTH || bytes.toString('base64').replace(/=+$/, '') !== encoded.replace(/=+$/, '')) {
        throw new Error('Position owner slice is invalid.');
      }
      return bytes.toString('hex');
    });
    const activeWallets = new Set(owners).size;

    response.setHeader('Cache-Control', 's-maxage=30, stale-while-revalidate=90');
    return response.status(200).json({
      activeWallets,
      definition: 'Unique wallets with an open Panda Drip position',
      commitment: 'finalized',
      updatedAt: new Date().toISOString(),
    });
  } catch (_error) {
    response.setHeader('Cache-Control', 'no-store');
    return response.status(502).json({ error: 'Active wallet count is temporarily unavailable.' });
  }
};
