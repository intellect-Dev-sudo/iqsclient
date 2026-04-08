import '../../../core/CommonFunctions.dart';
import 'scrip_info_model.dart';

class ScripStaticModel {
  double pCloseFromMaster = 0.0;
  String name = '';
  String isecName = '';
  String series = '';
  String desc = '';

  String exch = '';
  late ExchCategory exchCategory;
  int exchCode = 0;

  int tickSize = 0;
  int tickSize2 = 0;

  int expiry = 0;
  int expiry2 = 0;
  double strikePrice = 0;
  double strikePrice2 = 0;
  int cpType = 0;
  int ulToken = 0;
  int ofisType = 0;
  int ofisType2 = 0;
  int minimumLotQty = 0;
  int minimumLotQty2 = 0;
  int caLevel = 0;
  int caLevel2 = 0;

  String units = '', unit1 = '', unit2 = '';
  int unitNo = 0;
  int startTime = 0;
  int endDate = 0;
  int delStart = 0;
  int delEnd = 0;
  int tenderStart = 0;
  int tenderEnd = 0;
  int maxQty = 0;
  double factor = 0;

  double buyMargin = 0;
  double sellMargin = 0;
  int mcxTickSize = 0;
  int groupID = 0;

  int spdCode1 = 0;
  int spdCode2 = 0;
  String tradingSymbol = "";
  int prevOpenInterest = 0;
  String isinCode = "";
  int coCode = 0;

  //For Search
  List<String> possibleQueries = [];
  int priority = 0;

  ScripStaticModel();

  String get exchName {
    switch (exch) {
      case 'N':
      case 'C':
        return 'NSE';
      case 'B':
        return 'BSE';
      case 'F':
        return 'BSE';
      case 'E':
        return 'BSE';
      case 'M':
        return 'MCX';
      default:
        return '';
    }
  }

  int getTickSize(String exch, String name) {
    if (exch.toUpperCase() == 'N') {
      switch (name) {
        case 'S&P500':
        case 'INDIAVIX':
          return 25;
        case 'FTSE100':
          return 100;
        case 'DJIA':
          return 250;
        default:
          return 5;
      }
    } else if (exch.toUpperCase() == 'C')
      return 25;
    else
      return 5;
  }

  ScripStaticModel.nseDeriv(Map<String, dynamic> data, bool isSpread) {
    if (isSpread) {
      this.name = data["Name"] ?? '';
      this.isecName = data['ISecName'] ?? '';
      this.desc = data["Desc"] ?? '';
      this.tradingSymbol = data["TradingSymbol"] ?? '';
      this.exchCode = data["ScripCode"] ?? 0;
      this.exch = data["Exch"] ?? '';
      this.series = 'F&O';
      this.ulToken = data["ULToken"] ?? 0;
      this.caLevel = data['CALevel1'] ?? 0;
      this.caLevel2 = data['CALevel2'] ?? 0;
      this.ofisType = data["OFISType1"] ?? 0;
      this.ofisType2 = data["OFISType2"] ?? 0;
      this.coCode = data["CoCode"] ?? 0;
      this.cpType = data["CPType"] ?? 0;
      this.expiry = data["ExpiryDate1"] ?? 0;
      this.expiry2 = data["ExpiryDate2"] ?? 0;
      this.strikePrice = data["StrikePrice1"]?.toDouble() ?? 0.0;
      this.strikePrice2 = data["StrikePrice2"]?.toDouble() ?? 0.0;
      this.minimumLotQty = data["MinimumLotQuantity1"] ?? 0;
      this.minimumLotQty2 = data["MinimumLotQuantity2"] ?? 0;
      this.tickSize = data["Ticksize1"] ?? 0;
      this.tickSize2 = data["Ticksize2"] ?? 0;
      this.spdCode1 = data["Spd_Code1"] ?? 0;
      this.spdCode2 = data["Spd_Code2"] ?? 0;
      this.prevOpenInterest = data["PrevOI"] ?? 0;
      this.exchCategory = ExchCategory.nseFuture;
      try {
        this.tickSize = data['TickSize'];
      } catch (e) {
        this.tickSize = 0;
      }
    } else {
      this.name = data["Name"] ?? '';
      this.isecName = data['ISecName'] ?? '';
      this.desc = data["Desc"] ?? '';
      this.tradingSymbol = data["TradingSymbol"] ?? '';
      this.exchCode = data["ScripCode"] ?? 0;
      this.exch = data["Exch"] ?? '';
      this.series = 'F&O';
      this.ulToken = data["ULToken"] ?? 0;
      this.caLevel = data['CALevel'] ?? 0;
      this.ofisType = data["OFISType"] ?? 0;
      this.cpType = data["CPType"] ?? 0;
      this.expiry = data["ExpiryDate"] ?? 0;
      this.coCode = data["CoCode"] ?? 0;
      this.strikePrice = data["StrikePrice"]?.toDouble() ?? 0.0;
      this.minimumLotQty = data["MinimumLotQuantity"] ?? 0;
      this.prevOpenInterest = data["PrevOI"] ?? 0;
      this.tickSize = getTickSize(exch, name);
      this.exchCategory = CommonFunction.getExchCategory(
        this.exch,
        this.exchCode,
        this.cpType,
      );
      try {
        this.tickSize = data['TickSize'] ?? 0;
      } catch (e) {
        this.tickSize = 0;
      }
    }
  }

