'use strict';

const WebSocket = require('ws');

/**
 * OrderBookSocket
 * Port of Dart's OrderBookSocket.dart.
 *
 * Connects to a WebSocket server and handles:
 *   - "Order"      → onOrder(message)
 *   - "netposition" → onNetPosition(message)
 *
 * Usage:
 *   const sock = new OrderBookSocket({ url: 'wss://...', onOrder, onNetPosition });
 *   sock.connect();
 *   sock.login('USERID', 'TOKEN');
 */
class OrderBookSocket {
    constructor({ url, onOrder = null, onNetPosition = null }) {
        this.url = url;
        this.onOrder = onOrder;
        this.onNetPosition = onNetPosition;
        this._socket = null;
    }

    connect() {
        try {
            this._socket = new WebSocket(this.url);

            this._socket.on('open', () => {
                console.log('✅ OrderBookSocket connected');
            });

            this._socket.on('message', (raw) => {
                try {
                    const decoded = JSON.parse(raw.toString());
                    this._handleMessage(decoded);
                } catch (e) {
                    console.error('OrderBookSocket parse error:', e.message);
                }
            });

            this._socket.on('error', (err) => {
                console.error('OrderBookSocket error:', err.message);
            });

            this._socket.on('close', () => {
                console.log('🔌 OrderBookSocket closed');
            });

        } catch (e) {
            console.error('OrderBookSocket connect error:', e.message);
        }
    }

    login(loginId, token) {
        this.send({ Action: 'Login', Data: { LoginId: loginId, Token: token } });
    }

    send(data) {
        if (this._socket && this._socket.readyState === WebSocket.OPEN) {
            this._socket.send(JSON.stringify(data));
            console.log('📤 OrderBookSocket sent:', data);
        }
    }

    disconnect() {
        if (this._socket) {
            this._socket.close();
            this._socket = null;
        }
        console.log('🔌 OrderBookSocket disconnected');
    }

    _handleMessage(message) {
        console.log('📥 OrderBookSocket message:', message);

        if (message.Action === 'Order' && typeof this.onOrder === 'function') {
            this.onOrder(message);
        }
        if (message.Action === 'netposition' && typeof this.onNetPosition === 'function') {
            this.onNetPosition(message);
        }
    }
}

module.exports = OrderBookSocket;