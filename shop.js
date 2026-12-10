/* صفحة الزباين: المنيو + السلة + إرسال الطلب */
(function () {
  "use strict";
  var C = PB.C, el = PB.el, money = PB.money;
  var CART_KEY = "planb_cart_v1";

  var state = {
    categories: [],
    items: [],
    info: Object.assign({}, C.defaultInfo),
    active: null,
    cart: loadCart(),          // { itemId: qty }
    view: "cart",              // cart | checkout | success
    lastOrder: null,
    fb: null,
    remote: { cats: null, items: null }
  };

  /* ---------- helpers ---------- */
  function loadCart() {
    try {
      var v = JSON.parse(localStorage.getItem(CART_KEY) || "{}");
      return v && typeof v === "object" ? v : {};
    } catch (e) { return {}; }
  }
  function saveCart() {
    try { localStorage.setItem(CART_KEY, JSON.stringify(state.cart)); } catch (e) {}
  }
  function itemById(id) {
    for (var i = 0; i < state.items.length; i++) if (state.items[i].id === id) return state.items[i];
    return null;
  }
  function cartLines() {
    var lines = [];
    Object.keys(state.cart).forEach(function (id) {
      var it = itemById(id), qty = Number(state.cart[id]) || 0;
      if (!it || it.available === false || qty <= 0) return;
      lines.push({ id: id, name: it.name, price: Number(it.price) || 0, qty: qty });
    });
    return lines;
  }
  function subtotal(lines) {
    return lines.reduce(function (s, l) { return s + l.price * l.qty; }, 0);
  }
  function deliveryFee() { return Math.max(0, Number(state.info.deliveryFee) || 0); }
  function accepting() { return state.info.acceptingOrders !== false; }

  function setQty(id, qty) {
    qty = Math.max(0, Math.min(50, qty | 0));
    if (qty === 0) delete state.cart[id]; else state.cart[id] = qty;
    saveCart();
    renderMenu();
    renderCart();
  }

  function stepper(id, qty, label) {
    return el("div", { class: "stepper", role: "group", "aria-label": "كمية " + label },
      el("button", { type: "button", "aria-label": "زوّد واحد", text: "+", onclick: function () { setQty(id, qty + 1); } }),
      el("output", { text: String(qty), "aria-live": "polite" }),
      el("button", { type: "button", "aria-label": "قلّل واحد", text: "−", onclick: function () { setQty(id, qty - 1); } })
    );
  }

  /* ---------- menu ---------- */
  function useDefaults() {
    state.categories = C.defaultMenu.categories.slice().sort(PB.byOrder);
    state.items = C.defaultMenu.items.slice();
  }

  function applyRemote() {
    if (state.remote.cats === null || state.remote.items === null) return;
    if (state.remote.cats.length === 0) useDefaults();   // لسه المنيو ما اتحمّلش في قاعدة البيانات
    else {
      state.categories = state.remote.cats.slice().sort(PB.byOrder);
      state.items = state.remote.items.slice();
    }
    renderMenu();
    renderCart();
  }

  function renderMenu() {
    var tabs = document.getElementById("tabs");
    var grid = document.getElementById("menuGrid");
    var note = document.getElementById("catNote");
    var cats = state.categories.filter(function (c) {
      return state.items.some(function (i) { return i.categoryId === c.id; });
    });
    if (!cats.length) {
      tabs.textContent = "";
      note.textContent = "";
      grid.textContent = "";
      grid.appendChild(el("div", { class: "empty", text: "المنيو هيتحدّث قريب." }));
      return;
    }
    if (!state.active || !cats.some(function (c) { return c.id === state.active; })) state.active = cats[0].id;

    tabs.textContent = "";
    cats.forEach(function (c) {
      tabs.appendChild(el("button", {
        type: "button", role: "tab", class: "tab", text: c.name,
        "aria-selected": c.id === state.active ? "true" : "false",
        onclick: function () { state.active = c.id; renderMenu(); }
      }));
    });

    var cur = cats.filter(function (c) { return c.id === state.active; })[0];
    note.textContent = cur.note || "";
    note.classList.toggle("hidden", !cur.note);
    var banner = document.getElementById("catBanner");
    var bimg = PB.safeImg(cur.image);
    banner.textContent = "";
    banner.classList.toggle("hidden", !bimg);
    if (bimg) banner.appendChild(el("img", { src: bimg, alt: cur.name }));

    grid.textContent = "";
    state.items
      .filter(function (i) { return i.categoryId === cur.id; })
      .sort(PB.byOrder)
      .forEach(function (it) {
        var off = it.available === false;
        var qty = Number(state.cart[it.id]) || 0;
        var control;
        if (off) control = el("span", { class: "dish__off", text: "مش متاح دلوقتي" });
        else if (!accepting()) control = null;
        else if (qty > 0) control = stepper(it.id, qty, it.name);
        else control = el("button", {
          type: "button", class: "btn btn--primary btn--sm add-btn", text: "أضف",
          "aria-label": "أضف " + it.name + " للسلة",
          onclick: function () { setQty(it.id, 1); PB.toast("اتضاف " + it.name + " للسلة"); }
        });
        var img = PB.safeImg(it.image);
        grid.appendChild(el("div", { class: "dish" + (off ? " dish--off" : "") + (img ? " dish--img" : "") },
          img ? el("img", { class: "dish__img", src: img, alt: it.name, loading: "lazy" }) : null,
          el("div", { class: "dish__body" },
            el("div", { class: "dish__name", text: it.name }),
            el("div", { class: "dish__price" }, PB.num(it.price), el("small", { text: C.currency }))
          ),
          control
        ));
      });
  }

  /* ---------- info ---------- */
  function renderInfo() {
    var info = state.info;
    document.querySelectorAll("[data-if]").forEach(function (n) {
      n.classList.toggle("hidden", !String(info[n.getAttribute("data-if")] || "").trim());
    });
    document.querySelectorAll("[data-text]").forEach(function (n) {
      n.textContent = String(info[n.getAttribute("data-text")] || "");
    });
    var fee = deliveryFee();
    document.getElementById("stripDelivery").textContent = fee > 0 ? "رسوم التوصيل " + money(fee) : "اطلب من الموقع أو واتساب";
    document.getElementById("closedBanner").classList.toggle("hidden", accepting());

    var socials = document.getElementById("socials");
    socials.textContent = "";
    [["facebook", "فيسبوك"], ["instagram", "إنستجرام"], ["tiktok", "تيك توك"]].forEach(function (s) {
      var u = PB.safeUrl(info[s[0]]);
      if (u) socials.appendChild(el("a", { href: u, target: "_blank", rel: "noopener", text: s[1] }));
    });
  }

  /* ---------- cart drawer ---------- */
  function openCart() {
    if (state.view === "success" && cartLines().length) state.view = "cart";
    document.getElementById("overlay").classList.remove("hidden");
    document.getElementById("drawer").classList.remove("hidden");
    document.body.style.overflow = "hidden";
    renderCart();
    document.getElementById("closeCart").focus();
  }
  function closeCart() {
    document.getElementById("overlay").classList.add("hidden");
    document.getElementById("drawer").classList.add("hidden");
    document.body.style.overflow = "";
    if (state.view === "success") state.view = "cart";
  }

  function totalsBlock(lines) {
    var sub = subtotal(lines), fee = deliveryFee();
    return el("div", { class: "totals" },
      el("div", null, el("span", { text: "المجموع" }), el("span", { text: money(sub) })),
      fee > 0 ? el("div", null, el("span", { text: "التوصيل" }), el("span", { text: money(fee) })) : null,
      el("div", { class: "grand" }, el("span", { text: "الإجمالي" }), el("span", { text: money(sub + fee) }))
    );
  }

  function renderCart() {
    var lines = cartLines();
    var count = lines.reduce(function (s, l) { return s + l.qty; }, 0);
    var badge = document.getElementById("cartCount");
    badge.textContent = String(count);
    badge.classList.toggle("hidden", count === 0);
    var bar = document.getElementById("cartBar");
    bar.classList.toggle("hidden", count === 0);
    document.getElementById("cartBarCount").textContent = count + " صنف";
    document.getElementById("cartBarTotal").textContent = money(subtotal(lines));

    var body = document.getElementById("drawerBody");
    var foot = document.getElementById("drawerFoot");
    body.textContent = "";
    foot.textContent = "";

    if (state.view === "success" && state.lastOrder) {
      var o = state.lastOrder;
      body.appendChild(el("div", { class: "success" },
        el("h3", { text: o.code ? "طلبك وصل!" : "خطوة أخيرة" }),
        o.code ? el("div", null, "رقم الطلب: ", el("span", { class: "code", text: "#" + o.code })) : null,
        el("p", { text: o.code
          ? "هنكلمك على " + o.phone + " لتأكيد الطلب. لو حابب تتابع معانا أسرع ابعتلنا على واتساب."
          : "ابعت الرسالة الجاهزة على واتساب عشان طلبك يوصلنا." }),
        el("a", { class: "btn btn--primary", href: o.wa, target: "_blank", rel: "noopener",
          text: o.code ? "تابع الطلب على واتساب" : "ابعت الطلب على واتساب" })
      ));
      foot.appendChild(el("button", { type: "button", class: "btn btn--ghost", text: "رجوع للمنيو", onclick: closeCart }));
      return;
    }

    if (!lines.length) {
      state.view = "cart";
      body.appendChild(el("div", { class: "empty", text: "السلة فاضية. اختار من المنيو." }));
      foot.appendChild(el("a", { class: "btn btn--primary", href: "#menu", text: "روح للمنيو", onclick: closeCart }));
      return;
    }

    if (state.view === "cart") {
      lines.forEach(function (l) {
        body.appendChild(el("div", { class: "line" },
          el("div", null,
            el("div", { class: "line__name", text: l.name }),
            el("div", { class: "line__sub", text: money(l.price) + " × " + l.qty + " = " + money(l.price * l.qty) })
          ),
          stepper(l.id, l.qty, l.name)
        ));
      });
      foot.appendChild(totalsBlock(lines));
      if (!accepting()) foot.appendChild(el("p", { class: "error", text: "مش بنستقبل طلبات أونلاين دلوقتي." }));
      foot.appendChild(el("button", {
        type: "button", class: "btn btn--primary", text: "كمّل الطلب", disabled: !accepting(),
        onclick: function () { state.view = "checkout"; renderCart(); var f = document.getElementById("f-name"); if (f) f.focus(); }
      }));
      return;
    }

    // checkout
    var saved = {};
    try { saved = JSON.parse(localStorage.getItem("planb_customer") || "{}") || {}; } catch (e) {}
    var err = el("p", { class: "error hidden", role: "alert" });
    var submit = el("button", { type: "submit", class: "btn btn--primary", text: "ابعت الطلب" });
    var form = el("form", { class: "form", novalidate: true },
      el("label", { class: "field", for: "f-name" }, "الاسم",
        el("input", { id: "f-name", name: "name", type: "text", required: true, maxlength: "80", autocomplete: "name", value: saved.name || "" })),
      el("label", { class: "field", for: "f-phone" }, "رقم الموبايل",
        el("input", { id: "f-phone", name: "phone", type: "tel", required: true, maxlength: "20", autocomplete: "tel", dir: "ltr", style: "text-align:right", value: saved.phone || "" })),
      el("label", { class: "field", for: "f-address" }, "العنوان بالتفصيل",
        el("textarea", { id: "f-address", name: "address", required: true, maxlength: "400", autocomplete: "street-address", placeholder: "المنطقة، الشارع، رقم العمارة، الدور" })),
      el("label", { class: "field", for: "f-notes" }, el("span", null, "ملاحظات ", el("span", { class: "hint", text: "(اختياري)" })),
        el("textarea", { id: "f-notes", name: "notes", maxlength: "400", placeholder: "مثلًا: من غير بصل، زيادة صوص…" })),
      totalsBlock(lines),
      err,
      submit,
      el("button", { type: "button", class: "btn btn--ghost", text: "رجوع للسلة", onclick: function () { state.view = "cart"; renderCart(); } })
    );
    if (saved.address) form.querySelector("#f-address").value = saved.address;
    form.addEventListener("submit", function (e) { e.preventDefault(); placeOrder(form, submit, err); });
    body.appendChild(form);
  }

  function buildMessage(o) {
    var t = "طلب جديد من موقع Plan B\n";
    if (o.code) t += "رقم الطلب: #" + o.code + "\n";
    t += "الاسم: " + o.customerName + "\nالموبايل: " + o.phone + "\nالعنوان: " + o.address + "\n\n";
    o.items.forEach(function (l) { t += l.qty + " × " + l.name + " = " + money(l.price * l.qty) + "\n"; });
    t += "\nالمجموع: " + money(o.subtotal);
    if (o.deliveryFee > 0) t += "\nالتوصيل: " + money(o.deliveryFee);
    t += "\nالإجمالي: " + money(o.total);
    if (o.notes) t += "\nملاحظات: " + o.notes;
    return t;
  }

  function placeOrder(form, submit, err) {
    err.classList.add("hidden");
    var name = form.elements["name"].value.trim();
    var phone = form.elements["phone"].value.trim();
    var address = form.elements["address"].value.trim();
    var notes = form.elements["notes"].value.trim();
    var digits = phone.replace(/\D/g, "");
    if (!name) return showErr(err, "اكتب اسمك.", form.elements["name"]);
    if (digits.length < 8 || digits.length > 15) return showErr(err, "رقم الموبايل مش مظبوط.", form.elements["phone"]);
    if (!address) return showErr(err, "اكتب العنوان عشان التوصيل.", form.elements["address"]);
    var lines = cartLines();
    if (!lines.length) { state.view = "cart"; renderCart(); return; }
    try { localStorage.setItem("planb_customer", JSON.stringify({ name: name, phone: phone, address: address })); } catch (e) {}

    var sub = subtotal(lines), fee = deliveryFee();
    var order = {
      customerName: name, phone: phone, address: address, notes: notes,
      items: lines.map(function (l) { return { id: l.id, name: l.name, price: l.price, qty: l.qty }; }),
      subtotal: sub, deliveryFee: fee, total: sub + fee, status: "new"
    };

    function done(code) {
      order.code = code || "";
      state.lastOrder = { code: order.code, phone: phone, wa: PB.waLink(buildMessage(order)) };
      state.cart = {};
      saveCart();
      state.view = "success";
      renderMenu();
      renderCart();
    }

    if (!state.fb) {
      // من غير قاعدة بيانات: الطلب يتبعت على واتساب مباشرة
      done("");
      window.open(state.lastOrder.wa, "_blank", "noopener");
      return;
    }

    submit.disabled = true;
    submit.textContent = "جاري الإرسال…";
    var fs = state.fb.fs;
    var payload = Object.assign({}, order, { createdAt: fs.serverTimestamp() });
    fs.addDoc(fs.collection(state.fb.db, "orders"), payload).then(function (ref) {
      done(PB.orderCode(ref.id));
    }).catch(function (e) {
      console.error(e);
      submit.disabled = false;
      submit.textContent = "ابعت الطلب";
      showErr(err, "حصلت مشكلة في الإرسال. جرّب تاني، أو ابعت الطلب على واتساب.");
      if (!form.querySelector("[data-wa-fallback]")) {
        err.after(el("a", { "data-wa-fallback": true, class: "btn btn--ghost", href: PB.waLink(buildMessage(order)), target: "_blank", rel: "noopener", text: "ابعت على واتساب بدل كده" }));
      }
    });
  }

  function showErr(box, msg, field) {
    box.textContent = msg;
    box.classList.remove("hidden");
    if (field) field.focus();
  }

  /* ---------- start ---------- */
  function wireStatic() {
    document.getElementById("year").textContent = String(new Date().getFullYear());
    document.querySelectorAll("[data-wa]").forEach(function (a) { a.href = PB.waLink(""); });
    document.querySelectorAll("[data-tel]").forEach(function (a) {
      a.href = "tel:+" + String(C.whatsapp).replace(/\D/g, "");
      if (a.textContent.trim().charAt(0) === "+") a.textContent = C.phoneDisplay || ("+" + C.whatsapp);
    });
    document.querySelectorAll("[data-open-cart]").forEach(function (b) { b.addEventListener("click", openCart); });
    document.getElementById("closeCart").addEventListener("click", closeCart);
    document.getElementById("overlay").addEventListener("click", closeCart);
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && !document.getElementById("drawer").classList.contains("hidden")) closeCart();
    });
  }

  wireStatic();
  renderInfo();
  renderCart();

  if (!PB.configured()) {
    useDefaults();
    renderMenu();
    renderCart();
    return;
  }

  var timer = setTimeout(function () {
    if (state.remote.cats === null || state.remote.items === null) { useDefaults(); renderMenu(); renderCart(); }
  }, 10000);

  PB.firebase(false).then(function (fb) {
    state.fb = fb;
    var fs = fb.fs, db = fb.db;
    fs.onSnapshot(fs.collection(db, "categories"), function (snap) {
      state.remote.cats = snap.docs.map(function (d) { return Object.assign({}, d.data(), { id: d.id }); });
      if (state.remote.items !== null) clearTimeout(timer);
      applyRemote();
    }, function (e) { console.error(e); useDefaults(); renderMenu(); });
    fs.onSnapshot(fs.collection(db, "menu"), function (snap) {
      state.remote.items = snap.docs.map(function (d) { return Object.assign({}, d.data(), { id: d.id }); });
      if (state.remote.cats !== null) clearTimeout(timer);
      applyRemote();
    }, function (e) { console.error(e); useDefaults(); renderMenu(); });
    fs.onSnapshot(fs.doc(db, "settings", "info"), function (snap) {
      state.info = Object.assign({}, C.defaultInfo, snap.exists() ? snap.data() : {});
      renderInfo();
      renderMenu();
      renderCart();
    }, function (e) { console.error(e); });
  }).catch(function (e) {
    console.error("Firebase load failed", e);
    state.fb = null;
    useDefaults();
    renderMenu();
    renderCart();
  });
})();
