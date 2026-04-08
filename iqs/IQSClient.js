'use strict';

const Connection = require('../iqs/socket/Connection');
const ScripMaster = require('./socket/ScripMaster');
const BufferForSock = require('./structhelper/bufferstock');
const WSService = require('./socket/WSService');

const {
    THeaderRecord,
    RecHeader,
    IClientInfoToIQSRecord,
    TReqDataForScripRecord,
    TReqBidOfferRecord,
    TReqScripIntraDayHistoryVolRecord,
    TReqMarketSummaryRecord,
} = require('./structures/Requests');

// ─────────────────────────────────────────────────────────────────────────────
// Helpers — mirrors CommonFunctions.dart
// ─────────────────────────────────────────────────────────────────────────────

/**
 * CommonFunction.isEquity(exchCode)
 * NSE equity codes live in 1-34999 or 750001-999999
 */
function isEquity(exchCode) {
    return (exchCode > 0 && exchCode < 34999) ||
        (exchCode >= 750001 && exchCode <= 999999);
}

/**
 * CommonFunction.getExchPosOnCode(exch, exchCode)
 * Maps exchange char + exchCode → exchPos (0-6)
 *   0=NseEq, 1=NseDeriv, 2=BseEq, 3=NseCurr, 4=BseCurr, 5=MCX, 6=BseDeriv
 */
function getExchPosOnCode(exch, exchCode) {
    if (exch === 'C' || exch === 'CDS') return 3;
    if (exch === 'M' || exch === 'MCX') return 5;
    if (exch === 'BSE' || exch === 'B') return 2;
    if (exch === 'E') return 4;
    if (exch === 'F' || exch === 'BFO') return 6;
    if (isEquity(exchCode)) return 0;
    return 1;
}

/**
 * Dart's _mapIndexToExchange(i) — exchPos → single-char exch for binary packets
 */
function mapIndexToExchange(index) {
    switch (index) {
        case 0: case 1: return 'N';
        case 2: return 'B';
        case 3: return 'C';
        case 4: return 'E';
        case 5: case 7: return 'M';
        case 6: return 'F';
        default: return 'M';
    }
}

// exchPos → exchTypeShort (from Dataconstants.exchData in Dart)
const EXCH_TYPE_SHORT = { 0: 'C', 1: 'D', 2: 'C', 3: 'D', 4: 'D', 5: 'D', 6: 'D' };

// ─────────────────────────────────────────────────────────────────────────────
// IQSClient
// ─────────────────────────────────────────────────────────────────────────────
class IQSClient {
    /**
     * @param {object} opts
     * @param {string}   opts.ip
     * @param {number}   opts.port
     * @param {string}   opts.clientId
     * @param {string}   [opts.appVersion]
     * @param {number}   [opts.batchSize]     Scrips per LTP-subscribe batch (default 50)
     * @param {number}   [opts.batchDelayMs]  Ms between batches (default 100)
     * @param {Function} [opts.onPriceUpdate] (symbol, price, exch, exchCode, update) => void
     */
    constructor({
        ip = 'intuat.lakshmishree.com',
        port = 19304,
        clientId = '',
        appVersion = '1.0.0-1',
        batchSize = 50,
        batchDelayMs = 100,
        onPriceUpdate = null,
    } = {}) {
        this.ip = ip;
        this.port = port;
        this.clientId = clientId;
        this.appVersion = appVersion;
        this.batchSize = batchSize;
        this.batchDelayMs = batchDelayMs;
        this.onPriceUpdate = onPriceUpdate;

        // State
        this.isConnected = false;
        this.isTryingToConnect = false;
        this.AutoConnectOnDisconnect = false;

        // Counters
        this.timerConnectCount = 0;
        this.errorConnectCount = 0;
        this.loginConnectCount = 0;
        this.requestConnectCount = 0;
        this.iqsReconnectWithCallbackCount = 0;
        this.totalConnection = 0;
        this.totalDisConnection = 0;
        this.totalError = 0;

        // Timing
        this.iqsTimer = null;
        this.lastDataInTime = Date.now();
        this.lastConnectTime = Date.now();

        // Internal
        this._connection = null;
        this._buffer = new BufferForSock(1024 * 64);

        // Per-exchPos subscription tracking — mirrors Dart's exchData[i].reqDataForScrip
        this._exchData = {};
        for (let i = 0; i <= 6; i++) {
            this._exchData[i] = {
                reqDataForScrip: new Set(),
                exchTypeShort: EXCH_TYPE_SHORT[i] || 'D',
                exchangeStatus: 'nesNone',
            };
        }

        this._functionToBeTriggered = null;

        // 30-byte records: 10-byte header + 20-byte payload
        this._SH1_REC_SIZE = 30;
        this._HEADER_SIZE = 10;
    }

