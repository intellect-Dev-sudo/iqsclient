const IQSClient = require("../IQSClient");

let instance = null;

const getInstance = () => {
    if (!instance) {
        instance = new IQSClient({
            clientId: "BDM1045", // your actual client id
        });

        instance.connect();
        console.log("🚀 IQS Client initialized");
    }

    return instance;
};

module.exports = {
    getInstance,
};