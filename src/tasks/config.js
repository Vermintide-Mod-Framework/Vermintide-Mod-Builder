import * as print from '../print.js';

import * as config from '../modules/config.js';

export default async function taskConfig() {

    // Set config data based on cl args
    config.setData();

    // Write config data to file
    try {
        await config.writeData();
    }
    catch (error) {
        print.error(error);
        print.error(`Couldn't save ${config.get('filename')}`);
        return { exitCode: 1, finished: false };
    }

    // Print config data
    console.log(config.getData());

    return { exitCode: 0, finished: false };
}
