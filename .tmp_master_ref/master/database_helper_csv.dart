import 'dart:async';
import 'dart:developer';
import 'dart:io';
import 'package:archive/archive.dart';
import 'package:connectivity_plus/connectivity_plus.dart';
import 'package:dio/dio.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:flutter_cache_manager/flutter_cache_manager.dart';
import 'package:get/get_state_manager/src/simple/get_controllers.dart';
import 'package:lakshmishree/Connection/middleware/ApiEndpoints.dart';
import 'package:lakshmishree/core/BrokerInfo.dart';
import 'package:lakshmishree/core/CommonFunctions.dart';
import 'package:lakshmishree/core/Dataconstants.dart';
import 'package:lakshmishree/core/utils/date_util.dart';
import 'package:lakshmishree/modules/base/bottom_tabs/watchlist/controllers/etf_watch_controller.dart';
import 'package:lakshmishree/modules/base/bottom_tabs/watchlist/screens/tabs/predefined/predefined_watchlist_tab.dart';
import 'package:lakshmishree/services/handlers/ErrorHandler.dart';
import 'package:lakshmishree/services/httpLogger/HttpLogger.dart';
import 'package:lakshmishree/services/shared_preference_services.dart';
import 'package:path/path.dart' as path;
import 'package:path_provider/path_provider.dart';

class DatabaseHelperCSV extends GetxController {
  static int masterDateDB = 0;
  static var docpath;

  static getPath() async {
    docpath = await getApplicationSupportDirectory();
  }

  static Future<List<Map<String, dynamic>>> dbReading({required String fileContents, bool isDeriv = false}) async {
    try {
      final lines = fileContents.trim().split('\n');
      final dateTime = DateUtil.getIntFromDate1Chart(DateTime.now().toString());

      return await compute(processLinesIsolate, {
        'lines': lines,
        'isDeriv': isDeriv,
        'dateTime': dateTime,
      });
    } catch (e, s) {
      ErrorHandler.handleError(e, s);
      return [];
    }
  }

  static List<Map<String, dynamic>> processLinesIsolate(Map<String, dynamic> args) {
    final List<String> lines = args['lines'];
    final bool isDeriv = args['isDeriv'];
    final int dateTime = args['dateTime'];

    List<Map<String, dynamic>> dataList = [];
    List<String> headers = lines[0].split(',');

    for (int i = 1; i < lines.length; i++) {
      List<String> dataRow = lines[i].split(',');
      if (dataRow.length != headers.length) continue; // skip invalid rows

      Map<String, dynamic> mappedData = {for (int j = 0; j < headers.length; j++) headers[j].trim(): _convertValue(dataRow[j].trim())};

      if (isDeriv) {
        if (mappedData["ExpiryDate"] != 0 && mappedData["ExpiryDate"] != -1) {
          var instructionDate = DateUtil.getAnyFormattedExchDate(mappedData["ExpiryDate"], "dd-MMM-yyyy HH:mm:ss");
          var dbExpiryDate = DateUtil.getIntFromDate1(instructionDate);
          if (dbExpiryDate >= dateTime) {
            dataList.add(mappedData);
          }
        } else {
          dataList.add(mappedData);
        }
      } else {
        dataList.add(mappedData);
      }
    }

    return dataList;
  }

  // Helper function to convert string to number if possible
  static dynamic _convertValue(String value) {
    if (value.isEmpty) return null;
    if (value.contains('.') && double.tryParse(value) != null) {
      return double.parse(value);
    } else if (int.tryParse(value) != null) {
      return int.parse(value);
    }
    return value;
  }

  static Future<void> getMasterDate() async {
    try {
      final filePath = path.join(docpath.path, "MasterDate.csv");
      final file = File(filePath);
      if (await file.exists()) {
        String fileContents = await file.readAsString();

        // ✅ Await the dbReading call
        List<Map<String, dynamic>> dataList = await dbReading(fileContents: fileContents);

        var instructionDate = DateUtil.getAnyFormattedExchDate(dataList[0]["CreationDate"], "dd-MM-yyyy HH:mm:ss");
        masterDateDB = DateUtil.getIntFromDate3(instructionDate);

        SharedPreferencesService.setInt("MasterDateCsv", masterDateDB);
      } else {
        debugPrint('File not found: $filePath');
        SharedPreferencesService.setBool("isMasterDownloaded", false);
      }
    } catch (e, s) {
      ErrorHandler.handleError(e, s);
    }
  }

