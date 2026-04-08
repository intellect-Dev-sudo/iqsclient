'use strict';

const TypeConverter = require('./TypeConverter');

// ─────────────────────────────────────────────────────────────────────────────
// BaseStruct
// ─────────────────────────────────────────────────────────────────────────────
class BaseStruct {
    constructor() {
        this.sizeInBytes = 0;
        this.valueInBytes = Buffer.alloc(0);
    }
    toBytes() { return this.valueInBytes; }
    setValueAsBytes(buf) { this.valueInBytes = buf; }
    sizeOf() { return this.sizeInBytes; }
}

// ─────────────────────────────────────────────────────────────────────────────
// ByteStruct  (1 byte, uint8)
// ─────────────────────────────────────────────────────────────────────────────
class ByteStruct extends BaseStruct {
    constructor(value = 0) {
        super();
        this._value = value;
        this.sizeInBytes = 1;
    }
    toBytes() {
        const buf = Buffer.allocUnsafe(1);
        buf.writeUInt8(this._value, 0);
        return buf;
    }
    toByte() { return this._value; }
    setValue(i) { this._value = i; }
    getValue() { return this._value; }
    sizeOf() { return 1; }
    // Override base no-op — read the single byte out of the slice
    setValueAsBytes(buf) { this._value = buf.readUInt8(0); }
}

// ─────────────────────────────────────────────────────────────────────────────
// CharStruct  (1 byte, signed — same as Dart CharStruct via charToByte/Int8)
// ─────────────────────────────────────────────────────────────────────────────
class CharStruct extends BaseStruct {
    constructor(value = 32) {   // 32 = space
        super();
        this._value = value;
        this.sizeInBytes = 1;
    }
    toBytes() { return TypeConverter.charToByte(this._value); }
    toByte() { return this._value; }
    setValueChar(ch) { this._value = ch.charCodeAt(0); }
    setValue(i) { this._value = i; }
    getValue() { return this._value; }
    getValueChar() { return String.fromCharCode(this._value); }
    sizeOf() { return 1; }
    // Override base no-op — read the single byte out of the slice
    setValueAsBytes(buf) { this._value = buf.readInt8(0); }
}

// ─────────────────────────────────────────────────────────────────────────────
// CharArrStruct  (fixed-length ASCII char array)
// ─────────────────────────────────────────────────────────────────────────────
class CharArrStruct extends BaseStruct {
    constructor(length) {
        super();
        this._value = Buffer.alloc(length);
        this.sizeInBytes = length;
    }
    /** Write a string into the buffer, right-padded with spaces */
    setValue(s, length) {
        const padded = s.trim().padEnd(length, ' ').slice(0, length);
        this._value = Buffer.alloc(length);
        for (let i = 0; i < length; i++) {
            this._value[i] = padded.charCodeAt(i);
        }
        this.sizeInBytes = length;
    }
    getValue() { return this._value.toString('ascii').trimEnd(); }
    toBytes() { return this._value; }
    setValueAsBytes(buf) {
        this._value = buf;
        this.sizeInBytes = buf.length;
    }
    sizeOf() { return this.sizeInBytes; }
}

// ─────────────────────────────────────────────────────────────────────────────
// IntStruct  (4 bytes, signed LE)
// ─────────────────────────────────────────────────────────────────────────────
class IntStruct extends BaseStruct {
    constructor(value = 0) {
        super();
        this._value = value;
        this.sizeInBytes = 4;
    }
    toBytes() { return TypeConverter.intToByte(this._value); }
    setValueAsBytes(buf) { this._value = TypeConverter.byteToInt(buf); }
    setValue(v) { this._value = v; }
    getValue() { return this._value; }
    sizeOf() { return 4; }
}

// ─────────────────────────────────────────────────────────────────────────────
// ShortStruct  (2 bytes, signed LE)
// ─────────────────────────────────────────────────────────────────────────────
class ShortStruct extends BaseStruct {
    constructor(value = 0) {
        super();
        this._value = value;
        this.sizeInBytes = 2;
    }
    toBytes() { return TypeConverter.shortToByte(this._value); }
    setValueAsBytes(buf) { this._value = TypeConverter.byteToShort(buf); }
    setValue(v) { this._value = v; }
    getValue() { return this._value; }
    sizeOf() { return 2; }
}

// ─────────────────────────────────────────────────────────────────────────────
// UShortStruct  (2 bytes, unsigned LE)
// ─────────────────────────────────────────────────────────────────────────────
class UShortStruct extends BaseStruct {
    constructor(value = 0) {
        super();
        this._value = value;
        this.sizeInBytes = 2;
    }
    toBytes() { return TypeConverter.ushortToByte(this._value); }
    setValueAsBytes(buf) { this._value = TypeConverter.byteToUShort(buf); }
    setValue(v) { this._value = v; }
    getValue() { return this._value; }
    sizeOf() { return 2; }
}

