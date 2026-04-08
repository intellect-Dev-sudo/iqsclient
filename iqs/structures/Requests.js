'use strict';

const {
    ObjectStruct,
    BaseStruct,
    ByteStruct,
    CharStruct,
    CharArrStruct,
    IntStruct,
    ShortStruct,
    UShortStruct,
    ByteArrStruct,
} = require("../structhelper/Struct");

// ─────────────────────────────────────────────────────────────────────────────
// THeaderRecord  (msgType: char, msgLen: uint16)  → 3 bytes
// ─────────────────────────────────────────────────────────────────────────────
class THeaderRecord extends ObjectStruct {
    constructor() {
        super();
        this.msgType = new CharStruct(' '.charCodeAt(0));
        this.msgLen = new UShortStruct(0);
        this.fields = [this.msgType, this.msgLen];
    }
}

// ─────────────────────────────────────────────────────────────────────────────
// RecHeader  (exch: byte, exchCode: int32, recTime: int32, recType: byte) → 10 bytes
// ─────────────────────────────────────────────────────────────────────────────
class RecHeader extends ObjectStruct {
    constructor() {
        super();
        this.exch = new ByteStruct(0);
        this.exchCode = new IntStruct(0);
        this.recTime = new IntStruct(0);
        this.recType = new ByteStruct(0);
        this.fields = [this.exch, this.exchCode, this.recTime, this.recType];
    }
}

// ─────────────────────────────────────────────────────────────────────────────
// IClientInfoToIQSRecord  (login / client-info packet)
// ─────────────────────────────────────────────────────────────────────────────
class IClientInfoToIQSRecord extends ObjectStruct {
    constructor() {
        super();
        this.header = new THeaderRecord();
        this.feUserIDLength = new ByteStruct(0);
        this.feUserID = new CharArrStruct(15);
        this.feUserNameLength = new ByteStruct(0);
        this.feUserName = new CharArrStruct(30);
        this.requiredNseEquity = new ByteStruct(0);
        this.requiredNseDeriv = new ByteStruct(0);
        this.requiredBseEquity = new ByteStruct(0);
        this.versionLength = new ByteStruct(0);
        this.version = new CharArrStruct(10);
        this.getAllBO = new ByteStruct(0);
        this.allScripsNseCash = new ByteStruct(0);
        this.allScripsNseDeriv = new ByteStruct(0);
        this.allScripsBseCash = new ByteStruct(0);
        this.allowTotalBuySellQty = new ByteStruct(0);
        this.requiredNseCurrency = new ByteStruct(0);
        this.requiredNseSLBM = new ByteStruct(0);
        this.requiredMcx = new ByteStruct(0);
        this.requiredBseFo = new ByteStruct(0);
        this.requiredBseCurr = new ByteStruct(0);
        this.timerConnectCount = new IntStruct(0);
        this.errorConnectCount = new IntStruct(0);
        this.loginConnectCount = new IntStruct(0);
        this.requestConnectCount = new IntStruct(0);
        this.iqsReconnectWithCallbackCount = new IntStruct(0);
        this.junk = new ByteArrStruct(20);

        this.fields = [
            this.header,
            this.feUserIDLength,
            this.feUserID,
            this.feUserNameLength,
            this.feUserName,
            this.requiredNseEquity,
            this.requiredNseDeriv,
            this.requiredBseEquity,
            this.versionLength,
            this.version,
            this.getAllBO,
            this.allScripsNseCash,
            this.allScripsNseDeriv,
            this.allScripsBseCash,
            this.allowTotalBuySellQty,
            this.requiredNseCurrency,
            this.requiredNseSLBM,
            this.requiredMcx,
            this.requiredBseFo,
            this.requiredBseCurr,
            this.timerConnectCount,
            this.errorConnectCount,
            this.loginConnectCount,
            this.requestConnectCount,
            this.iqsReconnectWithCallbackCount,
            this.junk,
        ];
    }
}

// ─────────────────────────────────────────────────────────────────────────────
// TReqDataForScripRecord  (subscribe / unsubscribe LTP for a single scrip)
// ─────────────────────────────────────────────────────────────────────────────
class TReqDataForScripRecord extends ObjectStruct {
    constructor() {
        super();
        this.header = new THeaderRecord();
        this.exch = new CharStruct(' '.charCodeAt(0));
        this.exchType = new CharStruct(' '.charCodeAt(0));
        this.code = new IntStruct(0);
        this.addToList = new ByteStruct(0);
        this.fields = [this.header, this.exch, this.exchType, this.code, this.addToList];
    }
}

// ─────────────────────────────────────────────────────────────────────────────
// TReqBidOfferRecord  (subscribe / unsubscribe market depth)
// ─────────────────────────────────────────────────────────────────────────────
class TReqBidOfferRecord extends ObjectStruct {
    constructor() {
        super();
        this.header = new THeaderRecord();
        this.exch = new CharStruct(' '.charCodeAt(0));
        this.code = new IntStruct(0);
        this.addToList = new ByteStruct(0);
        this.fields = [this.header, this.exch, this.code, this.addToList];
    }
}

// ─────────────────────────────────────────────────────────────────────────────
// TReqScripIntraDayHistoryVolRecord  (request intraday chart data)
// ─────────────────────────────────────────────────────────────────────────────
class TReqScripIntraDayHistoryVolRecord extends ObjectStruct {
    constructor() {
        super();
        this.header = new THeaderRecord();
        this.exch = new CharStruct(' '.charCodeAt(0));
        this.code = new IntStruct(0);
        this.uptoTime = new IntStruct(0);
        this.fields = [this.header, this.exch, this.code, this.uptoTime];
    }
}

// ─────────────────────────────────────────────────────────────────────────────
// TReqMarketSummaryRecord  (request market summary)
// ─────────────────────────────────────────────────────────────────────────────
class TReqMarketSummaryRecord extends ObjectStruct {
    constructor() {
        super();
        this.header = new THeaderRecord();
        this.exch = new CharStruct(' '.charCodeAt(0));
        this.exchType = new CharStruct(' '.charCodeAt(0));
        this.reportType = new ByteStruct(0);
        this.addToList = new ByteStruct(0);
        this.fields = [this.header, this.exch, this.exchType, this.reportType, this.addToList];
    }
}

module.exports = {
    THeaderRecord,
    RecHeader,
    IClientInfoToIQSRecord,
    TReqDataForScripRecord,
    TReqBidOfferRecord,
    TReqScripIntraDayHistoryVolRecord,
    TReqMarketSummaryRecord,
};