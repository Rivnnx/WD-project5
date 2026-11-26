// Допоміжна функція для захисту від XSS-вставок під час виведення тексту з БД
function escapeHtml(text) {
    if (text === null || text === undefined) {
        return "";
    }
    return String(text)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#039;");
}

// Формування рядка зірочок рейтингу
function renderStars(rating) {
    const rounded = Math.round(Number(rating) || 0);
    let starsHtml = "";
    for (let i = 1; i <= 5; i++) {
        if (i <= rounded) {
            starsHtml += '<span class="on">★</span>';
        } else {
            starsHtml += "<span>★</span>";
        }
    }
    return starsHtml;
}

// ==========================================
// 1. ГОЛОВНА СТОРІНКА ПОШУКУ (index.html)
// ==========================================
async function initSearchPage() {
    const cardsGrid = document.querySelector(".cards-grid");
    if (!cardsGrid) {
        return;
    }

    const searchForm = document.querySelector(".search-form");
    const citySelect = document.getElementById("q-city");
    const availableCheckbox = document.querySelector(".filters .switch input");
    const typeRadios = document.querySelectorAll('.filters .segmented input[type="radio"]');
    const countText = document.querySelector(".results-head p");

    function getSelectedType() {
        for (let i = 0; i < typeRadios.length; i++) {
            if (typeRadios[i].checked) {
                const labelText = typeRadios[i].parentElement.textContent.trim();
                if (labelText === "Робоче місце") {
                    return "desk";
                }
                if (labelText === "Переговорна") {
                    return "meeting";
                }
                return "all";
            }
        }
        return "all";
    }

    async function loadSpaces() {
        try {
            const params = new URLSearchParams();
            if (citySelect && citySelect.value !== "") {
                params.append("city", citySelect.value);
            }
            const selectedType = getSelectedType();
            if (selectedType !== "all") {
                params.append("type", selectedType);
            }
            if (availableCheckbox && availableCheckbox.checked) {
                params.append("available", "1");
            }

            const response = await fetch("/api/spaces?" + params.toString());
            if (!response.ok) {
                throw new Error("Не вдалося завантажити список просторів");
            }

            const spaces = await response.json();
            if (countText) {
                countText.textContent = "Знайдено: " + spaces.length;
            }

            if (spaces.length === 0) {
                cardsGrid.innerHTML =
                    '<li style="grid-column: 1 / -1;">' +
                    '<div class="card empty">' +
                    "<p><strong>Нічого не знайдено</strong></p>" +
                    '<p class="text-small text-muted mt-8">Спробуйте змінити місто, тип простору або вимкнути «Доступно зараз».</p>' +
                    "</div></li>";
                return;
            }

            let html = "";
            for (let i = 0; i < spaces.length; i++) {
                const s = spaces[i];
                let typeBadge = '<span class="badge badge-gray">Робоче місце</span>';
                if (s.type === "meeting") {
                    typeBadge = '<span class="badge badge-blue">Переговорна</span>';
                }

                let statusBadge = '<span class="badge badge-amber">Зайнято зараз</span>';
                if (s.available === 1) {
                    statusBadge = '<span class="badge badge-green">Доступно зараз</span>';
                }

                html +=
                    "<li>" +
                    '<article class="card">' +
                    '<img class="card-photo" src="' + escapeHtml(s.image) + '" alt="' + escapeHtml(s.title) + '">' +
                    '<div class="card-body">' +
                    '<div class="row row-between">' + typeBadge + statusBadge + "</div>" +
                    '<h3 class="card-title">' + escapeHtml(s.title) + "</h3>" +
                    '<p class="text-small text-muted">' + escapeHtml(s.address) + "</p>" +
                    '<div class="card-rating">' +
                    '<span class="stars" role="img" aria-label="Рейтинг ' + s.rating + ' з 5">' + renderStars(s.rating) + "</span>" +
                    "<strong>" + s.rating + "</strong>" +
                    '<span class="text-muted">(' + s.reviews_count + ")</span>" +
                    "</div>" +
                    '<div class="card-footer">' +
                    '<p class="price">' + s.price + ' ₴ <span class="price-unit">/ год</span></p>' +
                    '<a href="space.html?id=' + s.id + '" class="btn btn-outline">Переглянути</a>' +
                    "</div>" +
                    "</div>" +
                    "</article>" +
                    "</li>";
            }

            cardsGrid.innerHTML = html;
        } catch (error) {
            cardsGrid.innerHTML =
                '<li style="grid-column: 1 / -1;"><div class="alert-error">' +
                escapeHtml(error.message) +
                "</div></li>";
        }
    }

    if (searchForm) {
        searchForm.addEventListener("submit", function (event) {
            event.preventDefault();
            loadSpaces();
        });
    }

    if (availableCheckbox) {
        availableCheckbox.addEventListener("change", loadSpaces);
    }

    for (let i = 0; i < typeRadios.length; i++) {
        typeRadios[i].addEventListener("change", loadSpaces);
    }

    loadSpaces();
}

