(function routeMobileVisitors() {
  'use strict';

  if (location.pathname !== '/drip/' && location.pathname !== '/drip') return;

  const ua = String(navigator.userAgent || '');
  const uaDataMobile = navigator.userAgentData && navigator.userAgentData.mobile === true;
  const iPadDesktopMode = navigator.platform === 'MacIntel' && Number(navigator.maxTouchPoints || 0) > 1;
  const mobileDevice = uaDataMobile || iPadDesktopMode || /Android|iPhone|iPad|iPod|Mobile/i.test(ua);
  if (!mobileDevice) return;

  const target = new URL('/drip-mobile/', location.origin);
  target.search = location.search;
  target.hash = location.hash;
  location.replace(target.href);
}());
