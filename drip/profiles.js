'use strict';
(function (root) {
  const value = {
  "profileVersion": 1,
  "mode": "mainnet",
  "valuable": true,
  "enabled": true,
  "chainId": "x1:mainnet",
  "cluster": "x1:mainnet",
  "rpcUrl": "https://rpc.mainnet.x1.xyz",
  "rpcPolicy": "official-single-finalized",
  "independentRpcUrl": null,
  "programId": "Ads4aDZffD1y3CrJ3GkMMqkDpxedKyYe6Q52qvKiFTqx",
  "mint": "7nEco1MkUtvGPhPRB6VfZZ1Hb8WyTxi9pUNSQevQtu1g",
  "tokenProgram": "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb",
  "authority": "oKaj53cTHEXWwraNim86KQMxaHmTCHxUoCkG7kC7vrJ",
  "explorerUrl": "https://explorer.mainnet.x1.xyz",
  "networkLabel": "X1 MAINNET · PANDA DRIP",
  "cspConnectSrc": [
    "https://rpc.mainnet.x1.xyz"
  ]
};
  value.cspConnectSrc = Object.freeze(value.cspConnectSrc);
  const MAINNET_PROFILE = Object.freeze(value);
  root.PANDADRIP_PROFILES = Object.freeze({ MAINNET_PROFILE });
})(globalThis);