    // ──────────────────────────────────────────────────────────────────────────
    // Connection lifecycle
    // ──────────────────────────────────────────────────────────────────────────

    connect() {
        this.isTryingToConnect = true;

        if (this._connection) {
            this.AutoConnectOnDisconnect = false;
            this._connection.disconnect();
            this._connection = null;
        }

        this._connection = new Connection({
            client: this,
            tag: 'IQS',
            ip: this.ip,
            port: this.port,
        });

        this._connection.connect();
    }

    disconnect() {
        this.isTryingToConnect = false;
        if (this._connection) {
            this._connection.disconnect();
            this._connection = null;
        }
        this._buffer.free();
    }

    // ──────────────────────────────────────────────────────────────────────────
    // Client interface  (called by Connection.js)
    // ──────────────────────────────────────────────────────────────────────────

    /**
     * Mirrors Dart's onConnected() + sendScriptRequest()
     *
     * Flow:
     *  1. Send login/client-info packet
     *  2. Re-subscribe any scrips from a previous session
     *  3. Subscribe ALL master scrips in batches  ← key addition
     *  4. Fire deferred callback
     *  5. Start reconnect watchdog
     */
    onConnected() {
        this.isConnected = true;
        this.totalConnection++;
        this.isTryingToConnect = false;
        this.AutoConnectOnDisconnect = true;
        this.lastConnectTime = Date.now();

        console.log('✅ IQS connected — sending login packet...');

        // 1. Login
        const loginReq = this._buildClientInfoRequest(this.clientId);
        this._connection.sendRequest(loginReq.getBytes());
        this.loginConnectCount++;

        // 2. Re-subscribe tracked scrips (mirrors sendScriptRequest loop in Dart)
        let resubCount = 0;
        for (const [exchPosStr, exchData] of Object.entries(this._exchData)) {
            const exchPos = parseInt(exchPosStr, 10);
            const exchChar = mapIndexToExchange(exchPos);
            for (const code of exchData.reqDataForScrip) {
                try {
                    const req = new TReqDataForScripRecord();
                    req.header.msgType.setValueChar('d');
                    req.header.msgLen.setValue(req.sizeOf() - req.header.sizeOf());
                    req.exch.setValueChar(exchChar);
                    req.exchType.setValueChar(exchData.exchTypeShort);
                    req.addToList.setValue(1);
                    req.code.setValue(code);
                    this._connection.sendRequest(req.getBytes());
                    resubCount++;
                } catch (e) {
                    console.error('re-subscribe error:', e.message);
                }
            }
        }
        if (resubCount > 0) console.log(`🔄 Re-subscribed ${resubCount} scrips`);

        // 3. Fire deferred callback
        if (this._functionToBeTriggered) {
            this._functionToBeTriggered();
            this._functionToBeTriggered = null;
        }

        // 4. Subscribe every scrip in the master file
        this._subscribeAllMasterScrips();

        // 5. Reconnect watchdog
        this._startReconnectTimer();
    }

    onDisconnected() {
        this.totalDisConnection++;
        this.isTryingToConnect = false;
        this.isConnected = false;
        this._buffer.free();
        console.log('🔌 IQS disconnected');
    }

    onError(error) {
        this.totalError++;
        this.isTryingToConnect = false;
        this.isConnected = false;
        this.AutoConnectOnDisconnect = false;
        this.errorConnectCount++;
        this._buffer.free();
        console.error('❌ IQS error:', error);
    }

    // ──────────────────────────────────────────────────────────────────────────
    // THE KEY FIX — subscribe every scrip from master
    // ──────────────────────────────────────────────────────────────────────────

