'use strict';

/**
 * ScripMaster.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Exact Node.js port of:
 *   - DatabaseHelperCSV.dart   (download, extract, load pipeline)
 *   - ScripStaticModel.dart    (per-exchange field mapping / named constructors)
 *   - exchData.dart            (in-memory store with the 7 exchPos slots)
 *   - BrokerInfo.dart          (master URL)
 *   - DateUtil.dart            (expiry date encoding — seconds since 1980-01-01)
 *
 * KEY FACTS from Dart source:
 *   • Real master URL  → BrokerInfo.masterZipUrl
 *                        = "https://intellect-s3.s3.ap-south-1.amazonaws.com/mastercsv.zip"
 *   • ExpiryDate field → seconds elapsed since DateTime(1980,1,1)  (NOT DDMMYYYY)
 *   • exchData indices → 0=NseEq, 1=NseDeriv, 2=BseEq, 3=NseCurr, 4=BseCurr, 5=MCX, 6=BseDeriv
 *   • Dart writes files to disk first, then reads them back (we do the same)
 */

const axios = require('axios');
const AdmZip = require('adm-zip');
const fs = require('fs');
const path = require('path');

// ─── Constants mirrored from Dart ─────────────────────────────────────────────

/** BrokerInfo.masterZipUrl */
const MASTER_ZIP_URL = 'https://intellect-s3.s3.ap-south-1.amazonaws.com/mastercsv.zip';

/** BrokerInfo.masterDateUrl */
const MASTER_DATE_URL = 'https://intellect-s3.s3.ap-south-1.amazonaws.com/MastersDate.json';

/**
 * Dataconstants.exchStartDate = DateTime(1980, 1, 1)
 * All ExpiryDate / recTime values in IQS are seconds since this epoch.
 */
const EXCH_START_DATE = new Date(Date.UTC(1980, 0, 1, 0, 0, 0)); // 1980-01-01 UTC

/**
 * exchData map — mirrors Dataconstants.exchData exactly:
 *   0 → NseEquityMaster.csv   (exch:'N', exchTypeShort:'C')
 *   1 → NseDerivMaster.csv    (exch:'N', exchTypeShort:'D')
 *   2 → BseEquityMaster.csv   (exch:'B', exchTypeShort:'C')
 *   3 → NseCurrDerivMaster.csv(exch:'C', exchTypeShort:'D')
 *   4 → BseCurrDerivMaster.csv(exch:'E', exchTypeShort:'D')
 *   5 → MCXCommodityDerivMaster.csv (exch:'M', exchTypeShort:'D')
 *   6 → BseDerivMaster.csv    (exch:'F', exchTypeShort:'D')
 */
const EXCH_CONFIG = [
    { exchPos: 0, exch: 'N', exchTypeShort: 'C', csvFile: 'NseEquityMaster.csv', isDeriv: false, addMethod: 'addAllNseEquity' },
    { exchPos: 1, exch: 'N', exchTypeShort: 'D', csvFile: 'NseDerivMaster.csv', isDeriv: true, addMethod: 'addAllNseDeriv' },
    { exchPos: 2, exch: 'B', exchTypeShort: 'C', csvFile: 'BseEquityMaster.csv', isDeriv: false, addMethod: 'addAllBseEquity' },
    { exchPos: 3, exch: 'C', exchTypeShort: 'D', csvFile: 'NseCurrDerivMaster.csv', isDeriv: true, addMethod: 'addAllNseCurrDeriv' },
    { exchPos: 4, exch: 'E', exchTypeShort: 'D', csvFile: 'BseCurrDerivMaster.csv', isDeriv: true, addMethod: 'addAllBseCurrDeriv' },
    { exchPos: 5, exch: 'M', exchTypeShort: 'D', csvFile: 'MCXCommodityDerivMaster.csv', isDeriv: true, addMethod: 'addAllMcx' },
    { exchPos: 6, exch: 'F', exchTypeShort: 'D', csvFile: 'BseDerivMaster.csv', isDeriv: true, addMethod: 'addAllBseDeriv' },
];

// ─── DateUtil helpers (ported from DateUtil.dart) ─────────────────────────────

