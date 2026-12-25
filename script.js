document.querySelectorAll('#year').forEach((el) => { el.textContent = new Date().getFullYear(); });

// Light up the tab for the section in view.
(() => {
  const tabs = [...document.querySelectorAll('.tabbar a')];
  const marks = tabs.map((a) => (a.hash ? document.querySelector(a.hash) : null));
  if (!marks.some(Boolean)) return;
  const spy = () => {
    let current = 0;
    marks.forEach((el, i) => { if (el && el.getBoundingClientRect().top < innerHeight * .45) current = i; });
    tabs.forEach((a, i) => (i === current ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')));
  };
  addEventListener('scroll', spy, { passive: true });
  spy();
})();