    /**
     * Sends TReqDataForScripRecord (msgType='d', addToList=1) for every scrip
     * loaded from the master CSVs.
     *
     * This is the server-side equivalent of what Dart's watchlist/market-watch
     * controllers do: they call sendLTPRequest per scrip as they load.
     * Since we're a server-side feed, we subscribe the whole universe.
     *
     * Batched with a small delay per batch to avoid flooding the TCP socket.
     */
    _subscribeAllMasterScrips() {
        if (!ScripMaster.isLoaded()) {
            console.warn('⚠️  ScripMaster not loaded — skipping bulk subscribe');
            return;
        }

        // Group scrips by exchPos so each batch uses the right exchType char
        const byExchPos = {};
        for (const scrip of ScripMaster._data.values()) {
            const exchPos = scrip.exchPos !== undefined
                ? scrip.exchPos
                : getExchPosOnCode(scrip.exch, scrip.exchCode);
            if (!byExchPos[exchPos]) byExchPos[exchPos] = [];
            byExchPos[exchPos].push(scrip);
        }

        let totalQueued = 0;
        let batchCounter = 0;

        for (const [exchPosStr, scrips] of Object.entries(byExchPos)) {
            const exchPos = parseInt(exchPosStr, 10);
            const exchChar = mapIndexToExchange(exchPos);
            const exchTypeShort = EXCH_TYPE_SHORT[exchPos] || 'D';
            const exchData = this._exchData[exchPos];

            for (let i = 0; i < scrips.length; i += this.batchSize) {
                const batch = scrips.slice(i, i + this.batchSize);
                const delayMs = batchCounter * this.batchDelayMs;
                batchCounter++;

                setTimeout(() => {
                    if (!this.isConnected || !this._connection) return;

                    for (const scrip of batch) {
                        try {
                            // Skip if already subscribed — mirrors Dart's "contains" check
                            if (exchData.reqDataForScrip.has(scrip.exchCode)) continue;

                            const req = new TReqDataForScripRecord();
                            req.header.msgType.setValueChar('d');
                            req.header.msgLen.setValue(req.sizeOf() - req.header.sizeOf());
                            req.exch.setValueChar(exchChar);
                            req.exchType.setValueChar(exchTypeShort);
                            req.addToList.setValue(1);
                            req.code.setValue(scrip.exchCode);

                            this._connection.sendRequest(req.getBytes());
                            exchData.reqDataForScrip.add(scrip.exchCode);
                        } catch (e) {
                            console.error('bulk subscribe error:', e.message);
                        }
                    }
                }, delayMs);

                totalQueued += batch.length;
            }
        }

        const totalBatches = batchCounter;
        const estimatedSec = ((totalBatches * this.batchDelayMs) / 1000).toFixed(1);
        console.log(`📡 Queued ${totalQueued} scrip subscriptions in ${totalBatches} batches (~${estimatedSec}s to complete)`);
    }

    // ──────────────────────────────────────────────────────────────────────────
    // Manual subscribe / unsubscribe
    // ──────────────────────────────────────────────────────────────────────────

    /** Mirrors Dart's IQSClient.sendLTPRequest */
    sendLTPRequest(scrip, addToList) {
        try {
            if (!scrip) return;
            if (!this.isConnected || !this._connection) return;

            const exchPos = scrip.exchPos !== undefined
                ? scrip.exchPos
                : getExchPosOnCode(scrip.exch, scrip.exchCode);
            const exchData = this._exchData[exchPos];
            const exchTypeShort = scrip.exchTypeShort || exchData.exchTypeShort;
            const already = exchData.reqDataForScrip.has(scrip.exchCode);

            const req = new TReqDataForScripRecord();
            req.header.msgType.setValueChar('d');
            req.header.msgLen.setValue(req.sizeOf() - req.header.sizeOf());
            req.exch.setValueChar(scrip.exch);
            req.exchType.setValueChar(exchTypeShort);
            req.code.setValue(scrip.exchCode);

            if (addToList) {
                if (already) return;
                exchData.reqDataForScrip.add(scrip.exchCode);
                req.addToList.setValue(1);
            } else {
                exchData.reqDataForScrip.delete(scrip.exchCode);
                req.addToList.setValue(0);
            }

            this._connection.sendRequest(req.getBytes());
        } catch (e) {
            console.error('sendLTPRequest error:', e.message);
        }
    }

