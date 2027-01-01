export function enableWorkspace(html,endpoint,preview=false) {
  if(preview ? endpoint!=='/vector-api' : !/^https:\/\/[a-z0-9.-]+\/vector-api$/.test(endpoint))
    throw new Error('Invalid API endpoint');
  const origin=preview?"'self'":new URL(endpoint).origin;
  return html.replace("img-src 'self'", "img-src 'self' blob:")
    .replace("connect-src https:", "connect-src "+origin+" https:")
    .replace('</head>', '<meta name="vector-api" content="'+endpoint+'"'+(preview?' data-mode="preview"':'')+'>\n<link rel="stylesheet" href="assets/css/vector/workspace.css">\n</head>')
    .replace('</body>', '<script type="module" src="assets/js/vector/workspace.js"></script>\n</body>');
}
