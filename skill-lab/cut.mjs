import { removeBackground } from '@imgly/background-removal-node'; import fs from 'fs';
const b = await removeBackground(new Blob([fs.readFileSync('shots/cart.png')], { type: 'image/png' }), { model: 'medium', output: { format: 'image/png' } }); fs.writeFileSync('out/cut.png', Buffer.from(await b.arrayBuffer())); console.log('ok');
