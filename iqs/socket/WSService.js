'use strict';

const WebSocket = require('ws');

/**
 * WSService  (singleton)
 * Port of Dart's tp.dart / WSService.
 *
 * Connects to the internal Node.js WebSocket server and forwards
 * live price payloads received from the IQS TCP feed.
 *
 * Usage:
 *   WSService.getInstance().connect('ws://localhost:3000');
 *   WSService.getInstance().send({ symbol, price, exch, exchCode });
 */
class WSService {
    constructor() {
        this._socket = null;
        this._url = null;
        this._connected = false;
    }

    static getInstance() {
        if (!WSService._instance) {
            WSService._instance = new WSService();
        }
        return WSService._instance;
    }

    connect(url = 'ws://localhost:3000') {
        this._url = url;
        console.log('🔌 WSService connecting to', url);

        this._socket = new WebSocket(url);

        this._socket.on('open', () => {
            this._connected = true;
            console.log('✅ WSService connected');
        });

        this._socket.on('message', (data) => {

        });

        this._socket.on('error', (err) => {
            console.error('❌ WSService error:', err.message);
            this._connected = false;
        });

        this._socket.on('close', () => {
            console.log('❌ WSService closed');
            this._connected = false;
        });
    }

    send(data) {
        try {
            if (this._socket && this._socket.readyState === WebSocket.OPEN) {
                this._socket.send(JSON.stringify(data));
            }
        } catch (e) {
            console.error('❌ WSService send error:', e.message);
        }
    }

    disconnect() {
        if (this._socket) {
            this._socket.close();
            this._socket = null;
        }
    }

    get isConnected() {
        return this._connected;
    }
}

WSService._instance = null;



module.exports = WSService;