// ========================================
// EL PATRÓN DE LAS OFERTAS
// APP.JS - FIREBASE
// ========================================

import { db } from "./firebase-config.js";

import {
  collection,
  getDocs,
  getDoc,
  doc,
  updateDoc,
  setDoc,
  increment
} from "https://www.gstatic.com/firebasejs/11.0.2/firebase-firestore.js";

// ========================================
// CONFIGURACIÓN
// ========================================

const MERCADO_LIBRE_AFILIADO =
  "https://meli.la/1mj3itE";

const WHATSAPP_CHANNEL =
  "https://whatsapp.com/channel/0029Vb7W8ijKrWQpUEGkJe1x";

const MERCADO_PAGO_LINK =
  "https://mpago.li/1VU1UaW";

const MERCADO_PAGO_LOGO =
  "./IMG_1100.png";

const MERCADO_LIBRE_LOGO = "./IMG_1137.png";

const HERO_TITLE =
  `Encuentra la oferta.<br><strong>Activa el ahorro.</strong>`;

const HERO_TEXT =
  "Cupones, ofertas y descuentos antes de que se agoten.";

let generalSettings = {
  whatsapp: WHATSAPP_CHANNEL,
  generalMercadoLibre:
    "https://www.mercadolibre.com.mx/"
};

let offers = [];
let coupons = [];
let categories = [];
let banks = [];

// ========================================
// UTILIDADES
// ========================================

function money(value) {

  return Number(value || 0).toLocaleString(
    "es-MX",
    {
      style: "currency",
      currency: "MXN"
    }
  );

}

function escapeHTML(value) {

  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");

}

function safeUrl(value) {

  const url =
    String(value || "").trim();

  return (
    url ||
    "https://www.mercadolibre.com.mx/"
  );

}

// ========================================
// FECHA DE MÉXICO
// ========================================

function getMexicoDate() {

  return new Intl.DateTimeFormat(
    "en-CA",
    {
      timeZone: "America/Mexico_City",
      year: "numeric",
      month: "2-digit",
      day: "2-digit"
    }
  ).format(new Date());

}

// ========================================
// TEMPORIZADOR DE CUPONES - MÉXICO
// ========================================

function parseMexicoDate(value) {

  const match = String(value || "").match(
    /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/
  );

  if (!match) return NaN;

  const [
    ,
    year,
    month,
    day,
    hour,
    minute,
    second = "0"
  ] = match;

  // Ciudad de México: UTC-6
  return Date.UTC(
    Number(year),
    Number(month) - 1,
    Number(day),
    Number(hour),
    Number(minute),
    Number(second)
  ) + 6 * 60 * 60 * 1000;

}

// ========================================
// ESTADO Y TIEMPO DE CUPONES
// ========================================


function getCouponTiming(coupon) {

  const timerEnabled =
    coupon.timerEnabled === true;

  if (!timerEnabled) {
    return {
      mode: "normal",
      remaining: 0,
      target: null
    };
  }

  const now = Date.now();

  const start = parseMexicoDate(
    coupon.startDate
  );

  const end = parseMexicoDate(
    coupon.endDate
  );

  if (
    Number.isFinite(start) &&
    now < start
  ) {
    return {
      mode: "scheduled",
      remaining: start - now,
      target: start
    };
  }

  if (
    Number.isFinite(end) &&
    now >= end
  ) {
    return {
      mode: "expired",
      remaining: 0,
      target: null
    };
  }

  if (Number.isFinite(end)) {

    const remaining = end - now;

    if (remaining <= 86400000) {
      return {
        mode: "warning",
        remaining: remaining,
        target: end
      };
    }

    return {
      mode: "active",
      remaining: remaining,
      target: end
    };
  }

  return {
    mode: "normal",
    remaining: 0,
    target: null
  };

}


  

function formatCouponCountdown(target) {

  const remaining = Math.max(
    0,
    target - Date.now()
  );

  // Horas acumuladas, sin días
  const hours = Math.floor(
    remaining / 3600000
  );

  const minutes = Math.floor(
    (remaining % 3600000) / 60000
  );

  const seconds = Math.floor(
    (remaining % 60000) / 1000
  );

  return (
    `${String(hours).padStart(2, "0")}:` +
    `${String(minutes).padStart(2, "0")}:` +
    `${String(seconds).padStart(2, "0")}`
  );

}

// ========================================
// VISITANTE ÚNICO
// ========================================

function getVisitorId() {

  const storageKey =
    "elp_patron_visitor_id";

  try {

    let visitorId =
      localStorage.getItem(
        storageKey
      );

    if (!visitorId) {

      visitorId =
        crypto.randomUUID();

      localStorage.setItem(
        storageKey,
        visitorId
      );

    }

    return visitorId;

  } catch (error) {

    return "visitor-" +
      Math.random()
        .toString(36)
        .substring(2);
  }

}

// ========================================
// PRIMERA VISTA
// ========================================

function setupHero() {

  const hero =
    document.querySelector(".hero");

  if (!hero) return;

  const title =
    hero.querySelector("h1");

  const paragraph =
    hero.querySelector("p");

  if (title) {

    title.innerHTML =
      HERO_TITLE;

  }

  if (paragraph) {

    paragraph.textContent =
      HERO_TEXT;

  }

  if (!hero.querySelector(".hero-cta")) {

    const button =
      document.createElement("a");

    button.href =
      "#offers";

    button.className =
      "hero-cta";

    button.textContent =
      "🔥 VER OFERTAS";

    hero.appendChild(
      button
    );

  }

}

// ========================================
// CONFIGURACIÓN FIREBASE
// ========================================

async function loadSettings() {

  try {

    const snapshot =
      await getDoc(
        doc(
          db,
          "settings",
          "general"
        )
      );

    if (snapshot.exists()) {

      const data =
        snapshot.data();

      generalSettings = {

        whatsapp:
          data.whatsapp ||
          WHATSAPP_CHANNEL,

        generalMercadoLibre:
          data.generalMercadoLibre ||
          "https://www.mercadolibre.com.mx/"
      };

    }

    setupWhatsApp();

  } catch (error) {

    console.warn(
      "No se pudo cargar configuración:",
      error
    );

    setupWhatsApp();

  }

}

