const { getInstance } = require("../socket/ltpService");

const sendSingleLTP = (scrip) => {
    try {
        const client = getInstance();

        if (!client.isConnected) {
            console.log("⏳ Waiting for connection...");
            setTimeout(() => sendSingleLTP(scrip), 1000);
            return;
        }

        console.log(`📡 Subscribing ${scrip.exch} ${scrip.exchCode}`);

        client.sendLTPRequest(scrip, true);

    } catch (err) {
        console.error("❌ sendSingleLTP error:", err.message);
    }
};
sendSingleLTP({
    exch: 'N',
    exchCode: 26000,
});