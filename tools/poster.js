// Prints the page he reads ("poster") as a picture, for the pole on the road: what hangs there and what he holds are the same sheet.
// node tools/test/play.mjs /tmp/items tools/poster.js --place=room > /tmp/items.txt, then node tools/items.mjs /tmp/items.txt
const { pages } = await import('/src/game/papers.ts'), [page] = await pages('poster'), src = page.image ?? page, c = document.createElement('canvas'); c.width = 768; c.height = Math.round(768 * src.height / src.width);
const g = c.getContext('2d'); g.fillStyle = 'rgb(214,205,184)'; g.fillRect(0, 0, c.width, c.height); g.drawImage(src, 0, 0, c.width, c.height); log('SIZE', c.width, c.height); log('PIC ' + c.toDataURL('image/webp', .86));
