const cars = [
  { name: "BMW M4", model: "M4", type: "M PERFORMANCE", price: "$79,100" },
  { name: "BMW M5", model: "M5", type: "SPORT SEDAN", price: "$119,500" },
  { name: "BMW M8", model: "M8", type: "GRAN COUPE", price: "$138,800" },
  { name: "BMW X5", model: "X5", type: "LUXURY SUV", price: "$65,700" },
  { name: "BMW X6", model: "X6", type: "SPORT SUV", price: "$74,500" },
  { name: "BMW X7", model: "X7", type: "LUXURY SUV", price: "$83,500" },
  { name: "BMW i7", model: "i7", type: "ELECTRIC LUXURY", price: "$105,700" },
  { name: "BMW Z4", model: "Z4", type: "ROADSTER", price: "$54,500" }
];

const ANGLES = ["front", "side", "rear"];

const FALLBACK_IMG =
  "https://images.unsplash.com/photo-1555215695-3004980ad54e?auto=format&fit=crop&w=800&q=80";

const track = document.getElementById("carouselTrack");
const counter = document.getElementById("counter");
const progressBar = document.getElementById("progressBar");

let currentIndex = 0;

// ---------- Wikimedia Commons'dan rasm qidirish ----------

async function searchCommons(query) {
  const url =
    "https://commons.wikimedia.org/w/api.php?action=query&format=json&origin=*" +
    "&generator=search&gsrnamespace=6&gsrlimit=30" +
    "&gsrsearch=" + encodeURIComponent(query) +
    "&prop=imageinfo&iiprop=url&iiurlwidth=800";

  try {
    const res = await fetch(url);
    const data = await res.json();
    if (!data.query) return [];

    return Object.values(data.query.pages)
      .sort((a, b) => a.index - b.index)
      .filter(p => p.imageinfo && p.imageinfo[0] && p.imageinfo[0].thumburl)
      .map(p => ({ title: p.title, url: p.imageinfo[0].thumburl }));
  } catch (e) {
    return [];
  }
}

// Fayl nomidan rakursni aniqlash (tartib muhim: rear -> side -> front)
function detectAngle(title) {
  const t = title.toLowerCase();
  if (/\b(rear|back|tail)\b/.test(t)) return "rear";
  if (/\b(side|profile|left|right)\b/.test(t)) return "side";
  if (/\b(front|grille|nose)\b/.test(t)) return "front";
  return null;
}

// Rakurs so'zlarini olib tashlab, "turkum" kalitini olish.
// Bir xil kalitli rasmlar odatda bitta mashinaning rasmlari bo'ladi.
function baseKey(title) {
  return title
    .replace(/^file:/i, "")
    .replace(/\.[a-z0-9]+$/i, "")
    .toLowerCase()
    .replace(/\(\d+\)/g, " ")
    .replace(/\b(front|rear|back|side|left|right|view|profile|three|quarter|tail|grille|nose|\d+)\b/g, " ")
    .replace(/[\s_\-,]+/g, " ")
    .trim();
}

// Modelga bitta mashinaning front/side/rear rasmlarini topish
async function findCarSet(model) {
  const queries = [
    `BMW ${model} front filetype:bitmap`,
    `BMW ${model} side filetype:bitmap`,
    `BMW ${model} profile filetype:bitmap`,
    `BMW ${model} rear filetype:bitmap`,
    `BMW ${model} filetype:bitmap`
  ];

  const lists = await Promise.all(queries.map(searchCommons));

  // Takrorlarni olib tashlash
  const unique = new Map();
  lists.flat().forEach(p => { if (!unique.has(p.title)) unique.set(p.title, p); });

  const modelRegex = new RegExp(`(^|[^a-z0-9])${model.toLowerCase()}([^a-z0-9]|$)`, "i");

  const pool = [...unique.values()].filter(
    p => modelRegex.test(p.title) && /\.(jpe?g|png)$/i.test(p.title)
  );

  // Turkumlarga bo'lish
  const groups = {};
  pool.forEach(p => {
    const key = baseKey(p.title);
    if (!groups[key]) groups[key] = { imgs: {}, all: [], numbered: false };
    const g = groups[key];
    const angle = detectAngle(p.title);
    if (/\d{6,}/.test(p.title)) g.numbered = true;
    if (angle && !g.imgs[angle]) g.imgs[angle] = p.url;
    g.all.push(p.url);
  });

  // Eng yaxshi turkum: ko'proq rakurs va ko'proq rasm
  let best = null;
  let bestScore = -1;
  Object.values(groups).forEach(g => {
    const score =
      Object.keys(g.imgs).length * 10 + g.all.length * 3 + (g.numbered ? 0 : 5);
    if (score > bestScore) { best = g; bestScore = score; }
  });

  if (!best) {
    return {
      front: FALLBACK_IMG, side: FALLBACK_IMG, rear: FALLBACK_IMG,
      altSide: true, altRear: true
    };
  }

  const first = best.imgs.front || best.all[0];
  const used = new Set();

  const front = first;
  used.add(front);

  // Boshqa rakurslar uchun: avval aniq nomli, so'ng shu mashinaning boshqa rasmi
  function pickOther(preferred) {
    if (preferred && !used.has(preferred)) return preferred;
    return best.all.find(u => !used.has(u)) || null;
  }

  let side = pickOther(best.imgs.side);
  if (side) used.add(side);

  let rear = pickOther(best.imgs.rear);
  if (rear) used.add(rear);

  // Hech qanday boshqa rasm yo'q bo'lsa — o'sha rasmning o'zi burilgan holda
  const altSide = !side;
  const altRear = !rear;

  return {
    front,
    side: side || front,
    rear: rear || front,
    altSide,
    altRear
  };
}