  ScripStaticModel.bseDeriv(Map<String, dynamic> data) {
    this.exch = data["Exch"] ?? '';
    this.exchCode = data["ScripCode"] ?? 0;
    this.name = data["Name"] ?? '';
    this.ulToken = data["ULToken"] ?? 0;
    this.ofisType = data["OFISType"] ?? 0;
    this.cpType = data["CPType"] ?? 0;
    this.expiry = data["ExpiryDate"] ?? 0;
    this.strikePrice = data["StrikePrice"]?.toDouble() ?? 0.0;
    this.caLevel = data['CALevel'] ?? 0;
    this.minimumLotQty = data["MinimumLotQuantity"] ?? 0;
    this.desc = data["Desc"] ?? '';
    this.tradingSymbol = data["TradingSymbol"] ?? '';
    this.series = 'F&O';
    this.tickSize = getTickSize(exch, name);
    this.exchCategory = CommonFunction.getExchCategory(
      this.exch,
      this.exchCode,
      this.cpType,
    );
  }

  ScripStaticModel.nseCurrData(Map<String, dynamic> data) {
    this.pCloseFromMaster = data["PrevClose"]?.toDouble() ?? 0.0;
    this.isecName = data["ISecName"] ?? '';
    this.name = data["Name"] ?? '';
    this.desc = data["Desc"] ?? '';
    this.tradingSymbol = data["TradingSymbol"] ?? '';
    this.exchCode = data["ScripCode"] ?? 0;
    this.exch = data["Exch"] ?? '';
    this.series = 'Curr';
    this.isecName = data['ISecName'] ?? '';
    this.ulToken = data["ULToken"] ?? 0;
    this.caLevel = data['CALevel'] ?? 0;
    this.ofisType = data["OFISType"] ?? 0;
    this.cpType = data["CPType"] ?? 0;
    this.coCode = data["CoCode"] ?? 0;
    this.expiry = data["ExpiryDate"] ?? 0;
    this.strikePrice = data["StrikePrice"]?.toDouble() ?? 0.0;
    this.minimumLotQty = data["MinimumLotQuantity"] ?? 0;
    this.tickSize = getTickSize(exch, name);
    this.exchCategory = CommonFunction.getExchCategory(
      this.exch,
      this.exchCode,
      this.cpType,
    );
    int eOFISType = data["OFISType"] ?? 0;
    if ({6, 8, 11, 12}.contains(eOFISType)) {
      List<String> queries = [];
      String eName = (data["Name"] ?? '').toString().toUpperCase();
      String eDesc = (data["Desc"] ?? '').toString().toUpperCase();
      String eTradingSymbol =
          (data["TradingSymbol"] ?? '').toString().toUpperCase();
      //All as it is
      queries.add(eName);
      queries.add(eDesc);
      queries.add(eTradingSymbol);
      //Without spaces
      queries.add(eName.replaceAll(' ', ''));
      queries.add(eDesc.replaceAll(' ', ''));
      //Individual combination
      queries.addAll(buildProgressiveValues(eDesc));
      this.possibleQueries = queries;
    }
  }