  static Future<void> listFiles() async {
    final dir = await getApplicationSupportDirectory();
    final files = dir.listSync();
    for (var file in files) {
      log(file.path);
    }
  }

  Future<void> deleteImageCacheDbFiles() async {
    final dir = await getApplicationSupportDirectory();

    final dbFile = File('${dir.path}/libCachedImageData.db');
    final journalFile = File('${dir.path}/libCachedImageData.db-journal');

    if (await dbFile.exists()) {
      await dbFile.delete();
      log('Deleted libCachedImageData.db');
    }

    if (await journalFile.exists()) {
      await journalFile.delete();
      log('Deleted libCachedImageData.db-journal');
    }
  }

  Future<void> clearAllCaches() async {
    try {
      // In-memory cache
      PaintingBinding.instance.imageCache.clear();
      PaintingBinding.instance.imageCache.clearLiveImages();

      // CachedNetworkImage or other disk-based image cache
      await DefaultCacheManager().emptyCache();

      // Clear temporary directory
      final tempDir = await getTemporaryDirectory();
      if (await tempDir.exists()) {
        await tempDir.delete(recursive: true);
      }

      // Clear app cache directory
      final appCacheDir = await getApplicationCacheDirectory();
      if (await appCacheDir.exists()) {
        await appCacheDir.delete(recursive: true);
      }

      debugPrint("✅ All caches cleared.");
    } catch (e) {
      debugPrint("❌ Error clearing cache: $e");
    }
  }

  static Future<void> getMemberData() async {
    try {
      final filePath = path.join(docpath.path, "Members.csv");
      final file = File(filePath);
      if (await file.exists()) {
        String fileContents = await file.readAsString();

        // Await dbReading, since it returns Future<List<Map<String, dynamic>>>
        List<Map<String, dynamic>> dataList = await dbReading(fileContents: fileContents);

        Dataconstants.memberData.clear();
        for (var element in dataList) {
          Dataconstants.memberData.add(MemberData(
            exch: element["Exch"],
            exchType: element["ExchType"],
            exchCode: element["Code"],
            grCode: element["GrCode"],
            grType: element["GrType"],
            name: element["Name"],
          ));
        }
      } else {
        debugPrint('File not found: $filePath');
        SharedPreferencesService.setBool("isMasterDownloaded", false);
      }
    } catch (e, s) {
      ErrorHandler.handleError(e, s);
    }
  }

  static Future<void> getGroupData() async {
    try {
      final filePath = path.join(docpath.path, "Groups.csv");
      final file = File(filePath);
      if (await file.exists()) {
        String fileContents = await file.readAsString();

        // Await here!
        List<Map<String, dynamic>> dataList = await dbReading(fileContents: fileContents);

        Dataconstants.groupData.clear();
        for (var element in dataList) {
          Dataconstants.groupData.add(
            GroupData(element["GrType"], element["GrCode"], element["GrName"]),
          );
        }
      } else {
        debugPrint('File not found: $filePath');
        SharedPreferencesService.setBool("isMasterDownloaded", false);
      }
    } catch (e, s) {
      ErrorHandler.handleError(e, s);
    }
  }

  static Future<void> getNseEquityData() async {
    try {
      final filePath = path.join(docpath.path, "NseEquityMaster.csv");
      final file = File(filePath);
      if (await file.exists()) {
        String fileContents = await file.readAsString();

        // Await the async dbReading
        List<Map<String, dynamic>> dataList = await dbReading(fileContents: fileContents);

        Dataconstants.exchData[0]!.addAllNseEquity(dataList);
      } else {
        debugPrint('File not found: $filePath');
        SharedPreferencesService.setBool("isMasterDownloaded", false);
      }
    } catch (e, s) {
      ErrorHandler.handleError(e, s);
    }
  }

