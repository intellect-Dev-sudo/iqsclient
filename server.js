const { start } = require(".");

start({
    // ── IQS TCP Feed (from IQSClient.dart → connection = Connection(ip: 'intuat.lakshmishree.com', port: 19304))
    clientId: 'BDM1045',          // ✅ your broker client ID — already correct
    appVersion: '1.0.0-1',          // app version string sent in login packet
    iqsIp: 'intuat.lakshmishree.com',  // IQS server (from your Dart code — this is the default, you can omit it)
    iqsPort: 19304,               // IQS port (also the default, can omit)

    // ── WSService (from tp.dart — connects back to YOUR own server.js)
    wsServerUrl: 'ws://localhost:3000',  // ✅ correct — points to your own server.js

    // ── OrderBookSocket (from OrderBookSocket.dart)
    // The URL comes from your OrderBookController's WebSocket server
    // In your Dart code the login sends: { "Action": "Login", "Data": { "LoginId": ..., "Token": ... } }
    // orderBookUrl: 'wss://YOUR_BROKER_ORDER_WS_URL',  // ask your broker for this endpoint
    // loginId:      'BDM1045',           // same as clientId — your broker login ID
    // token:        'YOUR_JWT_TOKEN',    // the jwtToken you get back after Login2FA / MpinLogin API call

    onOrder: (msg) => console.log('Order update:', msg),
    onPosition: (msg) => console.log('Position update:', msg),
});