  List<String> buildProgressiveValues(String input) {
    final parts = input.trim().split(RegExp(r'\s+'));
    final result = <String>[];
    if (parts.isEmpty) return result;
    // Always start with the first token (symbol)
    String current = parts[0];
    result.add(current);
    for (int i = 1; i < parts.length; i++) {
      current = '$current ${parts[i]}';
      result.add('${parts[0]} ${parts[i]}');
      result.add(current);
    }

    return result;
  }

  ScripStaticModel.bseCurrData(Map<String, dynamic> data) {
    this.pCloseFromMaster = data["PrevClose"]?.toDouble() ?? 0.0;
    this.isecName = data["ISecName"] ?? '';
    this.exch = data["Exch"] ?? '';
    this.exchCode = data["ScripCode"] ?? 0;
    this.name = data["Name"] ?? '';
    this.ulToken = data["ULToken"] ?? 0;
    this.desc = data["Desc"] ?? '';
    this.tradingSymbol = data["TradingSymbol"] ?? '';
    this.series = 'Curr';
    this.caLevel = data['CALevel'] ?? 0;
    this.ofisType = data["OFISType"] ?? 0;
    this.coCode = data["CoCode"] ?? 0;
    this.cpType = data["CPType"] ?? 0;
    this.expiry = data["ExpiryDate"] ?? 0;
    this.strikePrice = data["StrikePrice"]?.toDouble() ?? 0.0;
    this.minimumLotQty = data["MinimumLotQuantity"] ?? 0;
    this.tickSize = getTickSize(exch, name);
    this.exchCategory = CommonFunction.getExchCategory(
      this.exch,
      this.exchCode,
      this.cpType,
    );
    int eOFISType = data["OFISType"] ?? 0;
    if ({6, 8, 11, 12}.contains(eOFISType)) {
      List<String> queries = [];
      String eName = (data["Name"] ?? '').toString().toUpperCase();
      String eDesc = (data["Desc"] ?? '').toString().toUpperCase();
      String eTradingSymbol =
          (data["TradingSymbol"] ?? '').toString().toUpperCase();
      //All as it is
      queries.add(eName);
      queries.add(eDesc);
      queries.add(eTradingSymbol);
      //Without spaces
      queries.add(eName.replaceAll(' ', ''));
      queries.add(eDesc.replaceAll(' ', ''));
      //Individual combination
      queries.addAll(buildProgressiveValues(eDesc));
      this.possibleQueries = queries;
    }
  }

