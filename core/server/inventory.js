export function routes({app,db,auth,str,valid}) {
  app.get("/api/stock",auth,(req,res)=>res.json(db.prepare("SELECT sku,product,quantity,minimum FROM stock WHERE uid=? ORDER BY product").all(req.user.id)));
  app.post("/api/stock",auth,(req,res)=>{
    const {sku,product,quantity,minimum}=req.body;
    valid([quantity,minimum].every(n=>Number.isSafeInteger(n)&&n>=0),"Invalid stock count");
    db.prepare("INSERT INTO stock VALUES(?,?,?,?,?) ON CONFLICT(uid,sku) DO UPDATE SET product=excluded.product,quantity=excluded.quantity,minimum=excluded.minimum").run(req.user.id,str(sku).toUpperCase(),str(product),quantity,minimum);
    res.json({ok:true});
  });
}
