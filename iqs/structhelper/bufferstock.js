'use strict';

/**
 * BufferForSock
 * Port of Dart's BufferForSock.
 * Accumulates incoming TCP bytes and lets callers read fixed-size chunks.
 */
class BufferForSock {
    constructor(buffSize) {
        this.buffSize = buffSize;
        this.buffer = Buffer.alloc(buffSize);
        this.writeCount = 0;
        this.readCount = 0;
    }

    get getBufUsed() {
        return this.writeCount - this.readCount;
    }

    write(data, length) {
        try {
            let remaining = this.buffer.length - this.writeCount;

            if (remaining < length) {
                this._jiggleABit();
                remaining = this.buffer.length - this.writeCount;
            }

            if (remaining < length) {
                // Grow the buffer
                const newBuf = Buffer.alloc(this.writeCount + length);
                this.buffer.copy(newBuf, 0, 0, this.writeCount);
                this.buffer = newBuf;
            }

            data.copy(this.buffer, this.writeCount, 0, length);
            this.writeCount += length;
        } catch (e) {
            console.error('BufferForSock.write error:', e.message);
        }
    }

    read(outBuf, length) {
        const remaining = this.writeCount - this.readCount;
        if (remaining <= 0) return;

        const copied = Math.min(length, remaining);
        this.buffer.copy(outBuf, 0, this.readCount, this.readCount + copied);
        this.readCount += copied;

        if (this.readCount === this.writeCount) {
            this.readCount = 0;
            this.writeCount = 0;
        }
    }

    peek(outBuf, length) {
        const remaining = this.writeCount - this.readCount;
        if (remaining <= 0) return;
        const copied = Math.min(length, remaining);
        this.buffer.copy(outBuf, 0, this.readCount, this.readCount + copied);
    }

    _jiggleABit() {
        try {
            const dataAvail = this.writeCount - this.readCount;
            if (dataAvail <= 0) return;

            const newBuf = Buffer.alloc(this.buffer.length + dataAvail);
            this.buffer.copy(newBuf);
            this.buffer = newBuf;
            this.writeCount -= this.readCount;
            this.readCount = 0;
        } catch (e) {
            console.error('BufferForSock._jiggleABit error:', e.message);
        }
    }

    free() {
        this.buffer = Buffer.alloc(this.buffSize);
        this.readCount = 0;
        this.writeCount = 0;
    }

    getAllData(outBuf) {
        this.read(outBuf, this.getBufUsed);
    }
}

module.exports = BufferForSock;