  ScripStaticModel.mcxData(Map<String, dynamic> data) {
    this.pCloseFromMaster = data["PrevClose"]?.toDouble() ?? 0.0;
    this.name = data["Name"] ?? '';
    this.isecName = data['ISecName'] ?? '';
    this.desc = data["Desc"] ?? '';
    this.tradingSymbol = data["TradingSymbol"] ?? '';
    this.exchCode = data["ScripCode"] ?? 0;
    this.exch = data["Exch"] ?? '';
    this.series = 'F&O';
    this.ulToken = data["ULToken"] ?? 0;
    this.coCode = data["CoCode"] ?? 0;
    this.caLevel = data['CALevel'] ?? 0;
    this.ofisType = data["OFISType"] ?? 0;
    this.cpType = data["CPType"] ?? 0;
    this.expiry = data["ExpiryDate"] ?? 0;
    this.strikePrice = data["StrikePrice"]?.toDouble() ?? 0.0;
    this.minimumLotQty = data["MinimumLotQuantity"] ?? 0;
    this.units = data['Units'] ?? '';
    this.unit1 = data['Units1'] ?? '';
    this.unit2 = data['Units2'] ?? '';
    this.unitNo = data['UnitNo'] ?? 0;
    this.startTime = data['Start'] ?? 0;
    this.endDate = data['EndDate'] ?? 0;
    this.delStart = data['DelStart'] ?? 0;
    this.delEnd = data['DelEnd'] ?? 0;
    this.tenderStart = data['TenderStart'] ?? 0;
    this.tenderEnd = data['TenderEnd'] ?? 0;
    this.maxQty = data['MaxSingleQty'] ?? 0;
    this.factor = data['Factor']?.toDouble() ?? 0.0;
    this.buyMargin = data['BuyMargin']?.toDouble() ?? 0.0;
    this.sellMargin = data['SellMargin']?.toDouble() ?? 0.0;
    this.tickSize = getTickSize(exch, name);
    this.mcxTickSize = data['McxTickSize'] ?? 0;
    this.groupID = data['GroupID'] ?? 0;
    this.exchCategory = CommonFunction.getExchCategory(
      this.exch,
      this.exchCode,
      this.cpType,
    );
    int eOFISType = data["OFISType"] ?? 0;
    if ({1, 9}.contains(eOFISType)) {
      final Set<String> queries = {}; // Set avoids duplicates

      final String eName =
      (data["Name"] ?? '').toString().trim().toUpperCase();
      final String eDesc =
      (data["Desc"] ?? '').toString().trim().toUpperCase();
      final String eTradingSymbol =
      (data["TradingSymbol"] ?? '').toString().trim().toUpperCase();

      // ---- Base values ----
      if (eName.isNotEmpty) queries.add(eName);
      if (eDesc.isNotEmpty) queries.add(eDesc);
      if (eTradingSymbol.isNotEmpty) queries.add(eTradingSymbol);

      // ---- Without spaces ----
      if (eName.isNotEmpty) queries.add(eName.replaceAll(' ', ''));
      if (eDesc.isNotEmpty) queries.add(eDesc.replaceAll(' ', ''));

      // ---- Progressive description ----
      if (eDesc.isNotEmpty) {
        queries.addAll(
          buildProgressiveValues(eDesc).map((e) => e.toUpperCase()),
        );
      }

      if (this.exch.toUpperCase() == 'M' && eName.isNotEmpty) {
        final baseName = eName
            .split(RegExp(r'\s+'))
            .first; // GOLD

        queries.add('$baseName MCX'); // GOLD MCX
        queries.add('MCX $baseName'); // MCX GOLD
        queries.add('${baseName}MCX'); // GOLDMCX
        queries.add('MCX$baseName'); // MCXGOLD
      }

      this.possibleQueries = queries.toList();
    }
  }

    ScripStaticModel.bseEquityData(Map<String, dynamic> data) {
    this.pCloseFromMaster = data["PrevClose"]?.toDouble() ?? 0.0;
    this.exch = data["Exch"] ?? '';
    this.exchCode = data["ScripCode"] ?? 0;
    this.name = data["Name"] ?? '';
    this.isinCode = data["ISIN"]?.toString() ?? '';
    this.coCode = data["CoCode"] ?? 0;
    this.isecName = data['ISecName'] ?? '';
    this.desc = data["Desc"] ?? '';
    this.tradingSymbol = data["TradingSymbol"] ?? '';
    this.tickSize = data['TickSize'] ?? 0;
    this.series = data['Series'] ?? "";
    this.minimumLotQty = data["MinimumLotQty"] ?? 0;
    this.exchCategory = CommonFunction.getExchCategory(
      this.exch,
      this.exchCode,
    );

    List<String> queries = [];
    String eName = (data["Name"] ?? '').toString().toUpperCase();
    String eDesc = (data["Desc"] ?? '').toString().toUpperCase();
    String eTradingSymbol =
        (data["TradingSymbol"] ?? '').toString().toUpperCase();
    String eSeries = (data["Series"] ?? '').toString().toUpperCase();
    String eISIN = (data["ISIN"]?.toString() ?? '').toString().toUpperCase();
    int eScripCode = data["ScripCode"] ?? 0;
    //All as it is
    queries.add(eName);
    queries.add(eDesc);
    queries.add(eTradingSymbol);
    //Without spaces
    queries.add(eName.replaceAll(' ', ''));
    queries.add(eDesc.replaceAll(' ', ''));
    //Individual combination
    final List<String> words = eName.split(' ') + eDesc.split(' ');
    final List<String> splits = [];
    splits.addAll(words);
    for (int i = 0; i < words.length - 1; i++) {
      //With Space
      splits.add('${words[i]} ${words[i + 1]}');
      splits.add('${words[i + 1]} ${words[i]}');
      //Without Space
      splits.add('${words[i]}${words[i + 1]}');
      splits.add('${words[i + 1]}${words[i]}');
    }
    queries.addAll(splits.toSet().toList());
    this.possibleQueries = queries;
    this.priority = getBseEqPriority(
        pSeries: eSeries, pIsinCode: eISIN, pExchCode: eScripCode);
  }