/**
 * getIntFromDate2('dd-MM-yyyy') → seconds since exchStartDate
 * Used to compute "today" for expiry filtering.
 * Dart: startDate.difference(exchStartDate).inSeconds
 */
function getIntFromDate2(dateStr) {
    // dateStr format: "dd-MM-yyyy"
    const [dd, mm, yyyy] = dateStr.split('-').map(Number);
    const dt = new Date(Date.UTC(yyyy, mm - 1, dd, 0, 0, 0));
    return Math.floor((dt - EXCH_START_DATE) / 1000);
}

/** Today as seconds-since-1980 (mirrors Dart's dateTimenow calculation) */
function todaySeconds() {
    const now = new Date();
    return getIntFromDate2(
        `${now.getDate()}-${now.getMonth() + 1}-${now.getFullYear()}`
    );
}

/**
 * Convert an ExpiryDate int (seconds since 1980-01-01) back to a Date object.
 * Used to display expiry in human-readable form.
 */
function expiryToDate(seconds) {
    if (!seconds || seconds <= 0) return null;
    return new Date(EXCH_START_DATE.getTime() + seconds * 1000);
}

// ─── ScripStaticModel field mappings (one per named constructor in Dart) ───────

/**
 * Each function receives one CSV row (plain object, header→value)
 * and returns a ScripStaticModel-equivalent plain JS object.
 * Field names and defaults match the Dart constructors exactly.
 */

function _num(v, def = 0) {
    if (v == null || v === '') return def;
    const n = Number(v);
    return isNaN(n) ? def : n;
}
function _int(v) { return Math.trunc(_num(v)); }
function _float(v) { return _num(v); }
function _str(v) {
    if (typeof v === "string") return v.trim();
    if (v == null) return "";
    return String(v).trim();
}

/** ScripStaticModel.nseEquityData */
function parseNseEquity(row, cfg) {
    return {
        // identity
        exch: _str(row['Exch']) || cfg.exch,
        exchCode: _int(row['ScripCode']),
        exchPos: cfg.exchPos,
        exchTypeShort: cfg.exchTypeShort,
        exchCategory: 'nseEquity',
        // static fields
        name: _str(row['Name']),
        isecName: _str(row['ISecName']),
        desc: _str(row['Desc']),
        tradingSymbol: _str(row['TradingSymbol']),
        series: _str(row['Series']),
        isinCode: _str(row['ISIN']),
        coCode: _int(row['CoCode']),
        tickSize: _int(row['TickSize']),
        minimumLotQty: _int(row['MinimumLotQty']),
        pCloseFromMaster: _float(row['PrevClose']),
        // deriv fields (zero for equity)
        expiry: 0, strikePrice: 0, cpType: 0, ulToken: 0,
        ofisType: 0, caLevel: 0, prevOpenInterest: 0,
        minimumLotQty2: 0, tickSize2: 0, expiry2: 0,
        strikePrice2: 0, ofisType2: 0, caLevel2: 0,
        spdCode1: 0, spdCode2: 0,
    };
}

/** ScripStaticModel.bseEquityData */
function parseBseEquity(row, cfg) {
    return {
        exch: _str(row['Exch']) || cfg.exch,
        exchCode: _int(row['ScripCode']),
        exchPos: cfg.exchPos,
        exchTypeShort: cfg.exchTypeShort,
        exchCategory: 'bseEquity',
        name: _str(row['Name']),
        isecName: _str(row['ISecName']),
        desc: _str(row['Desc']),
        tradingSymbol: _str(row['TradingSymbol']),
        series: _str(row['Series']),
        isinCode: _str(row['ISIN']),
        coCode: _int(row['CoCode']),
        tickSize: _int(row['TickSize']),
        minimumLotQty: _int(row['MinimumLotQty']),
        pCloseFromMaster: _float(row['PrevClose']),
        expiry: 0, strikePrice: 0, cpType: 0, ulToken: 0,
        ofisType: 0, caLevel: 0, prevOpenInterest: 0,
        minimumLotQty2: 0, tickSize2: 0, expiry2: 0,
        strikePrice2: 0, ofisType2: 0, caLevel2: 0,
        spdCode1: 0, spdCode2: 0,
    };
}

