'use strict';

const IQSClient = require("./iqs/IQSClient");
const OrderBookSocket = require("./iqs/socket/OrderBookSocket");
const WSService = require("./iqs/socket/WSService");
const ScripMaster = require("./iqs/socket/ScripMaster");


/**
 * Start the IQS connection layer.
 */
async function start({
    clientId,
    appVersion = '1.0.0-1',
    iqsIp = 'intuat.lakshmishree.com',
    iqsPort = 19304,
    wsServerUrl = 'ws://localhost:3000',
    orderBookUrl = null,
    loginId = null,
    token = null,
    onOrder = null,
    onPosition = null,
} = {}) {

    try {

        console.log('🚀 Loading ScripMaster...');
        await ScripMaster.load();

        if (!ScripMaster.isLoaded()) {
            throw new Error('Master not loaded');
        }
        const ws = WSService.getInstance();
        ws.connect(wsServerUrl);


        const iqsClient = new IQSClient({
            ip: iqsIp,
            port: iqsPort,
            clientId: clientId || '',
            batchSize: 50,
            batchDelayMs: 100,
            appVersion,
            onPriceUpdate: (symbol, price, exch, exchCode) => {
                // Optional hook
                // console.log(symbol, price);
            },
        });

        iqsClient.connect();

        // ─────────────────────────────────────────────
        // 3. Order Book Socket (optional)
        // ─────────────────────────────────────────────
        let orderBookSocket = null;

        if (orderBookUrl) {
            orderBookSocket = new OrderBookSocket({
                url: orderBookUrl,
                onOrder: onOrder,
                onNetPosition: onPosition,
            });

            orderBookSocket.connect();

            if (loginId && token) {
                setTimeout(() => {
                    orderBookSocket.login(loginId, token);
                }, 500);
            }
        }

        console.log('✅ IQS System Started Successfully');

        return { iqsClient, wsService: ws, orderBookSocket };

    } catch (e) {
        console.error('❌ Failed to start IQS system:', e.message);
        throw e;
    }
}

module.exports = { start, IQSClient, WSService, OrderBookSocket };