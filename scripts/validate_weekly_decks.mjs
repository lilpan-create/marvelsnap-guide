import {readFileSync} from 'node:fs';
import {validateWeekly} from '../js/weekly-decks.js';
try{
 const data=JSON.parse(readFileSync(new URL('../data/weekly-decks.json',import.meta.url),'utf8'));
 const errors=validateWeekly(data);
 if(errors.length){console.error(errors.join('\n'));process.exitCode=1;}
 else console.log('Weekly deck archive validation PASSED: reports='+data.reports.length+', references='+data.reports.reduce((a,r)=>a+r.decks.length,0));
}catch(e){console.error(e.message);process.exitCode=1;}