  static Future<void> getBseEquityData() async {
    try {
      final filePath = path.join(docpath.path, "BseEquityMaster.csv");
      final file = File(filePath);
      if (await file.exists()) {
        String fileContents = await file.readAsString();

        // Await the async function
        List<Map<String, dynamic>> dataList = await dbReading(fileContents: fileContents);

        Dataconstants.exchData[2]!.addAllBseEquity(dataList);
      } else {
        debugPrint('File not found: $filePath');
        SharedPreferencesService.setBool("isMasterDownloaded", false);
      }
    } catch (e, s) {
      ErrorHandler.handleError(e, s);
    }
  }

  static Future<void> getNseDerivData() async {
    try {
      final filePath = path.join(docpath.path, "NseDerivMaster.csv");
      final file = File(filePath);
      if (await file.exists()) {
        String fileContents = await file.readAsString();

        // Await the async dbReading
        List<Map<String, dynamic>> dataList = await dbReading(fileContents: fileContents);

        int dateTimenow = DateUtil.getIntFromDate2('${DateTime.now().day}-${DateTime.now().month}-${DateTime.now().year}');

        // Remove expired entries
        dataList.removeWhere((element) {
          return element["ExpiryDate"] < dateTimenow;
        });

        Dataconstants.exchData[1]!.addAllNseDeriv(dataList);
      } else {
        debugPrint('File not found: $filePath');
        SharedPreferencesService.setBool("isMasterDownloaded", false);
      }
    } catch (e, s) {
      ErrorHandler.handleError(e, s);
    }
  }

  static Future<void> getBseDerivData() async {
    try {
      final filePath = path.join(docpath.path, "BseDerivMaster.csv");
      final file = File(filePath);
      if (await file.exists()) {
        String fileContents = await file.readAsString();

        // Await dbReading since it returns a Future
        List<Map<String, dynamic>> dataList = await dbReading(fileContents: fileContents);

        int dateTimenow = DateUtil.getIntFromDate2('${DateTime.now().day}-${DateTime.now().month}-${DateTime.now().year}');

        dataList.removeWhere((element) {
          return element["ExpiryDate"] < dateTimenow;
        });

        Dataconstants.exchData[6]!.addAllBseDeriv(dataList);
      } else {
        debugPrint('File not found: $filePath');
        SharedPreferencesService.setBool("isMasterDownloaded", false);
      }
    } catch (e, s) {
      ErrorHandler.handleError(e, s);
    }
  }

  static Future<void> getNseCurrData() async {
    try {
      final filePath = path.join(docpath.path, "NseCurrDerivMaster.csv");
      final file = File(filePath);
      if (await file.exists()) {
        String fileContents = await file.readAsString();

        // Await the Future returned by dbReading
        List<Map<String, dynamic>> dataList = await dbReading(fileContents: fileContents);

        int dateTimenow = DateUtil.getIntFromDate2('${DateTime.now().day}-${DateTime.now().month}-${DateTime.now().year}');

        dataList.removeWhere((element) {
          return element["ExpiryDate"] < dateTimenow;
        });

        Dataconstants.exchData[3]!.addAllNseCurrDeriv(dataList);
      } else {
        debugPrint('File not found: $filePath');
        SharedPreferencesService.setBool("isMasterDownloaded", false);
      }
    } catch (e, s) {
      ErrorHandler.handleError(e, s);
    }
  }

  static Future<void> getBseCurrData() async {
    try {
      final filePath = path.join(docpath.path, "BseCurrDerivMaster.csv");

      final file = File(filePath);
      if (await file.exists()) {
        String fileContents = await file.readAsString();

        List<Map<String, dynamic>> dataList = await dbReading(fileContents: fileContents);

        int dateTimenow = DateUtil.getIntFromDate2('${DateTime.now().day}-${DateTime.now().month}-${DateTime.now().year}');

        dataList.removeWhere((element) {
          return element["ExpiryDate"] < dateTimenow;
        });

        Dataconstants.exchData[4]!.addAllBseCurrDeriv(dataList);
      } else {
        debugPrint('File not found: $filePath');
        SharedPreferencesService.setBool("isMasterDownloaded", false);
      }
    } catch (e, s) {
      ErrorHandler.handleError(e, s);
    }
  }