/** ScripStaticModel.nseDeriv — handles both normal and spread (Spd_Code1 present) */
function parseNseDeriv(row, cfg) {
    const isSpread = row['Spd_Code1'] != null && row['Spd_Code1'] !== '';
    const cpType = _int(row['CPType']);
    return {
        exch: _str(row['Exch']) || cfg.exch,
        exchCode: _int(row['ScripCode']),
        exchPos: cfg.exchPos,
        exchTypeShort: cfg.exchTypeShort,
        exchCategory: cpType === 0 ? 'nseFuture' : 'nseOptions',
        name: _str(row['Name']),
        isecName: _str(row['ISecName']),
        desc: _str(row['Desc']),
        tradingSymbol: _str(row['TradingSymbol']),
        series: 'F&O',
        isinCode: '',
        coCode: _int(row['CoCode']),
        ulToken: _int(row['ULToken']),
        cpType,
        // spread uses OFISType1/ExpiryDate1/StrikePrice1 etc., normal uses plain keys
        ofisType: isSpread ? _int(row['OFISType1']) : _int(row['OFISType']),
        expiry: isSpread ? _int(row['ExpiryDate1']) : _int(row['ExpiryDate']),
        strikePrice: isSpread ? _float(row['StrikePrice1']) : _float(row['StrikePrice']),
        minimumLotQty: isSpread ? _int(row['MinimumLotQuantity1']) : _int(row['MinimumLotQuantity']),
        caLevel: isSpread ? _int(row['CALevel1']) : _int(row['CALevel']),
        tickSize: _int(row['TickSize']),
        prevOpenInterest: _int(row['PrevOI']),
        // spread-only extras
        ofisType2: _int(row['OFISType2']),
        expiry2: _int(row['ExpiryDate2']),
        strikePrice2: _float(row['StrikePrice2']),
        minimumLotQty2: _int(row['MinimumLotQuantity2']),
        caLevel2: _int(row['CALevel2']),
        tickSize2: _int(row['Ticksize2']),
        spdCode1: _int(row['Spd_Code1']),
        spdCode2: _int(row['Spd_Code2']),
        pCloseFromMaster: 0,
    };
}

/** ScripStaticModel.bseDeriv */
function parseBseDeriv(row, cfg) {
    const cpType = _int(row['CPType']);
    return {
        exch: _str(row['Exch']) || cfg.exch,
        exchCode: _int(row['ScripCode']),
        exchPos: cfg.exchPos,
        exchTypeShort: cfg.exchTypeShort,
        exchCategory: cpType === 0 ? 'bseFuture' : 'bseOptions',
        name: _str(row['Name']),
        isecName: '',
        desc: _str(row['Desc']),
        tradingSymbol: _str(row['TradingSymbol']),
        series: 'F&O',
        isinCode: '',
        coCode: 0,
        ulToken: _int(row['ULToken']),
        cpType,
        ofisType: _int(row['OFISType']),
        expiry: _int(row['ExpiryDate']),
        strikePrice: _float(row['StrikePrice']),
        minimumLotQty: _int(row['MinimumLotQuantity']),
        caLevel: _int(row['CALevel']),
        tickSize: 5,
        prevOpenInterest: 0,
        pCloseFromMaster: 0,
        minimumLotQty2: 0, tickSize2: 0, expiry2: 0,
        strikePrice2: 0, ofisType2: 0, caLevel2: 0,
        spdCode1: 0, spdCode2: 0,
    };
}

