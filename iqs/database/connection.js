const mysql = require("mysql2/promise");

const pool = mysql.createPool({
    host: "localhost",
    user: "root",
    password: "123456",
    database: "stockai",
    waitForConnections: true,
    connectionLimit: 10
});

// In-memory candle store
const candles = {};
function updateCandle(update) {
    if (!update.price) return;

    const minute = Math.floor(update.timestamp / 60000);
    const key = `${update.symbol}_${minute}`;

    if (!candles[key]) {
        candles[key] = {
            symbol: update.symbol,
            exch: update.exch,
            exch_code: update.exchCode,
            time: new Date(minute * 60000),

            open: update.price,
            high: update.price,
            low: update.price,
            close: update.price,
            volume: update.volume || 0
        };
    } else {
        const c = candles[key];

        c.high = Math.max(c.high, update.price);
        c.low = Math.min(c.low, update.price);
        c.close = update.price;
        c.volume += update.volume || 0;
    }
}

async function flushCandlesToDB() {
    const data = Object.values(candles);

    if (data.length === 0) return;

    const query = `
        INSERT INTO candles 
        (symbol, exch, exch_code, time, open, high, low, close, volume)
        VALUES ?
        ON DUPLICATE KEY UPDATE
            high = GREATEST(high, VALUES(high)),
            low = LEAST(low, VALUES(low)),
            close = VALUES(close),
            volume = volume + VALUES(volume)
    `;

    const values = data.map(c => [
        c.symbol,
        c.exch,
        c.exch_code,
        c.time,
        c.open,
        c.high,
        c.low,
        c.close,
        c.volume
    ]);

    try {
        await pool.query(query, [values]);
        console.log(`✅ Saved ${values.length} candles`);
    } catch (err) {
        console.error("DB Error:", err.message);
    }
}
setInterval(flushCandlesToDB, 60000);

module.exports = {
    updateCandle
};