// ========================================
// ESTADÍSTICAS DIARIAS
// ========================================

async function registerVisit() {

  try {

    const today =
      getMexicoDate();

    const dailyRef =
      doc(
        db,
        "statistics",
        `daily_${today}`
      );

    const visitorId =
      getVisitorId();

    let isUniqueToday = false;

    try {

      const uniqueKey =
        `elp_patron_unique_${today}`;

      const alreadyVisited =
        localStorage.getItem(
          uniqueKey
        );

      if (!alreadyVisited) {

        localStorage.setItem(
          uniqueKey,
          visitorId
        );

        isUniqueToday = true;

      }

    } catch (error) {

      isUniqueToday = false;

    }

    const dailyData = {

      visits:
        increment(1),

      date:
        today,

      updatedAt:
        new Date().toISOString()

    };

    if (isUniqueToday) {

      dailyData.users =
        increment(1);

      dailyData.uniqueVisitors =
        increment(1);

    }

    await setDoc(
      dailyRef,
      dailyData,
      {
        merge: true
      }
    );

    // ====================================
    // ESTADÍSTICAS GENERALES
    // ====================================

    const generalData = {

      visits:
        increment(1)

    };

    if (isUniqueToday) {

      generalData.uniqueVisitors =
        increment(1);

    }

    await setDoc(
      doc(
        db,
        "statistics",
        "general"
      ),
      generalData,
      {
        merge: true
      }
    );

  } catch (error) {

    console.warn(
      "No se pudo registrar visita:",
      error
    );

  }

}

// ========================================
// REGISTRAR CLIC DIARIO
// ========================================

async function registerDailyClick() {

  try {

    const today =
      getMexicoDate();

    await setDoc(
      doc(
        db,
        "statistics",
        `daily_${today}`
      ),
      {
        clicks:
          increment(1),

        date:
          today,

        updatedAt:
          new Date().toISOString()
      },
      {
        merge: true
      }
    );

  } catch (error) {

    console.warn(
      "No se pudo registrar clic diario:",
      error
    );

  }

}

// ========================================
// REGISTRAR COPIA DIARIA
// ========================================

async function registerDailyCopy(
  savings = 0
) {

  try {

    const today =
      getMexicoDate();

    await setDoc(
      doc(
        db,
        "statistics",
        `daily_${today}`
      ),
      {
        copies:
          increment(1),

        savings:
          increment(
            Number(savings || 0)
          ),

        date:
          today,

        updatedAt:
          new Date().toISOString()
      },
      {
        merge: true
      }
    );

  } catch (error) {

    console.warn(
      "No se pudo registrar copia diaria:",
      error
    );

  }

}

// ========================================
// REGISTRAR PROMOCIÓN DIARIA
// ========================================

async function registerDailyPromotion() {

  try {

    const today =
      getMexicoDate();

    await setDoc(
      doc(
        db,
        "statistics",
        `daily_${today}`
      ),
      {
        promotions:
          increment(1),

        date:
          today,

        updatedAt:
          new Date().toISOString()
      },
      {
        merge: true
      }
    );

  } catch (error) {

    console.warn(
      "No se pudo registrar promoción diaria:",
      error
    );

  }

}

// ========================================
// CATEGORÍAS
// ========================================

async function loadCategories() {

  try {

    const snapshot =
      await getDocs(
        collection(
          db,
          "categories"
        )
      );

    categories =
      snapshot.docs
        .map(item => ({
          id: item.id,
          ...item.data()
        }))
        .filter(
          item =>
            item.active !== false
        );

    renderCategories();

  } catch (error) {

    console.error(
      "Error cargando categorías:",
      error
    );

  }

}

function renderCategories() {

  const container =
    document.getElementById(
      "categories"
    );

  if (!container) return;

  container.innerHTML =
    categories
      .map(
        category => `

       <button
  type="button"
  class="category-item"
  data-category="${escapeHTML(
    category.name || ""
  )}"
  data-category-id="${escapeHTML(
    category.id || ""
  )}"
>

          <span class="category-emoji">
            ${escapeHTML(
              category.emoji || "📂"
            )}
          </span>

          <strong>
            ${escapeHTML(
              category.name || ""
            )}
          </strong>

        </button>

      `
      )
      .join("");

  container
    .querySelectorAll(
      "[data-category]"
    )
    .forEach(button => {

      button.addEventListener(
  "click",
  () => {

    container
      .querySelectorAll(
        ".category-item"
      )
      .forEach(item => {

        item.classList.remove(
          "active"
        );

      });

    button.classList.add(
      "active"
    );

    const category =
      categories.find(
        item =>
          item.id ===
          button.dataset.categoryId
      );

    if (category?.link) {

      openMercadoLibre(
        category.link
      );

      return;

    }

    filterOffersByCategory(
      button.dataset.category
    );

  }
);

    });

  enableHorizontalDrag(
    container
  );

}

// ========================================
// OFERTAS
// ========================================

async function loadOffers() {

  try {

    const snapshot =
      await getDocs(
        collection(
          db,
          "offers"
        )
      );

    offers =
      snapshot.docs
        .map(item => ({
          id: item.id,
          ...item.data()
        }))
        .filter(
          item =>
            item.active !== false
        );

    renderOffers(
      offers
    );

  } catch (error) {

    console.error(
      "Error cargando ofertas:",
      error
    );

  }

}

