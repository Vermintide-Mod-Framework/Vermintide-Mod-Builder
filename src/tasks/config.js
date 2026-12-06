import * as print from '../print.js';

import * as config from '../modules/config.js';

export default async function taskConfig() {
    // Set config data based on cl args. Nothing is saved if a key can't be set.
    if (!config.setData()) {
        return 1;
    }

    // Write config data to file
    try {
        await config.writeData();
    } catch (error) {
        print.error(error);
        print.error(`Couldn't save ${config.get('filename')}`);
        return 1;
    }

    // Print config data
    print.log(config.getData());

    return 0;
}
