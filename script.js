'use strict';

// Лёгкий параллакс телефона — только на устройствах с мышью.
const phone = document.querySelector('.phone');

if (phone && window.matchMedia('(hover:hover) and (min-width: 821px)').matches) {
  window.addEventListener('mousemove', (e) => {
    const x = (e.clientX / window.innerWidth - 0.5) * 6;
    const y = (e.clientY / window.innerHeight - 0.5) * 6;
    phone.style.transform = `rotate(${-2.5 + x}deg) translateY(${y}px)`;
  });
}

// Плавное появление секций.
const io = new IntersectionObserver((entries) => {
  entries.forEach((en) => {
    if (en.isIntersecting) {
      en.target.style.opacity = '1';
      en.target.style.transform = 'none';
      io.unobserve(en.target);
    }
  });
}, { threshold: 0.12 });

document.querySelectorAll('section').forEach((s) => {
  s.style.opacity = '0';
  s.style.transform = 'translateY(14px)';
  s.style.transition = 'opacity .5s ease, transform .5s ease';
  io.observe(s);
});