/** ScripStaticModel.nseCurrData */
function parseNseCurr(row, cfg) {
    const cpType = _int(row['CPType']);
    return {
        exch: _str(row['Exch']) || cfg.exch,
        exchCode: _int(row['ScripCode']),
        exchPos: cfg.exchPos,
        exchTypeShort: cfg.exchTypeShort,
        exchCategory: cpType === 0 ? 'currenyFutures' : 'currenyOptions',
        name: _str(row['Name']),
        isecName: _str(row['ISecName']),
        desc: _str(row['Desc']),
        tradingSymbol: _str(row['TradingSymbol']),
        series: 'Curr',
        isinCode: '',
        coCode: _int(row['CoCode']),
        ulToken: _int(row['ULToken']),
        cpType,
        ofisType: _int(row['OFISType']),
        expiry: _int(row['ExpiryDate']),
        strikePrice: _float(row['StrikePrice']),
        minimumLotQty: _int(row['MinimumLotQuantity']),
        caLevel: _int(row['CALevel']),
        tickSize: 25,  // getTickSize for 'C' always returns 25
        pCloseFromMaster: _float(row['PrevClose']),
        prevOpenInterest: 0,
        minimumLotQty2: 0, tickSize2: 0, expiry2: 0,
        strikePrice2: 0, ofisType2: 0, caLevel2: 0,
        spdCode1: 0, spdCode2: 0,
    };
}

/** ScripStaticModel.bseCurrData */
function parseBseCurr(row, cfg) {
    const cpType = _int(row['CPType']);
    return {
        exch: _str(row['Exch']) || cfg.exch,
        exchCode: _int(row['ScripCode']),
        exchPos: cfg.exchPos,
        exchTypeShort: cfg.exchTypeShort,
        exchCategory: cpType === 0 ? 'bseCurrenyFutures' : 'bseCurrenyOptions',
        name: _str(row['Name']),
        isecName: _str(row['ISecName']),
        desc: _str(row['Desc']),
        tradingSymbol: _str(row['TradingSymbol']),
        series: 'Curr',
        isinCode: '',
        coCode: _int(row['CoCode']),
        ulToken: _int(row['ULToken']),
        cpType,
        ofisType: _int(row['OFISType']),
        expiry: _int(row['ExpiryDate']),
        strikePrice: _float(row['StrikePrice']),
        minimumLotQty: _int(row['MinimumLotQuantity']),
        caLevel: _int(row['CALevel']),
        tickSize: 25,
        pCloseFromMaster: _float(row['PrevClose']),
        prevOpenInterest: 0,
        minimumLotQty2: 0, tickSize2: 0, expiry2: 0,
        strikePrice2: 0, ofisType2: 0, caLevel2: 0,
        spdCode1: 0, spdCode2: 0,
    };
}

/** ScripStaticModel.mcxData */
function parseMcx(row, cfg) {
    const cpType = _int(row['CPType']);
    return {
        exch: _str(row['Exch']) || cfg.exch,
        exchCode: _int(row['ScripCode']),
        exchPos: cfg.exchPos,
        exchTypeShort: cfg.exchTypeShort,
        exchCategory: cpType === 0 ? 'mcxFutures' : 'mcxOptions',
        name: _str(row['Name']),
        isecName: _str(row['ISecName']),
        desc: _str(row['Desc']),
        tradingSymbol: _str(row['TradingSymbol']),
        series: 'F&O',
        isinCode: '',
        coCode: _int(row['CoCode']),
        ulToken: _int(row['ULToken']),
        cpType,
        ofisType: _int(row['OFISType']),
        expiry: _int(row['ExpiryDate']),
        strikePrice: _float(row['StrikePrice']),
        minimumLotQty: _int(row['MinimumLotQuantity']),
        caLevel: _int(row['CALevel']),
        tickSize: 5,
        mcxTickSize: _int(row['McxTickSize']),
        groupID: _int(row['GroupID']),
        // MCX-specific fields
        units: _str(row['Units']),
        unit1: _str(row['Units1']),
        unit2: _str(row['Units2']),
        unitNo: _int(row['UnitNo']),
        startTime: _int(row['Start']),
        endDate: _int(row['EndDate']),
        delStart: _int(row['DelStart']),
        delEnd: _int(row['DelEnd']),
        tenderStart: _int(row['TenderStart']),
        tenderEnd: _int(row['TenderEnd']),
        maxQty: _int(row['MaxSingleQty']),
        factor: _float(row['Factor']),
        buyMargin: _float(row['BuyMargin']),
        sellMargin: _float(row['SellMargin']),
        pCloseFromMaster: _float(row['PrevClose']),
        prevOpenInterest: 0,
        minimumLotQty2: 0, tickSize2: 0, expiry2: 0,
        strikePrice2: 0, ofisType2: 0, caLevel2: 0,
        spdCode1: 0, spdCode2: 0,
    };
}

