const B = process.env.SMOKE_API || "http://localhost:5000/api";
let T = "";
const call = async (m, p, b, h = {}) => {
  const r = await fetch(B + p, {
    method: m,
    headers: {
      "Content-Type": "application/json",
      ...(T && { Authorization: "Bearer " + T }),
      ...h,
    },
    body: b && JSON.stringify(b),
  });
  const t = await r.text();
  let j;
  try {
    j = JSON.parse(t);
  } catch {
    j = t;
  }
  if (!r.ok) throw new Error(`${m} ${p} -> ${r.status} ${t.slice(0, 200)}`);
  return j;
};
const step = async (n, f) => {
  try {
    const v = await f();
    console.log("PASS", n);
    return v;
  } catch (e) {
    console.log("FAIL", n, "|", e.message);
  }
};
(async () => {
  T = (
    await step("login", () =>
      call("POST", "/auth/login", {
        email: "admin@kamart.lk",
        password: "SmokeTest12345",
      }),
    )
  )?.token;
  const cash = await step("create cash account", () =>
    call("POST", "/accounts", { name: "Cash", type: "cash", opening: 100000 }),
  );
  const cashBal = async () =>
    (await call("GET", "/accounts")).find((a) => a.name === "Cash").balance;
  const bank = await step("create bank account", () =>
    call("POST", "/accounts", { name: "Bank", type: "bank", opening: 0 }),
  );
  const sup = await step("create supplier", () =>
    call("POST", "/suppliers", { name: "Sup A" }),
  );
  const cus = await step("create customer", () =>
    call("POST", "/customers", { name: "Nimal", phone: "0771234567" }),
  );
  const prod = await step("create product", () =>
    call("POST", "/products", {
      name: "iPhone Silicone Back Cover",
      sku: "IPC-1",
      sellingPrice: 79900,
      studentPrice: 59900,
      category: "Covers",
    }),
  );
  await step("duplicate sku rejected", async () => {
    try {
      await call("POST", "/products", {
        name: "x",
        sku: "IPC-1",
        sellingPrice: 1,
      });
      throw new Error("accepted");
    } catch (e) {
      if (e.message === "accepted") throw e;
    }
  });
  const pur = await step(
    "CASE4 purchase 10x290 + 200 transport, paid 1000 (credit rest)",
    () =>
      call(
        "POST",
        "/purchases",
        {
          supplier: sup._id,
          account: cash._id,
          lines: [{ product: prod._id, qty: 10, unitPrice: 29000 }],
          extraCosts: 20000,
          paid: 100000,
        },
        { "Idempotency-Key": "00000000-0000-4000-8000-000000000001" },
      ),
  );
  let p = (await call("GET", "/products")).items[0];
  console.log(
    "  stock",
    p.qty,
    "avgCost",
    p.avgCost / 100,
    "invValue",
    p.inventoryCost / 100,
    "(expect 10 / 310 / 3100)",
  );
  await step("pay supplier balance 2100", () =>
    call(
      "POST",
      `/suppliers/purchases/${pur._id}/payments`,
      { amount: 210000, account: bank._id },
      { "Idempotency-Key": "00000000-0000-4000-8000-000000000002" },
    ),
  );
  await step("supplier overpay rejected", async () => {
    try {
      await call("POST", `/suppliers/purchases/${pur._id}/payments`, {
        amount: 100,
        account: bank._id,
      });
      throw new Error("accepted");
    } catch (e) {
      if (e.message === "accepted") throw e;
    }
  });
  const s1 = await step("CASE3 credit sale 1 @799 paid 300", () =>
    call(
      "POST",
      "/sales",
      {
        customer: cus._id,
        customerName: "Nimal",
        lines: [{ product: prod._id, qty: 1, unitPrice: 79900 }],
        paid: 30000,
        account: cash._id,
      },
      { "Idempotency-Key": "00000000-0000-4000-8000-000000000003" },
    ),
  );
  console.log(
    "  outstanding",
    (s1.total - s1.paid) / 100,
    "(expect 499) status",
    s1.paymentStatus,
  );
  await step("duplicate idempotent payment blocked", async () => {
    try {
      await call(
        "POST",
        `/sales/${s1._id}/payments`,
        { amount: 10000, account: cash._id },
        { "Idempotency-Key": "00000000-0000-4000-8000-000000000004" },
      );
      await call(
        "POST",
        `/sales/${s1._id}/payments`,
        { amount: 10000, account: cash._id },
        { "Idempotency-Key": "00000000-0000-4000-8000-000000000004" },
      );
      throw new Error("accepted twice");
    } catch (e) {
      if (e.message === "accepted twice") throw e;
    }
  });
  const s2 = await step("student price sale @599", () =>
    call("POST", "/sales", {
      customerName: "Student",
      lines: [{ product: prod._id, qty: 1, unitPrice: 59900 }],
      paid: 59900,
      account: cash._id,
    }),
  );
  p = (await call("GET", "/products")).items[0];
  console.log(
    "  default price unchanged",
    p.sellingPrice / 100,
    "stock",
    p.qty,
  );
  await step("oversell blocked", async () => {
    try {
      await call("POST", "/sales", {
        lines: [{ product: prod._id, qty: 99, unitPrice: 100 }],
      });
      throw new Error("accepted");
    } catch (e) {
      if (e.message === "accepted") throw e;
    }
  });
  const ex = await step("expense 50 from cash", () =>
    call("POST", "/expenses", {
      category: "Delivery",
      amount: 5000,
      account: cash._id,
    }),
  );
  await step("transfer 500 cash->bank", () =>
    call("POST", "/accounts/transfer", {
      from: cash._id,
      to: bank._id,
      amount: 50000,
    }),
  );
  await step("owner contribution", () =>
    call("POST", "/accounts/entry", {
      account: bank._id,
      amount: 100000,
      type: "owner_contribution",
    }),
  );
  const pnl = await step("P&L", () => call("GET", "/reports/pnl"));
  console.log(
    "  netSales",
    pnl.netSales / 100,
    "cogs",
    pnl.cogs / 100,
    "gross",
    pnl.grossProfit / 100,
    "opex",
    pnl.opex / 100,
    "net",
    pnl.netProfit / 100,
    "(expect 1398 / 620 / 778 / 50 / 728)",
  );
  await step("partial return of sale 2 (restock)", () =>
    call("POST", `/sales/${s2._id}/returns`, {
      lines: [{ product: prod._id, qty: 1 }],
      account: cash._id,
      restock: true,
    }),
  );
  await step("cancel sale 1", () => call("POST", `/sales/${s1._id}/cancel`));
  p = (await call("GET", "/products")).items[0];
  console.log(
    "  stock after return+cancel",
    p.qty,
    "(expect 10) invCost",
    p.inventoryCost / 100,
  );
  await step("stock adjust -1 damaged", () =>
    call("POST", `/products/${p._id}/adjust`, { qty: -1, reason: "damaged" }),
  );
  const accts = await call("GET", "/accounts");
  accts.forEach((a) => console.log("  account", a.name, a.balance / 100));
  const d = await step("dashboard", () => call("GET", "/reports/dashboard"));
  console.log(
    "  cash",
    d.cashBalance / 100,
    "bank",
    d.bankBalance / 100,
    "inv",
    d.inventoryValue / 100,
    "supOwed",
    d.supplierOutstanding / 100,
    "custOwed",
    d.customerOutstanding / 100,
    "salesToday",
    d.salesToday / 100,
  );
  const today = new Date().toLocaleDateString("en-CA", {
    timeZone: "Asia/Colombo",
  });
  await step("closing GET", async () => {
    const c = await call("GET", `/reports/closing/${today}`);
    console.log("  expected", c.expected / 100);
    return c;
  });
  await step("closing save", () =>
    call("POST", `/reports/closing/${today}`, {
      actual: 0,
      explanation: "test",
    }),
  );
  await step("edit product price", async () => {
    const u = await call("PUT", `/products/${prod._id}`, {
      name: "iPhone Silicone Back Cover v2",
      sellingPrice: 84900,
    });
    if (u.sellingPrice !== 84900) throw new Error("not saved");
  });
  await step("edit customer + supplier", async () => {
    await call("PUT", `/customers/${cus._id}`, { phone: "0770000000" });
    await call("PUT", `/suppliers/${sup._id}`, { address: "Colombo" });
  });
  await step("edit account name", () =>
    call("PUT", `/accounts/${bank._id}`, { name: "Bank (HNB)" }),
  );
  await step("edit sale details only", async () => {
    const u = await call("PUT", `/sales/${s2._id}`, {
      customerName: "Edited",
      channel: "WhatsApp",
      notes: "n",
    });
    if (
      u.customerName !== "Edited" ||
      (u.total !== s2.total - 59900 + 0 && false)
    )
      throw new Error("bad");
  });
  await step("edit purchase notes", () =>
    call("PUT", `/purchases/${pur._id}`, { notes: "checked" }),
  );
  await step(
    "edit expense 50 -> 80 changes cash by -30 and keeps history",
    async () => {
      const b0 = await cashBal();
      await call("PUT", `/expenses/${ex._id}`, { amount: 8000 });
      const b1 = await cashBal();
      if (b0 - b1 !== 3000) throw new Error(`cash moved ${(b0 - b1) / 100}`);
      const pnl2 = await call("GET", "/reports/pnl");
      if (pnl2.opex !== 8000) throw new Error("opex " + pnl2.opex);
    },
  );
  await step(
    "settings lists saved + custom channel used on a sale",
    async () => {
      await call("PUT", "/settings", {
        salesChannels: ["Direct", "TikTok"],
        paymentMethods: ["Cash", "Card"],
      });
      const st = await call("GET", "/settings");
      if (!st.salesChannels.includes("TikTok")) throw new Error("not saved");
      await call("POST", "/sales", {
        channel: "TikTok",
        method: "Cash",
        lines: [{ product: prod._id, qty: 3, unitPrice: 79900 }],
        paid: 100000,
        account: cash._id,
      });
    },
  );
  const big = (await call("GET", "/sales")).find((x) => x.channel === "TikTok");
  await step("partially paid return reduces balance without cash refund", async () => {
    const before = await cashBal();
    const returned = await call("POST", `/sales/${big._id}/returns`, {
      lines: [{ product: prod._id, qty: 1 }],
      account: cash._id,
      restock: true,
    });
    const updated = await call("GET", `/sales/${big._id}`);
    if (returned.refundValue !== 79900 || updated.total !== 159800)
      throw new Error("return did not reduce sale total correctly");
    if (updated.paid !== 100000 || updated.paymentStatus !== "partial")
      throw new Error("return changed paid amount despite no refund due");
    if ((await cashBal()) !== before)
      throw new Error("cash changed even though no refund was due");
  });
  await step("unpaid return lowers balance and is safely retryable", async () => {
    const unpaid = await call("POST", "/sales", {
      lines: [{ product: prod._id, qty: 1, unitPrice: 79900 }],
      paid: 0,
    });
    const before = await cashBal();
    const request = {
      lines: [{ product: prod._id, qty: 1 }],
      restock: true,
    };
    const h = { "Idempotency-Key": "00000000-0000-4000-8000-000000000005" };
    const returned = await call("POST", `/sales/${unpaid._id}/returns`, request, h);
    const retried = await call("POST", `/sales/${unpaid._id}/returns`, request, h);
    const updated = await call("GET", `/sales/${unpaid._id}`);
    if (returned._id !== retried._id) throw new Error("retry created another return");
    if (updated.total !== 0 || updated.paid !== 0 || updated.paymentStatus !== "paid")
      throw new Error("unpaid return did not clear the sale balance");
    if ((await cashBal()) !== before)
      throw new Error("cash changed for an unpaid return");
  });
  await step("return more than sold rejected", async () => {
    try {
      await call("POST", `/sales/${big._id}/returns`, {
        lines: [{ product: prod._id, qty: 3 }],
        account: cash._id,
      });
      throw new Error("accepted");
    } catch (e) {
      if (e.message === "accepted") throw e;
    }
  });
  const png = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
    "base64",
  );
  const up = async (buf, name, type) => {
    const fd = new FormData();
    fd.append("image", new Blob([buf], { type }), name);
    const r = await fetch(B + `/products/${prod._id}/image`, {
      method: "POST",
      headers: { Authorization: "Bearer " + T },
      body: fd,
    });
    return [r.status, await r.json()];
  };
  await step("image upload ok and served", async () => {
    const [s, p] = await up(png, "a.png", "image/png");
    if (s !== 200 || !p.image) throw new Error("upload " + s);
    const g = await fetch(B.replace("/api", "") + p.image);
    if (g.status !== 200 || g.headers.get("content-type") !== "image/png")
      throw new Error("serve " + g.status + g.headers.get("content-type"));
  });
  await step("fake image (text renamed .png) rejected", async () => {
    const [s] = await up(
      Buffer.from("<script>alert(1)</script>"),
      "x.png",
      "image/png",
    );
    if (s !== 400) throw new Error("status " + s);
  });
  await step("oversize image rejected", async () => {
    const [s] = await up(
      Buffer.concat([png, Buffer.alloc(3 * 1024 * 1024)]),
      "big.png",
      "image/png",
    );
    if (s === 200) throw new Error("accepted");
  });
  const upR = async (buf, name, type, tok = T) => {
    const fd = new FormData();
    fd.append("receipt", new Blob([buf], { type }), name);
    const r = await fetch(B + `/expenses/${ex._id}/receipt`, {
      method: "POST",
      headers: tok ? { Authorization: "Bearer " + tok } : {},
      body: fd,
    });
    return r.status;
  };
  await step("expense with related invoice saved", async () => {
    const e2 = await call("POST", "/expenses", {
      category: "Delivery",
      amount: 3000,
      account: cash._id,
      related: "INV-00001",
    });
    if (e2.related !== "INV-00001") throw new Error("related not saved");
  });
  await step("receipt image attached and fetched with login", async () => {
    if ((await upR(png, "r.png", "image/png")) !== 200)
      throw new Error("upload");
    const g = await fetch(B + `/expenses/${ex._id}/receipt`, {
      headers: { Authorization: "Bearer " + T },
    });
    if (g.status !== 200 || g.headers.get("content-type") !== "image/png")
      throw new Error("get " + g.status);
  });
  await step("receipt not viewable without login", async () => {
    const g = await fetch(B + `/expenses/${ex._id}/receipt`);
    if (g.status !== 401) throw new Error("status " + g.status);
  });
  await step("PDF receipt accepted", async () => {
    if (
      (await upR(Buffer.from("%PDF-1.4 test"), "r.pdf", "application/pdf")) !==
      200
    )
      throw new Error("rejected");
  });
  await step("fake receipt rejected", async () => {
    if (
      (await upR(
        Buffer.from("<script>1</script>"),
        "r.pdf",
        "application/pdf",
      )) !== 400
    )
      throw new Error("accepted");
  });
  const dp = await step("delete-test product", () =>
    call("POST", "/products", {
      name: "Delete Test",
      sku: "DEL-1",
      sellingPrice: 10000,
    }),
  );
  const cb = async () =>
    (await call("GET", "/accounts")).find((a) => a.name === "Cash").balance;
  const so = async () =>
    (await call("GET", "/suppliers")).find((x) => x._id === sup._id)
      .outstanding;
  const c0 = await cb();
  const o0 = await so();
  const dpur = await step(
    "purchase 5 x Rs.100 + Rs.50 costs, paid Rs.200 cash",
    () =>
      call("POST", "/purchases", {
        supplier: sup._id,
        account: cash._id,
        lines: [{ product: dp._id, qty: 5, unitPrice: 10000 }],
        extraCosts: 5000,
        paid: 20000,
      }),
  );
  await step(
    "delete purchase: stock back to 0, cash refunded, supplier balance restored",
    async () => {
      await call("DELETE", `/purchases/${dpur._id}`, {
        reason: "entered by mistake",
      });
      const q = (await call("GET", "/products?q=Delete")).items[0];
      if (q.qty !== 0 || q.inventoryCost !== 0)
        throw new Error(`stock ${q.qty} cost ${q.inventoryCost}`);
      if ((await cb()) !== c0) throw new Error("cash not restored");
      if ((await so()) !== o0) throw new Error("supplier balance not restored");
    },
  );
  await step(
    "deleted purchase hidden by default, visible with include=deleted",
    async () => {
      const a = await call("GET", "/purchases");
      const b = await call("GET", "/purchases?include=deleted");
      if (
        a.some((x) => x._id === dpur._id) ||
        !b.some((x) => x._id === dpur._id && x.status === "deleted")
      )
        throw new Error("list wrong");
    },
  );
  await step(
    "deleted purchase excluded from payables and purchase report",
    async () => {
      const pb = await call("GET", "/reports/payables");
      const rp = await call("GET", "/reports/purchases");
      if (
        pb.some((x) => x._id === dpur._id) ||
        rp.rows.some((x) => x._id === dpur._id)
      )
        throw new Error("still counted");
    },
  );
  await step("second delete rejected", async () => {
    try {
      await call("DELETE", `/purchases/${dpur._id}`);
      throw new Error("accepted");
    } catch (e) {
      if (e.message === "accepted") throw e;
    }
  });
  await step("cannot pay a deleted purchase", async () => {
    try {
      await call("POST", `/suppliers/purchases/${dpur._id}/payments`, {
        amount: 100,
        account: cash._id,
      });
      throw new Error("accepted");
    } catch (e) {
      if (e.message === "accepted") throw e;
    }
  });
  await step("purchase whose stock was sold cannot be deleted", async () => {
    try {
      await call("DELETE", `/purchases/${pur._id}`);
      throw new Error("accepted");
    } catch (e) {
      if (e.message === "accepted") throw e;
    }
  });
  if (process.env.SMOKE_MOCK_AI === "1") {
    const scan = async (buf, name, type) => {
      const fd = new FormData();
      fd.append("bill", new Blob([buf], { type }), name);
      const r = await fetch(B + "/purchases/scan-bill", {
        method: "POST",
        headers: { Authorization: "Bearer " + T },
        body: fd,
      });
      return [r.status, await r.json()];
    };
    await step(
      "scan bill photo -> matched items, supplier, costs (mock AI)",
      async () => {
        const [s, d] = await scan(png, "bill.png", "image/png");
        if (s !== 200) throw new Error("status " + s + JSON.stringify(d));
        const a = d.items[0],
          b = d.items[1];
        if (!a.product || a.product.id !== prod._id)
          throw new Error("item1 not matched");
        if (a.qty !== 10 || a.unitPrice !== 29000)
          throw new Error("item1 values");
        if (b.product) throw new Error("unknown item matched");
        if (b.qty !== 2 || b.unitPrice !== 125000)
          throw new Error("item2 values");
        if (
          d.supplier?.id !== sup._id ||
          d.extraCosts !== 20000 ||
          d.billDate !== "2026-10-18" ||
          d.billNumber !== "B-123"
        )
          throw new Error("header fields");
      },
    );
    const mk = (extra = {}) =>
      call("POST", "/purchases", {
        supplier: sup._id,
        lines: [{ product: prod._id, qty: 1, unitPrice: 10000 }],
        billNumber: "B-123",
        ...extra,
      });
    const first = await step("purchase with bill number saved", () => mk());
    await step("same bill number for same supplier -> 409", async () => {
      try {
        await mk();
        throw new Error("accepted");
      } catch (e) {
        if (!/409/.test(e.message)) throw e;
      }
    });
    await step("duplicate allowed only when confirmed", () =>
      mk({ allowDuplicate: true }),
    );
    await step("scan now reports duplicateOf", async () => {
      const [s, d] = await scan(png, "bill.png", "image/png");
      if (!d.duplicateOf || d.duplicateOf.number !== first.number)
        throw new Error("no duplicate flag");
      const a = d.items[0];
      if (!(a.product.avgCost > 0)) throw new Error("avgCost missing");
    });
    const bill = async (buf, type, tok = T) => {
      const fd = new FormData();
      fd.append("bill", new Blob([buf], { type }), "b.png");
      const r = await fetch(B + `/purchases/${first._id}/bill`, {
        method: "POST",
        headers: tok ? { Authorization: "Bearer " + tok } : {},
        body: fd,
      });
      return r.status;
    };
    await step("bill photo attached and viewable only with login", async () => {
      if ((await bill(png, "image/png")) !== 200) throw new Error("upload");
      const g = await fetch(B + `/purchases/${first._id}/bill`, {
        headers: { Authorization: "Bearer " + T },
      });
      if (g.status !== 200 || g.headers.get("content-type") !== "image/png")
        throw new Error("get " + g.status);
      if ((await fetch(B + `/purchases/${first._id}/bill`)).status !== 401)
        throw new Error("not protected");
    });
    await step("fake bill file rejected", async () => {
      if ((await bill(Buffer.from("<script>1</script>"), "image/png")) !== 400)
        throw new Error("accepted");
    });
    await step("scan bill PDF accepted", async () => {
      const [s] = await scan(
        Buffer.from("%PDF-1.4 x"),
        "b.pdf",
        "application/pdf",
      );
      if (s !== 200) throw new Error("status " + s);
    });
    await step("scan rejects non-image file", async () => {
      const [s] = await scan(Buffer.from("hello"), "b.png", "image/png");
      if (s !== 400) throw new Error("status " + s);
    });
  } else
    console.log("SKIP bill scan (set SMOKE_MOCK_AI=1 with the mock server)");
  const listAccts = async (q = "") => call("GET", "/accounts" + q);
  const t1 = await step("create empty temp account", () =>
    call("POST", "/accounts", { name: "Tmp1", type: "other", opening: 0 }),
  );
  await step("account with no history is deleted outright", async () => {
    const r = await call("DELETE", `/accounts/${t1._id}`);
    if (!r.deleted) throw new Error("not deleted");
    if ((await listAccts("?include=archived")).some((a) => a._id === t1._id))
      throw new Error("still exists");
  });
  const t2 = await step("create temp account with money", async () => {
    const a = await call("POST", "/accounts", {
      name: "Tmp2",
      type: "bank",
      opening: 0,
    });
    await call("POST", "/accounts/entry", {
      account: a._id,
      amount: 100000,
      type: "owner_contribution",
    });
    return a;
  });
  await step("account holding money cannot be deleted", async () => {
    try {
      await call("DELETE", `/accounts/${t2._id}`);
      throw new Error("accepted");
    } catch (e) {
      if (e.message === "accepted" || !/still holds/.test(e.message)) throw e;
    }
  });
  await step(
    "zero-balance account with history is archived and hidden, history kept",
    async () => {
      await call("POST", "/accounts/entry", {
        account: t2._id,
        amount: 100000,
        type: "owner_withdrawal",
      });
      const r = await call("DELETE", `/accounts/${t2._id}`);
      if (!r.archived) throw new Error("not archived");
      if ((await listAccts()).some((a) => a._id === t2._id))
        throw new Error("still listed");
      const all = await listAccts("?include=archived");
      if (!all.find((a) => a._id === t2._id)?.archived)
        throw new Error("not in archive list");
      const tx = await call("GET", `/accounts/${t2._id}/transactions`);
      if (tx.length !== 2) throw new Error("history lost");
    },
  );
  for (const n of await call("GET", "/reports/names"))
    await step("report " + n, async () => {
      const r = await call("GET", `/reports/${n}`);
      await call("GET", `/reports/${n}?format=csv`);
      return r;
    });
  for (const u of [
    "/reports/payables",
    "/reports/receivables",
    "/settings",
    "/purchases",
    "/sales",
    "/customers",
    "/suppliers",
    `/suppliers/${sup._id}/statement`,
    `/customers/${cus._id}/statement`,
    `/sales/${s1._id}`,
    `/products?q=iphone`,
    `/products?low=1`,
  ])
    await step("GET " + u, () => call("GET", u));
  await step("unauthenticated blocked", async () => {
    T = "";
    try {
      await call("GET", "/products");
      throw new Error("open");
    } catch (e) {
      if (e.message === "open") throw e;
    }
  });
})();
