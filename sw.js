importScripts('./share/sw-core.js');

const CACHE_PREFIX = 'momentum-collisions-';
const CACHE_NAME = 'momentum-collisions-v46';

self.GGieSwCore.initLabServiceWorker({
  cachePrefix: CACHE_PREFIX,
  cacheName: CACHE_NAME,
  shareBase: './share/',
  labUrls: [
    './',
    './index.html',
    './manifest.webmanifest',
    './styles/main.css',
    './assets/icon.svg',
    './js/core/math-render.js',
    './js/core/physics-impulse.js',
    './js/core/physics-collision1d.js',
    './js/core/physics-collision2d.js',
    './js/core/physics-ballistic.js',
    './js/core/scenarios.js',
    './js/core/missions.js',
    './js/render/pbr-lab-engine.js',
    './js/render/mode1-impulse.js',
    './js/render/mode2-collision1d.js',
    './js/render/mode3-collision2d.js',
    './js/render/mode4-ballistic.js',
    './js/render/charts.js',
    './js/render/mini-chart.js',
    './js/render/diagram-2d.js',
    './js/app.js',
    './share/realworld/trajectory-ribbons-3d.js'
  ]
});