// Map addMethod name → parser function
const PARSERS = {
    addAllNseEquity: parseNseEquity,
    addAllBseEquity: parseBseEquity,
    addAllNseDeriv: parseNseDeriv,
    addAllBseDeriv: parseBseDeriv,
    addAllNseCurrDeriv: parseNseCurr,
    addAllBseCurrDeriv: parseBseCurr,
    addAllMcx: parseMcx,
};

// ─── CSV parser (mirrors DatabaseHelperCSV.processLinesIsolate) ───────────────

/**
 * Parse a raw CSV string into an array of plain objects.
 * Mirrors Dart's processLinesIsolate:
 *   - split on \n, first line = headers
 *   - skip rows where column count ≠ header count
 *   - auto-convert: float if has '.', int if parseable, else string
 */
function parseCSV(content) {
    const lines = content.trim().split('\n');
    if (lines.length < 2) return [];

    const headers = lines[0].split(',').map(h => h.trim());
    const rows = [];

    for (let i = 1; i < lines.length; i++) {
        const cols = lines[i].split(',');
        if (cols.length !== headers.length) continue; // skip invalid rows

        const row = {};
        for (let j = 0; j < headers.length; j++) {
            row[headers[j]] = _convertValue(cols[j].trim());
        }
        rows.push(row);
    }

    return rows;
}

/** Mirrors Dart's _convertValue */
function _convertValue(value) {
    if (value === '' || value == null) return null;
    if (value.includes('.') && !isNaN(parseFloat(value))) return parseFloat(value);
    const n = parseInt(value, 10);
    if (!isNaN(n) && String(n) === value) return n;
    return value;
}

// ─── ScripMaster class ────────────────────────────────────────────────────────

class ScripMaster {
    constructor() {
        /**
         * Primary lookup: `${exch}|${exchCode}` → ScripStaticModel
         * Mirrors exchData[exchPos]._scripData / scripStaticData
         */
        this._data = new Map();

        /**
         * Secondary index: tradingSymbol.toUpperCase() → ScripStaticModel
         * For fast symbol-name lookups
         */
        this._symbolIndex = new Map();

        /**
         * Per-exchPos store, mirrors Dart's Dataconstants.exchData
         * exchData[0] = { scrips: [], reqDataForScrip: Set, exch, exchTypeShort }
         */
        this.exchData = {};
        for (const cfg of EXCH_CONFIG) {
            this.exchData[cfg.exchPos] = {
                scrips: [],
                scripStaticData: [],
                reqDataForScrip: new Set(),
                exch: cfg.exch,
                exchTypeShort: cfg.exchTypeShort,
                exchangeStatus: 'nesNone',
            };
        }

        this._isLoaded = false;
        this._masterDate = 0;

        // Disk folder for CSV files (mirrors Dart's getApplicationSupportDirectory)
        this.basePath = path.join(__dirname, '../masterdata');
    }

    // ── Public API ──────────────────────────────────────────────────────────────

    /**
     * Full pipeline — mirrors DatabaseHelperCSV.loadFreshMasters():
     *   1. Download mastercsv.zip from BrokerInfo.masterZipUrl
     *   2. Extract all files to disk (like Dart's extract7zFile)
     *   3. Read each CSV from disk and parse into memory (getAllScripDetailFromMemory)
     */
    async load(masterZipUrl = MASTER_ZIP_URL) {
        if (this._isLoaded) return;

        try {
            console.log('⬇️  Downloading mastercsv.zip...');
            const zipBuffer = await this._downloadZip(masterZipUrl);

            console.log('📦 Extracting to disk...');
            await this._extractToDisk(zipBuffer);

            console.log('📄 Loading CSVs from disk...');
            this._getAllScripDetailFromMemory();

            this._isLoaded = true;
            console.log(`✅ ScripMaster ready — ${this._data.size} scrips across all exchanges`);

        } catch (e) {
            console.error('❌ ScripMaster.load error:', e.message);
        }
    }

    isLoaded() { return this._isLoaded; }
    count() { return this._data.size; }