// ==========================================
// 2. ДЕТАЛЬНА СТОРІНКА ПРОСТОРУ (space.html)
// ==========================================
async function initSpacePage() {
    const detailContainer = document.querySelector(".detail");
    if (!detailContainer) {
        return;
    }

    const urlParams = new URLSearchParams(window.location.search);
    const spaceId = Number(urlParams.get("id")) || 1;

    let currentSpace = null;
    let selectedStartHour = 13;
    let selectedDuration = 1;

    const titleEl = document.querySelector(".space-title");
    const addressEl = titleEl ? titleEl.nextElementSibling : null;
    const descEl = document.querySelector(".description");
    const reviewsList = document.querySelector(".reviews");
    const widgetPriceEl = document.querySelector(".widget-price");
    const dateSelect = document.getElementById("w-date");
    const durSelect = document.getElementById("w-dur");
    const slotButtons = document.querySelectorAll(".slots .slot");
    const summaryDds = document.querySelectorAll(".widget-summary dd");
    const bookBtn = document.querySelector("aside a.btn-accent");

    function updateSummary() {
        if (!currentSpace || summaryDds.length < 2) {
            return;
        }
        const endHour = selectedStartHour + selectedDuration;
        const startText = String(selectedStartHour).padStart(2, "0") + ":00";
        const endText = String(endHour).padStart(2, "0") + ":00";
        const total = currentSpace.price * selectedDuration;

        summaryDds[0].textContent = startText + "–" + endText;
        summaryDds[1].textContent = total + " ₴";
    }

    try {
        const response = await fetch("/api/spaces/" + spaceId);
        if (!response.ok) {
            throw new Error("Простір не знайдено");
        }

        const data = await response.json();
        currentSpace = data.space;

        if (titleEl) {
            titleEl.textContent = currentSpace.title;
        }
        if (addressEl) {
            addressEl.textContent = currentSpace.address;
        }
        if (descEl) {
            descEl.textContent = currentSpace.description;
        }
        if (widgetPriceEl) {
            widgetPriceEl.textContent = currentSpace.price + " ₴";
        }

        const mainPhoto1 = document.querySelector(".gallery-main .photo-1");
        const thumbPhoto1 = document.querySelector(".gallery-thumbs .thumb-1");
        if (mainPhoto1 && currentSpace.image) {
            mainPhoto1.src = currentSpace.image;
        }
        if (thumbPhoto1 && currentSpace.image) {
            thumbPhoto1.src = currentSpace.image;
        }

        if (reviewsList) {
            let reviewsHtml = "";
            for (let i = 0; i < data.reviews.length; i++) {
                const r = data.reviews[i];
                reviewsHtml +=
                    "<li>" +
                    '<div class="row row-between">' +
                    "<strong>" + escapeHtml(r.author) + "</strong>" +
                    '<span class="text-xs text-muted">' + escapeHtml(r.created_at) + "</span>" +
                    "</div>" +
                    '<span class="stars" role="img" aria-label="Оцінка ' + r.rating + ' з 5">' + renderStars(r.rating) + "</span>" +
                    '<p class="review-text">' + escapeHtml(r.comment) + "</p>" +
                    "</li>";
            }
            if (reviewsHtml !== "") {
                reviewsList.innerHTML = reviewsHtml;
            }
        }

        updateSummary();
    } catch (error) {
        console.error("Помилка завантаження простору:", error);
    }

    for (let i = 0; i < slotButtons.length; i++) {
        slotButtons[i].addEventListener("click", function () {
            if (this.disabled) {
                return;
            }
            for (let j = 0; j < slotButtons.length; j++) {
                slotButtons[j].classList.remove("selected");
            }
            this.classList.add("selected");
            const hourStr = this.textContent.trim().split(":")[0];
            selectedStartHour = Number(hourStr);
            updateSummary();
        });
    }

    if (durSelect) {
        durSelect.addEventListener("change", function () {
            selectedDuration = Number(this.value.split(" ")[0]) || 1;
            updateSummary();
        });
    }

    if (bookBtn) {
        bookBtn.addEventListener("click", function (event) {
            if (!currentSpace) {
                return;
            }
            event.preventDefault();

            const endHour = selectedStartHour + selectedDuration;
            const timeSlot =
                String(selectedStartHour).padStart(2, "0") +
                ":00–" +
                String(endHour).padStart(2, "0") +
                ":00";

            let chosenDate = "20.10.2026";
            if (dateSelect) {
                chosenDate = dateSelect.value;
            }

            const pendingBooking = {
                space_id: currentSpace.id,
                space_title: currentSpace.title,
                address: currentSpace.address,
                image: currentSpace.image,
                price: currentSpace.price,
                booking_date: chosenDate,
                time_slot: timeSlot,
                duration: selectedDuration
            };

            sessionStorage.setItem("workhub_pending_booking", JSON.stringify(pendingBooking));
            window.location.href = "checkout.html";
        });
    }
}