function renderOffers(list) {

  const container =
    document.getElementById(
      "offers"
    );

  if (!container) return;

  if (!list.length) {

    container.innerHTML = `
      <div class="empty-state">
        😕 No hay ofertas disponibles.
      </div>
    `;

    return;

  }

  container.innerHTML =
    list
      .map(offer => {

        const oldPrice =
          Number(
            offer.oldPrice || 0
          );

        const price =
          Number(
            offer.price || 0
          );

        let discount = 0;

        if (
          oldPrice > 0 &&
          price > 0 &&
          oldPrice > price
        ) {

          discount =
            Math.round(
              (
                (oldPrice - price) /
                oldPrice
              ) * 100
            );

        }

        const image =
          String(
            offer.image || ""
          ).trim();

        return `

          <article
            class="offer-card"
            data-offer-id="${escapeHTML(
              offer.id
            )}"
          >

            <div
              class="offer-image-wrapper"
            >

              ${
                image
                  ? `
                    <img
                      class="offer-image"
                      src="${escapeHTML(
                        image
                      )}"
                      alt="${escapeHTML(
                        offer.name ||
                        "Oferta"
                      )}"
                      loading="lazy"
                      onerror="
                        this.style.display='none';
                        this.parentElement.classList.add(
                          'image-error'
                        );
                      "
                    >
                  `
                  : `
                    <div class="offer-no-image">
                      🖼️
                    </div>
                  `
              }

              ${
                discount > 0
                  ? `
                    <span class="offer-discount">
                      -${discount}%
                    </span>
                  `
                  : ""
              }

            </div>

            <div class="offer-content">

              <div class="offer-category">

                ${
                  offer.category
                    ? escapeHTML(
                        offer.category
                      )
                    : "🔥 OFERTA"
                }

              </div>

              <h3 class="offer-name">

                ${escapeHTML(
                  offer.name ||
                  "Oferta"
                )}

              </h3>

              ${
                oldPrice > 0
                  ? `
                    <div class="offer-old-price">
                      ${money(oldPrice)}
                    </div>
                  `
                  : ""
              }

              <div class="offer-price">

                ${money(price)}

              </div>

              <button
                type="button"
                class="offer-button"
                data-offer-link="${escapeHTML(
                  offer.link || ""
                )}"
              >

                🛒 VER OFERTA

              </button>

            </div>

          </article>

        `;

      })
      .join("");

  // ========================================
  // CLICK EN TARJETA
  // ========================================

  container
    .querySelectorAll(
      ".offer-card"
    )
    .forEach(card => {

      card.addEventListener(
        "click",
        event => {

          if (
            event.target.closest(
              ".offer-button"
            )
          ) {

            return;

          }

          const id =
            card.dataset.offerId;

          const offer =
            offers.find(
              item =>
                item.id === id
            );

          if (!offer) return;

          registerOfferClick(
            id
          );

          openMercadoLibre(
            offer
          );

        }
      );

    });

  // ========================================
  // BOTÓN VER OFERTA
  // ========================================

  container
    .querySelectorAll(
      "[data-offer-link]"
    )
    .forEach(button => {

      button.addEventListener(
        "click",
        event => {

          event.stopPropagation();

          const card =
            button.closest(
              ".offer-card"
            );

          const id =
            card?.dataset.offerId;

          const link =
            button.dataset.offerLink;

          if (id) {

            registerOfferClick(
              id
            );

          }

          if (link) {

            openMercadoLibre(
              link
            );

          }

        }
      );

    });

  setupOfferCarousel(
    container
  );

}

function filterOffersByCategory(
  categoryName
) {

  const filtered =
    offers.filter(
      offer =>
        String(
          offer.category || ""
        ).toLowerCase() ===
        String(
          categoryName || ""
        ).toLowerCase()
    );

  renderOffers(
    filtered.length
      ? filtered
      : offers
  );

}

async function registerOfferClick(
  offerId
) {

  try {

    await updateDoc(
      doc(
        db,
        "offers",
        offerId
      ),
      {
        clicks:
          increment(1)
      }
    );

    await setDoc(
      doc(
        db,
        "statistics",
        "general"
      ),
      {
        clicks:
          increment(1)
      },
      {
        merge: true
      }
    );

    registerDailyClick();

  } catch (error) {

    console.warn(
      "No se pudo registrar clic:",
      error
    );

  }

}

// ========================================
// MERCADO LIBRE
// ========================================

function openMercadoLibre(
  destination
) {

  let url = "";

  if (
    destination &&
    typeof destination ===
      "object"
  ) {

    url =
      destination.link ||
      destination.url ||
      "";

  } else if (
    typeof destination ===
      "string"
  ) {

    url =
      destination;

  }

  if (!url) {

    url =
      MERCADO_LIBRE_AFILIADO;

  }

  const cleanUrl =
    safeUrl(url);

  if (!cleanUrl) return;

  const link =
    document.createElement(
      "a"
    );

  link.href =
    cleanUrl;

  link.target =
    "_blank";

  link.rel =
    "noopener noreferrer";

  document.body.appendChild(
    link
  );

  link.click();

  link.remove();

}

// ========================================
// MERCADO PAGO
// ========================================

async function loadMercadoPago() {

  const container =
    document.getElementById(
      "mercadopago"
    );

  if (!container) return;

  container.innerHTML = `

    <a
      href="${MERCADO_PAGO_LINK}"
      class="mp-promo"
      target="_blank"
      rel="noopener"
      aria-label="Obtener promoción de Mercado Pago"
    >

      <span class="mp-shine"></span>

      <span class="mp-orbit mp-orbit-one"></span>

      <span class="mp-orbit mp-orbit-two"></span>

      <div class="mp-logo-animation">

        <img
          src="${MERCADO_PAGO_LOGO}"
          alt="Mercado Pago"
          class="mp-logo-image"
          loading="lazy"
          onerror="
            this.style.display='none';
            this.nextElementSibling.style.display='flex';
          "
        >

        <div
          class="mp-logo-circle"
          style="display:none;"
        >

          <span>
            MP
          </span>

        </div>

      </div>

      <div class="mp-promo-content">

        <div class="mp-promo-badge">
          💳 MERCADO PAGO
        </div>

        <h2>
          $100 GRATIS
        </h2>

        <h3>
          En tu primera compra
        </h3>

        <div class="mp-promo-button">

          OBTENER $100

          <span>
            →
          </span>

        </div>

      </div>

    </a>

  `;

  const link =
    container.querySelector(
      ".mp-promo"
    );

  if (link) {

    link.addEventListener(
      "click",
      () => {

        setDoc(
          doc(
            db,
            "statistics",
            "general"
          ),
          {
            promotions:
              increment(1)
          },
          {
            merge: true
          }
        ).catch(() => {});

        registerDailyPromotion();

      }
    );

  }

}