    /**
     * Primary lookup — mirrors CommonFunction.getScripDataModel(exch, exchCode)
     * @param {string} exch      Single char: 'N','B','C','E','M','F'
     * @param {number} exchCode
     * @returns {object|null}
     */
    getByCode(exch, exchCode) {
        return this._data.get(`${exch}|${exchCode}`) ?? null;
    }

    /**
     * Lookup by tradingSymbol (case-insensitive).
     */
    getBySymbol(symbol) {
        return this._symbolIndex.get(symbol.toUpperCase()) ?? null;
    }

    /**
     * Search by name/desc prefix — mirrors ExchData.findModelsForSearchNse
     * @param {string} query
     * @param {number} limit
     */
    search(query, limit = 20) {
        query = query.toUpperCase().trim();
        const results = [];
        for (const scrip of this._data.values()) {
            if (results.length >= limit) break;
            if (
                scrip.name.toUpperCase().startsWith(query) ||
                scrip.tradingSymbol.toUpperCase().startsWith(query) ||
                scrip.desc.toUpperCase().includes(query)
            ) {
                results.push(scrip);
            }
        }
        return results;
    }

    /**
     * Get all scrips for a given exchPos (mirrors ExchData.scripStaticData)
     */
    getExchScrips(exchPos) {
        return this.exchData[exchPos]?.scripStaticData ?? [];
    }

    // ── Pipeline steps ──────────────────────────────────────────────────────────

    /**
     * Step 1: Download zip — mirrors DatabaseHelperCSV.downloadMasters()
     * Uses axios with responseType:'arraybuffer', same as Dart's Dio
     */
    async _downloadZip(url) {
        const response = await axios({
            method: 'GET',
            url,
            responseType: 'arraybuffer',
            headers: {
                // Same User-Agent as Dart code
                'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/96.0.4664.110 Safari/537.36',
            },
            maxRedirects: 5,
        });
        return Buffer.from(response.data);
    }

    /**
     * Step 2: Extract zip to disk — mirrors DatabaseHelperCSV.extract7zFile()
     * Dart writes every file in the archive to getApplicationSupportDirectory()
     */
    async _extractToDisk(zipBuffer) {
        if (!fs.existsSync(this.basePath)) {
            fs.mkdirSync(this.basePath, { recursive: true });
        }

        const zip = new AdmZip(zipBuffer);
        const entries = zip.getEntries();

        for (const entry of entries) {
            if (entry.isDirectory) continue;

            const filePath = path.join(this.basePath, entry.entryName);
            fs.mkdirSync(path.dirname(filePath), { recursive: true });

            // Mirror Dart: delete existing file before writing
            if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
            fs.writeFileSync(filePath, entry.getData());

            console.log(`  💾 ${entry.entryName}`);
        }
    }

    /**
     * Step 3: Read all CSVs from disk and load into memory.
     * Mirrors DatabaseHelperCSV.getAllScripDetailFromMemory() which calls:
     *   getNseEquityData → exchData[0].addAllNseEquity
     *   getBseEquityData → exchData[2].addAllBseEquity
     *   getNseDerivData  → exchData[1].addAllNseDeriv  (+ expiry filter)
     *   getBseDerivData  → exchData[6].addAllBseDeriv  (+ expiry filter)
     *   getNseCurrData   → exchData[3].addAllNseCurrDeriv (+ expiry filter)
     *   getBseCurrData   → exchData[4].addAllBseCurrDeriv (+ expiry filter)
     *   getMCXDerivData  → exchData[5].addAllMcx        (+ expiry filter)
     */
    _getAllScripDetailFromMemory() {
        const todaySec = todaySeconds();

        for (const cfg of EXCH_CONFIG) {
            const filePath = path.join(this.basePath, cfg.csvFile);

            if (!fs.existsSync(filePath)) {
                console.warn(`  ⚠️  ${cfg.csvFile} not found`);
                continue;
            }

            const csv = fs.readFileSync(filePath, 'utf-8');
            let rows = parseCSV(csv);

            // Filter expired derivatives — mirrors the removeWhere in Dart
            // Dart: dataList.removeWhere((element) { return element["ExpiryDate"] < dateTimenow; })
            if (cfg.isDeriv) {
                rows = rows.filter(r => {
                    const exp = _int(r['ExpiryDate']);
                    return exp === 0 || exp >= todaySec;
                });
            }

            // Parse each row using the correct named-constructor equivalent
            const parser = PARSERS[cfg.addMethod];
            const scrips = [];

            for (const row of rows) {
                try {
                    const scrip = parser(row, cfg);
                    if (!scrip.exchCode) continue; // skip rows with no exchCode

                    scrips.push(scrip);

                    this._data.set(`${scrip.exch}|${scrip.exchCode}`, scrip);

                    // Secondary: tradingSymbol index
                    if (scrip.tradingSymbol) {
                        this._symbolIndex.set(scrip.tradingSymbol.toUpperCase(), scrip);
                    }
                } catch (_) { /* skip bad rows */ }
            }

            // Store per-exchPos — mirrors Dart's exchData[i].scripStaticData
            this.exchData[cfg.exchPos].scripStaticData = scrips;
            console.log(`  ✅ [${cfg.exchPos}] ${cfg.csvFile}: ${scrips.length} scrips`);
        }

        // Also load Members and Groups if present
        this._loadMembers();
        this._loadGroups();
        this._loadMasterDate();
    }

