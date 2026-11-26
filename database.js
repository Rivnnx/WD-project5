const sqlite3 = require("sqlite3").verbose();
require("dotenv").config();

const dbPath = process.env.DB_PATH || "./workhub.db";
const db = new sqlite3.Database(dbPath);

// Обгортка для запитів на зміну даних (INSERT, UPDATE, DELETE) через Promise
function dbRun(sql, params = []) {
    return new Promise(function (resolve, reject) {
        db.run(sql, params, function (err) {
            if (err) {
                reject(err);
            } else {
                resolve({ lastID: this.lastID, changes: this.changes });
            }
        });
    });
}

// Обгортка для отримання одного запису (SELECT)
function dbGet(sql, params = []) {
    return new Promise(function (resolve, reject) {
        db.get(sql, params, function (err, row) {
            if (err) {
                reject(err);
            } else {
                resolve(row);
            }
        });
    });
}

// Обгортка для отримання списку записів (SELECT)
function dbAll(sql, params = []) {
    return new Promise(function (resolve, reject) {
        db.all(sql, params, function (err, rows) {
            if (err) {
                reject(err);
            } else {
                resolve(rows);
            }
        });
    });
}

// Створення таблиць і початкове наповнення бази даних
async function initDatabase() {
    await dbRun(`
        CREATE TABLE IF NOT EXISTS spaces (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            title TEXT NOT NULL,
            city TEXT NOT NULL,
            address TEXT NOT NULL,
            type TEXT NOT NULL,
            price INTEGER NOT NULL,
            rating REAL NOT NULL,
            reviews_count INTEGER NOT NULL,
            available INTEGER NOT NULL DEFAULT 1,
            image TEXT NOT NULL,
            description TEXT NOT NULL
        )
    `);

    await dbRun(`
        CREATE TABLE IF NOT EXISTS bookings (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            receipt_code TEXT NOT NULL,
            space_id INTEGER NOT NULL,
            space_title TEXT NOT NULL,
            client_name TEXT NOT NULL,
            booking_date TEXT NOT NULL,
            time_slot TEXT NOT NULL,
            duration INTEGER NOT NULL,
            total_price INTEGER NOT NULL,
            status TEXT NOT NULL DEFAULT 'pending',
            FOREIGN KEY (space_id) REFERENCES spaces(id)
        )
    `);

    await dbRun(`
        CREATE TABLE IF NOT EXISTS reviews (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            space_id INTEGER NOT NULL,
            author TEXT NOT NULL,
            rating INTEGER NOT NULL,
            comment TEXT,
            created_at TEXT NOT NULL,
            FOREIGN KEY (space_id) REFERENCES spaces(id)
        )
    `);

    // Перевіряємо, чи вже є дані в таблиці spaces
    const existingSpaces = await dbGet("SELECT COUNT(*) AS count FROM spaces");
    if (existingSpaces.count === 0) {
        const initialSpaces = [
            [
                "Переговорна «Дніпро»",
                "Київ",
                "Київ, вул. Хрещатик, 22",
                "meeting",
                450,
                4.8,
                126,
                1,
                "images/meetTv.jpg",
                "Світла переговорна на 8 осіб у центрі Києва. Підходить для зустрічей з клієнтами, воркшопів і стендапів. Є система відеозв’язку та шумоізоляція."
            ],
            [
                "Open space «Липки»",
                "Київ",
                "Київ, вул. Інститутська, 8",
                "desk",
                120,
                4.6,
                312,
                1,
                "images/openPlants.jpg",
                "Просторий open space з живими рослинами, ергономічними кріслами та швидкісним Wi-Fi у центрі Києва."
            ],
            [
                "Cowork «Стара Фабрика»",
                "Львів",
                "Львів, вул. Городоцька, 36",
                "desk",
                90,
                4.7,
                204,
                0,
                "images/loftBar.jpg",
                "Атмосферний лофт-коворкінг у Львові з кав'ярнею, зонами відпочинку та тихими кабінками для дзвінків."
            ],
            [
                "Переговорна «Ринок»",
                "Львів",
                "Львів, пл. Ринок, 14",
                "meeting",
                350,
                4.5,
                78,
                1,
                "images/meetGreen.jpg",
                "Затишна переговорна кімната з видом на площу Ринок, обладнана екраном та маркерною дошкою."
            ],
            [
                "Hub «Дерибасівська»",
                "Одеса",
                "Одеса, вул. Дерибасівська, 10",
                "desk",
                110,
                4.4,
                95,
                1,
                "images/openWindow.jpg",
                "Світлий робочий простір біля Дерибасівської з панорамними вікнами та безлімітною кавою."
            ],
            [
                "Переговорна «Лиман»",
                "Одеса",
                "Одеса, вул. Пушкінська, 52",
                "meeting",
                400,
                4.9,
                41,
                0,
                "images/meetPink.jpg",
                "Сучасна переговорна кімната для презентацій і командних сесій в історичному центрі Одеси."
            ]
        ];

        for (let i = 0; i < initialSpaces.length; i++) {
            await dbRun(
                `INSERT INTO spaces (title, city, address, type, price, rating, reviews_count, available, image, description)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                initialSpaces[i]
            );
        }

        // Початкові бронювання (для кабінету адміністратора та користувача)
        const initialBookings = [
            ["WH-482901", 1, "Переговорна «Дніпро»", "Олена Коваль", "20.10.2026", "10:00–12:00", 2, 900, "pending"],
            ["WH-482902", 2, "Open space «Липки»", "Максим Бондар", "20.10.2026", "09:00–18:00", 9, 1080, "pending"],
            ["WH-482903", 1, "Переговорна «Дніпро»", "TechStart LLC", "21.10.2026", "14:00–17:00", 3, 1350, "pending"],
            ["WH-482850", 1, "Переговорна «Дніпро»", "Олександр Шраменко", "14.10.2026", "10:00–12:00", 2, 900, "completed"],
            ["WH-482812", 2, "Open space «Липки»", "Олександр Шраменко", "09.10.2026", "09:00–17:00", 8, 960, "completed"]
        ];

        for (let i = 0; i < initialBookings.length; i++) {
            await dbRun(
                `INSERT INTO bookings (receipt_code, space_id, space_title, client_name, booking_date, time_slot, duration, total_price, status)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                initialBookings[i]
            );
        }

        // Початкові відгуки для сторінки space.html
        const initialReviews = [
            [1, "Олена К.", 5, "Зручна локація, швидкий інтернет, у переговорній усе працює з першого разу.", "12 жовтня 2026"],
            [1, "Андрій М.", 4, "Чисто і тихо. Хотілося б більше розеток біля столів, але загалом чудово.", "3 жовтня 2026"],
            [1, "Ірина П.", 5, "Бронювання за хвилину, QR-код спрацював на вході без черги.", "28 вересня 2026"]
        ];

        for (let i = 0; i < initialReviews.length; i++) {
            await dbRun(
                `INSERT INTO reviews (space_id, author, rating, comment, created_at)
                 VALUES (?, ?, ?, ?, ?)`,
                initialReviews[i]
            );
        }
    }
}

module.exports = {
    dbRun,
    dbGet,
    dbAll,
    initDatabase
};