// ========================================
// BANCOS / TIENDAS
// ========================================

async function loadBanks() {

  try {

    const snapshot =
      await getDocs(
        collection(
          db,
          "banks"
        )
      );

    banks =
      snapshot.docs.map(
        item => {

          const data =
            item.data();

          console.log(
            "🏦 BANCO CARGADO:",
            item.id,
            data
          );

          return {
            id: item.id,
            ...data
          };

        }
      );

    console.log(
      "🏦 TODOS LOS BANCOS:",
      banks
    );

  } catch (error) {

    console.error(
      "❌ Error cargando bancos:",
      error
    );

    banks = [];

  }

}

// ========================================
// CUPONES
// ========================================

async function loadCoupons() {

  try {

    const snapshot =
      await getDocs(
        collection(
          db,
          "coupons"
        )
      );

    coupons =
      snapshot.docs
        .map(item => ({
          id: item.id,
          ...item.data()
        }))
        .filter(
          item =>
            item.active !== false
        );

    renderCouponSections();

  } catch (error) {

    console.error(
      "Error cargando cupones:",
      error
    );

  }

}

const couponSections = [

  {
    id: "relampago",
    title:
      "⚡ Cupones Relámpago"
  },

  {
    id: "exclusivos",
    title:
      "🔥 Exclusivos + Tiendas"
  },

  {
    id: "bancarios",
    title:
      "💳 Cupones Bancarios"
  },

  {
    id: "todos",
    title:
      "🎟️ Todos los cupones"
  }

];

function renderCouponSections() {

  const container =
    document.getElementById(
      "couponSections"
    );

  if (!container) return;

  container.innerHTML =
    couponSections
      .map(section => {

        const sectionCoupons =
          section.id === "todos"
            ? coupons
            : coupons.filter(
                coupon =>
                  String(
                    coupon.section ||
                    ""
                  ).toLowerCase() ===
                  section.id
              );

        if (
          !sectionCoupons.length
        ) {

          return "";

        }

        return `

          <section
            class="coupon-section"
          >

            <div
              class="coupon-section-title"
            >

              <h3>
                ${section.title}
              </h3>

            </div>

            <div
              class="coupon-slider"
              data-coupon-slider="${section.id}"
            >

              ${
                sectionCoupons
                  .map(
                    renderCouponCard
                  )
                  .join("")
              }

            </div>

          </section>

        `;

      })
      .join("");

  // ========================================
  // COPIAR CUPÓN
  // ========================================

  container
    .querySelectorAll(
      "[data-copy-coupon]"
    )
    .forEach(button => {

      button.addEventListener(
        "click",
        event => {

          event.stopPropagation();

          copyCoupon(
            button.dataset.copyCoupon
          );

        }
      );

    });

  // ========================================
  // VER OFERTA
  // ========================================

  container
    .querySelectorAll(
      "[data-view-offer]"
    )
    .forEach(button => {

      button.addEventListener(
        "click",
        event => {

          event.stopPropagation();

          const coupon =
            coupons.find(
              item =>
                item.id ===
                button.dataset.viewOffer
            );

          if (coupon) {

            openMercadoLibre(
              coupon
            );

          }

        }
      );

    });

  enableCouponSliders();
startCouponCountdowns();
}

// ========================================
// TARJETA CUPÓN - DISEÑO HORIZONTAL
// ========================================