    /** Mirrors DatabaseHelperCSV.getMemberData() */
    _loadMembers() {
        const filePath = path.join(this.basePath, 'Members.csv');
        if (!fs.existsSync(filePath)) return;
        const rows = parseCSV(fs.readFileSync(filePath, 'utf-8'));
        this.memberData = rows.map(r => ({
            exch: _str(r['Exch']),
            exchType: _str(r['ExchType']),
            exchCode: _int(r['Code']),
            grCode: _str(r['GrCode']),
            grType: _str(r['GrType']),
            name: _str(r['Name']),
        }));
        console.log(`  ✅ Members.csv: ${this.memberData.length} entries`);
    }

    /** Mirrors DatabaseHelperCSV.getGroupData() */
    _loadGroups() {
        const filePath = path.join(this.basePath, 'Groups.csv');
        if (!fs.existsSync(filePath)) return;
        const rows = parseCSV(fs.readFileSync(filePath, 'utf-8'));
        this.groupData = rows.map(r => ({
            grType: _str(r['GrType']),
            grCode: _str(r['GrCode']),
            grName: _str(r['GrName']),
        }));
        console.log(`  ✅ Groups.csv: ${this.groupData.length} entries`);
    }

    /** Mirrors DatabaseHelperCSV.getMasterDate() */
    _loadMasterDate() {
        const filePath = path.join(this.basePath, 'MasterDate.csv');
        if (!fs.existsSync(filePath)) return;
        const rows = parseCSV(fs.readFileSync(filePath, 'utf-8'));
        if (rows.length > 0 && rows[0]['CreationDate']) {
            this._masterDate = _int(rows[0]['CreationDate']);
            console.log(`  ✅ MasterDate: ${this._masterDate}`);
        }
    }

    /**
     * Check if masters are stale against server — mirrors DatabaseHelperCSV.checkMasters()
     * Returns true if a fresh download is needed.
     */
    async checkIfStale() {
        try {
            const response = await axios.get(MASTER_DATE_URL, { timeout: 5000 });
            const serverDateStr = response.data?.date ?? response.data;
            if (!serverDateStr) return false;
            // Server date format: "yyyy-MM-dd HH:mm:ss"
            const serverSec = Math.floor(
                (new Date(serverDateStr) - EXCH_START_DATE) / 1000
            );
            return this._masterDate < serverSec;
        } catch {
            return false;
        }
    }
}

// ─── Export singleton (mirrors Dart's static class) ───────────────────────────
module.exports = new ScripMaster();

// Also export helpers for testing / external use
module.exports.EXCH_START_DATE = EXCH_START_DATE;
module.exports.todaySeconds = todaySeconds;
module.exports.expiryToDate = expiryToDate;
module.exports.getIntFromDate2 = getIntFromDate2;
module.exports.parseCSV = parseCSV;