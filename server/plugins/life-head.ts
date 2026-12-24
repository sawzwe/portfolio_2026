// The Life app isn't rendered on the server, so its page starts without a head of its own. What an iPhone
// reads when the app is added to the Home Screen or opened has to be there from the start.
const LIFE_HEAD = [
  '<meta name="apple-mobile-web-app-capable" content="yes">',
  '<meta name="apple-mobile-web-app-title" content="Life">',
  '<link rel="manifest" href="/life.webmanifest">',
  '<link rel="apple-touch-icon" href="/life-buddy-180.png">',
  // One picture per screen size: this is his iPhone 14 (also the 12, 13, 16e and the 12 and 13 Pro).
  '<link rel="apple-touch-startup-image" href="/life-splash-1170x2532.png" media="(device-width: 390px) and (device-height: 844px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait)">',
].join("");

export default defineNitroPlugin((nitro) => {
  nitro.hooks.hook("render:html", (html, { event }) => {
    if (/^\/admin\/life\/?(\?|$)/.test(event.path)) html.head.push(LIFE_HEAD);
  });
});