// ==========================================
// 3. ОФОРМЛЕННЯ ОПЛАТИ (checkout.html)
// ==========================================
function initCheckoutPage() {
    const checkoutForm = document.querySelector(".checkout form");
    if (!checkoutForm) {
        return;
    }

    let bookingData = {
        space_id: 1,
        space_title: "Переговорна «Дніпро»",
        address: "Київ, вул. Хрещатик, 22",
        image: "images/meetTv.jpg",
        price: 450,
        booking_date: "20.10.2026",
        time_slot: "13:00–14:00",
        duration: 1
    };

    const savedRaw = sessionStorage.getItem("workhub_pending_booking");
    if (savedRaw) {
        try {
            bookingData = JSON.parse(savedRaw);
        } catch (e) {
            console.error(e);
        }
    }

    const basePrice = bookingData.price * bookingData.duration;
    const serviceFee = Math.round(basePrice * 0.05);
    const totalPrice = basePrice + serviceFee;

    const summaryPhoto = document.querySelector(".summary-photo");
    const summaryTitle = document.querySelector(".checkout-summary strong");
    const summaryDate = document.querySelector(".checkout-summary .text-muted");
    const summaryRows = document.querySelectorAll(".checkout-summary .summary div");
    const payButton = checkoutForm.querySelector('button[type="submit"]');

    if (summaryPhoto && bookingData.image) {
        summaryPhoto.src = bookingData.image;
    }
    if (summaryTitle) {
        summaryTitle.textContent = bookingData.space_title;
    }
    if (summaryDate) {
        summaryDate.textContent = bookingData.booking_date + ", " + bookingData.time_slot;
    }
    if (summaryRows.length >= 3) {
        summaryRows[0].querySelector("dt").textContent =
            bookingData.price + " ₴ × " + bookingData.duration + " год";
        summaryRows[0].querySelector("dd").textContent = basePrice + " ₴";
        summaryRows[1].querySelector("dd").textContent = serviceFee + " ₴";
        summaryRows[2].querySelector("dd").textContent = totalPrice + " ₴";
    }
    if (payButton) {
        payButton.textContent = "Сплатити " + totalPrice + " ₴";
    }

    checkoutForm.addEventListener("submit", async function (event) {
        event.preventDefault();

        const cardNameInput = document.getElementById("card-name");
        const clientName = cardNameInput ? cardNameInput.value.trim() : "";

        // Прибираємо попереднє повідомлення про помилку, якщо було
        const oldAlert = checkoutForm.querySelector(".alert-error");
        if (oldAlert) {
            oldAlert.remove();
        }

        if (clientName.length < 2) {
            if (cardNameInput) {
                cardNameInput.classList.add("input-error");
            }
            const errBox = document.createElement("div");
            errBox.className = "alert-error mt-16";
            errBox.textContent = "Вкажіть ім’я власника картки (мінімум 2 символи).";
            checkoutForm.insertBefore(errBox, payButton);
            return;
        }

        if (cardNameInput) {
            cardNameInput.classList.remove("input-error");
        }

        try {
            const response = await fetch("/api/bookings", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({
                    space_id: bookingData.space_id,
                    client_name: clientName,
                    booking_date: bookingData.booking_date,
                    time_slot: bookingData.time_slot,
                    duration: bookingData.duration
                })
            });

            const result = await response.json();
            if (!response.ok) {
                throw new Error(result.error || "Помилка під час оплати");
            }

            result.address = bookingData.address;
            sessionStorage.setItem("workhub_last_receipt", JSON.stringify(result));
            window.location.href = "success.html";
        } catch (error) {
            const errBox = document.createElement("div");
            errBox.className = "alert-error mt-16";
            errBox.textContent = error.message;
            checkoutForm.insertBefore(errBox, payButton);
        }
    });
}

