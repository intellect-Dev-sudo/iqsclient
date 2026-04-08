'use strict';

/**
 * TypeConverter
 * Direct port of Dart's TypeConverter — all operations are little-endian
 * to match the IQS binary protocol.
 */
class TypeConverter {
    // ── READ ──────────────────────────────────────────────────────────────────

    static byteToDouble(buf) {
        return buf.readDoubleLE(0);
    }

    static byteToFloat(buf) {
        return buf.readFloatLE(0);
    }

    static byteToInt(buf) {
        return buf.readInt32LE(0);
    }

    static byteToLong(buf) {
        // Node.js < 20 may lack readBigInt64LE; use Number for most stock data
        return Number(buf.readBigInt64LE(0));
    }

    static byteToShort(buf) {
        return buf.readInt16LE(0);
    }

    static byteToUShort(buf) {
        return buf.readUInt16LE(0);
    }

    // ── WRITE ─────────────────────────────────────────────────────────────────

    static doubleToByte(d) {
        const buf = Buffer.allocUnsafe(8);
        buf.writeDoubleLE(d, 0);
        return buf;
    }

    static floatToByte(f) {
        const buf = Buffer.allocUnsafe(4);
        buf.writeFloatLE(f, 0);
        return buf;
    }

    static intToByte(i) {
        const buf = Buffer.allocUnsafe(4);
        buf.writeInt32LE(i, 0);
        return buf;
    }

    static longToByte(j) {
        const buf = Buffer.allocUnsafe(8);
        buf.writeBigInt64LE(BigInt(j), 0);
        return buf;
    }

    static shortToByte(s) {
        const buf = Buffer.allocUnsafe(2);
        buf.writeInt16LE(s, 0);
        return buf;
    }

    static ushortToByte(s) {
        const buf = Buffer.allocUnsafe(2);
        buf.writeUInt16LE(s, 0);
        return buf;
    }

    static charToByte(c) {
        const buf = Buffer.allocUnsafe(1);
        buf.writeInt8(c, 0);
        return buf;
    }
}

module.exports = TypeConverter;