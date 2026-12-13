// input.js — mouse and keyboard, translated into game coordinates and intents.

import { VIEW } from './render.js';

export function attachInput(canvas, handlers) {
  const toGame = (event) => {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * VIEW.w,
      y: ((event.clientY - rect.top) / rect.height) * VIEW.h,
    };
  };
  canvas.addEventListener('mousemove', (event) => handlers.onMove(toGame(event)));
  canvas.addEventListener('mousedown', (event) => {
    event.preventDefault();
    handlers.onClick(toGame(event), event.button);
  });
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());
  window.addEventListener('keydown', (event) => {
    const key = event.key;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab', ' '].includes(key)) {
      event.preventDefault();
    }
    handlers.onKey(key);
  });
}

// Fit the 1280x720 stage into the window, keeping the aspect ratio.
export function fitCanvas(canvas) {
  const scale = Math.min(window.innerWidth / VIEW.w, window.innerHeight / VIEW.h);
  canvas.style.width = Math.floor(VIEW.w * scale) + 'px';
  canvas.style.height = Math.floor(VIEW.h * scale) + 'px';
}
