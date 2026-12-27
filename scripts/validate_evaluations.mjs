import {readFileSync} from 'node:fs';
import {validateEvaluations} from '../js/meta-evaluations.js';
try {
 const data=JSON.parse(readFileSync(new URL('../data/meta-evaluations.json',import.meta.url),'utf8'));
 const errors=validateEvaluations(data);
 if(errors.length){console.error(errors.join('\n'));process.exitCode=1;}
 else console.log('Author evaluation validation PASSED: records='+data.records.length);
} catch(e){console.error(e.message);process.exitCode=1;}
