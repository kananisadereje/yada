require('dotenv').config();
const {Pool}=require('pg'),fs=require('fs');
new Pool({connectionString:process.env.DATABASE_URL}).query(fs.readFileSync('schema.sql','utf8'))
 .then(()=>{console.log('Database qophaa’e');process.exit()}).catch(e=>{console.error(e);process.exit(1)});
