import {readFile} from 'node:fs/promises';
import mysql from 'mysql2/promise';
import bcrypt from 'bcryptjs';
import {config,pool} from '../config/db.js';
const {database,...base}=config;
if(!/^[a-zA-Z0-9_]+$/.test(database)) throw Error('Invalid DB_NAME');
if(process.env.NODE_ENV==='production') throw Error('Development seed disabled in production');
const c=await mysql.createConnection({...base,multipleStatements:true});
try {
 await c.query('CREATE DATABASE IF NOT EXISTS `'+database+'` CHARACTER SET utf8mb4');
 await c.query('USE `'+database+'`');
 await c.query(await readFile(new URL('../../../database/schema.sql',import.meta.url),'utf8'));
 const hash=await bcrypt.hash('FarmDemo123!',12);
 for(const [name,email,role] of [['Demo Farmer','farmer@farmconnect.test','farmer'],['Demo Buyer','buyer@farmconnect.test','buyer'],['Demo Admin','admin@farmconnect.test','admin']])
 await c.execute('INSERT IGNORE INTO users(name,email,password_hash,role,district) VALUES(?,?,?,?,?)',[name,email,hash,role,'Erode']);
 for(const cat of ['Vegetables','Fruits','Grains','Spices','Pulses','Organic']) await c.execute('INSERT IGNORE INTO categories(name) VALUES(?)',[cat]);
 const [[{id:farmer}]]=await c.execute('SELECT id FROM users WHERE email=?',['farmer@farmconnect.test']);
 const [[{id:cat}]]=await c.execute('SELECT id FROM categories WHERE name=?',['Vegetables']);
 for(const [name,price] of [['Tomato',35],['Carrot',55],['Brinjal',40],['Onion',32]]){
 const [[{n}]]=await c.execute('SELECT COUNT(*) n FROM products WHERE farmer_id=? AND name=?',[farmer,name]);
 if(!n) await c.execute('INSERT INTO products(farmer_id,category_id,name,description,price,stock,unit,approved) VALUES(?,?,?,?,?,?,?,TRUE)',[farmer,cat,name,'Fresh farm produce from Erode.',price,100,'kg']);
 }
 console.log('Database initialized. Development demo accounts ready.');
} finally {await c.end();await pool.end();}
