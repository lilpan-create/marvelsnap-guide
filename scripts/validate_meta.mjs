import {readFileSync} from 'node:fs';
import {validateMeta} from '../js/meta.js';
const data=JSON.parse(readFileSync(new URL('../data/meta.json',import.meta.url),'utf8'));
const errors=validateMeta(data);
if(errors.length){console.error(errors.join('\n'));process.exitCode=1;}
else console.log('Meta validation PASSED: records='+data.records.length);