// ---------- Cardlarni yaratish ----------

function renderCars() {
  track.innerHTML = "";

  cars.forEach(car => {
    const card = document.createElement("article");
    card.className = "car-card";

    card.innerHTML = `
      <div class="car-info">
        <h3>${car.name}</h3>
        <span>${car.type}</span>
      </div>

      <div class="car-image">
        <div class="img-status">LOADING...</div>
        <img alt="${car.name}">
      </div>

      <div class="angle-buttons">
        <button class="active" data-angle="0">FRONT</button>
        <button data-angle="1">SIDE</button>
        <button data-angle="2">REAR</button>
      </div>

      <div class="car-bottom">
        <p>STARTING PRICE</p>
        <div class="price">${car.price}</div>
      </div>
    `;

    const img = card.querySelector("img");
    const status = card.querySelector(".img-status");

    let carSet = null;
    let currentAngle = 0;

    function showAngle() {
      if (!carSet) return; // rasmlar hali yuklanmagan

      const angleName = ANGLES[currentAngle];
      const src = carSet[angleName];

      img.classList.remove("alt-side", "alt-rear");
      if (angleName === "side" && carSet.altSide) img.classList.add("alt-side");
      if (angleName === "rear" && carSet.altRear) img.classList.add("alt-rear");

      img.classList.remove("loaded");
      status.textContent = "LOADING...";
      status.style.display = "flex";

      img.onload = () => {
        img.classList.add("loaded");
        status.style.display = "none";
      };
      img.onerror = () => {
        if (img.src !== FALLBACK_IMG) img.src = FALLBACK_IMG;
      };

      // Bir xil rasm bo'lsa onload qayta ishlamasligi mumkin
      if (img.src === src && img.complete) {
        img.classList.add("loaded");
        status.style.display = "none";
      } else {
        img.src = src;
      }
    }

    card.querySelectorAll(".angle-buttons button").forEach(button => {
      button.addEventListener("click", () => {
        card.querySelectorAll(".angle-buttons button")
          .forEach(btn => btn.classList.remove("active"));
        button.classList.add("active");
        currentAngle = Number(button.dataset.angle);
        showAngle();
      });
    });

    track.appendChild(card);

    findCarSet(car.model).then(set => {
      carSet = set;
      showAngle();
    });
  });

  updateCarousel();
}

// ---------- Carousel ----------

function getVisibleCards() {
  if (window.innerWidth <= 600) return 1;
  if (window.innerWidth <= 900) return 2;
  return 3;
}

function updateCarousel() {
  const cards = track.querySelectorAll(".car-card");
  if (!cards.length) return;

  const visible = getVisibleCards();
  const maxIndex = Math.max(0, cars.length - visible);
  currentIndex = Math.min(currentIndex, maxIndex);

  const cardWidth = cards[0].getBoundingClientRect().width;
  const gap = 22;

  track.style.transform = `translateX(-${currentIndex * (cardWidth + gap)}px)`;

  counter.textContent =
    `${String(currentIndex + 1).padStart(2, "0")} / ${String(cars.length).padStart(2, "0")}`;

  progressBar.style.width = `${((currentIndex + visible) / cars.length) * 100}%`;
}

document.getElementById("nextBtn").addEventListener("click", () => {
  const maxIndex = cars.length - getVisibleCards();
  currentIndex = currentIndex >= maxIndex ? 0 : currentIndex + 1;
  updateCarousel();
});

document.getElementById("prevBtn").addEventListener("click", () => {
  const maxIndex = cars.length - getVisibleCards();
  currentIndex = currentIndex <= 0 ? maxIndex : currentIndex - 1;
  updateCarousel();
});

// ---------- Mobil menyu ----------

const menuBtn = document.getElementById("menuBtn");
const navLinks = document.getElementById("navLinks");

menuBtn.addEventListener("click", () => navLinks.classList.toggle("show"));
navLinks.querySelectorAll("a").forEach(link => {
  link.addEventListener("click", () => navLinks.classList.remove("show"));
});

// ---------- Aloqa formasi ----------

document.getElementById("contactForm").addEventListener("submit", function (event) {
  event.preventDefault();

  const name = document.getElementById("userName").value;
  const email = document.getElementById("userEmail").value;
  const subject = document.getElementById("userSubject").value;
  const message = document.getElementById("userMessage").value;

  const receiver = "your@email.com";
  const body = `Name: ${name}\nEmail: ${email}\n\nMessage:\n${message}`;

  document.getElementById("formStatus").textContent =
    "Email yuborish oynasi ochilmoqda...";

  window.location.href =
    `mailto:${receiver}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
});

window.addEventListener("resize", updateCarousel);

renderCars();