const pages = ["Stock", "Update stock"];
let stock = [];
start({
  pages, private: pages,
  async render(page) {
    if (!preview) stock = await api("stock");
    main.innerHTML = "<h1>" + page + "</h1>";
    if (page === "Update stock") {
      main.innerHTML += form("stock", input("SKU", "sku") + input("Product", "product") + input("Quantity", "quantity", "number") + input("Reorder at", "minimum", "number"), "Save stock");
      return;
    }
    const low = stock.filter(r => r.quantity <= r.minimum).length;
    main.innerHTML += "<p>"+stock.length+" products · "+low+" need reordering</p>" +
      (stock.length ? stock.map(r=>"<article><small>"+text(r.sku)+"</small><h2>"+text(r.product)+"</h2><strong>"+text(r.quantity)+" units</strong><p>"+(r.quantity<=r.minimum?"Reorder now":"In stock")+" · threshold "+text(r.minimum)+"</p></article>").join("") : empty("Use Update stock to add a product. Enter the same SKU to update it."));
  },
  async submit(_,data,go) {
    const item={sku:data.sku.trim().toUpperCase(),product:data.product.trim(),quantity:Number(data.quantity),minimum:Number(data.minimum)};
    if(!item.sku || !item.product || ![item.quantity,item.minimum].every(n=>Number.isSafeInteger(n)&&n>=0)) throw Error("Enter a SKU, product and non-negative whole numbers.");
    if(preview) stock=[item,...stock.filter(r=>r.sku!==item.sku)];
    else await api("stock",item);
    await go("Stock");
  }
});