  static Future<void> getMCXDerivData() async {
    try {
      final filePath = path.join(docpath.path, "MCXCommodityDerivMaster.csv");
      final file = File(filePath);
      if (await file.exists()) {
        String fileContents = await file.readAsString();
        List<Map<String, dynamic>> dataList = await dbReading(fileContents: fileContents);

        int dateTimenow = DateUtil.getIntFromDate2('${DateTime.now().day}-${DateTime.now().month}-${DateTime.now().year}');

        dataList.removeWhere((element) {
          return element["ExpiryDate"] < dateTimenow;
        });

        Dataconstants.exchData[5]!.addAllMcx(dataList);
      } else {
        debugPrint('File not found: $filePath');
        SharedPreferencesService.setBool("isMasterDownloaded", false);
      }

      List<ConnectivityResult> results = await Connectivity().checkConnectivity();
      if (!results.contains(ConnectivityResult.none) && Dataconstants.masterLoopCount < 1) {
        Dataconstants.iqsFreshConnection = true;
        Dataconstants.iqsClient.connect();
        Dataconstants.masterLoopCount++;

        Dataconstants.indicesListener.getIndicesFromPref();
        Dataconstants.predefinedMarketWatchController.loadWatchlist();
        Dataconstants.indicesMarketWatchController.loadWatchlist();
        Dataconstants.summaryMarketWatchController.loadWatchlist();
        EtfWatchController.loadWatchlist();
      } else {
        // InternetCheckerController.scaffoldMessengerKey.currentState!.showSnackBar(
        //   SnackBar(content: Center(child: Text("No Internet Connection !"))),
        // );
      }
      DatabaseHelperCSV.checkMasters();
      try {
        Dataconstants.completer!.complete(true);
      } catch (e, s) {
        ErrorHandler.handleError(e, s);
      }
    } catch (e, s) {
      ErrorHandler.handleError(e, s);
    }
  }

  static Future<void> loadMasteronStart() async {
    try {
      await DatabaseHelperCSV.getPath();
      DatabaseHelperCSV.masterDateDB = SharedPreferencesService.getInt("MasterDateCsv") ?? 0;

      if ((SharedPreferencesService.getBool("isMasterDownloaded") ?? false) && DatabaseHelperCSV.masterDateDB != 0) {
        try {
          DatabaseHelperCSV.getAllScripDetailFromMemory(sendProgressResponse, true);
        } catch (e, s) {
          ErrorHandler.handleError(e, s);
        }
      } else {
        DatabaseHelperCSV.loadFreshMasters();
      }
    } catch (e, s) {
      ErrorHandler.handleError(e, s);
    }
  }

  static checkMasters() async {
    try {
      String? masterDateServer;
      masterDateDB = SharedPreferencesService.getInt("MasterDateCsv") ?? 0;
      if (masterDateDB != 0) {
        masterDateServer = await CommonFunction.getMasterServerDate();
      }

      if (masterDateDB == 0 || masterDateDB == 0 || masterDateServer == null || masterDateServer.isEmpty) {
        loadFreshMasters();
        return;
      }

      int dateTimeServer = DateUtil.getIntFromDate2Chart(masterDateServer);
      if (masterDateDB < dateTimeServer) {
        loadFreshMasters();
      } else {}
    } catch (e, s) {
      ErrorHandler.handleError(e, s);
    } finally {}
  }

  static Future<bool> loadFreshMasters() async {
    try {
      final response = await downloadMasters();
      bool extractionSuccess = await extract7zFile(response.data);

      if (extractionSuccess) {
        getAllScripDetailFromMemory(sendProgressResponse, true);
        SharedPreferencesService.setBool("isMasterDownloaded", true);
        return true;
      } else {
        CommonFunction.showBasicToast('Extraction failed');
      }
      return false;
    } catch (e, s) {
      ErrorHandler.handleError(e, s);
      return false;
    } finally {}
  }

