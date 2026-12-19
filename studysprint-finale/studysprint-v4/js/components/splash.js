/* splash.js — plays the intro animation once, then reveals the app. */
(function () {
  'use strict';

  window.Splash = {
    play(onDone) {
      const splash = document.getElementById('splash-screen');
      const app = document.getElementById('app');

      // Letters are already in the DOM (index.html); CSS staggers their
      // fade/slide-in via nth-child delays (see style.css). We just wait
      // for the animation to finish, then cross-fade to the app.
      const TOTAL_MS = 2200;

      setTimeout(() => {
        splash.classList.add('splash-exit');
        setTimeout(() => {
          splash.classList.add('hidden');
          app.classList.remove('hidden');
          requestAnimationFrame(() => app.classList.add('app-enter'));
          if (onDone) onDone();
        }, 400); // matches splash-exit transition duration in CSS
      }, TOTAL_MS);
    },
  };
})();
