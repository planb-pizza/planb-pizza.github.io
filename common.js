/* أدوات مشتركة بين صفحة الموقع وصفحة الإدارة */
(function () {
  "use strict";
  var C = window.PLANB_CONFIG || {};
  var SDK = "https://www.gstatic.com/firebasejs/10.12.2/";

  var PB = {
    C: C,

    configured: function () {
      var f = C.firebase || {};
      return !!(f.apiKey && f.projectId && f.appId);
    },

    // يحمّل Firebase مرة واحدة بس
    firebase: function (withAuth) {
      if (!PB.configured()) return Promise.resolve(null);
      if (PB._fb && (!withAuth || PB._fb.auth)) return Promise.resolve(PB._fb);
      return Promise.all([
        import(SDK + "firebase-app.js"),
        import(SDK + "firebase-firestore.js"),
        withAuth ? import(SDK + "firebase-auth.js") : Promise.resolve(null)
      ]).then(function (m) {
        var appMod = m[0], fs = m[1], authMod = m[2];
        var app = PB._app || (PB._app = appMod.initializeApp(C.firebase));
        PB._fb = {
          app: app,
          fs: fs,
          db: fs.getFirestore(app),
          authMod: authMod,
          auth: authMod ? authMod.getAuth(app) : null
        };
        return PB._fb;
      });
    },

    // بيعمل عنصر HTML بأمان (النصوص دايمًا textContent)
    el: function (tag, props) {
      var e = document.createElement(tag);
      props = props || {};
      Object.keys(props).forEach(function (k) {
        var v = props[k];
        if (v === undefined || v === null || v === false) return;
        if (k === "class") e.className = v;
        else if (k === "text") e.textContent = v;
        else if (k === "style") e.style.cssText = v;
        else if (k.slice(0, 2) === "on" && typeof v === "function") e.addEventListener(k.slice(2), v);
        else if (k === "value") e.value = v;
        else if (k === "checked") e.checked = !!v;
        else if (k === "disabled") e.disabled = !!v;
        else e.setAttribute(k, v === true ? "" : String(v));
      });
      for (var i = 2; i < arguments.length; i++) PB.append(e, arguments[i]);
      return e;
    },

    append: function (parent, kid) {
      if (kid === null || kid === undefined || kid === false) return;
      if (Array.isArray(kid)) { kid.forEach(function (k) { PB.append(parent, k); }); return; }
      parent.appendChild(kid instanceof Node ? kid : document.createTextNode(String(kid)));
    },

    num: function (n) {
      return (Number(n) || 0).toLocaleString("en-US", { maximumFractionDigits: 2 });
    },

    money: function (n) {
      return PB.num(n) + " " + (C.currency || "");
    },

    safeUrl: function (u) {
      return typeof u === "string" && /^https:\/\//i.test(u.trim()) ? u.trim() : "";
    },

    // صورة محفوظة: نقبل بس data:image أو https
    safeImg: function (u) {
      if (typeof u !== "string") return "";
      if (/^data:image\/(jpeg|png|webp|gif);base64,[A-Za-z0-9+\/=]+$/.test(u)) return u;
      return PB.safeUrl(u);
    },

    waLink: function (text) {
      return "https://wa.me/" + String(C.whatsapp || "").replace(/\D/g, "") + (text ? "?text=" + encodeURIComponent(text) : "");
    },

    byOrder: function (a, b) {
      return ((Number(a.order) || 0) - (Number(b.order) || 0)) || String(a.name || "").localeCompare(String(b.name || ""), "ar");
    },

    orderCode: function (id) {
      return String(id || "").slice(0, 6).toUpperCase();
    },

    toast: function (msg, kind) {
      var box = document.getElementById("toasts");
      if (!box) {
        box = PB.el("div", { id: "toasts", class: "toasts", role: "status", "aria-live": "polite" });
        document.body.appendChild(box);
      }
      var t = PB.el("div", { class: "toast" + (kind ? " toast--" + kind : ""), text: msg });
      box.appendChild(t);
      setTimeout(function () { t.classList.add("toast--out"); }, 2600);
      setTimeout(function () { t.remove(); }, 3000);
    }
  };

  window.PB = PB;
})();
