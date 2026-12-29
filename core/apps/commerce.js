let products = [],
  cart = [],
  orders = [];
const pages = ["Store", "Cart", "Orders", "Manage"];
function shop(category = "All") {
  main.innerHTML =
    '<p class="kicker">The collection</p><h1>' +
    text(
      typeof model === "undefined" ? "Everyday essentials." : model.headline,
    ) +
    '</h1><div class="row"><select aria-label="Category">' +
    choice(["All", ...new Set(products.map((p) => p.category))], category) +
    "</select>" +
    action("nav", "Cart · " + cart.length, "Cart") +
    '</div><br><div class="grid">' +
    (products
      .filter((p) => category === "All" || p.category === category)
      .map(
        (p) =>
          '<article class="product"><div class="mark">' +
          text(p.name[0]) +
          "</div><h2>" +
          text(p.name) +
          "</h2><p>" +
          text(p.category) +
          " · " +
          money(p.price) +
          "</p>" +
          action("details", "Details", p.id) +
          (p.stock
            ? action("add", "Add to cart", p.id, "primary")
            : "Sold out") +
          "</article>",
      )
      .join("") ||
      empty("No products. The store owner can add inventory in Manage.")) +
    "</div>";
  $("main select").onchange = (e) => shop(e.target.value);
}
function orderList(list, owner) {
  return (
    list
      .map(
        (o) =>
          "<article><h3>Order #" +
          o.id +
          " · " +
          money(o.total) +
          "</h3><p>" +
          text(
            JSON.parse(o.items)
              .map((i) => i.name)
              .join(", "),
          ) +
          "</p><p>" +
          text(o.address) +
          "</p><b>" +
          text(o.status) +
          "</b>" +
          (owner
            ? form(
                "stage",
                '<input type="hidden" name="id" value="' +
                  o.id +
                  '"><select name="status">' +
                  choice(["Packed", "Shipped", "Delivered"], o.status) +
                  "</select>",
                "Update status",
              )
            : "") +
          "</article>",
      )
      .join("") || empty("No orders yet")
  );
}
start({
  pages,
  private: ["Checkout", "Orders"],
  async render(x) {
    if (!preview) products = await api("products");
    if (x === "Store") return shop();
    if (x === "Manage") {
      if (!ownerKey && !preview) {
        main.innerHTML = form(
          "owner",
          input("Store owner key", "key", "password"),
          "Unlock",
        );
        return;
      }
      main.innerHTML =
        "<h1>Store operations</h1>" +
        form(
          "product",
          input("Product", "name") +
            input("Category", "category") +
            input("Price in cents", "price", "number") +
            input("Units available", "stock", "number"),
          "Add product",
        ) +
        "<h2>Inventory</h2>" +
        products
          .map((p) =>
            form(
              "stock",
              '<input type="hidden" name="id" value="' +
                Number(p.id) +
                '"><input type="hidden" name="previous" value="' +
                Number(p.stock) +
                '">' +
                input(text(p.name), "stock", "number", Number(p.stock)),
              "Update stock",
            ),
          )
          .join("") +
        (!preview
          ? "<h2>Customers</h2>" +
            (await api("customers", null, true))
              .map(
                (c) =>
                  "<p>" +
                  text(c.email) +
                  " · " +
                  c.orders +
                  " orders · " +
                  money(c.spent) +
                  "</p>",
              )
              .join("")
          : "") +
        "<h2>Fulfilment</h2>" +
        orderList(preview ? orders : await api("fulfil", null, true), true);
    } else if (x === "Orders")
      main.innerHTML =
        "<h1>Your orders</h1>" +
        orderList(preview ? orders : await api("orders"), false);
    else {
      const items = cart.map((id) => products.find((p) => p.id === id));
      main.innerHTML =
        "<h1>" +
        x +
        "</h1>" +
        (items.length
          ? items
              .map(
                (p, i) =>
                  "<article>" +
                  text(p.name) +
                  " · " +
                  money(p.price) +
                  " " +
                  action("remove", "Remove", i) +
                  "</article>",
              )
              .join("") +
            "<h2>Total " +
            money(items.reduce((s, p) => s + p.price, 0)) +
            "</h2>" +
            (x === "Cart"
              ? action("nav", "Checkout", "Checkout", "primary")
              : form(
                  "order",
                  field("Delivery address", "address"),
                  "Place order · Pay on delivery",
                ))
          : empty("Your cart is empty."));
    }
  },
  async click(a, v, go) {
    if (a === "details") {
      const p = products.find((row) => row.id === Number(v));
      main.innerHTML =
        "<article><h1>" +
        text(p.name) +
        "</h1><p>" +
        text(p.category) +
        " · " +
        money(p.price) +
        " · " +
        p.stock +
        " available</p>" +
        (p.stock ? action("add", "Add to cart", p.id) : "Sold out") +
        action("nav", "Back to store", "Store") +
        "</article>";
      return;
    }
    if (a === "add") {
      if (
        cart.filter((id) => id === +v).length >=
        products.find((p) => p.id === +v).stock
      )
        throw Error("No more stock");
      cart.push(+v);
      shop($("main select")?.value);
      report("Added to cart");
    }
    if (a === "remove") {
      cart.splice(+v, 1);
      await go("Cart");
    }
  },
  async submit(id, d, go) {
    if (id === "owner") {
      ownerKey = d.key;
      try {
        await go("Manage");
      } catch (e) {
        ownerKey = "";
        throw e;
      }
    }
    if (id === "stock") {
      if (preview)
        products.find((p) => p.id === Number(d.id)).stock = Number(d.stock);
      else
        await api(
          "stock",
          {
            id: Number(d.id),
            stock: Number(d.stock),
            previous: Number(d.previous),
          },
          true,
        );
      await go("Manage");
      report("Inventory updated");
    }
    if (id === "product") {
      const p = { ...d, price: +d.price, stock: +d.stock };
      if (p.price <= 0 || p.stock < 0) throw Error("Invalid price or stock");
      if (preview) products.push({ ...p, id: products.length + 1 });
      else await api("products", p, true);
      await go("Store");
      report("Product added");
    }
    if (id === "order") {
      if (preview) {
        const items = cart.map((id) => products.find((p) => p.id === id));
        items.forEach((p) => p.stock--);
        orders.unshift({
          ...d,
          id: orders.length + 1,
          items: JSON.stringify(items),
          total: items.reduce((s, p) => s + p.price, 0),
          status: "Received",
        });
      } else await api("checkout", { cart, address: d.address });
      cart = [];
      await go("Orders");
      report("Order recorded");
    }
    if (id === "stage") {
      if (preview) orders.find((o) => o.id === +d.id).status = d.status;
      else await api("fulfil", d, true);
      await go("Manage");
      report("Order updated");
    }
  },
});