// ==========================================
// 4. КВИТАНЦІЯ ПІСЛЯ ОПЛАТИ (success.html)
// ==========================================
function initSuccessPage() {
    const receiptTitle = document.querySelector(".receipt h1");
    if (!receiptTitle) {
        return;
    }

    const receiptRaw = sessionStorage.getItem("workhub_last_receipt");
    if (!receiptRaw) {
        return;
    }

    try {
        const receipt = JSON.parse(receiptRaw);
        receiptTitle.textContent = "Квитанція " + receipt.receipt_code;

        const dds = document.querySelectorAll(".receipt-list dd");
        if (dds.length >= 5) {
            dds[0].textContent = receipt.space_title;
            dds[1].textContent = receipt.address || "Київ, центр";
            dds[2].textContent = receipt.booking_date;
            dds[3].textContent = receipt.time_slot;
            dds[4].textContent = receipt.total_price + " ₴";
        }
    } catch (e) {
        console.error(e);
    }
}

// ==========================================
// 5. КАБІНЕТ КОРИСТУВАЧА (dashboard.html)
// ==========================================
async function initUserDashboard() {
    const bookingList = document.querySelector(".booking-list");
    if (!bookingList) {
        return;
    }

    let activeReviewSpaceId = 1;
    let activeReviewSpaceTitle = "Переговорна «Дніпро»";

    const reviewModalTitle = document.getElementById("review-title");
    const reviewModalSubtitle = reviewModalTitle ? reviewModalTitle.nextElementSibling : null;
    const reviewForm = document.querySelector("#review form");

    async function loadUserBookings() {
        try {
            const response = await fetch("/api/bookings");
            if (!response.ok) {
                throw new Error("Не вдалося завантажити бронювання");
            }

            const bookings = await response.json();
            let html = "";

            for (let i = 0; i < bookings.length; i++) {
                const b = bookings[i];
                let statusBadge = '<span class="badge badge-amber">Очікує підтвердження</span>';
                if (b.status === "confirmed") {
                    statusBadge = '<span class="badge badge-green">Підтверджено</span>';
                } else if (b.status === "rejected") {
                    statusBadge = '<span class="badge badge-red">Відхилено</span>';
                } else if (b.status === "completed") {
                    statusBadge = '<span class="badge badge-gray">Завершено</span>';
                }

                html +=
                    "<li>" +
                    '<article class="card booking-row">' +
                    "<div>" +
                    "<strong>" + escapeHtml(b.space_title) + "</strong>" +
                    '<p class="text-small text-muted">' +
                    escapeHtml(b.booking_date) + ", " + escapeHtml(b.time_slot) +
                    " • " + b.total_price + " ₴ (" + escapeHtml(b.receipt_code) + ")" +
                    "</p>" +
                    "</div>" +
                    '<div class="booking-actions">' +
                    statusBadge +
                    '<a href="#review" class="btn btn-outline js-open-review" data-space-id="' +
                    b.space_id +
                    '" data-space-title="' +
                    escapeHtml(b.space_title) +
                    '">Залишити відгук</a>' +
                    '<button type="button" class="btn btn-danger btn-small js-cancel-booking" data-id="' +
                    b.id +
                    '">Скасувати</button>' +
                    "</div>" +
                    "</article>" +
                    "</li>";
            }

            bookingList.innerHTML = html;

            // Прив'язка кнопок відкриття модального вікна відгуку
            const reviewBtns = bookingList.querySelectorAll(".js-open-review");
            for (let i = 0; i < reviewBtns.length; i++) {
                reviewBtns[i].addEventListener("click", function () {
                    activeReviewSpaceId = Number(this.getAttribute("data-space-id")) || 1;
                    activeReviewSpaceTitle = this.getAttribute("data-space-title") || "";
                    if (reviewModalSubtitle) {
                        reviewModalSubtitle.textContent = activeReviewSpaceTitle;
                    }
                });
            }

            // Прив'язка кнопок видалення / скасування бронювання (DELETE)
            const cancelBtns = bookingList.querySelectorAll(".js-cancel-booking");
            for (let i = 0; i < cancelBtns.length; i++) {
                cancelBtns[i].addEventListener("click", async function () {
                    const bookingId = this.getAttribute("data-id");
                    try {
                        const res = await fetch("/api/bookings/" + bookingId, {
                            method: "DELETE"
                        });
                        if (res.ok) {
                            loadUserBookings();
                        }
                    } catch (err) {
                        console.error(err);
                    }
                });
            }
        } catch (error) {
            bookingList.innerHTML =
                '<li><div class="alert-error">' + escapeHtml(error.message) + "</div></li>";
        }
    }

    if (reviewForm) {
        reviewForm.addEventListener("submit", async function (event) {
            event.preventDefault();

            const checkedStar = reviewForm.querySelector('input[name="rating"]:checked');
            const ratingValue = checkedStar ? Number(checkedStar.value) : 5;
            const textArea = document.getElementById("review-text");
            const commentValue = textArea ? textArea.value.trim() : "";

            try {
                const response = await fetch("/api/reviews", {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json"
                    },
                    body: JSON.stringify({
                        space_id: activeReviewSpaceId,
                        author: "Олександр Шраменко",
                        rating: ratingValue,
                        comment: commentValue
                    })
                });

                if (response.ok) {
                    if (textArea) {
                        textArea.value = "";
                    }
                    window.location.hash = "";
                    alert("Дякуємо! Ваш відгук збережено в базі даних.");
                }
            } catch (error) {
                console.error("Помилка надсилання відгуку:", error);
            }
        });
    }

    loadUserBookings();
}