function renderCouponCard(coupon) {

  const timing = getCouponTiming(coupon);

  
  // =====================================
  // CUPÓN MÁS COPIADO POR CATEGORÍA — TOP 🔥
  // =====================================

  const couponSection =
    String(coupon.section || "").toLowerCase();

  const sectionCoupons = coupons.filter(
    item =>
      String(item.section || "").toLowerCase() ===
      couponSection
  );

  const topCoupon = sectionCoupons.reduce(
    (best, item) => {

      if (!best) return item;

      return Number(item.copies || 0) >
        Number(best.copies || 0)
          ? item
          : best;

    },
    null
  );

  const isTopCoupon =
    Number(topCoupon?.copies || 0) > 0 &&
    topCoupon?.id === coupon.id;


  const rawStatus = String(
    coupon.status || "active"
  ).toLowerCase();

  let statusClass = "active";
  let statusText = "🟢 ACTIVO";

  if (timing?.mode === "scheduled") {

    statusClass = "scheduled";
    statusText = "⏳ PROGRAMADO";

  } else if (timing?.mode === "expired") {

    statusClass = "expired";
    statusText = "🔴 CUPÓN VENCIDO";

  } else if (timing?.mode === "warning") {

    statusClass = "warning";
    statusText = "🟠 POR AGOTARSE";

  } else if (
    rawStatus === "soon" ||
    rawStatus === "por_agotarse" ||
    rawStatus === "por agotarse"
  ) {

    statusClass = "warning";
    statusText = "🟠 POR AGOTARSE";

  } else if (
    rawStatus === "soldout" ||
    rawStatus === "agotado"
  ) {

    statusClass = "expired";
    statusText = "🔴 AGOTADO";

  } else if (timing?.mode === "active") {

    statusClass = "active";
    statusText = "🟢 CUPÓN ACTIVO";

  }

  const code = String(
    coupon.code || ""
  ).toUpperCase().trim();

  const visibleLength = Math.ceil(code.length / 2);
  const hiddenLength = code.length - visibleLength;

  const visibleCode = code.substring(0, visibleLength);
  const hiddenCode = "*".repeat(hiddenLength);

  const isSoldOut = statusClass === "expired";

  const bank = banks.find(
    item =>
      String(item.id) ===
      String(coupon.bankId || "")
  );

  const isRelampago =
    String(coupon.section || "").toLowerCase() ===
    "relampago";

  const bankName = isRelampago
    ? "Mercado Libre"
    : (bank?.name || "");

  const bankLogo = isRelampago
    ? MERCADO_LIBRE_LOGO
    : (bank?.logo ? String(bank.logo).trim() : "");

  return `

   <article
  class="coupon-card ${statusClass}${isTopCoupon ? " top-coupon" : ""}"
  data-coupon-id="${escapeHTML(coupon.id)}"
  data-timing-mode="${timing?.mode || "normal"}"
>

      ${
        isTopCoupon
          ? `
            <div class="coupon-top-badge">
              🔥 TOP
            </div>
          `
          : ""
      }

      <div class="coupon-topline">

        <div class="coupon-status">
          ${statusText}
        </div>

        ${
  coupon.timerEnabled === true &&
  timing.target !== null &&
  Number.isFinite(timing.target) &&
  (
    timing.mode === "scheduled" ||
    timing.mode === "active" ||
    timing.mode === "warning"
  )
    ? `
      <div
        class="coupon-timer"
        data-coupon-countdown="${escapeHTML(coupon.id)}"
        data-target="${timing.target}"
      >
        ${
          timing.mode === "scheduled"
            ? "⏳ INICIA EN "
            : timing.mode === "warning"
            ? "🔥 TERMINA EN "
            : "⏳ TIEMPO RESTANTE "
        }
        ${formatCouponCountdown(timing.target)}
      </div>
    `
    : ""
}

      </div>

      <div class="coupon-heading">

        ${
          coupon.name
            ? `
              <div class="coupon-title">
                🏷️ ${escapeHTML(coupon.name)}
              </div>
            `
            : ""
        }

        ${
          bankName
            ? `
              <div class="coupon-name">

                ${
                  bankLogo
                    ? `
                      <img
                        src="${escapeHTML(bankLogo)}"
                        alt="${escapeHTML(bankName)}"
                        class="coupon-bank-logo"
                        loading="lazy"
                      >
                    `
                    : `
                      <span class="coupon-bank-icon">
                        🏦
                      </span>
                    `
                }

                <span>
                  ${escapeHTML(bankName)}
                </span>

              </div>
            `
            : ""
        }

      </div>

      <div class="coupon-main">

        <div class="coupon-discount">
          ${escapeHTML(coupon.discount || "DESCUENTO")}
        </div>

        <div class="coupon-code">

          <span class="coupon-code-visible">
            ${escapeHTML(visibleCode)}
          </span>

          <span class="coupon-code-hidden">
            ${escapeHTML(hiddenCode)}
          </span>

        </div>

      </div>

      <div class="coupon-details">

        ${
          coupon.minimumPurchase
            ? `
              <div class="coupon-info">
                Mín. <strong>${money(coupon.minimumPurchase)}</strong>
              </div>
            `
            : ""
        }

        ${
          coupon.maximumDiscount
            ? `
              <div class="coupon-info">
                Tope <strong>${money(coupon.maximumDiscount)}</strong>
              </div>
            `
            : ""
        }

      </div>

      <div class="coupon-footer">

        ${
          isSoldOut
            ? `
              <button
                type="button"
                class="coupon-copy view-offer-button"
                data-view-offer="${escapeHTML(coupon.id)}"
              >
                👀 VER OFERTAS
              </button>
            `
            : `
              <button
                type="button"
                class="coupon-copy"
                data-copy-coupon="${escapeHTML(coupon.id)}"
              >
                📋 COPIAR CUPÓN
              </button>
            `
        }

        <small class="coupon-copies">
          📋 ${Number(coupon.copies || 0)} copias
        </small>

      </div>

    </article>

  `;

}

// ========================================
// ACTUALIZACIÓN AUTOMÁTICA DE CUPONES
// ========================================

let couponCountdownInterval = null;

function startCouponCountdowns() {

  if (couponCountdownInterval) return;

  couponCountdownInterval = setInterval(() => {

    let needsRender = false;

    document
      .querySelectorAll(".coupon-card")
      .forEach(card => {

        const coupon = coupons.find(
          item => item.id === card.dataset.couponId
        );

        if (!coupon) return;

        const timing = getCouponTiming(coupon);

        const newMode = timing?.mode || "normal";

        // Cambiar tarjeta cuando cambia su estado
        if (card.dataset.timingMode !== newMode) {

          needsRender = true;
          return;

        }

        // Actualizar cuenta regresiva en vivo
        if (coupon.timerEnabled === true) {

          const timer = card.querySelector(
            "[data-coupon-countdown]"
          );

          if (timer && timing.target) {

            const label =
              newMode === "scheduled"
                ? "⏳ INICIA EN "
                : newMode === "warning"
                ? "🔥 TERMINA EN "
                : "⏳ TIEMPO RESTANTE ";

            timer.textContent =
              label +
              formatCouponCountdown(timing.target);

          }

        }

      });

    // Redibujar cuando cambie de estado
    if (needsRender) {

      renderCouponSections();

    }

  }, 1000);

}

// ========================================
// COPIAR CUPÓN
// ========================================

async function copyCoupon(couponId) {

  const coupon = coupons.find(
    item => item.id === couponId
  );

  if (!coupon) return;

  const timing = getCouponTiming(coupon);

  if (
    timing?.mode === "expired" ||
    String(coupon.status || "").toLowerCase() === "soldout" ||
    String(coupon.status || "").toLowerCase() === "agotado"
  ) {
    return;
  }

  const code = String(
    coupon.code || ""
  ).toUpperCase().trim();

  if (!code) {
    openMercadoLibre(coupon);
    return;
  }

  let copied = false;

  try {

    if (
      navigator.clipboard &&
      typeof navigator.clipboard.writeText === "function"
    ) {

      await navigator.clipboard.writeText(code);

      copied = true;

    }

  } catch (error) {

    console.warn("Clipboard:", error);

  }

  if (!copied) {

    copied = copyWithExecCommand(code);

  }

  if (!copied) {

    alert("No se pudo copiar el cupón. Intenta nuevamente.");

    openMercadoLibre(coupon);

    return;

  }

  registerCouponCopy(couponId);

  const button = document.querySelector(
    `[data-copy-coupon="${couponId}"]`
  );

  if (button) {

    button.classList.add("copied");

    button.textContent = "✅ CUPÓN COPIADO";

  }

  openMercadoLibre(coupon);

}

