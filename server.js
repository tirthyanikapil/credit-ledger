const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const {DatabaseSync} = require('node:sqlite');
const dir = process.env.DATA_DIR || path.join(__dirname,'data');
fs.mkdirSync(dir,{recursive:true});
const db = new DatabaseSync(path.join(dir,'customers.sqlite'));
db.exec(`PRAGMA foreign_keys=ON; PRAGMA journal_mode=WAL;
CREATE TABLE IF NOT EXISTS customers(id INTEGER PRIMARY KEY,name TEXT NOT NULL,phone TEXT NOT NULL,location TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS bills(id INTEGER PRIMARY KEY,customer_id INTEGER NOT NULL REFERENCES customers(id),number TEXT NOT NULL,date TEXT NOT NULL,amount INTEGER NOT NULL CHECK(amount>0),UNIQUE(customer_id,number));
CREATE TABLE IF NOT EXISTS payments(id INTEGER PRIMARY KEY,customer_id INTEGER NOT NULL REFERENCES customers(id),date TEXT NOT NULL,amount INTEGER NOT NULL CHECK(amount>0),mode TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS bills_customer ON bills(customer_id);
CREATE INDEX IF NOT EXISTS payments_customer ON payments(customer_id);`);
for (const table of ['bills','payments']) {
 try { db.exec(`ALTER TABLE ${table} ADD COLUMN ledger TEXT NOT NULL DEFAULT 'main'`); } catch (e) { if (!String(e.message).includes('duplicate column name')) throw e; }
}
db.exec("CREATE INDEX IF NOT EXISTS bills_customer_ledger ON bills(customer_id,ledger); CREATE INDEX IF NOT EXISTS payments_customer_ledger ON payments(customer_id,ledger);");
function str(v,label,max=200){if(typeof v!=='string'||!v.trim()||v.trim().length>max)throw Error('Enter a valid '+label+'.');return v.trim()}
function amount(v){const s=String(v);if(!/^\d{1,10}(\.\d{1,2})?$/.test(s)||Number(s)<=0)throw Error('Enter a positive amount with up to two decimal places.');return Math.round(Number(s)*100)}
function date(v){if(typeof v!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(v)||!Number.isFinite(Date.parse(v))||new Date(v).toISOString().slice(0,10)!==v)throw Error('Enter a valid date.');return v}
function state(){return {customers:db.prepare('SELECT * FROM customers ORDER BY name COLLATE NOCASE').all(),bills:db.prepare('SELECT * FROM bills ORDER BY date DESC,id DESC').all(),payments:db.prepare('SELECT * FROM payments ORDER BY date DESC,id DESC').all()}}
const server=http.createServer(async(req,res)=>{
 const send=(status,data)=>{res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(data))};
 try{
 const expected='127.0.0.1:'+server.address().port;
 if(![expected,'localhost:'+server.address().port].includes(req.headers.host))return send(403,{error:'Invalid host'});
 if(req.method==='GET'&&req.url==='/api/data')return send(200,state());
 if(req.method==='GET'&&req.url==='/api/backup'){res.writeHead(200,{'Content-Type':'application/json','Content-Disposition':'attachment; filename="credit-list-backup.json"'});return res.end(JSON.stringify(state(),null,2))}
 if(req.method==='POST'&&req.url.startsWith('/api/')){
 if(req.headers.origin&&!['http://'+expected,'http://localhost:'+server.address().port].includes(req.headers.origin))return send(403,{error:'Invalid origin'});
 if(!req.headers['content-type']?.startsWith('application/json'))return send(415,{error:'JSON required'});
 let raw='';for await(const chunk of req){raw+=chunk;if(raw.length>16000)return send(413,{error:'Request too large'})}const b=JSON.parse(raw);
 if(req.url==='/api/customers'){const values=[str(b.name,'customer name'),(b.phone ? str(b.phone,'phone number',40) : ''),str(b.location,'location')];if(b.id){const r=db.prepare('UPDATE customers SET name=?,phone=?,location=? WHERE id=?').run(...values,b.id);if(!r.changes)throw Error('Customer not found.')}else db.prepare('INSERT INTO customers(name,phone,location) VALUES(?,?,?)').run(...values)}
 else if(['/api/bills','/api/payments'].includes(req.url)){
 if(!Number.isInteger(b.customer_id)||!db.prepare('SELECT id FROM customers WHERE id=?').get(b.customer_id))throw Error('Select an existing customer.');
 const a=amount(b.amount),d=date(b.date),ledger=['main','december-2026'].includes(b.ledger)?b.ledger:(d>='2026-12-01'?'december-2026':'main');
 if(req.url==='/api/bills')db.prepare('INSERT INTO bills(customer_id,number,date,amount,ledger) VALUES(?,?,?,?,?)').run(b.customer_id,str(b.number,'bill number',80),d,a,ledger);
 else {const mode=str(b.mode,'payment mode',40);if(!['Cash','UPI','Bank transfer','Card','Cheque','Other'].includes(mode))throw Error('Select a valid payment mode.');db.prepare('INSERT INTO payments(customer_id,date,amount,mode,ledger) VALUES(?,?,?,?,?)').run(b.customer_id,d,a,mode,ledger)}
 }else return send(404,{error:'Not found'});
 return send(200,state());
 }
 const files={'/':'index.html','/app.js':'app.js','/style.css':'style.css'};
 if(req.method==='GET'&&files[req.url]){res.writeHead(200,{'Content-Type':req.url.endsWith('.js')?'text/javascript':req.url.endsWith('.css')?'text/css':'text/html','X-Content-Type-Options':'nosniff'});return res.end(fs.readFileSync(path.join(__dirname,'public',files[req.url])))}
 send(404,{error:'Not found'});
 }catch(e){send(400,{error:e.message.includes('UNIQUE')?'This bill number already exists for this customer.':e.message})}
});
server.listen(Number(process.env.PORT||3000),'127.0.0.1',()=>console.log('Credit List is running at http://localhost:'+server.address().port));

