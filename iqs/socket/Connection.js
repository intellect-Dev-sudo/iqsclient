'use strict';

const net = require('net');
const IQSClient = require('../IQSClient');

/**
 * Connection
 * Port of Dart's Connection.dart.
 * Wraps a raw TCP socket and delegates events to a Client implementation.
 */
class Connection {
    /**
     * @param {{ tag: string, ip: string, port: number, client: IQSClient }} opts
     */
    constructor({ tag, ip, port, client }) {
        this.tag = tag;
        this.ip = ip;
        this.port = port;
        this.client = client;
        this.socket = null;
    }

    connect() {
        try {
            this.socket = net.createConnection({ host: this.ip, port: this.port });

            // TCP_NODELAY — match Dart's setOption(tcpNoDelay, true)
            this.socket.setNoDelay(true);

            // Receive raw binary buffers
            this.socket.on('data', (data) => this._dataHandler(data));
            this.socket.on('error', (err) => this._errorHandler(err));
            this.socket.on('close', () => this.client.onDisconnected());
            this.socket.on('connect', () => this.client.onConnected());

        } catch (e) {
            this.client.onError(e.message);
        }
    }

    sendRequest(buf) {
        try {
            if (this.socket && !this.socket.destroyed) {
                this.socket.write(buf);
            }
        } catch (e) {
            this.client.onError(e.message);
            // silent — mirror Dart behaviour
        }
    }

    disconnect() {
        try {
            if (this.socket) {
                this.socket.end();
                this.socket.destroy();
                this.socket = null;
            }
            this.client.onDisconnected();
        } catch (e) {
            // silent
        }
    }

    _dataHandler(data) {
        try {
            if (Buffer.isBuffer(data)) {
                this.client.processReply(data);
            }
        } catch (e) {
            this.client.onError('');
        }
    }

    async _errorHandler(error) {
        try {
            console.error(`${this.tag} socket error:`, error.message);
            if (this.socket) {
                this.socket.destroy();
                this.socket = null;
            }
            this.client.onError(error.message);
        } catch (e) {
            this.client.onError(error.message);
        }
    }
}

module.exports = Connection;