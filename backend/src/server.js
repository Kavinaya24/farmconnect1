import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import {pool} from './config/db.js';
const secret=process.env.JWT_SECRET;
if(!secret || secret.length<32 || secret.startsWith('REPLACE_')) throw Error('Set JWT_SECRET in backend/.env to a random value of at least 32 characters');
const app=express();
app.use(cors({origin:process.env.FRONTEND_URL||'http://localhost:5173'}));
app.use(express.json({limit:'32kb'}));
const wrap=fn=>(req,res,next)=>Promise.resolve(fn(req,res,next)).catch(next);
const fail=(res,status,message)=>res.status(status).json({message});
const safe=u=>({id:u.id,name:u.name,email:u.email,role:u.role,district:u.district});
const auth=wrap(async(req,res,next)=>{
 try {const token=req.headers.authorization?.split(' ')[1]; if(!token) throw Error(); const p=jwt.verify(token,secret);const [[u]]=await pool.execute('SELECT * FROM users WHERE id=? AND active=TRUE',[p.id]);if(!u) throw Error();req.user=u;next();}catch{fail(res,401,'Please sign in again.');}
});
const role=r=>(req,res,next)=>req.user.role===r?next():fail(res,403,'Access denied');
app.get('/api/health',wrap(async(req,res)=>{await pool.query('SELECT 1');res.json({status:'ok',database:'connected'});}));
app.post('/api/auth/register',wrap(async(req,res)=>{
 const {name,email,password,role:r,district}=req.body||{};
 if(typeof name!=='string'||!name.trim()||typeof email!=='string'||!/^\S+@\S+\.\S+$/.test(email)||typeof password!=='string'||password.length<8||password.length>72||!['farmer','buyer'].includes(r)||typeof district!=='string'||!district.trim()||name.length>120||email.length>190||district.length>100) return fail(res,400,'Enter valid details and a password of 8–72 characters.');
 const hash=await bcrypt.hash(password,12);
 try{await pool.execute('INSERT INTO users(name,email,password_hash,role,district) VALUES(?,?,?,?,?)',[name.trim(),email.trim().toLowerCase(),hash,r,district.trim()]);}catch(e){if(e.code==='ER_DUP_ENTRY') return fail(res,409,'Email already registered');throw e;}
 res.status(201).json({message:'Account created. Please sign in.'});
}));
app.post('/api/auth/login',wrap(async(req,res)=>{
 const {email,password}=req.body||{};if(typeof email!=='string'||typeof password!=='string') return fail(res,400,'Email and password required');
 const [[u]]=await pool.execute('SELECT * FROM users WHERE email=? AND active=TRUE',[email.trim().toLowerCase()]);
 if(!u||!(await bcrypt.compare(password,u.password_hash))) return fail(res,401,'Incorrect email or password');
 res.json({token:jwt.sign({id:u.id},secret,{expiresIn:'1d'}),user:safe(u)});
}));
app.get('/api/auth/me',auth,(req,res)=>res.json(safe(req.user)));
app.put('/api/profile',auth,wrap(async(req,res)=>{const {name,district}=req.body||{};if(typeof name!=='string'||!name.trim()||name.length>120||typeof district!=='string'||!district.trim()||district.length>100)return fail(res,400,'Invalid profile');await pool.execute('UPDATE users SET name=?,district=? WHERE id=?',[name.trim(),district.trim(),req.user.id]);res.json({message:'Profile updated'});}));
app.get('/api/categories',wrap(async(req,res)=>{const [rows]=await pool.query('SELECT * FROM categories ORDER BY name');res.json(rows);}));
app.get('/api/products',wrap(async(req,res)=>{const q=String(req.query.q||'').slice(0,100);const cat=Number(req.query.category)||0;const [rows]=await pool.execute(`SELECT p.*,u.name farmer,u.district,c.name category FROM products p JOIN users u ON u.id=p.farmer_id JOIN categories c ON c.id=p.category_id WHERE p.active=TRUE AND p.approved=TRUE AND u.active=TRUE AND p.name LIKE ? AND (?=0 OR p.category_id=?) ORDER BY ${req.query.sort==='low'?'p.price ASC':req.query.sort==='high'?'p.price DESC':'p.id DESC'} LIMIT 100`,['%'+q+'%',cat,cat]);res.json(rows);}));
app.get('/api/farmer/products',auth,role('farmer'),wrap(async(req,res)=>{const [rows]=await pool.execute('SELECT * FROM products WHERE farmer_id=? ORDER BY id DESC',[req.user.id]);res.json(rows);}));
const productInput=b=>typeof b.name==='string'&&b.name.trim().length>0&&b.name.length<=120&&typeof b.description==='string'&&b.description.length<=2000&&Number.isFinite(Number(b.price))&&Number(b.price)>0&&Number(b.price)<=9999999&&Number.isFinite(Number(b.stock))&&Number(b.stock)>=0&&Number(b.stock)<=9999999&&['kg','gram','litre','piece','dozen'].includes(b.unit)&&Number.isInteger(Number(b.category_id));
app.post('/api/products',auth,role('farmer'),wrap(async(req,res)=>{const b=req.body||{};if(!productInput(b))return fail(res,400,'Invalid product details');await pool.execute('INSERT INTO products(farmer_id,category_id,name,description,price,stock,unit) VALUES(?,?,?,?,?,?,?)',[req.user.id,b.category_id,b.name,b.description,b.price,b.stock,b.unit]);res.status(201).json({message:'Listing submitted for approval'});}));
app.put('/api/products/:id',auth,role('farmer'),wrap(async(req,res)=>{const b=req.body||{};if(!productInput(b))return fail(res,400,'Invalid product details');const [r]=await pool.execute('UPDATE products SET category_id=?,name=?,description=?,price=?,stock=?,unit=?,approved=FALSE WHERE id=? AND farmer_id=?',[b.category_id,b.name,b.description,b.price,b.stock,b.unit,req.params.id,req.user.id]);if(!r.affectedRows)return fail(res,404,'Listing not found');res.json({message:'Updated; pending approval'});}));
app.delete('/api/products/:id',auth,role('farmer'),wrap(async(req,res)=>{const [r]=await pool.execute('UPDATE products SET active=FALSE WHERE id=? AND farmer_id=?',[req.params.id,req.user.id]);if(!r.affectedRows)return fail(res,404,'Listing not found');res.json({message:'Archived'});}));
app.get('/api/admin/products',auth,role('admin'),wrap(async(req,res)=>{const [r]=await pool.query('SELECT p.*,u.name farmer FROM products p JOIN users u ON u.id=p.farmer_id ORDER BY p.id DESC');res.json(r);}));
app.patch('/api/admin/products/:id',auth,role('admin'),wrap(async(req,res)=>{if(typeof req.body.approved!=='boolean')return fail(res,400,'Invalid approval');await pool.execute('UPDATE products SET approved=? WHERE id=?',[req.body.approved,req.params.id]);res.json({message:'Updated'});}));
app.get('/api/admin/users',auth,role('admin'),wrap(async(req,res)=>{const [r]=await pool.query('SELECT id,name,email,role,district,active FROM users ORDER BY id DESC');res.json(r);}));
app.patch('/api/admin/users/:id',auth,role('admin'),wrap(async(req,res)=>{if(typeof req.body.active!=='boolean'||Number(req.params.id)===req.user.id)return fail(res,400,'Cannot change this account');await pool.execute('UPDATE users SET active=? WHERE id=? AND role<>\'admin\'',[req.body.active,req.params.id]);res.json({message:'Updated'});}));
app.get('/api/cart',auth,role('buyer'),wrap(async(req,res)=>{const [r]=await pool.execute('SELECT p.*,ci.quantity FROM cart_items ci JOIN products p ON p.id=ci.product_id WHERE ci.buyer_id=?',[req.user.id]);res.json(r);}));
app.post('/api/cart',auth,role('buyer'),wrap(async(req,res)=>{const {product_id,quantity}=req.body||{};const n=Number(quantity);if(!Number.isFinite(n)||n<=0||n>999999)return fail(res,400,'Invalid quantity');const [[p]]=await pool.execute('SELECT * FROM products WHERE id=? AND active=TRUE AND approved=TRUE',[product_id]);if(!p||n>p.stock)return fail(res,400,'Insufficient stock');await pool.execute('INSERT INTO cart_items(buyer_id,product_id,quantity) VALUES(?,?,?) ON DUPLICATE KEY UPDATE quantity=VALUES(quantity)',[req.user.id,product_id,n]);res.json({message:'Cart updated'});}));
app.delete('/api/cart/:id',auth,role('buyer'),wrap(async(req,res)=>{await pool.execute('DELETE FROM cart_items WHERE buyer_id=? AND product_id=?',[req.user.id,req.params.id]);res.json({message:'Removed'});}));
app.post('/api/orders',auth,role('buyer'),wrap(async(req,res)=>{
 const address=req.body?.address;if(typeof address!=='string'||!address.trim()||address.length>500)return fail(res,400,'Enter a delivery address');
 const c=await pool.getConnection();try{await c.beginTransaction();
 const [items]=await c.execute('SELECT p.*,ci.quantity FROM cart_items ci JOIN products p ON p.id=ci.product_id WHERE ci.buyer_id=? ORDER BY p.id FOR UPDATE',[req.user.id]);
 if(!items.length||items.some(p=>!p.active||!p.approved||p.quantity>p.stock)){await c.rollback();return fail(res,400,'Cart empty or stock unavailable');}
 const groups=new Map();for(const p of items){if(!groups.has(p.farmer_id))groups.set(p.farmer_id,[]);groups.get(p.farmer_id).push(p);}
 for(const [farmer,ps] of groups){const total=ps.reduce((s,p)=>s+Math.round(p.price*p.quantity*100)/100,0);const [o]=await c.execute('INSERT INTO orders(buyer_id,farmer_id,total,address) VALUES(?,?,?,?)',[req.user.id,farmer,total,address]);
 for(const p of ps){await c.execute('INSERT INTO order_items(order_id,product_id,name,unit,price,quantity) VALUES(?,?,?,?,?,?)',[o.insertId,p.id,p.name,p.unit,p.price,p.quantity]);await c.execute('UPDATE products SET stock=stock-? WHERE id=?',[p.quantity,p.id]);}}
 await c.execute('DELETE FROM cart_items WHERE buyer_id=?',[req.user.id]);await c.commit();res.status(201).json({message:'Order placed'});
 }catch(e){await c.rollback();throw e;}finally{c.release();}
}));
app.get('/api/orders',auth,wrap(async(req,res)=>{const u=req.user;const where=u.role==='admin'?'':u.role==='farmer'?'WHERE o.farmer_id=?':'WHERE o.buyer_id=?';const [rows]=await pool.execute(`SELECT o.*,b.name buyer,f.name farmer FROM orders o JOIN users b ON b.id=o.buyer_id JOIN users f ON f.id=o.farmer_id ${where} ORDER BY o.id DESC`,u.role==='admin'?[]:[u.id]);for(const o of rows){const [items]=await pool.execute('SELECT * FROM order_items WHERE order_id=?',[o.id]);o.items=items;}res.json(rows);}));
app.patch('/api/orders/:id',auth,wrap(async(req,res)=>{const c=await pool.getConnection();try{await c.beginTransaction();const [[o]]=await c.execute('SELECT * FROM orders WHERE id=? FOR UPDATE',[req.params.id]);if(!o){await c.rollback();return fail(res,404,'Order not found');}
 const next=req.body.status;const allowed=req.user.role==='farmer'&&o.farmer_id===req.user.id&&({Pending:'Accepted',Accepted:'Dispatched',Dispatched:'Delivered'})[o.status]===next;
 const cancel=req.user.role==='buyer'&&o.buyer_id===req.user.id&&o.status==='Pending'&&next==='Cancelled';
 if(!allowed&&!cancel){await c.rollback();return fail(res,403,'Invalid status change');}
 if(cancel){const [items]=await c.execute('SELECT * FROM order_items WHERE order_id=?',[o.id]);for(const i of items)await c.execute('UPDATE products SET stock=stock+? WHERE id=?',[i.quantity,i.product_id]);}
 await c.execute('UPDATE orders SET status=? WHERE id=?',[next,o.id]);await c.commit();res.json({message:'Order updated'});
 }catch(e){await c.rollback();throw e;}finally{c.release();}}));
app.get('/api/wishlist',auth,role('buyer'),wrap(async(req,res)=>{const [r]=await pool.execute('SELECT p.* FROM wishlists w JOIN products p ON p.id=w.product_id WHERE w.buyer_id=?',[req.user.id]);res.json(r);}));
app.post('/api/wishlist',auth,role('buyer'),wrap(async(req,res)=>{const id=Number(req.body.product_id);if(!Number.isInteger(id)||id<1)return fail(res,400,'Invalid product');await pool.execute('INSERT IGNORE INTO wishlists(buyer_id,product_id) SELECT ?,id FROM products WHERE id=? AND active=TRUE AND approved=TRUE',[req.user.id,id]);res.json({message:'Saved'});}));
app.delete('/api/wishlist/:id',auth,role('buyer'),wrap(async(req,res)=>{await pool.execute('DELETE FROM wishlists WHERE buyer_id=? AND product_id=?',[req.user.id,req.params.id]);res.json({message:'Removed'});}));
app.use((err,req,res,next)=>{console.error(err.code||err.message);fail(res,500,'Server or database error. Check backend terminal.');});
await pool.query('SELECT 1');app.listen(Number(process.env.PORT||5000),()=>console.log('FarmConnect API ready on port '+(process.env.PORT||5000)));
