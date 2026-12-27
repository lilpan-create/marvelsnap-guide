import {readFileSync} from 'node:fs';
import {parseCatalog} from '../js/cards.js';
try{
 const data=parseCatalog(JSON.parse(readFileSync(new URL('../data/cards.json',import.meta.url),'utf8')),{published:true});
 console.log('Card catalog validation PASSED: records='+data.cards.length);
}catch(e){console.error(e.message);process.exitCode=1;}