  static bool getAllScripDetailFromMemory(Function sendProgressResponse, bool isMasterDownload) {
    try {
      DatabaseHelperCSV().clearAllCaches();
      DatabaseHelperCSV().deleteImageCacheDbFiles();
      DatabaseHelperCSV.getMasterDate();
      DatabaseHelperCSV.getMemberData();
      DatabaseHelperCSV.getGroupData();
      DatabaseHelperCSV.getNseEquityData();
      DatabaseHelperCSV.getBseEquityData();
      DatabaseHelperCSV.getNseDerivData();
      DatabaseHelperCSV.getBseDerivData();
      // DatabaseHelperCSV.getNseCurrData();
      // DatabaseHelperCSV.getBseCurrData();
      // DatabaseHelperCSV.getGlobalIndices();
      DatabaseHelperCSV.getMCXDerivData();
    } catch (e, s) {
      ErrorHandler.handleError(e, s);
    }
    return true;
  }

  static Future<Response> downloadMasters() async {
    try {
      if (BrokerInfo.apiLogEnabled) {
        HttpLogger.logRequest(
            method: "GET",
            url: ApiEndpoints.masterUrl,
            headers: {"User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/96.0.4664.110 Safari/537.36"});
      }
      var response = await Dio()
          .get(
            BrokerInfo.masterZipUrl,
            onReceiveProgress: showDownloadProgress,
            options: Options(
              responseType: ResponseType.bytes,
              followRedirects: false,
              validateStatus: (status) => status != null && status < 500,
              headers: {"User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/96.0.4664.110 Safari/537.36"},
            ),
          )
          .onError((error, stackTrace) => onError(error, stackTrace));
      if (BrokerInfo.apiLogEnabled) {
        HttpLogger.logResponse(
            statusCode: response.statusCode!,
            body: ResponseType.bytes.toString(),
            url: ApiEndpoints.masterUrl,
            headers: {"User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/96.0.4664.110 Safari/537.36"});
      }
      return response;
    } catch (e, s) {
      ErrorHandler.handleError(e, s);
      // Re-throw the error after logging
      rethrow;
    } finally {}
  }

  static onError(e, s) {
    var masterDate = DatabaseHelperCSV.masterDateDB;
    if (masterDate == 0 || masterDate == 0) {
      Dataconstants.isMasterDownloadFailed = true;
      // Navigator.push(Dataconstants.navigatorKey.currentContext!, MaterialPageRoute(builder: (context) => SomethingWentWrong()));
    }
  }

  static void showDownloadProgress(int received, int total) {
    // try {
    //   if (total != -1) {
    //     setState(() {
    //       Dataconstants.progressvalue = received / total;
    //     });
    //   }
    // } catch (e) {}
    // Implement progress handling as needed
    // This method is called during the download progress
  }

  static void sendProgressResponse(double v) {
    // try {
    //   setState(() {
    //     Dataconstants.progressvalue = v;
    //   });
    // } catch (e) {}
  }

  static Future<bool> extract7zFile(List<int> bytes) async {
    try {
      final archive = ZipDecoder().decodeBytes(bytes);
      final dbFile = File(path.join(docpath.path, "mastercsv.zip"));

      if (await dbFile.exists()) {
        await dbFile.delete();
      }

      for (final file in archive) {
        final filePath = path.join(docpath.path, file.name);

        if (file.isFile) {
          // Ensure the directory exists
          //File: '/data/user/0/com.axis.login/files/mastercsv/Members.csv'
          await Directory(path.dirname(filePath)).create(recursive: true);
          final isthere = File(filePath);
          if (await isthere.exists()) {
            await isthere.delete();
          }
          // Write the file content
          final data = file.content as List<int>;
          await File(filePath).writeAsBytes(data);
        } else {
          // Create the directory if it's not a file
          await Directory(filePath).create(recursive: true);
        }
      }
      return true;
    } catch (e, s) {
      ErrorHandler.handleError(e, s);
      return false;
    }
  }
}
