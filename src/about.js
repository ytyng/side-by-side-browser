// Fills the About window from the query string set by showAbout() in main.js.
// The window has no preload and no Node; textContent keeps the values inert.
const params = new URLSearchParams(window.location.search);
for (const key of ['name', 'version', 'built']) {
  document.getElementById(key).textContent = params.get(key) || '';
}
document.title = `About ${params.get('name') || ''}`;
