(() => {
  'use strict';

  const toast = document.querySelector('.toast');
  let toastTimer;

  function showToast(message) {
    toast.textContent = message;
    toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove('show'), 1800);
  }

  const buttonSound = document.getElementById('uiButtonSound');
  const buttonSelector = 'a.button, a.nav-cta, button';
  function playButtonSound() {
    if (!buttonSound) return;
    buttonSound.currentTime = 0;
    buttonSound.play().catch(() => {});
  }
  document.addEventListener('pointerdown', (event) => {
    if (event.target.closest(buttonSelector)) playButtonSound();
  }, { passive: true });
  document.addEventListener('click', (event) => {
    if (event.detail === 0 && event.target.closest(buttonSelector)) playButtonSound();
  });

  async function copyText(text) {
    try {
      await navigator.clipboard.writeText(text);
    } catch (_) {
      const area = document.createElement('textarea');
      area.value = text;
      area.setAttribute('readonly', '');
      area.style.position = 'fixed';
      area.style.opacity = '0';
      document.body.appendChild(area);
      area.select();
      document.execCommand('copy');
      area.remove();
    }
    showToast('CONTRACT COPIED');
  }

  document.querySelectorAll('.copy-contract').forEach((button) => {
    button.addEventListener('click', () => copyText(button.dataset.copy));
  });

  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const reveals = document.querySelectorAll('.reveal');

  if (reduceMotion || !('IntersectionObserver' in window)) {
    reveals.forEach((element) => element.classList.add('visible'));
  } else {
    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add('visible');
          observer.unobserve(entry.target);
        }
      });
    }, { threshold: 0.12, rootMargin: '0px 0px -30px' });
    reveals.forEach((element, index) => {
      element.style.transitionDelay = `${Math.min(index % 4, 3) * 70}ms`;
      observer.observe(element);
    });
  }

  if (!reduceMotion && matchMedia('(pointer:fine)').matches) {
    const glow = document.querySelector('.cursor-glow');
    window.addEventListener('pointermove', (event) => {
      glow.style.left = `${event.clientX}px`;
      glow.style.top = `${event.clientY}px`;
    }, { passive: true });

    const heroArt = document.querySelector('.hero-art');
    heroArt.addEventListener('pointermove', (event) => {
      const rect = heroArt.getBoundingClientRect();
      const x = (event.clientX - rect.left) / rect.width - 0.5;
      const y = (event.clientY - rect.top) / rect.height - 0.5;
      heroArt.style.transform = `perspective(900px) rotateY(${x * 3.5}deg) rotateX(${-y * 3.5}deg)`;
    });
    heroArt.addEventListener('pointerleave', () => {
      heroArt.style.transform = '';
    });
  }
})();
