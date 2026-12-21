// Собирает site/prices.json (запускается GitHub Actions раз в неделю)
import {writeFileSync} from 'node:fs';
import {buildPrices} from './prices-lib.mjs';
const d = await buildPrices();
writeFileSync(new URL('../site/prices.json', import.meta.url), JSON.stringify(d));
console.log('prices', d.priced, '/', d.total, 'usdKzt', d.usdKzt);
