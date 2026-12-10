/* لوحة الإدارة: الطلبات + المنيو والأسعار + بيانات المحل */
(function () {
  "use strict";
  var C = PB.C, el = PB.el, money = PB.money;
  var $ = function (id) { return document.getElementById(id); };

  var STATUSES = {
    "new":        { label: "جديد",        next: "preparing",  nextLabel: "ابدأ التحضير" },
    "preparing":  { label: "تحت التحضير", next: "delivering", nextLabel: "خرج للتوصيل" },
    "delivering": { label: "في الطريق",   next: "done",       nextLabel: "اتسلّم" },
    "done":       { label: "اتسلّم" },
    "cancelled":  { label: "ملغي" }
  };
  var FILTERS = [
    { id: "active", label: "الشغالة", test: function (s) { return s === "new" || s === "preparing" || s === "delivering"; } },
    { id: "new", label: "جديد" },
    { id: "preparing", label: "تحت التحضير" },
    { id: "delivering", label: "في الطريق" },
    { id: "done", label: "اتسلّم" },
    { id: "cancelled", label: "ملغي" },
    { id: "all", label: "الكل", test: function () { return true; } }
  ];

  var S = {
    fb: null, user: null, unsubs: [],
    orders: [], seen: null, filter: "active",
    cats: null, items: null, menuDirty: false,
    info: null, settingsLoaded: false,
    audio: null
  };

  /* ---------- auth ---------- */
  if (!PB.configured()) { $("setupNotice").classList.remove("hidden"); return; }

  PB.firebase(true).then(function (fb) {
    S.fb = fb;
    fb.authMod.onAuthStateChanged(fb.auth, function (user) {
      stopAll();
      S.user = user;
      if (user) startApp(); else showLogin();
    });
  }).catch(function (e) {
    console.error(e);
    $("setupNotice").classList.remove("hidden");
    $("setupNotice").querySelector("p").textContent = "مقدرناش نوصل لـ Firebase. اتأكد من بيانات config.js ومن النت.";
  });

  function showLogin() {
    $("app").classList.add("hidden");
    $("userBox").classList.add("hidden");
    $("loginBox").classList.remove("hidden");
  }

  $("loginBtn").addEventListener("click", function () {
    unlockAudio();
    var btn = $("loginBtn"), err = $("loginErr");
    err.classList.add("hidden");
    btn.disabled = true;
    var A = S.fb.authMod;
    var provider = new A.GoogleAuthProvider();
    provider.setCustomParameters({ prompt: "select_account" });
    A.signInWithPopup(S.fb.auth, provider)
      .then(function (res) {
        var allowed = String(C.adminEmail || "").toLowerCase();
        if (allowed && String(res.user.email || "").toLowerCase() !== allowed) {
          err.textContent = "الحساب ده (" + res.user.email + ") مش مسموح له يدخل الإدارة.";
          err.classList.remove("hidden");
          return A.signOut(S.fb.auth);
        }
      })
      .catch(function (e2) {
        console.error(e2);
        if (e2 && (e2.code === "auth/popup-closed-by-user" || e2.code === "auth/cancelled-popup-request")) return;
        err.textContent = e2 && e2.code === "auth/unauthorized-domain"
          ? "الدومين ده لسه مش مضاف في Firebase (Authentication › Settings › Authorized domains)."
          : (e2 && e2.code === "auth/popup-blocked" ? "المتصفح منع نافذة الدخول. اسمح بالنوافذ المنبثقة وجرّب تاني." : "مقدرناش ندخل. جرّب تاني.");
        err.classList.remove("hidden");
      })
      .then(function () { btn.disabled = false; });
  });

  $("logout").addEventListener("click", function () { S.fb.authMod.signOut(S.fb.auth); });

  function stopAll() {
    S.unsubs.forEach(function (u) { try { u(); } catch (e) {} });
    S.unsubs = [];
    S.orders = []; S.seen = null; S.cats = null; S.items = null; S.info = null; S.settingsLoaded = false;
  }

  function denied(e) {
    console.error(e);
    if (e && e.code === "permission-denied") {
      PB.toast("الحساب ده مش مسموح له يدخل الإدارة", "error");
      S.fb.authMod.signOut(S.fb.auth);
    } else PB.toast("حصلت مشكلة في الاتصال", "error");
  }

  /* ---------- app ---------- */
  function startApp() {
    $("loginBox").classList.add("hidden");
    $("app").classList.remove("hidden");
    $("userBox").classList.remove("hidden");
    $("userEmail").textContent = S.user.email || "";
    var fs = S.fb.fs, db = S.fb.db;

    var q = fs.query(fs.collection(db, "orders"), fs.orderBy("createdAt", "desc"), fs.limit(300));
    S.unsubs.push(fs.onSnapshot(q, function (snap) {
      S.orders = snap.docs.map(function (d) { return Object.assign({}, d.data(), { id: d.id }); });
      detectNew();
      renderOrders();
    }, denied));

    S.unsubs.push(fs.onSnapshot(fs.collection(db, "categories"), function (snap) {
      S.cats = snap.docs.map(function (d) { return Object.assign({}, d.data(), { id: d.id }); }).sort(PB.byOrder);
      renderMenuSoon();
    }, denied));
    S.unsubs.push(fs.onSnapshot(fs.collection(db, "menu"), function (snap) {
      S.items = snap.docs.map(function (d) { return Object.assign({}, d.data(), { id: d.id }); }).sort(PB.byOrder);
      renderMenuSoon();
    }, denied));
    S.unsubs.push(fs.onSnapshot(fs.doc(db, "settings", "info"), function (snap) {
      S.info = Object.assign({}, C.defaultInfo, snap.exists() ? snap.data() : {});
      if (!S.settingsLoaded || !$("settingsForm").contains(document.activeElement)) fillSettings();
      S.settingsLoaded = true;
    }, denied));
  }

  // tabs
  document.querySelectorAll(".admin-tabs .tab").forEach(function (t) {
    t.addEventListener("click", function () {
      document.querySelectorAll(".admin-tabs .tab").forEach(function (x) { x.setAttribute("aria-selected", x === t ? "true" : "false"); });
      ["orders", "menu", "settings"].forEach(function (p) { $("panel-" + p).classList.toggle("hidden", p !== t.getAttribute("data-panel")); });
    });
  });

  /* ---------- orders ---------- */
  function unlockAudio() {
    try {
      if (!S.audio) S.audio = new (window.AudioContext || window.webkitAudioContext)();
      if (S.audio.state === "suspended") S.audio.resume();
    } catch (e) {}
  }
  document.addEventListener("click", unlockAudio, { once: true });

  function beep() {
    try {
      var ctx = S.audio; if (!ctx) return;
      [0, 0.25].forEach(function (t0) {
        var o = ctx.createOscillator(), g = ctx.createGain();
        o.type = "sine"; o.frequency.value = 880;
        g.gain.setValueAtTime(0.0001, ctx.currentTime + t0);
        g.gain.exponentialRampToValueAtTime(0.3, ctx.currentTime + t0 + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + t0 + 0.2);
        o.connect(g); g.connect(ctx.destination);
        o.start(ctx.currentTime + t0); o.stop(ctx.currentTime + t0 + 0.22);
      });
    } catch (e) {}
  }

  function detectNew() {
    var ids = S.orders.map(function (o) { return o.id; });
    if (S.seen === null) { S.seen = new Set(ids); }
    else {
      var fresh = S.orders.filter(function (o) { return !S.seen.has(o.id) && o.status === "new"; });
      ids.forEach(function (id) { S.seen.add(id); });
      if (fresh.length) {
        beep();
        PB.toast(fresh.length === 1 ? "طلب جديد من " + (fresh[0].customerName || "") : fresh.length + " طلبات جديدة");
      }
    }
    var n = S.orders.filter(function (o) { return o.status === "new"; }).length;
    $("newBadge").textContent = n ? "(" + n + ")" : "";
    document.title = (n ? "(" + n + ") " : "") + "لوحة إدارة Plan B";
  }

  function fmtTime(ts) {
    if (!ts || !ts.toDate) return "دلوقتي";
    return ts.toDate().toLocaleString("ar-EG", { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
  }

  function isToday(ts) {
    if (!ts || !ts.toDate) return true;
    var d = ts.toDate(), n = new Date();
    return d.getFullYear() === n.getFullYear() && d.getMonth() === n.getMonth() && d.getDate() === n.getDate();
  }

  function setStatus(o, status) {
    var fs = S.fb.fs;
    fs.updateDoc(fs.doc(S.fb.db, "orders", o.id), { status: status, updatedAt: fs.serverTimestamp() })
      .then(function () { PB.toast("الطلب #" + PB.orderCode(o.id) + ": " + STATUSES[status].label); })
      .catch(denied);
  }

  function renderOrders() {
    var today = S.orders.filter(function (o) { return isToday(o.createdAt) && o.status !== "cancelled"; });
    var stats = $("stats");
    stats.textContent = "";
    [
      [String(S.orders.filter(function (o) { return o.status === "new"; }).length), "طلبات جديدة مستنية"],
      [String(today.length), "طلبات النهارده"],
      [money(today.reduce(function (s, o) { return s + (Number(o.total) || 0); }, 0)), "مبيعات النهارده"]
    ].forEach(function (s) { stats.appendChild(el("div", { class: "stat" }, el("b", { text: s[0] }), el("span", { text: s[1] }))); });

    var chips = $("chips");
    chips.textContent = "";
    FILTERS.forEach(function (f) {
      var test = f.test || function (s) { return s === f.id; };
      var count = S.orders.filter(function (o) { return test(o.status); }).length;
      chips.appendChild(el("button", {
        type: "button", class: "chip", "aria-pressed": S.filter === f.id ? "true" : "false",
        text: f.label + " (" + count + ")",
        onclick: function () { S.filter = f.id; renderOrders(); }
      }));
    });

    var f = FILTERS.filter(function (x) { return x.id === S.filter; })[0];
    var test = f.test || function (s) { return s === f.id; };
    var list = S.orders.filter(function (o) { return test(o.status); });
    if (S.filter === "active") list = list.slice().reverse(); // الأقدم الأول في الشغال

    var box = $("ordersList");
    box.textContent = "";
    if (!list.length) { box.appendChild(el("div", { class: "empty", text: "مفيش طلبات هنا." })); return; }

    list.forEach(function (o) {
      var st = STATUSES[o.status] || { label: o.status };
      var phoneDigits = String(o.phone || "").replace(/\D/g, "");
      var waNum = phoneDigits.charAt(0) === "0" ? "2" + phoneDigits : phoneDigits; // أرقام مصر المحلية
      var items = Array.isArray(o.items) ? o.items : [];
      box.appendChild(el("article", { class: "order" + (o.status === "new" ? " order--new" : "") },
        el("div", { class: "order__head" },
          el("span", { class: "order__code", text: "#" + PB.orderCode(o.id) }),
          el("span", { class: "badge badge--" + o.status, text: st.label })
        ),
        el("div", { class: "order__meta", text: fmtTime(o.createdAt) }),
        el("div", { class: "order__cust" },
          el("strong", { text: o.customerName || "" }),
          el("div", null,
            el("a", { href: "tel:" + phoneDigits, text: o.phone || "" }), "  ·  ",
            el("a", { href: "https://wa.me/" + waNum, target: "_blank", rel: "noopener", text: "واتساب", style: "color:var(--accent)" })
          ),
          el("span", { text: o.address || "", style: "color:var(--muted)" })
        ),
        el("ul", { class: "order__items" },
          items.map(function (l) {
            return el("li", null,
              el("span", { text: (Number(l.qty) || 0) + " × " + (l.name || "") }),
              el("span", { text: money((Number(l.price) || 0) * (Number(l.qty) || 0)) }));
          }),
          Number(o.deliveryFee) > 0 ? el("li", null, el("span", { text: "التوصيل" }), el("span", { text: money(o.deliveryFee) })) : null,
          el("li", { style: "font-weight:800" }, el("span", { text: "الإجمالي" }), el("span", { text: money(o.total) }))
        ),
        o.notes ? el("div", { class: "order__notes", text: "ملاحظات: " + o.notes }) : null,
        el("div", { class: "order__actions" },
          st.next ? el("button", { type: "button", class: "btn btn--primary btn--sm", text: st.nextLabel, onclick: function () { setStatus(o, st.next); } }) : null,
          (o.status === "new" || o.status === "preparing" || o.status === "delivering")
            ? el("button", { type: "button", class: "btn btn--danger btn--sm", text: "إلغاء", onclick: function () {
                if (window.confirm("تلغي الطلب #" + PB.orderCode(o.id) + "؟")) setStatus(o, "cancelled");
              } })
            : el("button", { type: "button", class: "btn btn--ghost btn--sm", text: "رجّعه جديد", onclick: function () { setStatus(o, "new"); } })
        )
      ));
    });
  }

  /* ---------- menu editor ---------- */
  var menuTimer = null;
  function renderMenuSoon() {
    clearTimeout(menuTimer);
    menuTimer = setTimeout(function () {
      // ما نمسحش اللي بتكتبه وانت بتعدّل
      if ($("menuAdmin").contains(document.activeElement) && document.activeElement.tagName === "INPUT") { S.menuDirty = true; return; }
      renderMenu();
    }, 50);
  }
  $("menuAdmin").addEventListener("focusout", function () {
    setTimeout(function () {
      if (S.menuDirty && !$("menuAdmin").contains(document.activeElement)) { S.menuDirty = false; renderMenu(); }
    }, 0);
  });

  function save(promise, okMsg) {
    return promise.then(function () { PB.toast(okMsg || "تم الحفظ"); }).catch(denied);
  }

  function seedMenu(btn) {
    btn.disabled = true;
    var fs = S.fb.fs, db = S.fb.db, b = fs.writeBatch(db);
    C.defaultMenu.categories.forEach(function (c) {
      b.set(fs.doc(db, "categories", c.id), { name: c.name, note: c.note || "", order: c.order });
    });
    C.defaultMenu.items.forEach(function (i) {
      b.set(fs.doc(db, "menu", i.id), { name: i.name, price: i.price, categoryId: i.categoryId, available: i.available !== false, order: i.order });
    });
    save(b.commit(), "اتحمّل المنيو الأساسي").then(function () { btn.disabled = false; });
  }

  function nextOrder(list) {
    return list.reduce(function (m, x) { return Math.max(m, Number(x.order) || 0); }, 0) + 1;
  }

  function swapOrder(coll, a, b) {
    var fs = S.fb.fs, db = S.fb.db, batch = fs.writeBatch(db);
    var oa = Number(a.order) || 0, ob = Number(b.order) || 0;
    if (oa === ob) ob = oa + 1;
    batch.update(fs.doc(db, coll, a.id), { order: ob });
    batch.update(fs.doc(db, coll, b.id), { order: oa });
    save(batch.commit(), "اتغيّر الترتيب");
  }

  var ARROW_UP = '<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19V5M6 11l6-6 6 6"></path></svg>';
  var ARROW_DOWN = '<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5v14M6 13l6 6 6-6"></path></svg>';
  var TRASH = '<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"></path></svg>';
  function iconBtn(svg, label, onclick, disabled) {
    var b = el("button", { type: "button", class: "icon-btn", "aria-label": label, title: label, onclick: onclick, disabled: !!disabled });
    b.innerHTML = svg; // أيقونة ثابتة من الكود، مش بيانات
    return b;
  }

  function renderMenu() {
    var box = $("menuAdmin");
    if (S.cats === null || S.items === null) return;
    var fs = S.fb.fs, db = S.fb.db;
    box.textContent = "";

    if (!S.cats.length) {
      var seedBtn = el("button", { type: "button", class: "btn btn--primary", text: "حمّل المنيو الأساسي (" + C.defaultMenu.items.length + " صنف)" });
      seedBtn.addEventListener("click", function () { seedMenu(seedBtn); });
      box.appendChild(el("div", { class: "notice", style: "margin:0 0 24px" },
        el("h2", { text: "المنيو لسه فاضي", style: "margin-top:0" }),
        el("p", { text: "دوس هنا عشان تحمّل السندوتشات والبيتزا بالأسعار الحالية، وبعدين عدّل زي ما تحب. أو ابدأ بقسم جديد من تحت." }),
        seedBtn));
    }

    S.cats.forEach(function (c, ci) {
      var items = S.items.filter(function (i) { return i.categoryId === c.id; });
      var nameIn = el("input", { type: "text", value: c.name || "", maxlength: "60" });
      var noteIn = el("input", { type: "text", value: c.note || "", maxlength: "120", placeholder: "مثلًا: حجم واحد وسط" });
      nameIn.addEventListener("change", function () {
        var v = nameIn.value.trim(); if (!v) { nameIn.value = c.name; return; }
        save(fs.updateDoc(fs.doc(db, "categories", c.id), { name: v }));
      });
      noteIn.addEventListener("change", function () {
        save(fs.updateDoc(fs.doc(db, "categories", c.id), { note: noteIn.value.trim() }));
      });

      var card = el("section", { class: "cat-card", "aria-label": "قسم " + (c.name || "") },
        el("div", { class: "cat-card__head" },
          el("label", { class: "field" }, "اسم القسم", nameIn),
          el("label", { class: "field" }, "ملاحظة تحت القسم", noteIn),
          iconBtn(ARROW_UP, "طلّع القسم لفوق", function () { swapOrder("categories", c, S.cats[ci - 1]); }, ci === 0),
          iconBtn(ARROW_DOWN, "نزّل القسم لتحت", function () { swapOrder("categories", c, S.cats[ci + 1]); }, ci === S.cats.length - 1),
          iconBtn(TRASH, "امسح القسم", function () {
            if (items.length) { PB.toast("امسح الأصناف اللي في القسم الأول", "error"); return; }
            if (window.confirm("تمسح قسم «" + c.name + "»؟")) save(fs.deleteDoc(fs.doc(db, "categories", c.id)), "اتمسح القسم");
          })
        )
      );

      items.forEach(function (it, ii) {
        var n = el("input", { type: "text", value: it.name || "", maxlength: "80", "aria-label": "اسم الصنف" });
        var p = el("input", { type: "number", value: String(it.price ?? ""), min: "0", step: "1", inputmode: "decimal", "aria-label": "سعر " + (it.name || "") });
        var av = el("input", { type: "checkbox", checked: it.available !== false });
        n.addEventListener("change", function () {
          var v = n.value.trim(); if (!v) { n.value = it.name; return; }
          save(fs.updateDoc(fs.doc(db, "menu", it.id), { name: v }));
        });
        p.addEventListener("change", function () {
          var v = Number(p.value);
          if (p.value === "" || !isFinite(v) || v < 0) { p.value = it.price; PB.toast("السعر لازم يكون رقم", "error"); return; }
          save(fs.updateDoc(fs.doc(db, "menu", it.id), { price: v }), "اتحفظ السعر");
        });
        av.addEventListener("change", function () {
          save(fs.updateDoc(fs.doc(db, "menu", it.id), { available: av.checked }), av.checked ? "الصنف متاح" : "الصنف اتقفل");
        });
        card.appendChild(el("div", { class: "item-row" },
          n, p,
          el("label", { class: "toggle" }, av, "متاح"),
          el("div", { style: "display:flex;gap:6px" },
            iconBtn(ARROW_UP, "طلّع الصنف لفوق", function () { swapOrder("menu", it, items[ii - 1]); }, ii === 0),
            iconBtn(ARROW_DOWN, "نزّل الصنف لتحت", function () { swapOrder("menu", it, items[ii + 1]); }, ii === items.length - 1),
            iconBtn(TRASH, "امسح الصنف", function () {
              if (window.confirm("تمسح «" + it.name + "» من المنيو؟")) save(fs.deleteDoc(fs.doc(db, "menu", it.id)), "اتمسح الصنف");
            })
          )
        ));
      });

      // إضافة صنف
      var newName = el("input", { type: "text", placeholder: "صنف جديد", maxlength: "80", "aria-label": "اسم الصنف الجديد" });
      var newPrice = el("input", { type: "number", placeholder: "السعر", min: "0", step: "1", inputmode: "decimal", "aria-label": "سعر الصنف الجديد" });
      var addForm = el("form", { class: "item-row" }, newName, newPrice,
        el("button", { type: "submit", class: "btn btn--primary btn--sm", text: "أضف صنف" }));
      addForm.addEventListener("submit", function (e) {
        e.preventDefault();
        var nm = newName.value.trim(), pr = Number(newPrice.value);
        if (!nm) { newName.focus(); return; }
        if (newPrice.value === "" || !isFinite(pr) || pr < 0) { newPrice.focus(); PB.toast("اكتب السعر", "error"); return; }
        save(fs.addDoc(fs.collection(db, "menu"), { name: nm, price: pr, categoryId: c.id, available: true, order: nextOrder(items) }), "اتضاف " + nm);
        newName.value = ""; newPrice.value = "";
      });
      card.appendChild(addForm);
      box.appendChild(card);
    });

    // إضافة قسم
    var catName = el("input", { type: "text", placeholder: "مثلًا: مشروبات", maxlength: "60" });
    var catForm = el("form", { class: "cat-card cat-card__head", style: "align-items:flex-end" },
      el("label", { class: "field" }, "قسم جديد", catName),
      el("button", { type: "submit", class: "btn btn--primary", text: "أضف قسم" }));
    catForm.addEventListener("submit", function (e) {
      e.preventDefault();
      var nm = catName.value.trim(); if (!nm) { catName.focus(); return; }
      save(fs.addDoc(fs.collection(db, "categories"), { name: nm, note: "", order: nextOrder(S.cats) }), "اتضاف القسم");
      catName.value = "";
    });
    box.appendChild(catForm);
  }

  /* ---------- settings ---------- */
  function fillSettings() {
    var f = $("settingsForm"), i = S.info;
    f.elements["acceptingOrders"].checked = i.acceptingOrders !== false;
    ["deliveryFee", "hours", "address", "deliveryNote", "facebook", "instagram", "tiktok"].forEach(function (k) {
      f.elements[k].value = i[k] == null ? "" : i[k];
    });
  }

  $("settingsForm").addEventListener("submit", function (e) {
    e.preventDefault();
    var f = e.target, data = { acceptingOrders: f.elements["acceptingOrders"].checked };
    var fee = Number(f.elements["deliveryFee"].value || 0);
    if (!isFinite(fee) || fee < 0) { PB.toast("رسوم التوصيل لازم تكون رقم", "error"); return; }
    data.deliveryFee = fee;
    ["hours", "address", "deliveryNote"].forEach(function (k) { data[k] = f.elements[k].value.trim(); });
    var bad = false;
    ["facebook", "instagram", "tiktok"].forEach(function (k) {
      var v = f.elements[k].value.trim();
      if (v && !PB.safeUrl(v)) bad = true;
      data[k] = v;
    });
    if (bad) { PB.toast("اللينكات لازم تبدأ بـ https://", "error"); return; }
    var fs = S.fb.fs;
    save(fs.setDoc(fs.doc(S.fb.db, "settings", "info"), data, { merge: true }), "اتحفظت بيانات المحل");
  });
})();