// ========================================
// COPIA ALTERNATIVA
// ========================================

function copyWithExecCommand(
  text
) {

  try {

    const textarea =
      document.createElement(
        "textarea"
      );

    textarea.value =
      text;

    textarea.setAttribute(
      "readonly",
      ""
    );

    textarea.style.position =
      "fixed";

    textarea.style.left =
      "-9999px";

    textarea.style.top =
      "0";

    textarea.style.opacity =
      "0";

    document.body.appendChild(
      textarea
    );

    textarea.focus();

    textarea.select();

    textarea.setSelectionRange(
      0,
      textarea.value.length
    );

    const successful =
      document.execCommand(
        "copy"
      );

    textarea.remove();

    return successful;

  } catch (error) {

    console.warn(
      "No se pudo usar copia alternativa:",
      error
    );

    return false;

  }

}

// ========================================
// REGISTRAR COPIA
// ========================================

function registerCouponCopy(
  couponId
) {

  const coupon =
    coupons.find(
      item =>
        item.id ===
        couponId
    );

  // =====================================
  // AHORRO
  // =====================================

  const savings =
    Number(
      coupon?.maximumDiscount ||
      0
    );

  // =====================================
  // ACTUALIZAR CUPÓN
  // =====================================

  updateDoc(
    doc(
      db,
      "coupons",
      couponId
    ),
    {
      copies:
        increment(1)
    }
  ).catch(error => {

    console.warn(
      "No se pudo actualizar contador del cupón:",
      error
    );

  });

  // =====================================
  // ESTADÍSTICAS GENERALES
  // =====================================

  setDoc(
    doc(
      db,
      "statistics",
      "general"
    ),
    {
      copies:
        increment(1),

      savings:
        increment(savings)

    },
    {
      merge: true
    }
  ).catch(error => {

    console.warn(
      "No se pudo actualizar estadísticas:",
      error
    );

  });

  // =====================================
  // ESTADÍSTICAS DIARIAS
  // =====================================

  registerDailyCopy(
    savings
  );

  // =====================================
  // ACTUALIZAR CONTADOR VISUAL
  // =====================================

  if (coupon) {

    coupon.copies =
      Number(
        coupon.copies || 0
      ) + 1;

  }

}
// ========================================
// WHATSAPP
// ========================================

function setupWhatsApp() {

  const url =
    WHATSAPP_CHANNEL;

  const header =
    document.getElementById(
      "whatsappHeader"
    );

  const floating =
    document.getElementById(
      "whatsappFloat"
    );

  [
    header,
    floating
  ].forEach(element => {

    if (!element) return;

    element.href =
      url;

    element.target =
      "_blank";

    element.rel =
      "noopener";

  });

}

// ========================================
// ARRASTRE HORIZONTAL
// ========================================

function enableHorizontalDrag(
  container
) {

  if (
    !container ||
    container.dataset
      .dragReady ===
      "true"
  ) {

    return;

  }

  let isDown =
    false;

  let startX =
    0;

  let scrollLeft =
    0;

  container.addEventListener(
    "pointerdown",
    event => {

      isDown =
        true;

      startX =
        event.clientX;

      scrollLeft =
        container.scrollLeft;

      try {

        container.setPointerCapture(
          event.pointerId
        );

      } catch (error) {}

    }
  );

  container.addEventListener(
    "pointermove",
    event => {

      if (!isDown) return;

      const distance =
        event.clientX -
        startX;

      container.scrollLeft =
        scrollLeft -
        distance;

    }
  );

  const stop = () => {

    isDown =
      false;

  };

  container.addEventListener(
    "pointerup",
    stop
  );

  container.addEventListener(
    "pointercancel",
    stop
  );

  container.addEventListener(
    "pointerleave",
    stop
  );

  container.dataset
    .dragReady =
    "true";

}

function enableCouponSliders() {

  document
    .querySelectorAll(
      ".coupon-slider"
    )
    .forEach(
      slider => {

        enableHorizontalDrag(
          slider
        );

      }
    );

}

// ========================================
// CARRUSEL OFERTAS
// ========================================

let offerCarouselTimer =
  null;

