const express = require("express");
const path = require("path");
require("dotenv").config();

const { dbRun, dbGet, dbAll, initDatabase } = require("./database");

const app = express();
const PORT = process.env.PORT || 3000;

// Парсинг JSON у тілі HTTP-запитів
app.use(express.json());

// Роздача клієнтських файлів (HTML, CSS, JS, images)
app.use(express.static(path.join(__dirname, "public")));

// ==========================================
// 1. READ (GET) — Отримання списку просторів із фільтрацією
// ==========================================
app.get("/api/spaces", async function (req, res) {
    try {
        const city = req.query.city;
        const type = req.query.type;
        const available = req.query.available;

        let sql = "SELECT * FROM spaces WHERE 1=1";
        const params = [];

        if (city && city !== "") {
            sql += " AND city = ?";
            params.push(city);
        }

        if (type && type !== "" && type !== "all") {
            sql += " AND type = ?";
            params.push(type);
        }

        if (available === "1") {
            sql += " AND available = 1";
        }

        const spaces = await dbAll(sql, params);
        res.json(spaces);
    } catch (error) {
        res.status(500).json({ error: "Помилка сервера під час отримання просторів" });
    }
});

// ==========================================
// 2. READ (GET) — Отримання одного простору та його відгуків
// ==========================================
app.get("/api/spaces/:id", async function (req, res) {
    try {
        const spaceId = Number(req.params.id);
        if (Number.isNaN(spaceId)) {
            return res.status(400).json({ error: "Некоректний ID простору" });
        }

        const space = await dbGet("SELECT * FROM spaces WHERE id = ?", [spaceId]);
        if (!space) {
            return res.status(404).json({ error: "Простір не знайдено" });
        }

        const reviews = await dbAll(
            "SELECT * FROM reviews WHERE space_id = ? ORDER BY id DESC",
            [spaceId]
        );

        res.json({ space: space, reviews: reviews });
    } catch (error) {
        res.status(500).json({ error: "Помилка сервера під час завантаження деталей" });
    }
});

// ==========================================
// 3. UPDATE (PATCH) — Оновлення ціни простору (кабінет адміністратора)
// ==========================================
app.patch("/api/spaces/:id", async function (req, res) {
    try {
        const spaceId = Number(req.params.id);
        const newPrice = Number(req.body.price);

        if (Number.isNaN(spaceId) || Number.isNaN(newPrice) || newPrice <= 0) {
            return res.status(400).json({ error: "Ціна повинна бути додатним числом" });
        }

        const result = await dbRun(
            "UPDATE spaces SET price = ? WHERE id = ?",
            [newPrice, spaceId]
        );

        if (result.changes === 0) {
            return res.status(404).json({ error: "Простір не знайдено" });
        }

        res.json({ message: "Ціну успішно оновлено", id: spaceId, price: newPrice });
    } catch (error) {
        res.status(500).json({ error: "Помилка оновлення ціни" });
    }
});

// ==========================================
// 4. READ (GET) — Отримання всіх бронювань
// ==========================================
app.get("/api/bookings", async function (req, res) {
    try {
        const bookings = await dbAll("SELECT * FROM bookings ORDER BY id DESC");
        res.json(bookings);
    } catch (error) {
        res.status(500).json({ error: "Помилка отримання бронювань" });
    }
});