  int getBseEqPriority({
    required String pSeries,
    required String pIsinCode,
    required int pExchCode,
  }) {
    int priority = 0;
    switch (pSeries) {
      case 'A':
      case 'B':
        priority = 2;
      case 'EQ':
        priority = 1;
      default:
        priority = 0;
    }
    if (pIsinCode.isEmpty) {
      priority = 0;
    }
    if (CommonFunction.isIndicesScrip('B', pExchCode)) {
      priority = 3;
    }
    return priority;
  }

  ScripStaticModel.nseEquityData(Map<String, dynamic> data) {
    this.pCloseFromMaster = data["PrevClose"]?.toDouble() ?? 0.0;
    this.exch = data["Exch"] ?? '';
    this.exchCode = data["ScripCode"] ?? 0;
    this.name = data["Name"] ?? '';
    this.isinCode = data["ISIN"]?.toString() ?? '';
    this.coCode = data["CoCode"] ?? 0;
    this.desc = data["Desc"] ?? '';
    this.tradingSymbol = data["TradingSymbol"] ?? '';
    this.tickSize = data['TickSize'] ?? 0;
    this.series = data['Series'] ?? '';
    this.minimumLotQty = data["MinimumLotQty"] ?? 0;
    this.isecName = data['ISecName'] ?? '';
    this.exchCategory = CommonFunction.getExchCategory(
      this.exch,
      this.exchCode,
    );

    List<String> queries = [];
    String eName = (data["Name"] ?? '').toString().toUpperCase();
    String eDesc = (data["Desc"] ?? '').toString().toUpperCase();
    String eTradingSymbol =
        (data["TradingSymbol"] ?? '').toString().toUpperCase();
    String eSeries = (data["Series"] ?? '').toString().toUpperCase();
    String eISIN = (data["ISIN"]?.toString() ?? '').toString().toUpperCase();
    int eScripCode = data["ScripCode"] ?? 0;
    //All as it is
    queries.add(eName);
    queries.add(eDesc);
    queries.add(eTradingSymbol);
    //Without spaces
    queries.add(eName.replaceAll(' ', ''));
    queries.add(eDesc.replaceAll(
        ' ', ''));
    //Individual combination
    final List<String> words = eName.split(' ') + eDesc.split(' ');
    final List<String> splits = [];
    splits.addAll(words);
    for (int i = 0; i < words.length - 1; i++) {
      //With Space
      splits.add('${words[i]} ${words[i + 1]}');
      splits.add('${words[i + 1]} ${words[i]}');
      //Without Space
      splits.add('${words[i]}${words[i + 1]}');
      splits.add('${words[i + 1]}${words[i]}');
    }
    queries.addAll(splits.toSet().toList());
    this.possibleQueries = queries;
    this.priority = getNseEqPriority(
        pSeries: eSeries, pIsinCode: eISIN, pExchCode: eScripCode);
  }

  int getNseEqPriority({
    required String pSeries,
    required String pIsinCode,
    required int pExchCode,
  }) {
    int priority = 0;
    switch (pSeries) {
      case 'EQ':
        priority = 2;
      case 'BE':
        priority = 1;
      default:
        priority = 0;
    }
    if (pIsinCode.isEmpty) {
      priority = 0;
    }
    if (CommonFunction.isIndicesScrip('N', pExchCode)) {
      priority = 3;
    }
    return priority;
  }
}