    /** Mirrors Dart's IQSClient.sendBulkLTPRequest */
    sendBulkLTPRequest(models, addToList) {
        try {
            if (!this.isConnected || !this._connection) return;

            for (const model of models) {
                const exchPos = model.exchPos !== undefined
                    ? model.exchPos
                    : getExchPosOnCode(model.exch, model.exchCode);
                const exchData = this._exchData[exchPos];
                const exchTypeShort = model.exchTypeShort || exchData.exchTypeShort;
                const already = exchData.reqDataForScrip.has(model.exchCode);

                const req = new TReqDataForScripRecord();
                req.header.msgType.setValueChar('d');
                req.header.msgLen.setValue(req.sizeOf() - req.header.sizeOf());
                req.exch.setValueChar(model.exch);
                req.exchType.setValueChar(exchTypeShort);
                req.code.setValue(model.exchCode);

                if (addToList) {
                    if (already) continue;
                    exchData.reqDataForScrip.add(model.exchCode);
                    req.addToList.setValue(1);
                } else {
                    if (!already) continue;
                    exchData.reqDataForScrip.delete(model.exchCode);
                    req.addToList.setValue(0);
                }

                this._connection.sendRequest(req.getBytes());
            }
        } catch (e) {
            console.error('sendBulkLTPRequest error:', e.message);
        }
    }

    /** Mirrors Dart's sendMarketDepthRequest */
    sendMarketDepthRequest(exch, exchCode, addToList) {
        try {
            if (!this.isConnected || !this._connection) {
                this._functionToBeTriggered = () =>
                    this.sendMarketDepthRequest(exch, exchCode, addToList);
                this.requestConnectCount++;
                return;
            }

            const req = new TReqBidOfferRecord();
            req.header.msgType.setValueChar('O');
            req.header.msgLen.setValue(req.sizeOf() - req.header.sizeOf());
            req.exch.setValueChar(exch);
            req.code.setValue(exchCode);
            req.addToList.setValue(addToList ? 1 : 0);

            this._connection.sendRequest(req.getBytes());
        } catch (e) {
            console.error('sendMarketDepthRequest error:', e.message);
        }
    }

    /** Mirrors Dart's sendChartRequest */
    sendChartRequest(scrip, uptoTime) {
        try {
            if (!this.isConnected || !this._connection) {
                this._functionToBeTriggered = () => this.sendChartRequest(scrip, uptoTime);
                this.requestConnectCount++;
                return;
            }

            const req = new TReqScripIntraDayHistoryVolRecord();
            req.header.msgType.setValueChar('r');
            req.header.msgLen.setValue(req.sizeOf() - req.header.sizeOf());
            req.exch.setValueChar(scrip.exch);
            req.code.setValue(scrip.exchCode);
            req.uptoTime.setValue(uptoTime);

            this._connection.sendRequest(req.getBytes());
        } catch (e) {
            console.error('sendChartRequest error:', e.message);
        }
    }

    /** Mirrors Dart's requestForMarketSummary */
    requestForMarketSummary(exch, exchType, reportType) {
        try {
            if (!this.isConnected || !this._connection) {
                this._functionToBeTriggered = () =>
                    this.requestForMarketSummary(exch, exchType, reportType);
                this.requestConnectCount++;
                return;
            }

            const req = new TReqMarketSummaryRecord();
            req.header.msgType.setValueChar('y');
            req.header.msgLen.setValue(req.sizeOf() - req.header.sizeOf());
            req.exch.setValueChar(exch);
            req.exchType.setValueChar(exchType);
            req.reportType.setValue(reportType);
            req.addToList.setValue(0);

            this._connection.sendRequest(req.getBytes());
        } catch (e) {
            console.error('requestForMarketSummary error:', e.message);
        }
    }

    // ──────────────────────────────────────────────────────────────────────────
    // Binary data processor
    // ──────────────────────────────────────────────────────────────────────────

