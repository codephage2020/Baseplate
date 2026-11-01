// Applies the saved theme before the first paint, so a page never flashes
// light. An extension page's CSP refuses inline scripts, so this is a file of
// its own, loaded from each page's head (extension/public/).
try {
  var t = localStorage.getItem('baseplate.theme')
  if (t === 'dark' || t === 'light') document.documentElement.dataset.theme = t
} catch (e) {}