// ==========================================
// 5. CREATE (POST) — Створення нового бронювання (оплата)
// ==========================================
app.post("/api/bookings", async function (req, res) {
    try {
        const spaceId = Number(req.body.space_id);
        const clientName = String(req.body.client_name || "").trim();
        const bookingDate = String(req.body.booking_date || "").trim();
        const timeSlot = String(req.body.time_slot || "").trim();
        const duration = Number(req.body.duration);

        // Валідація вхідних даних
        if (!clientName || clientName.length < 2) {
            return res.status(400).json({ error: "Вкажіть коректне ім'я власника картки" });
        }
        if (Number.isNaN(spaceId) || !bookingDate || !timeSlot || Number.isNaN(duration) || duration <= 0) {
            return res.status(400).json({ error: "Заповніть усі параметри бронювання" });
        }

        const space = await dbGet("SELECT * FROM spaces WHERE id = ?", [spaceId]);
        if (!space) {
            return res.status(404).json({ error: "Обраний простір не знайдено" });
        }

        // Розрахунок суми на сервері (вартість * тривалість + 5% сервісний збір)
        const basePrice = space.price * duration;
        const serviceFee = Math.round(basePrice * 0.05);
        const totalPrice = basePrice + serviceFee;

        // Генерація номера квитанції (наприклад, WH-482915)
        const randomNum = Math.floor(100000 + Math.random() * 900000);
        const receiptCode = "WH-" + randomNum;

        const result = await dbRun(
            `INSERT INTO bookings (receipt_code, space_id, space_title, client_name, booking_date, time_slot, duration, total_price, status)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending')`,
            [receiptCode, space.id, space.title, clientName, bookingDate, timeSlot, duration, totalPrice]
        );

        const createdBooking = await dbGet("SELECT * FROM bookings WHERE id = ?", [result.lastID]);
        res.status(201).json(createdBooking);
    } catch (error) {
        res.status(500).json({ error: "Помилка створення бронювання" });
    }
});

// ==========================================
// 6. UPDATE (PATCH) — Підтвердження або відхилення заявки адміністратором
// ==========================================
app.patch("/api/bookings/:id", async function (req, res) {
    try {
        const bookingId = Number(req.params.id);
        const status = req.body.status;

        if (Number.isNaN(bookingId)) {
            return res.status(400).json({ error: "Некоректний ID бронювання" });
        }

        if (status !== "confirmed" && status !== "rejected" && status !== "completed") {
            return res.status(400).json({ error: "Недопустимий статус бронювання" });
        }

        const result = await dbRun(
            "UPDATE bookings SET status = ? WHERE id = ?",
            [status, bookingId]
        );

        if (result.changes === 0) {
            return res.status(404).json({ error: "Бронювання не знайдено" });
        }

        res.json({ message: "Статус оновлено", id: bookingId, status: status });
    } catch (error) {
        res.status(500).json({ error: "Помилка оновлення статусу" });
    }
});

// ==========================================
// 7. DELETE (DELETE) — Видалення запису бронювання
// ==========================================
app.delete("/api/bookings/:id", async function (req, res) {
    try {
        const bookingId = Number(req.params.id);
        if (Number.isNaN(bookingId)) {
            return res.status(400).json({ error: "Некоректний ID бронювання" });
        }

        const result = await dbRun("DELETE FROM bookings WHERE id = ?", [bookingId]);
        if (result.changes === 0) {
            return res.status(404).json({ error: "Бронювання не знайдено" });
        }

        res.json({ message: "Бронювання видалено", id: bookingId });
    } catch (error) {
        res.status(500).json({ error: "Помилка видалення бронювання" });
    }
});

// ==========================================
// 8. CREATE (POST) — Додавання нового відгуку
// ==========================================
app.post("/api/reviews", async function (req, res) {
    try {
        const spaceId = Number(req.body.space_id);
        const author = String(req.body.author || "Користувач").trim();
        const rating = Number(req.body.rating);
        const comment = String(req.body.comment || "").trim();

        if (Number.isNaN(spaceId) || Number.isNaN(rating) || rating < 1 || rating > 5) {
            return res.status(400).json({ error: "Оберіть оцінку від 1 до 5 зірок" });
        }

        const today = new Date().toLocaleDateString("uk-UA", {
            day: "numeric",
            month: "long",
            year: "numeric"
        });

        const result = await dbRun(
            "INSERT INTO reviews (space_id, author, rating, comment, created_at) VALUES (?, ?, ?, ?, ?)",
            [spaceId, author, rating, comment, today]
        );

        res.status(201).json({
            id: result.lastID,
            space_id: spaceId,
            author: author,
            rating: rating,
            comment: comment,
            created_at: today
        });
    } catch (error) {
        res.status(500).json({ error: "Помилка збереження відгуку" });
    }
});

// Запуск сервера після ініціалізації бази даних
async function startServer() {
    try {
        await initDatabase();
        app.listen(PORT, function () {
            console.log("Сервер WorkHub запущено: http://localhost:" + PORT);
        });
    } catch (error) {
        console.error("Не вдалося запустити сервер:", error);
    }
}

startServer();
