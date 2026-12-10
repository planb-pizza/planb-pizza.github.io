/*
  إعدادات موقع Plan B
  ------------------------------------------------------------
  1) الصق بيانات مشروع Firebase بتاعك جوه firebase تحت
     (من Firebase Console › Project settings › Your apps › Web app › Config).
  2) اكتب إيميل الأدمن في adminEmail (نفس الإيميل اللي في firestore.rules).
  لو سبت firebase فاضي، الموقع هيشتغل بالمنيو الأساسي تحت، والطلبات هتتبعت على واتساب بس.
*/
window.PLANB_CONFIG = {
  firebase: {
    apiKey: "AIzaSyCbaGSqnRdidA0m82ljBmYkif-67_KOWxU",
    authDomain: "planb-restaurant.firebaseapp.com",
    projectId: "planb-restaurant",
    storageBucket: "planb-restaurant.firebasestorage.app",
    messagingSenderId: "624425948693",
    appId: "1:624425948693:web:97d8003298fa9fc4e2a01c"
  },

  // اسم مستخدم الإدارة: admin  (الإيميل الداخلي admin@planbpizza.app)
  adminDomain: "planbpizza.app",

  // رقم واتساب الطلبات (بالكود الدولي ومن غير + أو مسافات)
  whatsapp: "201033420779",
  phoneDisplay: "+20 103 342 0779",
  currency: "ج.م",

  // بيانات المحل الافتراضية (تقدر تعدّلها بعدين من لوحة الإدارة)
  defaultInfo: {
    hours: "",
    address: "",
    deliveryNote: "",
    deliveryFee: 0,
    acceptingOrders: true,
    facebook: "",
    instagram: "",
    tiktok: ""
  },

  // المنيو الأساسي (بيتحمّل في قاعدة البيانات من زرار في لوحة الإدارة)
  defaultMenu: {
    categories: [
      { id: "sandwiches", name: "سندوتشات", note: "", order: 1 },
      { id: "pizza", name: "البيتزا", note: "حجم واحد وسط", order: 2 }
    ],
    items: [
      { id: "potato", categoryId: "sandwiches", name: "سندوتش بطاطس", price: 50, available: true, order: 1 },
      { id: "kofta", categoryId: "sandwiches", name: "كفتة", price: 70, available: true, order: 2 },
      { id: "sausage-sandwich", categoryId: "sandwiches", name: "سجق", price: 70, available: true, order: 3 },
      { id: "chicken-shawarma", categoryId: "sandwiches", name: "فراخ شاورما", price: 70, available: true, order: 4 },
      { id: "margherita", categoryId: "pizza", name: "مرجريتا", price: 100, available: true, order: 1 },
      { id: "sausage-pizza", categoryId: "pizza", name: "سجق", price: 110, available: true, order: 2 },
      { id: "pepperoni", categoryId: "pizza", name: "بيبروني", price: 120, available: true, order: 3 },
      { id: "minced-meat", categoryId: "pizza", name: "لحمة مفرومة", price: 130, available: true, order: 4 },
      { id: "shawarma-pizza", categoryId: "pizza", name: "شاورما", price: 130, available: true, order: 5 },
      { id: "tuna", categoryId: "pizza", name: "تونة", price: 130, available: true, order: 6 }
    ]
  }
};