function setupOfferCarousel(
  container
) {

  if (!container) return;

  const cards =
    Array.from(
      container.querySelectorAll(
        ".offer-card"
      )
    );

  if (!cards.length) return;

  // ======================================
  // CENTRAR CADA OFERTA
  // ======================================

  cards.forEach(card => {

    card.style.scrollSnapAlign =
      "center";

  });

  const updatePadding =
    () => {

      const card =
        container.querySelector(
          ".offer-card"
        );

      if (!card) return;

      const cardWidth =
        card
          .getBoundingClientRect()
          .width;

      const sideSpace =
        Math.max(
          0,
          (
            container.clientWidth -
            cardWidth
          ) / 2
        );

      container.style.paddingLeft =
        `${sideSpace}px`;

      container.style.paddingRight =
        `${sideSpace}px`;

    };

  updatePadding();

  // ======================================
  // CENTRAR UNA OFERTA
  // ======================================

  const centerCard =
    card => {

      if (!card) return;

      const cardWidth =
        card
          .getBoundingClientRect()
          .width;

      const target =
        card.offsetLeft -
        (
          container.clientWidth -
          cardWidth
        ) / 2;

      container.scrollTo({

        left:
          Math.max(
            0,
            target
          ),

        behavior:
          "smooth"

      });

    };

  // ======================================
  // CAMBIAR AUTOMÁTICAMENTE
  // ======================================

  let currentIndex =
    0;

  const startAutoPlay =
    () => {

      if (
        offerCarouselTimer
      ) {

        clearInterval(
          offerCarouselTimer
        );

      }

      if (
        cards.length <= 1
      ) {

        return;

      }

      offerCarouselTimer =
        setInterval(
          () => {

            currentIndex++;

            if (
              currentIndex >=
              cards.length
            ) {

              currentIndex = 0;

            }

            centerCard(
              cards[currentIndex]
            );

          },
          3500
        );

    };

  const stopAutoPlay =
    () => {

      if (
        offerCarouselTimer
      ) {

        clearInterval(
          offerCarouselTimer
        );

        offerCarouselTimer =
          null;

      }

    };

  // ======================================
  // ARRASTRE CON EL DEDO
  // ======================================

  enableHorizontalDrag(
    container
  );

  // ======================================
  // CENTRAR DESPUÉS DE ARRASTRAR
  // ======================================

  container.addEventListener(
    "pointerdown",
    () => {

      stopAutoPlay();

    }
  );

  container.addEventListener(
    "pointerup",
    () => {

      setTimeout(
        () => {

          let closestCard =
            null;

          let closestDistance =
            Infinity;

          const center =
            container.scrollLeft +
            container.clientWidth / 2;

          cards.forEach(
            card => {

              const cardCenter =
                card.offsetLeft +
                card.offsetWidth / 2;

              const distance =
                Math.abs(
                  center -
                  cardCenter
                );

              if (
                distance <
                closestDistance
              ) {

                closestDistance =
                  distance;

                closestCard =
                  card;

              }

            }
          );

          if (
            closestCard
          ) {

            currentIndex =
              cards.indexOf(
                closestCard
              );

            centerCard(
              closestCard
            );

          }

          startAutoPlay();

        },
        80
      );

    }
  );

  container.addEventListener(
    "pointercancel",
    () => {

      startAutoPlay();

    }
  );

  // ======================================
  // RESPONSIVE
  // ======================================

  if (
    container.dataset
      .resizeReady !==
    "true"
  ) {

    window.addEventListener(
      "resize",
      () => {

        updatePadding();

        const currentCard =
          cards[currentIndex];

        if (
          currentCard
        ) {

          centerCard(
            currentCard
          );

        }

      }
    );

    container.dataset
      .resizeReady =
      "true";

  }

  // ======================================
  // INICIAR
  // ======================================

  centerCard(
    cards[0]
  );

  startAutoPlay();

}

// ========================================
// INICIAR
// ========================================

async function initializeApp() {

  setupHero();

  setupWhatsApp();

  try {

    // ====================================
    // CARGA PRINCIPAL
    // Todo lo visible se solicita al mismo tiempo
    // ====================================

    
await Promise.all([

  loadSettings(),

  loadCategories(),

  loadOffers(),

  loadMercadoPago(),

  loadBanks()

]);

// Cargar cupones después de cargar bancos
await loadCoupons();

    // ====================================
    // ESTADÍSTICAS EN SEGUNDO PLANO
    // No bloquean la página
    // ====================================

    registerVisit().catch(error => {

      console.warn(
        "No se pudo registrar la visita:",
        error
      );

    });

  } catch (error) {

    console.error(
      "Error iniciando página:",
      error
    );

  }

}

initializeApp();



/* =====================================================
   CARRUSEL PUBLICITARIO - EL PATRÓN DE LAS OFERTAS
===================================================== */

let bannerCountdownInterval = null;
let bannerAutoSlideInterval = null;

// ========================================
// COPIAR CÓDIGO DE BANNER
// ========================================

async function copyBannerCoupon(code) {

  const couponCode = String(
    code || ""
  ).trim().toUpperCase();

  if (!couponCode) return;

  let copied = false;

  try {

    if (
      navigator.clipboard &&
      typeof navigator.clipboard.writeText === "function"
    ) {

      await navigator.clipboard.writeText(
        couponCode
      );

      copied = true;

    }

  } catch (error) {

    console.warn(
      "No se pudo copiar el cupón del banner:",
      error
    );

  }

  if (!copied) {

    copied = copyWithExecCommand(
      couponCode
    );

  }

  if (!copied) {

    alert(
      "No se pudo copiar el cupón. Intenta nuevamente."
    );

    return;

  }

  registerDailyCopy(0);

  alert(
    "¡Cupón copiado! " + couponCode
  );

}

// ========================================
// CARGAR BANNERS
// ========================================