// ─────────────────────────────────────────────────────────────────────────────
// FloatStruct  (4 bytes, float32 LE)
// ─────────────────────────────────────────────────────────────────────────────
class FloatStruct extends BaseStruct {
    constructor(value = 0) {
        super();
        this._value = value;
        this.sizeInBytes = 4;
    }
    toBytes() { return TypeConverter.floatToByte(this._value); }
    setValueAsBytes(buf) { this._value = TypeConverter.byteToFloat(buf); }
    setValue(v) { this._value = v; }
    getValue() { return this._value; }
    sizeOf() { return 4; }
}

// ─────────────────────────────────────────────────────────────────────────────
// DoubleStruct  (8 bytes, float64 LE)
// ─────────────────────────────────────────────────────────────────────────────
class DoubleStruct extends BaseStruct {
    constructor(value = 0) {
        super();
        this._value = value;
        this.sizeInBytes = 8;
    }
    toBytes() { return TypeConverter.doubleToByte(this._value); }
    setValueAsBytes(buf) { this._value = TypeConverter.byteToDouble(buf); }
    setValue(v) { this._value = v; }
    getValue() { return this._value; }
    sizeOf() { return 8; }
}

// ─────────────────────────────────────────────────────────────────────────────
// LongStruct  (8 bytes, int64 LE)
// ─────────────────────────────────────────────────────────────────────────────
class LongStruct extends BaseStruct {
    constructor(value = 0) {
        super();
        this._value = value;
        this.sizeInBytes = 8;
    }
    toBytes() { return TypeConverter.longToByte(this._value); }
    setValueAsBytes(buf) { this._value = TypeConverter.byteToLong(buf); }
    setValue(v) { this._value = v; }
    getValue() { return this._value; }
    sizeOf() { return 8; }
}

// ─────────────────────────────────────────────────────────────────────────────
// ByteArrStruct  (fixed-length raw byte array)
// ─────────────────────────────────────────────────────────────────────────────
class ByteArrStruct extends BaseStruct {
    constructor(length) {
        super();
        this._value = Buffer.alloc(length);
        this.sizeInBytes = length;
    }
    toBytes() { return Buffer.from(this._value); }
    setValueAsBytes(buf) { this._value = Buffer.from(buf); this.sizeInBytes = buf.length; }
    /** Allow setting raw Buffer directly (used for junk field) */
    setValueAsBuffer(buf) { this._value = buf; this.sizeInBytes = buf.length; }
    getValue() { return this._value; }
    sizeOf() { return this.sizeInBytes; }
}

// ─────────────────────────────────────────────────────────────────────────────
// ObjectStruct  (composite — serialises/deserialises ordered field list)
// ─────────────────────────────────────────────────────────────────────────────
class ObjectStruct {
    constructor() {
        this.fields = [];
    }

    _fieldSize(f) {
        if (f instanceof ByteArrStruct) return f.sizeOf();
        if (f instanceof CharArrStruct) return f.sizeOf();
        if (f instanceof ObjectStruct) return f.sizeOf();
        return f.sizeInBytes || f.sizeOf();
    }

    sizeOf() {
        let size = 0;
        for (const f of this.fields) {
            if (f == null) continue;
            size += this._fieldSize(f);
        }
        return size;
    }

    getBytes() {
        const out = Buffer.alloc(this.sizeOf());
        let offset = 0;
        for (const f of this.fields) {
            if (f == null) continue;
            const bytes = f instanceof ObjectStruct ? f.getBytes() : f.toBytes();
            bytes.copy(out, offset);
            offset += bytes.length;
        }
        return out;
    }

    setFields(buf) {
        let offset = 0;
        for (let i = 0; i < this.fields.length; i++) {
            const f = this.fields[i];
            if (f == null) continue;
            const sz = this._fieldSize(f);
            const slice = buf.slice(offset, offset + sz);
            if (f instanceof ObjectStruct) {
                f.setFields(slice);
            } else {
                f.setValueAsBytes(slice);
            }
            offset += sz;
        }
    }
}

module.exports = {
    BaseStruct,
    ByteStruct,
    CharStruct,
    CharArrStruct,
    IntStruct,
    ShortStruct,
    UShortStruct,
    FloatStruct,
    DoubleStruct,
    LongStruct,
    ByteArrStruct,
    ObjectStruct,
};