// Run: node money/tests/parser.test.js
const {parseAlert}=require('../parser.js');
const cases=[
 ['You have received RM53.07 from ALI BIN ABU via DuitNow.',{type:'income',amount:53.07,counterparty:'ALI BIN ABU'}],
 ['CIMB: RM1,250.00 has been credited to your account 7012xxxx on 28/11/26.',{type:'income',amount:1250,bank:'CIMB'}],
 ["Touch 'n Go eWallet: Payment of RM12.50 to MYNEWS SDN BHD was successful.",{type:'expense',amount:12.5,counterparty:'MYNEWS SDN BHD',bank:"Touch 'n Go"}],
 ['Maybank2u: You\'ve transferred RM 300.00 to SITI AMINAH. Ref: rent',{type:'expense',amount:300,counterparty:'SITI AMINAH',bank:'Maybank'}],
 ['GX Bank: Money in! You received RM20 from Daniel.',{type:'income',amount:20,counterparty:'Daniel',bank:'GX Bank'}],
 ['Anda telah menerima RM45.00 daripada AHMAD melalui DuitNow',{type:'income',amount:45,counterparty:'AHMAD'}],
 ['Your card ending 1234 was charged MYR 89.90 at SHOPEE on 28 Nov.',{type:'expense',amount:89.9,counterparty:'SHOPEE'}],
 ['Your OTP for RM500.00 transfer is 123456. Do not share.',null],
 ['Win up to RM1,000 cashback this weekend!',null],
 ['Hi, how are you?',null],
];
let fail=0;for(const[t,exp]of cases){const r=parseAlert(t);const ok=exp===null?r===null:r&&Object.entries(exp).every(([k,v])=>r[k]===v);
 if(!ok){fail++;console.log('FAIL',t,'\n  got',r)}}
console.log(`${cases.length-fail}/${cases.length} passed`);process.exit(fail?1:0);