    /**
     * processReply — mirrors Dart's processReply exactly.
     *
     * Record layout (30 bytes):
     *   byte[0]   = exch      (1 byte)
     *   int32[1]  = exchCode  (4 bytes, LE)
     *   int32[5]  = recTime   (4 bytes, LE)
     *   byte[9]   = recType   (1 byte)
     *   bytes[10-29] = payload (20 bytes)
     */
    processReply(response) {
        try {
            this.isConnected = true;
            this.lastDataInTime = Date.now();

            this._buffer.write(response, response.length);

            while (this._buffer.getBufUsed >= this._SH1_REC_SIZE) {
                try {
                    const chunk = Buffer.alloc(this._SH1_REC_SIZE);
                    this._buffer.read(chunk, this._SH1_REC_SIZE);

                    const header = new RecHeader();
                    header.setFields(chunk.slice(0, this._HEADER_SIZE));

                    const recTypeChar = String.fromCharCode(header.recType.getValue());
                    const exch = String.fromCharCode(header.exch.getValue());
                    const exchCode = header.exchCode.getValue();
                    const payload = chunk.slice(this._HEADER_SIZE);

                    if (recTypeChar === '1') {
                        // Heartbeat echo
                        const head = new THeaderRecord();
                        head.msgType.setValueChar('1');
                        head.msgLen.setValue(0);
                        if (this.isConnected && this._connection) {
                            this._connection.sendRequest(head.getBytes());
                        }

                    } else if (recTypeChar === 'Y') {
                        // Exchange status change
                        const exchPos = getExchPosOnCode(exch, exchCode);
                        if (this._exchData[exchPos]) {
                            this._exchData[exchPos].exchangeStatus = payload[0];
                        }
                        console.log(`Exchange status: exch=${exch} exchCode=${exchCode} status=${payload[0]}`);

                    } else if (recTypeChar === 'y') {
                        // Market summary — ignore for now

                    } else {
                        // Price / scrip data
                        this._handleScripData(payload, header, exch, exchCode, recTypeChar);
                    }

                } catch (inner) {
                    console.error('processReply inner error:', inner.message);
                }
            }
        } catch (e) {
            console.error('processReply error:', e.message);
        }
    }

    // ──────────────────────────────────────────────────────────────────────────
    // Price data handler
    // ──────────────────────────────────────────────────────────────────────────

    /**
     * Extracts price fields from the 20-byte payload based on recType.
     * Field layouts from ScripInfoModel.dart setFields() switch-case:
     *
     *  'A' → close(F4), prevDayClose(F4), openInterest(I4)       ← main LTP tick
     *  'H' → close(F4), exchQty(I4), exchValue(F4), prevClose(F4) ← snapshot
     *  'G' → open(F4), high(F4), low(F4)
     *  'd' → lastTickQty(I4), exchQty(I4), avgTradePrice(F4)
     *  'g' → yearlyHigh(F4), yearlyLow(F4)
     *  'm' → openInterest(I4), OIHigh(I4), OILow(I4)
     *  'W' → upperCkt(F4), lowerCkt(F4), freezeQty(I4)
     *  'X' → totalBuyQty(I4), totalSellQty(I4), OI(I4), OIHigh(I4), OILow(I4)
     *  'Z' → prevDayTime(I4), prevDayPrice(F4), prevDayQty(I4)
     *  'n' → expiry(I4), strikePrice(F4), cpType(byte), ulToken(I4), ...
     *
     * B,C,D,E,F = market depth levels 1-5 (bid/offer)
     */
    _handleScripData(payload, header, exch, exchCode, recTypeChar) {
        try {
            if (payload.length < 4) return;

            const scrip = ScripMaster.getByCode(exch, exchCode);
            const symbol = scrip ? scrip.name : `${exch}${exchCode}`;

            let price = 0;
            let prevClose = 0;
            let open = 0;
            let high = 0;
            let low = 0;
            let volume = 0;
            let openInterest = 0;
            let avgTradePrice = 0;
            let upperCkt = 0;
            let lowerCkt = 0;
            let yearlyHigh = 0;
            let yearlyLow = 0;

            switch (recTypeChar) {

                case 'A':
                    // setRecA: close(F4), prevDayClose(F4), openInterest(I4)
                    price = payload.readFloatLE(0);
                    prevClose = payload.readFloatLE(4);
                    openInterest = payload.readInt32LE(8);
                    break;

                case 'H':
                    // setRecH: close(F4), exchQty(I4), exchValue(F4), prevDayClose(F4)
                    price = payload.readFloatLE(0);
                    volume = payload.readInt32LE(4);
                    prevClose = payload.readFloatLE(12);
                    break;

                case 'G':
                    // setRecG: open(F4), high(F4), low(F4)
                    open = payload.readFloatLE(0);
                    high = payload.readFloatLE(4);
                    low = payload.readFloatLE(8);
                    break;

                case 'd':
                    // setRecSmallD: lastTickQty(I4), exchQty(I4), avgTradePrice(F4)
                    volume = payload.readInt32LE(4);
                    avgTradePrice = payload.readFloatLE(8);
                    break;

                case 'g':
                    // setRecg: yearlyHigh(F4), yearlyLow(F4)
                    yearlyHigh = payload.readFloatLE(0);
                    yearlyLow = payload.readFloatLE(4);
                    break;

                case 'm':
                    // setRecSmallM: openInterest(I4), OIHigh(I4), OILow(I4)
                    openInterest = payload.readInt32LE(0);
                    break;

                case 'W':
                    // setRecW: upperCkt(F4), lowerCkt(F4), freezeQty(I4)
                    upperCkt = payload.readFloatLE(0);
                    lowerCkt = payload.readFloatLE(4);
                    break;

                case 'X':
                    // setRecX: totalBuyQty(I4), totalSellQty(I4), OI(I4), OIHigh(I4), OILow(I4)
                    openInterest = payload.readInt32LE(8);
                    break;

                // Market depth levels — skip (B,C,D,E,F are bid/offer records)
                case 'B': case 'C': case 'D': case 'E': case 'F':
                    return;

                default:
                    return;
            }

            // For LTP recTypes, discard zero/negative prices
            if ((recTypeChar === 'A' || recTypeChar === 'H') && (!price || price <= 0)) {
                return;
            }

            const update = {
                symbol,
                exch,
                exchCode,
                recType: recTypeChar,
                price,
                prevClose,
                open,
                high,
                low,
                volume,
                openInterest,
                avgTradePrice,
                upperCkt,
                lowerCkt,
                yearlyHigh,
                yearlyLow,
                percentChange: (price > 0 && prevClose > 0)
                    ? parseFloat(((price - prevClose) / prevClose * 100).toFixed(2))
                    : 0,
                ...(scrip && {
                    series: scrip.series,
                    desc: scrip.desc,
                    isinCode: scrip.isinCode,
                    exchCategory: scrip.exchCategory,
                    tradingSymbol: scrip.tradingSymbol,
                    exchPos: scrip.exchPos,
                    pCloseFromMaster: scrip.pCloseFromMaster,
                }),
                timestamp: Date.now(),
            };



            console.log(update);

            WSService.getInstance().send(update);

            if (typeof this.onPriceUpdate === 'function') {
                this.onPriceUpdate(symbol, price, exch, exchCode, update);
            }

        } catch (e) {
            console.error('_handleScripData error:', e.message);
        }
    }