async function loadBannerAds() {

  const container = document.getElementById(
    "bannerAdsCarousel"
  );

  if (!container) return;

  if (bannerCountdownInterval) {
    clearInterval(bannerCountdownInterval);
    bannerCountdownInterval = null;
  }

  if (bannerAutoSlideInterval) {
    clearInterval(bannerAutoSlideInterval);
    bannerAutoSlideInterval = null;
  }

  try {

    const snapshot = await getDocs(
      collection(db, "banners")
    );

    // ========================================
    // MOSTRAR TODOS LOS BANNERS ACTIVOS
    // No ocultar los vencidos
    // ========================================

    const banners = snapshot.docs
      .map(document => ({
        id: document.id,
        ...document.data()
      }))
      .filter(banner => {

        return (
          banner.active === true &&
          !!banner.image
        );

      });

    if (!banners.length) {

      container.innerHTML = "";
      return;

    }

    // ========================================
    // MOSTRAR BANNERS
    // ========================================

    container.innerHTML = banners.map(banner => {

      const type =
        banner.type || "promotion";

      const isCoupon =
        type === "coupon";

      const startTime =
        parseMexicoDate(banner.startDate);

      const endTime =
        parseMexicoDate(banner.endDate);

      const showTimer =
        banner.timerEnabled === true &&
        (
          Number.isFinite(startTime) ||
          Number.isFinite(endTime)
        );

      const destination =
        !isCoupon && banner.link
          ? safeUrl(banner.link)
          : "#";

      return `

        <div
          class="banner-ad-slide"
          data-banner-slide="${escapeHTML(banner.id)}"
        >

          <a
            href="${escapeHTML(destination)}"
            target="_blank"
            rel="noopener noreferrer"
            data-banner-id="${escapeHTML(banner.id)}"
            data-banner-type="${escapeHTML(type)}"
            data-copy-coupon="${banner.copyCoupon === true ? "true" : "false"}"
            data-coupon-code="${escapeHTML(banner.couponCode || "")}"
          >

            <img
              src="${escapeHTML(banner.image)}"
              alt="${escapeHTML(banner.title || "Promoción")}"
              loading="lazy"
            >

          </a>

          ${
            showTimer
              ? `
                <div
                  class="banner-countdown"
                  data-countdown="${escapeHTML(banner.id)}"
                  data-start-date="${escapeHTML(banner.startDate || "")}"
                  data-end-date="${escapeHTML(banner.endDate || "")}"
                >

                  <div class="banner-countdown-label">
                    ⏳ CARGANDO TEMPORIZADOR
                  </div>

                  <div class="banner-countdown-time">

                    <span data-days>00</span>d
                    <span data-hours>00</span>h
                    <span data-minutes>00</span>m
                    <span data-seconds>00</span>s

                  </div>

                </div>
              `
              : ""
          }

        </div>

      `;

    }).join("");

    // ========================================
    // TEMPORIZADORES DE BANNERS
    // HORARIO DE MÉXICO
    // ========================================

    function updateBannerCountdowns() {

      container
        .querySelectorAll("[data-countdown]")
        .forEach(timer => {

          const start =
            parseMexicoDate(
              timer.dataset.startDate
            );

          const end =
            parseMexicoDate(
              timer.dataset.endDate
            );

          const currentTime = Date.now();

          let target = null;
          let label = "";

          // ==================================
          // PROGRAMADO
          // ==================================

          if (
            Number.isFinite(start) &&
            currentTime < start
          ) {

            target = start;

            label =
              "⏳ ¡LA PROMOCIÓN INICIA EN!";

          }

          // ==================================
          // AGOTADO
          // Mantener banner visible
          // ==================================

          else if (
            Number.isFinite(end) &&
            currentTime >= end
          ) {

            timer.innerHTML = `
              <div class="banner-countdown-expired">
                🔴 AGOTADO
              </div>
            `;

            return;

          }

          // ==================================
          // ACTIVO
          // ==================================

          else if (
            Number.isFinite(end)
          ) {

            target = end;

            label =
              "🔥 ¡LA OFERTA TERMINA EN!";

          }

          // ==================================
          // ACTIVO SIN FECHA FINAL
          // ==================================

          else if (
            Number.isFinite(start)
          ) {

            timer.innerHTML = `
              <div class="banner-countdown-label">
                🟢 PROMOCIÓN ACTIVA
              </div>
            `;

            return;

          }

          if (!Number.isFinite(target)) {

            timer.innerHTML = `
              <div class="banner-countdown-expired">
                Fecha no válida
              </div>
            `;

            return;

          }

          const remaining = Math.max(
            0,
            target - currentTime
          );

          const days = Math.floor(
            remaining / 86400000
          );

          const hours = Math.floor(
            (remaining % 86400000) / 3600000
          );

          const minutes = Math.floor(
            (remaining % 3600000) / 60000
          );

          const seconds = Math.floor(
            (remaining % 60000) / 1000
          );

          const labelElement =
            timer.querySelector(
              ".banner-countdown-label"
            );

          if (labelElement) {

            labelElement.textContent = label;

          }

          timer.querySelector("[data-days]").textContent =
            String(days).padStart(2, "0");

          timer.querySelector("[data-hours]").textContent =
            String(hours).padStart(2, "0");

          timer.querySelector("[data-minutes]").textContent =
            String(minutes).padStart(2, "0");

          timer.querySelector("[data-seconds]").textContent =
            String(seconds).padStart(2, "0");

        });

    }

    updateBannerCountdowns();

    bannerCountdownInterval = setInterval(() => {

      if (!container.isConnected) {

        clearInterval(bannerCountdownInterval);
        bannerCountdownInterval = null;

        return;

      }

      updateBannerCountdowns();

    }, 1000);

    // ========================================
    // CLIC EN BANNERS
    // ========================================

    container
      .querySelectorAll("[data-banner-id]")
      .forEach(link => {

        link.addEventListener("click", event => {

          const bannerId =
            link.dataset.bannerId;

          const type =
            link.dataset.bannerType;

          // ==================================
          // BANNER DE CUPÓN
          // ==================================

          if (type === "coupon") {

            event.preventDefault();

            if (
              link.dataset.copyCoupon === "true"
            ) {

              copyBannerCoupon(
                link.dataset.couponCode
              );

            }

          }

          // ==================================
          // REGISTRAR CLIC
          // ==================================

          updateDoc(
            doc(
              db,
              "banners",
              bannerId
            ),
            {
              clicks: increment(1)
            }
          ).catch(error => {

            console.error(
              "Error registrando clic del banner:",
              error
            );

          });

        });

      });

    // ========================================
    // CARRUSEL AUTOMÁTICO
    // ========================================

    if (
      container.querySelectorAll(
        ".banner-ad-slide"
      ).length > 1
    ) {

      let currentSlide = 0;

      bannerAutoSlideInterval = setInterval(() => {

        if (!container.isConnected) {

          clearInterval(bannerAutoSlideInterval);
          bannerAutoSlideInterval = null;

          return;

        }

        const slides = Array.from(
          container.querySelectorAll(
            ".banner-ad-slide"
          )
        );

        if (!slides.length) return;

        if (currentSlide >= slides.length) {
          currentSlide = 0;
        }

        currentSlide =
          (currentSlide + 1) % slides.length;

        const slide = slides[currentSlide];

        const containerRect =
          container.getBoundingClientRect();

        const slideRect =
          slide.getBoundingClientRect();

        const targetLeft =
          container.scrollLeft +
          (slideRect.left - containerRect.left) -
          (container.clientWidth - slide.clientWidth) / 2;

        container.scrollTo({

          left: targetLeft,

          behavior: "smooth"

        });

      }, 4000);

    }

  } catch (error) {

    console.error(
      "Error cargando banners:",
      error
    );

  }

}

loadBannerAds();

/* =====================================================
   FIN CARRUSEL PUBLICITARIO
===================================================== */