// ==========================================
// 6. КАБІНЕТ АДМІНІСТРАТОРА (dashboard-admin.html)
// ==========================================
async function initAdminDashboard() {
    const adminTableBody = document.querySelector(".table tbody");
    if (!adminTableBody) {
        return;
    }

    const priceForm = document.querySelector(".admin-grid form");
    const priceInput1 = document.getElementById("p-1");
    const priceInput2 = document.getElementById("p-2");

    async function loadAdminBookings() {
        try {
            const response = await fetch("/api/bookings");
            if (!response.ok) {
                throw new Error("Помилка завантаження заявок");
            }

            const bookings = await response.json();
            let rowsHtml = "";

            for (let i = 0; i < bookings.length; i++) {
                const b = bookings[i];
                let actionCell = "";

                if (b.status === "pending") {
                    actionCell =
                        '<div class="actions">' +
                        '<button class="btn btn-accent btn-small js-status-btn" data-id="' + b.id + '" data-status="confirmed" type="button">Підтвердити</button>' +
                        '<button class="btn btn-danger btn-small js-status-btn" data-id="' + b.id + '" data-status="rejected" type="button">Відхилити</button>' +
                        "</div>";
                } else {
                    let badgeHtml = '<span class="badge badge-gray">Завершено</span>';
                    if (b.status === "confirmed") {
                        badgeHtml = '<span class="badge badge-green">✓ Підтверджено</span>';
                    } else if (b.status === "rejected") {
                        badgeHtml = '<span class="badge badge-red">✕ Відхилено</span>';
                    }
                    actionCell =
                        '<div class="actions">' +
                        badgeHtml +
                        '<button class="btn btn-outline btn-small js-delete-btn" data-id="' + b.id + '" type="button">Видалити</button>' +
                        "</div>";
                }

                rowsHtml +=
                    "<tr>" +
                    '<th scope="row">' + escapeHtml(b.client_name) + "</th>" +
                    "<td>" + escapeHtml(b.space_title) + "</td>" +
                    "<td>" + escapeHtml(b.booking_date) + ", " + escapeHtml(b.time_slot) + "</td>" +
                    "<td>" + b.total_price + " ₴</td>" +
                    "<td>" + actionCell + "</td>" +
                    "</tr>";
            }

            adminTableBody.innerHTML = rowsHtml;

            // Обробка кнопок Підтвердити / Відхилити (PATCH)
            const statusBtns = adminTableBody.querySelectorAll(".js-status-btn");
            for (let i = 0; i < statusBtns.length; i++) {
                statusBtns[i].addEventListener("click", async function () {
                    const id = this.getAttribute("data-id");
                    const newStatus = this.getAttribute("data-status");

                    const res = await fetch("/api/bookings/" + id, {
                        method: "PATCH",
                        headers: {
                            "Content-Type": "application/json"
                        },
                        body: JSON.stringify({ status: newStatus })
                    });

                    if (res.ok) {
                        loadAdminBookings();
                    }
                });
            }

            // Обробка кнопок Видалити (DELETE)
            const deleteBtns = adminTableBody.querySelectorAll(".js-delete-btn");
            for (let i = 0; i < deleteBtns.length; i++) {
                deleteBtns[i].addEventListener("click", async function () {
                    const id = this.getAttribute("data-id");
                    const res = await fetch("/api/bookings/" + id, {
                        method: "DELETE"
                    });
                    if (res.ok) {
                        loadAdminBookings();
                    }
                });
            }
        } catch (error) {
            adminTableBody.innerHTML =
                '<tr><td colspan="5">' + escapeHtml(error.message) + "</td></tr>";
        }
    }

    // Завантаження поточних цін у форму
    try {
        const spacesRes = await fetch("/api/spaces");
        if (spacesRes.ok) {
            const spaces = await spacesRes.json();
            for (let i = 0; i < spaces.length; i++) {
                if (spaces[i].id === 1 && priceInput1) {
                    priceInput1.value = spaces[i].price;
                }
                if (spaces[i].id === 2 && priceInput2) {
                    priceInput2.value = spaces[i].price;
                }
            }
        }
    } catch (e) {
        console.error(e);
    }

    // Збереження нових цін (PATCH)
    if (priceForm) {
        priceForm.addEventListener("submit", async function (event) {
            event.preventDefault();

            const price1 = Number(priceInput1.value);
            const price2 = Number(priceInput2.value);

            try {
                await fetch("/api/spaces/1", {
                    method: "PATCH",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ price: price1 })
                });

                await fetch("/api/spaces/2", {
                    method: "PATCH",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ price: price2 })
                });

                alert("Нові тарифи успішно збережено в базі даних!");
            } catch (error) {
                alert("Не вдалося оновити ціни.");
            }
        });
    }

    loadAdminBookings();
}

// Ініціалізація відповідного модуля після завантаження DOM
document.addEventListener("DOMContentLoaded", function () {
    initSearchPage();
    initSpacePage();
    initCheckoutPage();
    initSuccessPage();
    initUserDashboard();
    initAdminDashboard();
});