    // ──────────────────────────────────────────────────────────────────────────
    // Private helpers
    // ──────────────────────────────────────────────────────────────────────────

    _buildClientInfoRequest(id) {
        const req = new IClientInfoToIQSRecord();

        req.header.msgType.setValueChar('Q');
        req.header.msgLen.setValue(req.sizeOf() - req.header.sizeOf());

        req.feUserID.setValue(id, 15);
        req.feUserIDLength.setValue(id.length);
        req.feUserName.setValue(id, 30);
        req.feUserNameLength.setValue(id.length);
        req.version.setValue(this.appVersion, 10);
        req.versionLength.setValue(this.appVersion.length);

        req.requiredNseEquity.setValue(1);
        req.requiredNseDeriv.setValue(1);
        req.requiredBseEquity.setValue(1);
        req.requiredNseCurrency.setValue(1);
        req.requiredNseSLBM.setValue(1);
        req.requiredMcx.setValue(1);
        req.requiredBseFo.setValue(1);
        req.requiredBseCurr.setValue(1);

        req.allowTotalBuySellQty.setValue(1);
        req.getAllBO.setValue(30);
        req.allScripsNseCash.setValue(0);
        req.allScripsNseDeriv.setValue(0);
        req.allScripsBseCash.setValue(0);

        req.timerConnectCount.setValue(this.timerConnectCount);
        req.errorConnectCount.setValue(this.errorConnectCount);
        req.loginConnectCount.setValue(this.loginConnectCount);
        req.requestConnectCount.setValue(this.requestConnectCount);
        req.iqsReconnectWithCallbackCount.setValue(this.iqsReconnectWithCallbackCount);

        req.junk.setValueAsBuffer(Buffer.alloc(20));

        return req;
    }

    _startReconnectTimer() {
        if (this.iqsTimer) {
            clearInterval(this.iqsTimer);
            this.iqsTimer = null;
        }

        this.iqsTimer = setInterval(() => {
            const now = Date.now();
            const sinceConnect = (now - this.lastConnectTime) / 1000;
            const sinceData = (now - this.lastDataInTime) / 1000;

            if (sinceConnect > 60 && sinceData > 5 && !this.isTryingToConnect) {
                clearInterval(this.iqsTimer);
                this.iqsTimer = null;
                this.timerConnectCount++;
                console.log('⏱ IQS reconnect timer triggered');
                this.connect();
            }
        }, 1000);
    }
}

module.exports = IQSClient;